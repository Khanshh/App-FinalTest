const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const appId = 'com.example.badminton.mobile';

const port = Number(process.argv[2] ?? '8082');
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Usage: npm run android:open -- [Metro port]');
  process.exit(1);
}

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
const adb = sdk ? join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb') : 'adb';
function runAdb(...args) {
  const result = spawnSync(adb, args, { stdio: 'inherit' });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function appIsRunning() {
  const result = spawnSync(adb, ['shell', 'pidof', appId], { encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.stderr || (result.status !== 0 && result.status !== 1)) {
    throw new Error(result.stderr?.trim() || 'Unable to check the Android app process.');
  }
  return Boolean(result.stdout.trim());
}

async function main() {
  const metro = `http://127.0.0.1:${port}`;
  try {
    const status = await fetch(`${metro}/status`, { signal: AbortSignal.timeout(3000) });
    if (!status.ok || (await status.text()).trim() !== 'packager-status:running') {
      throw new Error('Metro is not ready');
    }
  } catch {
    console.error(`Start Metro first with: npx expo start --dev-client --localhost --port ${port}`);
    process.exitCode = 1;
    return;
  }

  runAdb('reverse', `tcp:${port}`, `tcp:${port}`);
  const devClient = `exp+badminton-mobile://?__expo_url=${encodeURIComponent(metro)}`;
  // Android can cancel a new start if the previous app process is still exiting.
  runAdb('shell', 'am', 'force-stop', appId);
  const stopDeadline = Date.now() + 30_000;
  while (appIsRunning()) {
    if (Date.now() >= stopDeadline) throw new Error('The Android app did not stop within 30 seconds.');
    await delay(300);
  }
  runAdb('shell', 'am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', devClient, appId);
  if (!appIsRunning()) throw new Error('The Android app did not stay running after launch. Check adb logcat.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
