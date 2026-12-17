/**
 * Minimal ambient type declarations for `firebase-functions/v2/https` so `functions/tsconfig.json`
 * typechecks cleanly in monorepo environments before `npm --prefix functions install` is run.
 */
declare module 'firebase-functions/v2/https' {
  import type { IncomingMessage, ServerResponse } from 'node:http';

  export interface HttpsOptions {
    region?: string | string[];
    memory?: '128MiB' | '256MiB' | '512MiB' | '1GiB' | '2GiB' | '4GiB' | '8GiB';
    timeoutSeconds?: number;
    maxInstances?: number;
    minInstances?: number;
    concurrency?: number;
    cors?: boolean | string | RegExp | Array<string | RegExp>;
    secrets?: string[];
  }

  export type HttpsFunction = (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;

  export function onRequest(
    opts: HttpsOptions,
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>,
  ): HttpsFunction;
}
