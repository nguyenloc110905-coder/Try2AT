import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export interface FirebaseCliProbe {
  hasLocalFirebaseCli: boolean;
  hasPathFirebaseCli: boolean;
}

export interface DevRuntimeResolution {
  store: string;
  withEmulator: boolean;
  useLocalFirebaseCli: boolean;
  fellBackToMemory: boolean;
  warning?: string;
}

/** Detect whether `firebase` / `firebase.cmd` is available on PATH. */
export function isFirebaseOnPath(platform: NodeJS.Platform = process.platform): boolean {
  const candidates = platform === 'win32' ? ['firebase.cmd', 'firebase'] : ['firebase'];
  const locator = platform === 'win32' ? 'where' : 'which';
  for (const bin of candidates) {
    try {
      execFileSync(locator, [bin], { stdio: 'ignore' });
      return true;
    } catch {
      // Try next candidate
    }
  }
  return false;
}

/**
 * Resolve effective `STORE` and Firebase emulator mode for `npm run dev`.
 * When `STORE=firestore` (or `--emulator` / `WITH_EMULATOR=1`) is requested but neither local
 * `node_modules/firebase-tools` nor global `firebase` / `firebase.cmd` is installed on PATH,
 * automatically fall back to `STORE=memory` with a clear warning instead of crashing.
 */
export function resolveDevStoreAndEmulator(params: {
  argv: readonly string[];
  env: Record<string, string | undefined>;
  firebaseCliPath: string;
  probe?: FirebaseCliProbe;
}): DevRuntimeResolution {
  const rawStore = (params.env.STORE ?? 'memory').trim().toLowerCase() || 'memory';
  const requestedEmulator =
    params.argv.includes('--emulator') ||
    params.env.WITH_EMULATOR === '1' ||
    rawStore === 'firestore';

  if (!requestedEmulator) {
    return {
      store: rawStore,
      withEmulator: false,
      useLocalFirebaseCli: false,
      fellBackToMemory: false,
    };
  }

  const hasLocal = params.probe
    ? params.probe.hasLocalFirebaseCli
    : existsSync(params.firebaseCliPath);
  const hasPath = params.probe ? params.probe.hasPathFirebaseCli : isFirebaseOnPath();

  if (hasLocal || hasPath) {
    return {
      store: rawStore,
      withEmulator: true,
      useLocalFirebaseCli: hasLocal,
      fellBackToMemory: false,
    };
  }

  return {
    store: 'memory',
    withEmulator: false,
    useLocalFirebaseCli: false,
    fellBackToMemory: true,
    warning:
      '[dev] Warning: STORE=firestore / Firebase emulator was requested, but neither local firebase-tools nor "firebase" / "firebase.cmd" was found on PATH. Falling back to STORE=memory so local dev starts cleanly. Install firebase-tools (npm i -g firebase-tools) to use the Firestore emulator.',
  };
}
