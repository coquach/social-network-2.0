import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import dotenv from 'dotenv';

const WEB_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(WEB_ROOT, '../..');

dotenv.config({ path: path.join(WEB_ROOT, '.env.e2e.local') });
dotenv.config({ path: path.join(REPO_ROOT, '.env.e2e.local') });
dotenv.config({ path: path.join(WEB_ROOT, '.env') });

// Stored outside apps/web so writing auth/artifacts never triggers Next.js Fast Refresh rebuilds
export const AUTH_DIR = path.join(REPO_ROOT, '.playwright/auth');
export const USER_A_STORAGE_STATE = path.join(AUTH_DIR, 'user-a.json');
export const USER_B_STORAGE_STATE = path.join(AUTH_DIR, 'user-b.json');
export const USER_C_STORAGE_STATE = path.join(AUTH_DIR, 'user-c.json');
export const ADMIN_STORAGE_STATE = path.join(AUTH_DIR, 'admin.json');
export const SESSION_META_PATH = path.join(AUTH_DIR, 'session-meta.json');

export interface E2EAccountConfig {
  email: string;
  password: string;
}

export interface E2EUserMeta {
  id: string;
  email: string;
  fullName: string;
  firstName: string;
  lastName: string;
}

export interface E2ESessionMeta {
  userA: E2EUserMeta;
  userB: E2EUserMeta;
  userC: E2EUserMeta;
  admin: E2EUserMeta | null;
}

export const E2E_CONFIG = {
  baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
  backendApiUrl: (
    process.env.NEXT_PUBLIC_BACKEND_API_URL || 'http://localhost:4000'
  ).replace(/\/+$/, ''),
  userA: {
    email: process.env.E2E_USER_A_EMAIL || 'demo.user039@example.com',
    password: process.env.E2E_USER_A_PASSWORD || 'DemoUser!2026039',
  } satisfies E2EAccountConfig,
  userB: {
    email: process.env.E2E_USER_B_EMAIL || 'demo.user040@example.com',
    password: process.env.E2E_USER_B_PASSWORD || 'DemoUser!2026040',
  } satisfies E2EAccountConfig,
  userC: {
    email: process.env.E2E_USER_C_EMAIL || 'demo.user041@example.com',
    password: process.env.E2E_USER_C_PASSWORD || 'DemoUser!2026041',
  } satisfies E2EAccountConfig,
  admin:
    process.env.E2E_ADMIN_EMAIL && process.env.E2E_ADMIN_EMAIL.trim().length > 0
      ? ({
          email: process.env.E2E_ADMIN_EMAIL.trim(),
          password: (process.env.E2E_ADMIN_PASSWORD || '').trim(),
        } satisfies E2EAccountConfig)
      : null,
};

export function getApiV1BaseUrl(): string {
  const raw = E2E_CONFIG.backendApiUrl;
  return raw.endsWith('/api/v1') ? raw : `${raw}/api/v1`;
}

export function createE2ETag(scope: string): string {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `[E2E-${scope}-${stamp}-${rand}]`;
}

export function readSessionMeta(): E2ESessionMeta {
  if (!fs.existsSync(SESSION_META_PATH)) {
    throw new Error(
      `Missing ${SESSION_META_PATH}. Run the Playwright setup project first.`
    );
  }
  return JSON.parse(
    fs.readFileSync(SESSION_META_PATH, 'utf-8')
  ) as E2ESessionMeta;
}

export function writeSessionMeta(meta: E2ESessionMeta): void {
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.writeFileSync(SESSION_META_PATH, JSON.stringify(meta, null, 2), 'utf-8');
}

/**
 * Valid 1x1 PNG image (67 bytes) for Cloudinary upload smoke tests & required group avatars.
 */
export const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=',
  'base64'
);

export const TINY_PNG_UPLOAD = {
  name: 'e2e-pixel.png',
  mimeType: 'image/png',
  buffer: TINY_PNG_BUFFER,
};
