import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {
  FLOWS_DIR,
  NATIVE_E2E_CONFIG,
  createE2ETag,
} from './env.ts';
import {
  disableExpoDevMenuOverlays,
  getBootedAndroidDeviceId,
  getBootedIosSimulatorUdid,
  resolveMaestroBinary,
  seedAndroidTestPhoto,
  seedSimulatorTestPhoto,
  setupAndroidMetroReverse,
} from './simctl.ts';
import {
  cleanupNativeE2EEntities,
  prepareIncomingFriendRequestFromB,
  prepareTestGroup,
  sendRealtimeChatFromUserB,
} from './hybrid-peer.ts';

interface RunnerOptions {
  smokeOnly: boolean;
  flowFilter: string | null;
  device: string | null;
  platform: 'ios' | 'android' | null;
  dryRun: boolean;
  skipMedia: boolean;
}

function parseArgs(argv: string[]): RunnerOptions {
  const opts: RunnerOptions = {
    smokeOnly: false,
    flowFilter: null,
    device: null,
    platform: null,
    dryRun: false,
    skipMedia: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--smoke') {
      opts.smokeOnly = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--skip-media') {
      opts.skipMedia = true;
    } else if (arg === '--flow' && argv[i + 1]) {
      opts.flowFilter = argv[++i];
    } else if (arg === '--device' && argv[i + 1]) {
      opts.device = argv[++i];
    } else if (arg === '--platform' && argv[i + 1]) {
      const val = argv[++i].toLowerCase();
      if (val === 'ios' || val === 'android') {
        opts.platform = val;
      }
    }
  }
  return opts;
}

