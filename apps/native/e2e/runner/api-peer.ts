import { getApiV1BaseUrl } from './env.ts';

export interface ApiCallResult<T = unknown> {
  status: number;
  ok: boolean;
  data: T | null;
  rawText: string;
}

export async function apiRequest<T = unknown>(
  token: string,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  endpointPath: string,
  body?: unknown,
): Promise<ApiCallResult<T>> {
  const normalizedPath = endpointPath.startsWith('/')
    ? endpointPath
    : `/${endpointPath}`;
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
 * LIFO API-assisted cleanup registry for Native E2E runs.
 */
export class NativeCleanupRegistry {
  private tasks: CleanupTask[] = [];
  private tokens = new Map<string, string>();

  setToken(key: 'userA' | 'userB' | 'userC', token: string): void {
    this.tokens.set(key, token);
  }

  add(label: string, run: () => Promise<void>): void {
    this.tasks.push({ label, run });
  }

  trackPost(postId: string, actor: 'userA' | 'userB' = 'userA'): void {
    this.add(`DELETE /posts/${postId}`, async () => {
      const token = this.tokens.get(actor);
      if (!token) return;
      await apiRequest(token, 'DELETE', `/posts/${postId}`);
    });
  }

  trackGroup(groupId: string, actor: 'userA' | 'userB' = 'userA'): void {
    this.add(`DELETE /groups/${groupId}`, async () => {
      const token = this.tokens.get(actor);
      if (!token) return;
      await apiRequest(token, 'DELETE', `/groups/${groupId}`);
    });
  }

  trackConversation(
    conversationId: string,
    actor: 'userA' | 'userB' = 'userA',
  ): void {
    this.add(`DELETE /chats/conversations/${conversationId}`, async () => {
      const token = this.tokens.get(actor);
      if (!token) return;
      await apiRequest(
        token,
        'DELETE',
        `/chats/conversations/${conversationId}`,
      );
    });
  }

  async runAll(): Promise<void> {
    const pending = [...this.tasks].reverse();
    this.tasks = [];
    for (const task of pending) {
      try {
        await task.run();
      } catch (err) {
        console.warn(`[native-e2e] Cleanup failed (${task.label}):`, err);
      }
    }
  }
}
