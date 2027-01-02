'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { getApiClient } from '../api/client';
import {
  pendingPolicies,
  policyStatusSchema,
  readPolicyError,
  type Policy,
} from '../api/policy-contract';
import { useAssistantStore } from '../store/useAssistantStore';

function getFailure(error: unknown) {
  const response = (error as { response?: { status?: number; data?: unknown } })
    ?.response;
  return { status: response?.status, ...readPolicyError(response?.data) };
}

export function isPolicySessionExpired(error: unknown) {
  return getFailure(error).status === 401;
}

export function policyErrorMessage(error: unknown) {
  const { status, code } = getFailure(error);
  const responseData = (
    error as { response?: { data?: unknown } }
  )?.response?.data;
  if (
    typeof responseData === 'string' &&
    responseData.includes('ERR_NGROK_3200')
  )
    return 'Máy chủ API hiện không khả dụng. Vui lòng kiểm tra backend rồi thử lại.';
  if (status === 401)
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (code === 'POLICY_PROFILE_PENDING')
    return 'Tài khoản đang được chuẩn bị. Vui lòng thử lại sau ít giây.';
  if (code === 'POLICY_VERSION_CHANGED')
    return 'Tài liệu đã thay đổi. Vui lòng đọc và xác nhận phiên bản mới.';
  if (status === 400)
    return 'Thông tin xác nhận không hợp lệ. Vui lòng tải lại tài liệu.';
  return 'Chưa thể tải hoặc xác nhận tài liệu. Vui lòng thử lại.';
}

export function usePolicySession(sessionId: string | null, enabled = true) {
  const queryClient = useQueryClient();
  const key = ['policy-status', sessionId] as const;
  const submission = useRef<AbortController | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const query = useQuery({
    queryKey: key,
    enabled: !!sessionId && enabled,
    queryFn: async ({ signal }) => {
      const response = await getApiClient().get<unknown>('/me/policy-status', {
        signal,
      });
      return policyStatusSchema.parse(response).policies;
    },
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: (count, error) =>
      count < 2 && getFailure(error).code === 'POLICY_PROFILE_PENDING',
    retryDelay: 1200,
  });

  useEffect(() => {
    if (!sessionId) return;
    setSubmissionError(null);
    setSubmitting(false);
    const client = getApiClient();
    let active = true;
    const queryKey = ['policy-status', sessionId] as const;
    const onFailure: NonNullable<typeof client.onPolicyFailure> = (
      _status,
      body,
      stream,
    ) => {
      if (!active) return;
      const failure = readPolicyError(body);
      const missing = failure?.code === 'POLICY_ACCEPTANCE_REQUIRED';
      const required = missing ? failure.requiredPolicies : undefined;
      const changed = failure?.code === 'POLICY_VERSION_CHANGED';
      if (!missing && !changed && !(stream && !failure?.code)) return;

      if (required?.length) {
        void queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<Policy[]>(queryKey, (previous) =>
          previous?.map(
            (policy) =>
              required.find((item) => item.type === policy.type) ?? policy,
          ),
        );
        setRevision((value) => value + 1);
      } else if (changed) {
        const latest = policyStatusSchema.safeParse(failure);
        if (latest.success) {
          void queryClient.cancelQueries({ queryKey });
          queryClient.setQueryData(queryKey, latest.data.policies);
        }
        setRevision((value) => value + 1);
      }
      void queryClient.invalidateQueries(
        { queryKey },
        { cancelRefetch: false },
      );
    };
    client.onPolicyFailure = onFailure;
    return () => {
      active = false;
      submission.current?.abort();
      submission.current = null;
      if (client.onPolicyFailure === onFailure)
        client.onPolicyFailure = undefined;
      void queryClient.cancelQueries({ queryKey });
      queryClient.removeQueries({ queryKey });
      useAssistantStore.setState({
        activeThreadId: null,
        pendingProactiveContext: null,
        pendingNudge: null,
        openRequestSeq: 0,
      });
    };
  }, [queryClient, sessionId]);

  async function accept(policies: Policy[]) {
    if (!sessionId || submission.current || !policies.length) return false;
    const controller = new AbortController();
    submission.current = controller;
    setSubmitting(true);
    setSubmissionError(null);
    try {
      const body = {
        policies: policies.map(({ type, version }) => ({ type, version })),
      };
      let response: unknown;
      for (let attempt = 0; !controller.signal.aborted; attempt += 1) {
        try {
          response = await getApiClient().post<unknown>(
            '/me/policy-acceptances',
            body,
            { signal: controller.signal },
          );
          break;
        } catch (error) {
          if (
            getFailure(error).code !== 'POLICY_PROFILE_PENDING' ||
            attempt === 2
          )
            throw error;
          setSubmissionError(error);
          await new Promise((resolve) => setTimeout(resolve, 1200));
        }
      }
      if (controller.signal.aborted) return false;
      const latest = policyStatusSchema.parse(response).policies;
      await queryClient.cancelQueries({ queryKey: key });
      if (controller.signal.aborted) return false;
      queryClient.setQueryData(key, latest);
      setSubmissionError(null);
      return true;
    } catch (error) {
      if (controller.signal.aborted) return false;
      setSubmissionError(error);
      const failure = getFailure(error);
      if (
        failure.code === 'POLICY_ACCEPTANCE_REQUIRED' ||
        failure.code === 'POLICY_VERSION_CHANGED'
      ) {
        const latest = policyStatusSchema.safeParse(failure);
        setRevision((value) => value + 1);
        if (latest.success) {
          await queryClient.cancelQueries({ queryKey: key });
          if (controller.signal.aborted) return false;
          queryClient.setQueryData(key, latest.data.policies);
        }
        await query.refetch();
      }
      return false;
    } finally {
      if (!controller.signal.aborted) {
        submission.current = null;
        setSubmitting(false);
      }
    }
  }

  return {
    policies: query.data,
    appPending: query.data ? pendingPolicies(query.data, 'app') : [],
    aiPending: query.data ? pendingPolicies(query.data, 'ai') : [],
    statusError: query.error,
    submissionError,
    clearSubmissionError: () => setSubmissionError(null),
    loading: query.isFetching || query.isPending,
    submitting,
    revision,
    refresh: query.refetch,
    accept,
  };
}

export const PolicySessionContext = createContext<ReturnType<
  typeof usePolicySession
> | null>(null);

export function usePolicyStatus() {
  return useContext(PolicySessionContext);
}

export function useAssistantPolicyGate(open: boolean) {
  const session = usePolicyStatus();
  const [historyRevision, setHistoryRevision] = useState<number | null>(null);
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => {
    if (!open) {
      setHistoryRevision(null);
      setReviewing(false);
    }
  }, [open]);

  const confirmed =
    !!session?.policies &&
    !session.statusError &&
    session.appPending.length === 0 &&
    session.aiPending.length === 0;
  return {
    session,
    canWrite: open && confirmed && !session.loading,
    setReadOnly: (readOnly: boolean) =>
      setHistoryRevision(readOnly ? (session?.revision ?? null) : null),
    reviewing,
    setReviewing,
    show:
      open &&
      !!session &&
      (reviewing || (historyRevision !== session.revision && !confirmed)),
    loading: !!session?.loading,
  };
}
