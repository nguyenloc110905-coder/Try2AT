import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname } from 'node:path';
import type {
  VerifierLabReport,
  VerifierRunReport,
  VerifierStageResult,
} from '@try2at/lab-contract';

export type { VerifierLabReport, VerifierRunReport, VerifierStageResult };

export interface LegacyHealthEntry {
  ok: boolean;
  at: string;
  ms: number;
  durationMs: number;
  failed?: string;
  failedStep?: string | null;
  error?: string;
  err?: string | null;
  retries: number;
  flaky: boolean;
  budgetExceeded: boolean;
  stages: VerifierStageResult[];
  steps: {
    intended: 'pass' | 'fail' | 'skipped';
    negative: 'pass' | 'fail' | 'skipped';
  };
}

/**
 * Convert a structured `VerifierRunReport` into the `data/health.json` shape consumed by
 * `apps/portal/labs-service.ts` and `/api/admin/labs`.
 */
export function toHealthJson(report: VerifierRunReport): Record<string, LegacyHealthEntry> {
  const out: Record<string, LegacyHealthEntry> = {};
  for (const lab of report.labs) {
    const intendedStage = lab.stages.find((s) => s.stage === 'intended');
    const negativeStage = lab.stages.find((s) => s.stage === 'negative-isolation');
    out[lab.id] = {
      ok: lab.ok,
      at: lab.verifiedAt,
      ms: lab.durationMs,
      durationMs: lab.durationMs,
      ...(lab.failedStage ? { failed: lab.failedStage } : {}),
      failedStep: lab.failedStage ?? null,
      ...(lab.error ? { error: lab.error } : {}),
      err: lab.error ?? null,
      retries: lab.retries,
      flaky: lab.flaky,
      budgetExceeded: Boolean(lab.budgetExceeded),
      stages: lab.stages,
      steps: {
        intended: intendedStage ? (intendedStage.ok ? 'pass' : 'fail') : 'skipped',
        negative: negativeStage ? (negativeStage.ok ? 'pass' : 'fail') : 'skipped',
      },
    };
  }
  return out;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/** Render CI-compatible JUnit XML report (`VER-006`, `VER-033`). */
export function formatJUnitXml(report: VerifierRunReport): string {
  const totalTimeSec = (report.durationMs / 1000).toFixed(3);
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuites name="Try2AT Auto Lab Verifier" tests="${report.totalLabs}" failures="${report.failed}" time="${totalTimeSec}">`,
    `  <testsuite name="labs" tests="${report.totalLabs}" failures="${report.failed}" skipped="0" time="${totalTimeSec}" timestamp="${escapeXml(report.generatedAt)}">`,
  ];

  for (const lab of report.labs) {
    const timeSec = (lab.durationMs / 1000).toFixed(3);
    if (lab.ok) {
      lines.push(
        `    <testcase classname="try2at.labs" name="${escapeXml(lab.id)}" time="${timeSec}" />`,
      );
    } else {
      const stage = lab.failedStage ?? 'unknown';
      const msg = escapeXml(lab.error ?? 'verification failed');
      lines.push(
        `    <testcase classname="try2at.labs" name="${escapeXml(lab.id)}" time="${timeSec}">`,
      );
      lines.push(`      <failure type="${escapeXml(stage)}" message="${msg}">${msg}</failure>`);
      lines.push('    </testcase>');
    }
  }

  lines.push('  </testsuite>');
  lines.push('</testsuites>');
  return lines.join('\n') + '\n';
}

/** Render human-readable Markdown summary report (`VER-006`, `VER-042`). */
export function formatMarkdownReport(report: VerifierRunReport): string {
  const statusIcon = report.failed === 0 ? 'PASS' : 'FAIL';
  const lines: string[] = [
    `# Try2AT Auto Lab Verifier Report (${statusIcon})`,
    '',
    `- **Generated at:** ${report.generatedAt}`,
    `- **Summary:** ${report.passed}/${report.totalLabs} passed, ${report.failed} failed, ${report.flakyCount} flaky`,
    `- **Duration:** ${report.durationMs}ms (budget: ${report.durationBudgetMs}ms, timeout/lab: ${report.timeoutMs}ms)${report.budgetExceeded ? ' **[BUDGET EXCEEDED]**' : ''}`,
    `- **Exit code:** \`${report.exitCode}\``,
    '',
    '| Lab ID | Result | Stages | Duration (ms) | Retries | Flaky | Failure Detail |',
    '| --- | --- | --- | ---: | ---: | --- | --- |',
  ];

  for (const lab of report.labs) {
    const stagesSummary = lab.stages.map((s) => `${s.stage}:${s.ok ? 'ok' : 'FAIL'}`).join(', ');
    const detail = lab.error
      ? `${lab.failedStage ?? 'error'}: ${lab.error.replaceAll('|', '\\|')}`
      : '-';
    lines.push(
      `| \`${lab.id}\` | ${lab.ok ? 'PASS' : 'FAIL'} | ${stagesSummary} | ${lab.durationMs} | ${lab.retries} | ${lab.flaky ? 'yes' : 'no'} | ${detail} |`,
    );
  }

  return lines.join('\n') + '\n';
}

