import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { TINY_PNG_BUFFER } from './env.ts';

export function resolveMaestroBinary(): string | null {
  const candidates = [
    process.env.MAESTRO_BIN,
    path.join(os.homedir(), '.maestro/bin/maestro'),
    'maestro',
  ].filter((v): v is string => Boolean(v));

  for (const bin of candidates) {
    try {
      execFileSync(bin, ['--version'], { stdio: 'pipe' });
      return bin;
    } catch {
      // try next candidate
    }
  }
  return null;
}

export function getBootedIosSimulatorUdid(): string | null {
  try {
    const raw = execFileSync('xcrun', ['simctl', 'list', 'devices', 'booted', '-j'], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const parsed = JSON.parse(raw) as {
      devices?: Record<string, Array<{ udid: string; state: string; name: string }>>;
    };
    for (const runtimeDevices of Object.values(parsed.devices || {})) {
      const booted = runtimeDevices.find((d) => d.state === 'Booted');
      if (booted) return booted.udid;
    }
    return null;
  } catch {
    return null;
  }
}

export function seedSimulatorTestPhoto(deviceUdid?: string): string {
  const target = deviceUdid || 'booted';
  const tmpFile = path.join(os.tmpdir(), 'sentimeta-e2e-pixel.png');
  fs.writeFileSync(tmpFile, TINY_PNG_BUFFER);
  execFileSync('xcrun', ['simctl', 'addmedia', target, tmpFile], {
    stdio: 'pipe',
  });
  return tmpFile;
}

export function openSimulatorDeepLink(url: string, deviceUdid?: string): void {
  const target = deviceUdid || 'booted';
  execFileSync('xcrun', ['simctl', 'openurl', target, url], {
    stdio: 'pipe',
  });
}

/**
 * Suppress Expo Dev Menu onboarding sheet and floating Tools FAB on Simulator
 * so they never intercept taps on top-right header buttons during E2E runs.
 */
export function disableExpoDevMenuOverlays(
  appId: string,
  deviceUdid?: string,
): void {
  const target = deviceUdid || 'booted';
  const dataContainer = execFileSync(
    'xcrun',
    ['simctl', 'get_app_container', target, appId, 'data'],
    { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] },
  ).trim();
  const prefsDir = path.join(dataContainer, 'Library', 'Preferences');
  fs.mkdirSync(prefsDir, { recursive: true });
  const plistPath = path.join(prefsDir, `${appId}.plist`);
  execFileSync(
    'defaults',
    ['write', plistPath, 'EXDevMenuIsOnboardingFinished', '-bool', 'true'],
    { stdio: 'pipe' },
  );
  execFileSync(
    'defaults',
    ['write', plistPath, 'EXDevMenuShowFloatingActionButton', '-bool', 'false'],
    { stdio: 'pipe' },
  );
}

export function resolveAdbBinary(): string | null {
  const candidates = [
    process.env.ANDROID_HOME
      ? path.join(process.env.ANDROID_HOME, 'platform-tools/adb')
      : null,
    path.join(os.homedir(), 'Library/Android/sdk/platform-tools/adb'),
    'adb',
  ].filter((v): v is string => Boolean(v));

  for (const bin of candidates) {
    try {
      execFileSync(bin, ['version'], { stdio: 'pipe' });
      return bin;
    } catch {
      // try next candidate
    }
  }
  return null;
}

export function getBootedAndroidDeviceId(): string | null {
  const adb = resolveAdbBinary();
  if (!adb) return null;
  try {
    const out = execFileSync(adb, ['devices'], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const lines = out
      .split(/\r?\n/)
      .slice(1)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      const [serial, state] = line.split(/\s+/);
      if (serial && state === 'device') {
        return serial;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function setupAndroidMetroReverse(deviceId: string): void {
  const adb = resolveAdbBinary();
  if (!adb) return;
  execFileSync(adb, ['-s', deviceId, 'reverse', 'tcp:8081', 'tcp:8081'], {
    stdio: 'pipe',
  });
}

export function seedAndroidTestPhoto(deviceId: string): string {
  const adb = resolveAdbBinary();
  if (!adb) throw new Error('adb binary not found');
  const tmpFile = path.join(os.tmpdir(), 'sentimeta-e2e-pixel.png');
  fs.writeFileSync(tmpFile, TINY_PNG_BUFFER);
  const remotePath = '/sdcard/Pictures/sentimeta-e2e-pixel.png';
  execFileSync(adb, ['-s', deviceId, 'push', tmpFile, remotePath], {
    stdio: 'pipe',
  });
  try {
    execFileSync(
      adb,
      [
        '-s',
        deviceId,
        'shell',
        'am',
        'broadcast',
        '-a',
        'android.intent.action.MEDIA_SCANNER_SCAN_FILE',
        '-d',
        `file://${remotePath}`,
      ],
      { stdio: 'pipe' },
    );
  } catch {
    // non-fatal on newer Android API levels
  }
  return remotePath;
}