function discoverFlows(opts: RunnerOptions): string[] {
  if (!fs.existsSync(FLOWS_DIR)) {
    return [];
  }

  const entries = fs
    .readdirSync(FLOWS_DIR)
    .filter((file) => file.endsWith('.yaml') || file.endsWith('.yml'))
    .filter((file) => !file.startsWith('_'))
    .sort();

  return entries
    .filter((file) => {
      if (opts.flowFilter && !file.includes(opts.flowFilter)) {
        return false;
      }
      if (!opts.smokeOnly) return true;
      const content = fs.readFileSync(path.join(FLOWS_DIR, file), 'utf-8');
      return /tags:\s*[\r\n]+\s*-\s*smoke\b/.test(content) || file.includes('smoke');
    })
    .map((file) => path.join(FLOWS_DIR, file));
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));
  const flows = discoverFlows(opts);

  if (flows.length === 0) {
    console.error('[native-e2e] No matching Maestro flows found in', FLOWS_DIR);
    process.exit(1);
  }

  const runTag = createE2ETag(opts.smokeOnly ? 'smoke' : 'full');
  console.log(`[native-e2e] Run tag: ${runTag}`);
  console.log(
    `[native-e2e] Selected ${flows.length} flow(s):\n${flows
      .map((f) => `  - ${path.relative(FLOWS_DIR, f)}`)
      .join('\n')}`,
  );

  if (opts.dryRun) {
    console.log('[native-e2e] Dry run complete.');
    return;
  }

  const maestroBin = resolveMaestroBinary();
  if (!maestroBin) {
    console.error(
      '[native-e2e] Maestro CLI not found. Install it with:\n  curl -Ls "https://get.maestro.mobile.dev" | bash',
    );
    process.exit(1);
  }

  const isAndroidExplicit =
    opts.platform === 'android' ||
    Boolean(opts.device && opts.device.startsWith('emulator-'));
  const isIosExplicit = opts.platform === 'ios';

  let platform: 'ios' | 'android' = isAndroidExplicit ? 'android' : 'ios';
  let deviceUdid = opts.device;

  if (!deviceUdid) {
    if (isAndroidExplicit) {
      deviceUdid = getBootedAndroidDeviceId();
    } else if (isIosExplicit) {
      deviceUdid = getBootedIosSimulatorUdid();
    } else {
      deviceUdid = getBootedIosSimulatorUdid();
      if (!deviceUdid) {
        const androidId = getBootedAndroidDeviceId();
        if (androidId) {
          platform = 'android';
          deviceUdid = androidId;
        }
      }
    }
  }

  if (!deviceUdid) {
    console.error(
      `[native-e2e] No booted ${platform === 'android' ? 'Android Emulator/device' : 'iOS Simulator'} detected. Boot one or pass \`--device <ID>\`.`,
    );
    process.exit(1);
  }

  if (platform === 'android') {
    try {
      setupAndroidMetroReverse(deviceUdid);
    } catch (err) {
      console.warn('[native-e2e] adb reverse warning:', err);
    }
  } else {
    try {
      disableExpoDevMenuOverlays(NATIVE_E2E_CONFIG.appId, deviceUdid);
    } catch {
      // non-fatal if app has not been launched yet
    }
  }

  if (!opts.skipMedia) {
    try {
      if (platform === 'android') {
        seedAndroidTestPhoto(deviceUdid);
        console.log('[native-e2e] Seeded test photo into Android Emulator Pictures.');
      } else {
        seedSimulatorTestPhoto(deviceUdid);
        console.log('[native-e2e] Seeded test photo into Simulator Photos.');
      }
    } catch (err) {
      console.warn('[native-e2e] Could not seed test photo (continuing):', err);
    }
  }

  const hasHybridSocialFlow = flows.some((f) =>
    path.basename(f).includes('03-social-profile-search.full'),
  );
  if (hasHybridSocialFlow) {
    try {
      await prepareIncomingFriendRequestFromB();
    } catch (err) {
      console.warn(
        '[native-e2e] Hybrid User B friend request setup skipped:',
        err instanceof Error ? err.message : err,
      );
    }
  }

  let groupId = '';
  let groupName = '';
  const hasHybridGroupFlow = flows.some((f) =>
    path.basename(f).includes('04-groups-group-admin.full'),
  );
  if (hasHybridGroupFlow) {
    try {
      const created = await prepareTestGroup(runTag);
      groupId = created.groupId;
      groupName = created.groupName;
    } catch (err) {
      console.warn(
        '[native-e2e] Hybrid test group setup skipped:',
        err instanceof Error ? err.message : err,
      );
    }
  }

  const userBMessage = `${runTag}-from-B`;
  const hasHybridChatFlow = flows.some((f) =>
    path.basename(f).includes('05-conversations-realtime.full'),
  );
  if (hasHybridChatFlow) {
    try {
      await sendRealtimeChatFromUserB(userBMessage);
    } catch (err) {
      console.warn(
        '[native-e2e] Hybrid User B chat pre-send skipped:',
        err instanceof Error ? err.message : err,
      );
    }
  }

  const envArgs = [
    '-e',
    `APP_ID=${NATIVE_E2E_CONFIG.appId}`,
    '-e',
    `APP_SCHEME=${NATIVE_E2E_CONFIG.scheme}`,
    '-e',
    `E2E_USER_A_EMAIL=${NATIVE_E2E_CONFIG.userA.email}`,
    '-e',
    `E2E_USER_A_PASSWORD=${NATIVE_E2E_CONFIG.userA.password}`,
    '-e',
    `E2E_USER_B_EMAIL=${NATIVE_E2E_CONFIG.userB.email}`,
    '-e',
    `E2E_USER_B_PASSWORD=${NATIVE_E2E_CONFIG.userB.password}`,
    '-e',
    `E2E_USER_B_NAME=${process.env.E2E_USER_B_NAME || 'Linh Phan'}`,
    '-e',
    `E2E_USER_B_MESSAGE=${userBMessage}`,
    '-e',
    `E2E_GROUP_ID=${groupId}`,
    '-e',
    `E2E_GROUP_NAME=${groupName}`,
    '-e',
    `E2E_RUN_TAG=${runTag}`,
  ];

  if (platform === 'ios') {
    try {
      execFileSync('pkill', ['-f', 'maestro-driver-ios'], { stdio: 'ignore' });
    } catch {
      // no stale driver process running
    }
  }

  console.log(
    `\n[native-e2e] Running ${flows.length} flow(s) in one Maestro session on ${platform} (${deviceUdid})...`,
  );
  let exitCode = 0;
  try {
    execFileSync(
      maestroBin,
      ['--device', deviceUdid, 'test', ...envArgs, ...flows],
      {
        stdio: 'inherit',
        env: {
          ...process.env,
          MAESTRO_CLI_NO_ANALYTICS: '1',
          MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: 'true',
          MAESTRO_DRIVER_STARTUP_TIMEOUT:
            process.env.MAESTRO_DRIVER_STARTUP_TIMEOUT || '120000',
        },
      },
    );
    console.log(`\n[native-e2e] All ${flows.length} flow(s) passed.`);
  } catch {
    console.error(`\n[native-e2e] One or more flow(s) failed.`);
    exitCode = 1;
  } finally {
    try {
      await cleanupNativeE2EEntities('E2E-NATIVE-');
    } catch (err) {
      console.warn(
        '[native-e2e] Post-run cleanup warning:',
        err instanceof Error ? err.message : err,
      );
    }
  }

  if (exitCode !== 0) {
    process.exit(exitCode);
  }
}

void main();
