import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { REPO_ROOT } from './env.ts';
import { apiRequest } from './api-peer.ts';

interface PlaywrightCookie {
  name: string;
  value: string;
  domain: string;
}

interface PlaywrightStorageState {
  cookies?: PlaywrightCookie[];
}

export interface SessionMeta {
  userA: { id: string; email: string; fullName: string };
  userB: { id: string; email: string; fullName: string };
  userC?: { id: string; email: string; fullName: string };
}

const AUTH_DIR = path.join(REPO_ROOT, '.playwright/auth');

export function readSessionMeta(): SessionMeta | null {
  const metaPath = path.join(AUTH_DIR, 'session-meta.json');
  if (!fs.existsSync(metaPath)) return null;
  return JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as SessionMeta;
}

/**
 * Mints a fresh Clerk JWT for `userA` or `userB` using the cached `__client` cookie
 * from `.playwright/auth/{user-a,user-b}.json` via Clerk Frontend API (~150ms, no browser needed).
 */
export async function mintClerkToken(
  actor: 'userA' | 'userB',
): Promise<string | null> {
  const fileName = actor === 'userA' ? 'user-a.json' : 'user-b.json';
  const statePath = path.join(AUTH_DIR, fileName);
  if (!fs.existsSync(statePath)) return null;

  const state = JSON.parse(
    fs.readFileSync(statePath, 'utf-8'),
  ) as PlaywrightStorageState;
  const cookies = state.cookies ?? [];
  const clerkDomainCookie = cookies.find((c) =>
    c.domain.includes('clerk.accounts.dev'),
  );
  const dbJwtCookie = cookies.find((c) => c.name === '__clerk_db_jwt');
  const clientCookie = cookies.find(
    (c) => c.name === '__client' && c.domain.includes('clerk.accounts.dev'),
  );
  if (!clerkDomainCookie || (!dbJwtCookie && !clientCookie)) return null;

  const clerkHost = clerkDomainCookie.domain.replace(/^\./, '');
  const query = dbJwtCookie
    ? `?__clerk_db_jwt=${encodeURIComponent(dbJwtCookie.value)}`
    : '';
  const headers: Record<string, string> = clientCookie
    ? { Cookie: `__client=${clientCookie.value}` }
    : {};

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const clientRes = await fetch(`https://${clerkHost}/v1/client${query}`, {
        headers,
      });
      if (!clientRes.ok) return null;

      const clientJson = (await clientRes.json()) as {
        response?: {
          sessions?: Array<{
            id: string;
            status: string;
            last_active_token?: { jwt?: string };
          }>;
        };
      };

      const activeSession = clientJson.response?.sessions?.find(
        (s) => s.status === 'active',
      );
      if (!activeSession) return null;

      const tokenRes = await fetch(
        `https://${clerkHost}/v1/client/sessions/${activeSession.id}/tokens${query}`,
        { method: 'POST', headers },
      );
      if (tokenRes.ok) {
        const tokenJson = (await tokenRes.json()) as { jwt?: string };
        if (tokenJson.jwt) return tokenJson.jwt;
      }

      return activeSession.last_active_token?.jwt ?? null;
    } catch {
      if (attempt === 1) return null;
      await new Promise((r) => setTimeout(r, 800));
    }
  }
  return null;
}

/**
 * Deletes posts created during Native E2E runs (`content` containing `E2E-NATIVE-`)
 * so the shared deployed environment stays clean.
 */
export async function cleanupNativeE2EEntities(
  tagPrefix = 'E2E-NATIVE-',
): Promise<{ deletedPosts: number; deletedGroups: number }> {
  const tokenA = await mintClerkToken('userA');
  if (!tokenA) {
    console.warn(
      '[hybrid-peer] Skipping API cleanup (no cached .playwright/auth/user-a.json token).',
    );
    return { deletedPosts: 0, deletedGroups: 0 };
  }

  const postsRes = await apiRequest<{
    data?: Array<{ postId?: string; id?: string; content?: string }>;
  }>(tokenA, 'GET', '/posts/me?limit=50');

  let deletedPosts = 0;
  for (const post of postsRes.data?.data ?? []) {
    const postId = post.postId || post.id;
    if (postId && typeof post.content === 'string' && post.content.includes(tagPrefix)) {
      const del = await apiRequest(tokenA, 'DELETE', `/posts/${postId}`);
      if (del.ok) deletedPosts += 1;
    }
  }

  const groupsRes = await apiRequest<{
    data?: Array<{ id?: string; name?: string }>;
  }>(tokenA, 'GET', '/groups/my-groups?limit=50');

  let deletedGroups = 0;
  for (const group of groupsRes.data?.data ?? []) {
    if (group.id && typeof group.name === 'string' && group.name.includes(tagPrefix)) {
      const del = await apiRequest(tokenA, 'DELETE', `/groups/${group.id}`);
      if (del.ok) deletedGroups += 1;
    }
  }

  console.log(
    `[hybrid-peer] Cleanup complete: deleted ${deletedPosts} E2E post(s), ${deletedGroups} E2E group(s).`,
  );
  return { deletedPosts, deletedGroups };
}

/**
 * Sends a real message from User B to User A in their direct Conversation,
 * exercising real Socket.IO delivery to the iOS Simulator.
 */