/** Write report file automatically choosing JSON, JUnit XML, or Markdown based on extension. */
export function writeVerifierReport(
  report: VerifierRunReport,
  reportPath: string,
): 'json' | 'junit' | 'markdown' {
  const dir = dirname(reportPath);
  if (dir && dir !== '.') mkdirSync(dir, { recursive: true });
  const ext = extname(reportPath).toLowerCase();
  if (ext === '.xml') {
    writeFileSync(reportPath, formatJUnitXml(report), 'utf8');
    return 'junit';
  }
  if (ext === '.md' || ext === '.markdown') {
    writeFileSync(reportPath, formatMarkdownReport(report), 'utf8');
    return 'markdown';
  }
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  return 'json';
}

export interface FlakinessSummary {
  labId: string;
  runs: number;
  passCount: number;
  failCount: number;
  flakyRetries: number;
  flaky: boolean;
}

/**
 * VER-044: Detect unstable/flaky labs across historical runs (pass/fail oscillation or retry-recovered passes).
 */
export function detectFlakiness(history: readonly VerifierRunReport[]): FlakinessSummary[] {
  const byLab = new Map<
    string,
    { runs: number; passCount: number; failCount: number; flakyRetries: number }
  >();
  for (const run of history) {
    for (const lab of run.labs) {
      const cur = byLab.get(lab.id) ?? { runs: 0, passCount: 0, failCount: 0, flakyRetries: 0 };
      cur.runs += 1;
      if (lab.ok) cur.passCount += 1;
      else cur.failCount += 1;
      if (lab.flaky) cur.flakyRetries += 1;
      byLab.set(lab.id, cur);
    }
  }
  return [...byLab.entries()]
    .map(([labId, stats]) => ({
      labId,
      ...stats,
      flaky: stats.flakyRetries > 0 || (stats.passCount > 0 && stats.failCount > 0),
    }))
    .sort((a, b) => a.labId.localeCompare(b.labId));
}

/** VER-041: Append a run summary into bounded JSON history file for trend/flakiness tracking. */
export function appendVerifierHistory(
  historyPath: string,
  report: VerifierRunReport,
  maxEntries = 50,
): VerifierRunReport[] {
  const dir = dirname(historyPath);
  if (dir && dir !== '.') mkdirSync(dir, { recursive: true });
  let existing: VerifierRunReport[] = [];
  if (existsSync(historyPath)) {
    try {
      const parsed = JSON.parse(readFileSync(historyPath, 'utf8'));
      if (Array.isArray(parsed)) existing = parsed as VerifierRunReport[];
    } catch {
      existing = [];
    }
  }
  const updated = [...existing, report].slice(-Math.max(1, maxEntries));
  writeFileSync(historyPath, JSON.stringify(updated, null, 2) + '\n', 'utf8');
  return updated;
}
