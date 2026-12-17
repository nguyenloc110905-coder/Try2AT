/**
 * FLG-041 / FLG-042: Staff-Only Flag Computation & Verification CLI
 *
 * SECURITY WARNING — READ BEFORE USE:
 * This tool accesses `MASTER_SECRET` to derive per-learner flags for support and incident triage.
 * Misuse risks:
 *   1. Sharing a computed flag with a learner compromises assessment integrity.
 *   2. Running this tool in shared terminals, CI logs, or screen shares can leak flags or secrets.
 *   3. Every invocation is recorded to an append-only audit log (`data/flag-cli-audit.jsonl` or
 *      `FLAG_AUDIT_LOG`) capturing operator, target user, lab ID, reason, and timestamp.
 *      The audit log NEVER stores `MASTER_SECRET` or the computed flag value.
 *
 * Authorized operators ONLY (staff/instructors with Portal secret access).
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { flagFor, labSecret, verifyFlag } from '../core/crypto.ts';

export interface FlagCliAuditRecord {
  ts: string;
  operator: string;
  action: 'compute' | 'verify';
  labId: string;
  targetUid: string;
  reason: string;
  keyVersion: string;
  result?: 'valid' | 'invalid';
  host: string;
}

export interface FlagCliOptions {
  action: 'compute' | 'verify';
  labId: string;
  uid: string;
  operator: string;
  reason: string;
  flag?: string;
  keyVersion?: string;
  masterSecret: string;
  auditLogPath?: string;
}

export function runFlagCli(opts: FlagCliOptions): {
  output: string;
  auditRecord: FlagCliAuditRecord;
  valid?: boolean;
} {
  if (!opts.masterSecret || opts.masterSecret.length < 32) {
    throw new Error('MASTER_SECRET must be set (>= 32 chars). Staff-only environment required.');
  }
  if (!opts.operator.trim()) {
    throw new Error('Missing --operator <staffId> (required for FLG-042 audit accountability).');
  }
  if (!opts.reason.trim() || opts.reason.trim().length < 5) {
    throw new Error('Missing or too short --reason "<ticket/context>" (min 5 chars).');
  }
  if (!opts.labId.trim() || !opts.uid.trim()) {
    throw new Error('Both --lab <labId> and --uid <userId> are required.');
  }

  const keyVersion = opts.keyVersion?.trim() || 'v1';
  const auditLogPath =
    opts.auditLogPath ?? process.env.FLAG_AUDIT_LOG ?? 'data/flag-cli-audit.jsonl';
  const auditRecord: FlagCliAuditRecord = {
    ts: new Date().toISOString(),
    operator: opts.operator.trim(),
    action: opts.action,
    labId: opts.labId.trim(),
    targetUid: opts.uid.trim(),
    reason: opts.reason.trim(),
    keyVersion,
    host: hostname(),
  };

  let output = '';
  let valid: boolean | undefined;

  if (opts.action === 'compute') {
    const secret = labSecret(opts.masterSecret, opts.labId.trim(), keyVersion);
    output = flagFor(secret, opts.uid.trim());
  } else {
    if (!opts.flag) throw new Error('verify requires --flag <value>.');
    valid = verifyFlag(opts.masterSecret, opts.labId.trim(), opts.uid.trim(), opts.flag, {
      keyVersion,
    });
    auditRecord.result = valid ? 'valid' : 'invalid';
    output = valid ? 'VALID' : 'INVALID';
  }

  // FLG-042: Append audit record WITHOUT ever writing the flag value or MASTER_SECRET.
  mkdirSync(dirname(auditLogPath), { recursive: true });
  appendFileSync(auditLogPath, `${JSON.stringify(auditRecord)}\n`, 'utf8');

  return { output, auditRecord, valid };
}

function parseArgv(argv: string[]) {
  const [action, ...rest] = argv;
  const map = new Map<string, string>();
  for (let i = 0; i < rest.length; i++) {
    const k = rest[i];
    if (k.startsWith('--') && i + 1 < rest.length) {
      map.set(k.slice(2), rest[++i]);
    }
  }
  return { action, map };
}

const isMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const { action, map } = parseArgv(process.argv.slice(2));
  if (action !== 'compute' && action !== 'verify') {
    console.error(
      'Usage (STAFF ONLY):\n' +
        '  npx tsx cli/flag.ts compute --lab <labId> --uid <uid> --operator <staffId> --reason "<why>" [--version v1]\n' +
        '  npx tsx cli/flag.ts verify  --lab <labId> --uid <uid> --flag <value> --operator <staffId> --reason "<why>" [--version v1]',
    );
    process.exit(2);
  }
  console.error(
    '[SECURITY WARNING] Staff-only flag utility invoked. This access is audit-logged; never share derived flags publicly.',
  );
  try {
    const res = runFlagCli({
      action,
      labId: map.get('lab') ?? '',
      uid: map.get('uid') ?? '',
      operator: map.get('operator') ?? '',
      reason: map.get('reason') ?? '',
      flag: map.get('flag'),
      keyVersion: map.get('version'),
      masterSecret: process.env.MASTER_SECRET ?? '',
    });
    console.log(res.output);
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
