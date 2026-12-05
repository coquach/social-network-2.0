import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { StrictMode, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Policy } from '../../api/policy-contract';
import { getPolicyDocument } from '../../policy-documents';
import {
  PolicySessionContext,
  useAssistantPolicyGate,
  usePolicySession,
} from '../use-policy-session';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  onPolicyFailure: undefined as
    ((status: number, body: unknown, stream?: boolean) => void) | undefined,
}));
vi.mock('../../api/client', () => ({ getApiClient: () => api }));

const acceptedAt = '2026-12-05T02:00:00.000Z';
const pending: Policy[] = [
  { type: 'terms_of_service', version: '1.0', acceptedAt: null },
  { type: 'privacy_policy', version: '1.0', acceptedAt: null },
  { type: 'ai_chat_disclaimer', version: '1.0', acceptedAt: null },
];
const acceptedApp = pending.map((policy) => ({
  ...policy,
  acceptedAt: policy.type === 'ai_chat_disclaimer' ? null : acceptedAt,
}));
const acceptedAll = pending.map((policy) => ({ ...policy, acceptedAt }));

function setup() {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <StrictMode>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </StrictMode>
  );
  return { client, wrapper };
}

describe('policy session', () => {
  beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset();
  });

  it('waits for status and posts only app selections, then trusts the server and clears on logout', async () => {
    api.get.mockResolvedValue({ policies: pending });
    api.post.mockResolvedValue({ policies: acceptedApp });
    const { client, wrapper } = setup();
    const { result, rerender } = renderHook(
      ({ sessionId }: { sessionId: string | null }) =>
        usePolicySession(sessionId),
      { wrapper, initialProps: { sessionId: 'first' } },
    );

    expect(result.current.policies).toBeUndefined();
    await waitFor(() =>
      expect(result.current.appPending).toEqual(pending.slice(0, 2)),
    );
    await act(async () => {
      await Promise.all([
        result.current.accept(result.current.appPending),
        result.current.accept(result.current.appPending),
      ]);
    });
    expect(api.post).toHaveBeenCalledExactlyOnceWith(
      '/me/policy-acceptances',
      {
        policies: pending
          .slice(0, 2)
          .map(({ type, version }) => ({ type, version })),
      },
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(result.current.policies).toEqual(acceptedApp);
    rerender({ sessionId: null });
    expect(client.getQueryData(['policy-status', 'first'])).toBeUndefined();

    rerender({ sessionId: 'second' });
    expect(result.current.policies).toBeUndefined();
    await waitFor(() => expect(result.current.appPending).toHaveLength(2));
  });

  it('updates the required version after a conflict and has no document for an unknown version', async () => {
    const changed = [{ ...pending[0], version: '2.0' }, ...pending.slice(1)];
    api.get.mockResolvedValue({ policies: pending });
    const { result } = renderHook(() => usePolicySession('first'), setup());
    await waitFor(() => expect(result.current.policies).toEqual(pending));
    api.post.mockRejectedValue({
      response: {
        status: 409,
        data: { code: 'POLICY_VERSION_CHANGED', policies: changed },
      },
    });
    api.get.mockResolvedValue({ policies: changed });
    const revision = result.current.revision;
    await act(async () => {
      await result.current.accept(result.current.appPending);
    });

    expect(result.current.revision).toBeGreaterThan(revision);
    expect(result.current.appPending[0].version).toBe('2.0');
    expect(getPolicyDocument('terms_of_service', '2.0')).toBeUndefined();
    expect(getPolicyDocument('terms_of_service', '1.0')).toBeDefined();
  });

  it('keeps one status read across page changes and ignores unrelated errors', async () => {
    api.get.mockResolvedValue({ policies: acceptedApp });
    const { result, rerender } = renderHook(
      ({ pathname }: { pathname: string }) => ({
        pathname,
        session: usePolicySession('first'),
      }),
      { ...setup(), initialProps: { pathname: '/' } },
    );
    await waitFor(() =>
      expect(result.current.session.policies).toEqual(acceptedApp),
    );
    const initialReads = api.get.mock.calls.length;

    rerender({ pathname: '/groups/example' });
    await act(async () => {
      api.onPolicyFailure?.(403, { code: 'FORBIDDEN' });
      api.onPolicyFailure?.(409, { code: 'CONFLICT' });
      api.onPolicyFailure?.(403, { code: 'FORBIDDEN' }, true);
      api.post.mockRejectedValueOnce({
        response: { status: 409, data: { code: 'CONFLICT' } },
      });
      await result.current.session.accept(result.current.session.aiPending);
    });
    expect(api.get).toHaveBeenCalledTimes(initialReads);

    api.get.mockResolvedValue({ policies: acceptedAll });
    act(() => api.onPolicyFailure?.(403, undefined, true));
    await waitFor(() =>
      expect(result.current.session.policies).toEqual(acceptedAll),
    );
    expect(api.get).toHaveBeenCalledTimes(initialReads + 1);
  });

  it('retries delayed Clerk profile sync and holds the app gate on a service outage', async () => {
    api.get.mockResolvedValue({ policies: pending });
    api.post
      .mockRejectedValueOnce({
        response: { status: 409, data: { code: 'POLICY_PROFILE_PENDING' } },
      })
      .mockRejectedValueOnce({
        response: { status: 503, data: { code: 'POLICY_SERVICE_UNAVAILABLE' } },
      })
      .mockResolvedValue({ policies: acceptedApp });
    const { result } = renderHook(() => usePolicySession('first'), setup());
    await waitFor(() => expect(result.current.appPending).toHaveLength(2));

    await act(async () => {
      await result.current.accept(result.current.appPending);
    });

    expect(api.post).toHaveBeenCalledTimes(2);
    expect(result.current.appPending).toHaveLength(2);
    expect(result.current.submissionError).toMatchObject({
      response: { status: 503 },
    });
    await act(async () => {
      await result.current.accept(result.current.appPending);
    });
    expect(result.current.appPending).toHaveLength(0);
  });

  it('uses cached policy on assistant open, permits history only, and gives app onboarding priority on a 403', async () => {
    api.get.mockResolvedValue({ policies: acceptedApp });
    const { wrapper: QueryWrapper } = setup();
    function Wrapper({ children }: { children: ReactNode }) {
      return (
        <QueryWrapper>
          <Session>{children}</Session>
        </QueryWrapper>
      );
    }
    function Session({ children }: { children: ReactNode }) {
      const session = usePolicySession('first');
      return (
        <PolicySessionContext.Provider value={session}>
          {children}
        </PolicySessionContext.Provider>
      );
    }
    const { result, rerender } = renderHook(
      ({ open }) => useAssistantPolicyGate(open),
      {
        wrapper: Wrapper,
        initialProps: { open: false },
      },
    );
    await waitFor(() =>
      expect(result.current.session?.policies).toEqual(acceptedApp),
    );
    api.get.mockClear();
    rerender({ open: true });
    expect(result.current.canWrite).toBe(false);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(api.get).not.toHaveBeenCalled();
    expect(result.current.show).toBe(true);
    act(() => result.current.setReadOnly(true));
    expect(result.current.show).toBe(false);
    expect(result.current.canWrite).toBe(false);

    api.get.mockResolvedValue({ policies: acceptedAll });
    await act(async () => {
      await result.current.session?.refresh();
    });
    await waitFor(() => expect(result.current.canWrite).toBe(true));
    api.get.mockResolvedValue({ policies: pending });
    act(() =>
      api.onPolicyFailure?.(
        403,
        {
          code: 'POLICY_ACCEPTANCE_REQUIRED',
          requiredPolicies: [pending[0], pending[2]],
        },
        true,
      ),
    );
    await waitFor(() =>
      expect(result.current.session?.appPending).toHaveLength(2),
    );
    expect(result.current.canWrite).toBe(false);
  });

  it('defers the first read in the dashboard and keeps the cache on return', async () => {
    api.get.mockResolvedValue({ policies: acceptedAll });
    const { result, rerender } = renderHook(
      ({ enabled }) => usePolicySession('staff-session', enabled),
      { ...setup(), initialProps: { enabled: false } },
    );
    expect(api.get).not.toHaveBeenCalled();

    rerender({ enabled: true });
    await waitFor(() => expect(result.current.policies).toEqual(acceptedAll));
    expect(api.get).toHaveBeenCalledTimes(1);

    rerender({ enabled: false });
    rerender({ enabled: true });
    expect(result.current.policies).toEqual(acceptedAll);
    expect(api.get).toHaveBeenCalledTimes(1);
  });
});
