import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const NATIVE_ROOT = path.resolve(__dirname, '../..');
export const REPO_ROOT = path.resolve(NATIVE_ROOT, '../..');
export const WEB_ROOT = path.join(REPO_ROOT, 'apps/web');
export const E2E_ROOT = path.join(NATIVE_ROOT, 'e2e');
export const FLOWS_DIR = path.join(E2E_ROOT, 'flows');

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

// Mirror Web E2E env precedence so a single .env.e2e.local works for both Web & Native
loadEnvFile(path.join(NATIVE_ROOT, '.env.e2e.local'));
loadEnvFile(path.join(WEB_ROOT, '.env.e2e.local'));
loadEnvFile(path.join(REPO_ROOT, '.env.e2e.local'));
loadEnvFile(path.join(NATIVE_ROOT, '.env'));

export interface NativeE2EAccount {
  email: string;
  password: string;
}

export const NATIVE_E2E_CONFIG = {
  appId: process.env.NATIVE_E2E_APP_ID || 'com.sentimeta.app',
  scheme: process.env.NATIVE_E2E_SCHEME || 'sentimeta',
  backendApiUrl: (
    process.env.EXPO_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_BACKEND_API_URL ||
    'http://localhost:4000/api/v1'
  ).replace(/\/+$/, ''),
  userA: {
    email: process.env.E2E_USER_A_EMAIL || 'demo.user039@example.com',
    password: process.env.E2E_USER_A_PASSWORD || 'DemoUser!2026039',
  } satisfies NativeE2EAccount,
  userB: {
    email: process.env.E2E_USER_B_EMAIL || 'demo.user040@example.com',
    password: process.env.E2E_USER_B_PASSWORD || 'DemoUser!2026040',
  } satisfies NativeE2EAccount,
  userC: {
    email: process.env.E2E_USER_C_EMAIL || 'demo.user041@example.com',
    password: process.env.E2E_USER_C_PASSWORD || 'DemoUser!2026041',
  } satisfies NativeE2EAccount,
};

export function getApiV1BaseUrl(): string {
  const raw = NATIVE_E2E_CONFIG.backendApiUrl;
  return raw.endsWith('/api/v1') ? raw : `${raw}/api/v1`;
}

export function createE2ETag(scope: string): string {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `E2E-NATIVE-${scope}-${stamp}-${rand}`;
}

/**
 * Valid 1x1 PNG image (67 bytes) injected into Simulator Photos via `xcrun simctl addmedia`.
 */
export const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=',
  'base64',
);