export async function sendRealtimeChatFromUserB(
  content: string,
): Promise<{ conversationId: string; messageId?: string }> {
  const meta = readSessionMeta();
  if (!meta) {
    throw new Error('Missing .playwright/auth/session-meta.json');
  }
  const tokenB = await mintClerkToken('userB');
  if (!tokenB) {
    throw new Error('Unable to mint Clerk JWT for User B');
  }

  // Find existing direct conversation with User A
  const convRes = await apiRequest<{
    data?: Array<{
      _id: string;
      isGroup?: boolean;
      participants?: Array<{ userId?: string; id?: string } | string>;
    }>;
  }>(tokenB, 'GET', '/chats/conversations?limit=30');

  let directConvId = (convRes.data?.data ?? []).find((c) => {
    if (c.isGroup) return false;
    const ids = (c.participants ?? []).map((p) =>
      typeof p === 'string' ? p : p.userId || p.id,
    );
    return ids.includes(meta.userA.id);
  })?._id;

  if (!directConvId) {
    const createRes = await apiRequest<{ _id?: string; data?: { _id?: string } }>(
      tokenB,
      'POST',
      '/chats/conversations',
      {
        isGroup: false,
        participantIds: [meta.userA.id],
      },
    );
    directConvId = createRes.data?._id || createRes.data?.data?._id;
  }

  if (!directConvId) {
    throw new Error('Could not resolve direct conversation between User B and User A');
  }

  const msgRes = await apiRequest<{ _id?: string; data?: { _id?: string } }>(
    tokenB,
    'POST',
    '/chats/messages',
    {
      conversationId: directConvId,
      content,
    },
  );

  if (!msgRes.ok) {
    throw new Error(
      `User B failed to send message (${msgRes.status}): ${msgRes.rawText}`,
    );
  }

  const messageId = msgRes.data?._id || msgRes.data?.data?._id;
  console.log(
    `[hybrid-peer] User B sent realtime message to ${directConvId}: "${content}"`,
  );
  return { conversationId: directConvId, messageId };
}

/**
 * Resets relationship between User A & User B to NONE, then sends an incoming
 * friend request from User B -> User A so User A can accept it on Simulator.
 */
export async function prepareIncomingFriendRequestFromB(): Promise<void> {
  const meta = readSessionMeta();
  if (!meta) throw new Error('Missing .playwright/auth/session-meta.json');
  const [tokenA, tokenB] = await Promise.all([
    mintClerkToken('userA'),
    mintClerkToken('userB'),
  ]);
  if (!tokenA || !tokenB) {
    throw new Error('Unable to mint Clerk JWTs for User A / User B');
  }

  // Ensure unblocked and clean NONE state first
  await apiRequest(tokenA, 'POST', `/social/unblock/${meta.userB.id}`, {});
  await apiRequest(tokenB, 'POST', `/social/unblock/${meta.userA.id}`, {});

  const rel = await apiRequest<{ status?: string }>(
    tokenA,
    'GET',
    `/social/relationship/${meta.userB.id}`,
  );
  const status = rel.data?.status;
  if (status === 'FRIEND') {
    await apiRequest(tokenA, 'POST', `/social/remove/${meta.userB.id}`, {});
  } else if (status === 'REQUESTED_OUT') {
    await apiRequest(tokenA, 'POST', `/social/cancel/${meta.userB.id}`, {});
  } else if (status === 'REQUESTED_IN') {
    // Already have an incoming friend request from User B
    console.log('[hybrid-peer] Incoming friend request from User B already active.');
    return;
  }

  const reqRes = await apiRequest(
    tokenB,
    'POST',
    `/social/request/${meta.userA.id}`,
    {},
  );
  if (!reqRes.ok) {
    throw new Error(
      `User B failed to send friend request (${reqRes.status}): ${reqRes.rawText}`,
    );
  }
  console.log('[hybrid-peer] User B sent incoming friend request to User A.');
}

/**
 * Creates a real Group owned by User A via API (tagged with `runTag` for automatic cleanup)
 * so Domain 4 can test Group detail and Group Admin routes (`settings`, `members`, `requests`, `logs`).
 */
export async function prepareTestGroup(
  runTag: string,
): Promise<{ groupId: string; groupName: string }> {
  const tokenA = await mintClerkToken('userA');
  if (!tokenA) throw new Error('Unable to mint Clerk JWT for User A');

  const groupName = `${runTag} Group`;
  const res = await apiRequest<{ id?: string; data?: { id?: string } }>(
    tokenA,
    'POST',
    '/groups',
    {
      name: groupName,
      description: 'Native E2E automated test group',
      privacy: 'PRIVATE',
    },
  );

  const groupId = res.data?.id || res.data?.data?.id;
  if (!res.ok || !groupId) {
    throw new Error(
      `Failed to create test group (${res.status}): ${res.rawText}`,
    );
  }

  console.log(`[hybrid-peer] Created test group ${groupId} ("${groupName}").`);

  // Have User B request to join the PRIVATE group so User A can exercise Group Admin approval
  const tokenB = await mintClerkToken('userB');
  if (tokenB) {
    const joinRes = await apiRequest(
      tokenB,
      'POST',
      `/groups/${groupId}/join-requests`,
      {},
    );
    if (joinRes.ok) {
      console.log(
        `[hybrid-peer] User B sent join request to test group ${groupId}.`,
      );
    } else {
      console.warn(
        `[hybrid-peer] User B join request skipped (${joinRes.status}): ${joinRes.rawText}`,
      );
    }
  }

  return { groupId, groupName };
}

// CLI entry point
if (process.argv[1]?.endsWith('hybrid-peer.ts')) {
  const command = process.argv[2];
  if (command === 'cleanup') {
    const prefix = process.argv[3] || 'E2E-NATIVE-';
    void cleanupNativeE2EEntities(prefix);
  } else if (command === 'send-chat-from-b') {
    const text = process.argv[3] || `E2E-NATIVE-PEER-${Date.now()}`;
    void sendRealtimeChatFromUserB(text);
  } else {
    console.log('Usage: node hybrid-peer.ts <cleanup|send-chat-from-b> [arg]');
  }
}
