import type { Page } from '@playwright/test';
import { getApiV1BaseUrl } from './env';

export interface ApiCallResult<T = unknown> {
  status: number;
  ok: boolean;
  data: T | null;
  rawText: string;
}

export async function getClerkTokenFromPage(page: Page): Promise<string> {
  await page.waitForFunction(
    () => {
      const clerk = (
        window as unknown as {
          Clerk?: {
            loaded?: boolean;
            session?: { getToken: () => Promise<string | null> };
          };
        }
      ).Clerk;
      return Boolean(clerk?.loaded && clerk?.session);
    },
    { timeout: 25_000 }
  );

  const token = await page.evaluate(async () => {
    const clerk = (
      window as unknown as {
        Clerk?: {
          session?: { getToken: () => Promise<string | null> };
        };
      }
    ).Clerk;
    if (!clerk?.session) return null;
    return clerk.session.getToken();
  });

  if (!token) {
    throw new Error(
      'Unable to obtain Clerk JWT from browser page (window.Clerk.session.getToken returned null).'
    );
  }
  return token;
}

export async function apiRequest<T = unknown>(
  token: string,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown
): Promise<ApiCallResult<T>> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${getApiV1BaseUrl()}${normalizedPath}`;

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const rawText = await res.text();
  let data: T | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as T;
    } catch {
      data = null;
    }
  }

  return {
    status: res.status,
    ok: res.ok,
    data,
    rawText,
  };
}

type CleanupTask = {
  label: string;
  run: () => Promise<void>;
};

/**
 * LIFO API-assisted cleanup registry executed in fixture teardown (even when a test fails).
 */
export class CleanupRegistry {
  private tasks: CleanupTask[] = [];
  private tokens = new Map<string, string>();

  setToken(key: 'userA' | 'userB' | 'userC' | 'admin', token: string): void {
    this.tokens.set(key, token);
  }

  async captureToken(
    key: 'userA' | 'userB' | 'userC' | 'admin',
    page: Page
  ): Promise<string> {
    const token = await getClerkTokenFromPage(page);
    this.tokens.set(key, token);
    return token;
  }

  private getToken(
    key: 'userA' | 'userB' | 'userC' | 'admin',
    explicit?: string
  ): string | null {
    return explicit || this.tokens.get(key) || null;
  }

  add(label: string, run: () => Promise<void>): void {
    this.tasks.push({ label, run });
  }

  trackPost(postId: string, actor: 'userA' | 'userB' = 'userA', token?: string): void {
    this.add(`DELETE /posts/${postId}`, async () => {
      const jwt = this.getToken(actor, token);
      if (!jwt) return;
      await apiRequest(jwt, 'DELETE', `/posts/${postId}`);
    });
  }

  trackComment(commentId: string, actor: 'userA' | 'userB' = 'userA', token?: string): void {
    this.add(`DELETE /comments/${commentId}`, async () => {
      const jwt = this.getToken(actor, token);
      if (!jwt) return;
      await apiRequest(jwt, 'DELETE', `/comments/${commentId}`);
    });
  }

  trackShare(shareId: string, actor: 'userA' | 'userB' = 'userA', token?: string): void {
    this.add(`DELETE /shares/${shareId}`, async () => {
      const jwt = this.getToken(actor, token);
      if (!jwt) return;
      await apiRequest(jwt, 'DELETE', `/shares/${shareId}`);
    });
  }

  trackGroup(groupId: string, actor: 'userA' | 'userB' | 'userC' = 'userA', token?: string): void {
    this.add(`DELETE /groups/${groupId}`, async () => {
      const jwt = this.getToken(actor, token);
      if (!jwt) return;
      await apiRequest(jwt, 'DELETE', `/groups/${groupId}`);
    });
  }

  trackConversation(
    conversationId: string,
    actor: 'userA' | 'userB' | 'userC' = 'userA',
    token?: string
  ): void {
    this.add(`DELETE /chats/conversations/${conversationId}`, async () => {
      const jwt = this.getToken(actor, token);
      if (!jwt) return;
      await apiRequest(jwt, 'DELETE', `/chats/conversations/${conversationId}`);
    });
  }

  trackMessage(messageId: string, actor: 'userA' | 'userB' = 'userA', token?: string): void {
    this.add(`DELETE /chats/messages/${messageId}`, async () => {
      const jwt = this.getToken(actor, token);
      if (!jwt) return;
      await apiRequest(jwt, 'DELETE', `/chats/messages/${messageId}`);
    });
  }

  trackCall(callId: string, actor: 'userA' | 'userB' = 'userA', token?: string): void {
    this.add(`POST /chats/calls/${callId}/end`, async () => {
      const jwt = this.getToken(actor, token);
      if (!jwt) return;
      await apiRequest(jwt, 'POST', `/chats/calls/${callId}/end`);
    });
  }

  trackAssistantThread(
    threadId: string,
    actor: 'userA' | 'userB' = 'userA',
    token?: string
  ): void {
    this.add(`DELETE /assistant/conversations/me/${threadId}`, async () => {
      const jwt = this.getToken(actor, token);
      if (!jwt) return;
      await apiRequest(jwt, 'DELETE', `/assistant/conversations/me/${threadId}`);
    });
  }

  async runAll(): Promise<void> {
    const queue = [...this.tasks].reverse();
    this.tasks = [];

    for (const task of queue) {
      try {
        await task.run();
      } catch (err) {
        // Best-effort cleanup: log but do not mask test assertions
        console.warn(`[E2E Cleanup] Failed ${task.label}:`, err);
      }
    }
  }
}

/**
 * Resets social relationship between User A and User B to a clean NONE state
 * (unblocking, cancelling/declining pending requests, and removing friendship if present).
 */
export async function resetSocialRelationship(
  tokenA: string,
  userAId: string,
  tokenB: string,
  userBId: string
): Promise<void> {
  // Unblock in both directions first (if blocked)
  await apiRequest(tokenA, 'POST', `/social/unblock/${userBId}`, {});
  await apiRequest(tokenB, 'POST', `/social/unblock/${userAId}`, {});

  const rel = await apiRequest<{ status?: string }>(
    tokenA,
    'GET',
    `/social/relationship/${userBId}`
  );
  const status = rel.data?.status;

  if (status === 'FRIEND') {
    await apiRequest(tokenA, 'POST', `/social/remove/${userBId}`, {});
  } else if (status === 'REQUESTED_OUT') {
    await apiRequest(tokenA, 'POST', `/social/cancel/${userBId}`, {});
  } else if (status === 'REQUESTED_IN') {
    await apiRequest(tokenA, 'POST', `/social/decline/${userBId}`, {});
  } else if (status === 'BLOCKED') {
    await apiRequest(tokenA, 'POST', `/social/unblock/${userBId}`, {});
    await apiRequest(tokenB, 'POST', `/social/unblock/${userAId}`, {});
  }
}

/**
 * Ensures User A and User B are friends (idempotent) for flows that require friendship (e.g. group invites).
 */
export async function ensureFriends(
  tokenA: string,
  userAId: string,
  tokenB: string,
  userBId: string
): Promise<void> {
  const rel = await apiRequest<{ status?: string }>(
    tokenA,
    'GET',
    `/social/relationship/${userBId}`
  );
  if (rel.data?.status === 'FRIEND') return;

  await resetSocialRelationship(tokenA, userAId, tokenB, userBId);
  await apiRequest(tokenA, 'POST', `/social/request/${userBId}`, {});
  await apiRequest(tokenB, 'POST', `/social/accept/${userAId}`, {});
}

/**
 * Finds or creates a 1-on-1 Conversation between User A and User B and returns its ID.
 */
export async function ensureDirectConversation(
  tokenA: string,
  userBId: string
): Promise<string> {
  const created = await apiRequest<{ _id?: string; id?: string }>(
    tokenA,
    'POST',
    '/chats/conversations',
    {
      isGroup: false,
      participants: [userBId],
    }
  );
  const id = created.data?._id || created.data?.id;
  if (!id) {
    throw new Error(
      `Failed to create/find direct conversation (${created.status}): ${created.rawText}`
    );
  }
  // Ensure it is not hidden for User A
  await apiRequest(tokenA, 'POST', `/chats/conversations/${id}/unhide`);
  return id;
}

/**
 * Accepts Policy Gate screen if currently rendered on the page.
 */
export async function acceptPolicyGateIfVisible(page: Page): Promise<boolean> {
  const gate = page.getByTestId('policy-gate');
  const visible = await gate
    .waitFor({ state: 'visible', timeout: 4_000 })
    .then(() => true)
    .catch(() => false);

  if (!visible) return false;

  const checkboxes = gate.getByRole('checkbox');
  const count = await checkboxes.count();
  for (let i = 0; i < count; i++) {
    const cb = checkboxes.nth(i);
    if ((await cb.getAttribute('data-state')) !== 'checked' && !(await cb.isChecked().catch(() => false))) {
      await cb.click();
    }
  }

  await gate.getByRole('button', { name: 'Đồng ý và tiếp tục' }).click();
  await gate.waitFor({ state: 'hidden', timeout: 20_000 });
  return true;
}
