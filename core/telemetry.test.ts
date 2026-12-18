import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  buildOtlpTracePayload,
  clearRecordedSpans,
  exportSpansToOtlp,
  flushTelemetry,
  OtlpTraceExporter,
  parseOtlpHeaders,
  resolveOtlpTracesUrl,
  setGlobalOtlpExporter,
  startSpan,
  type OtlpTracePayload,
} from './telemetry.ts';

describe('OpenTelemetry OTLP/HTTP JSON Trace Exporter (Batch S4)', () => {
  afterEach(() => {
    setGlobalOtlpExporter(null);
    clearRecordedSpans();
    delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
    delete process.env.OTEL_EXPORTER_OTLP_HEADERS;
    delete process.env.OTEL_SERVICE_NAME;
  });

  it('builds a spec-compliant OTLP resourceSpans payload with nanosecond timestamps, scrubbed attributes, and status codes', () => {
    const parentTrace = '4bf92f3577b34da6a3ce929d0e0e4736';
    const parentSpanId = '00f067aa0ba902b7';
    const okSpan = startSpan(
      'GET /api/labs',
      {
        'http.method': 'GET',
        'http.status_code': 200,
        'try2at.cached': true,
        'http.latency_ratio': 0.25,
        authorization: 'Bearer secret-token-must-be-redacted',
      },
      { traceparent: `00-${parentTrace}-${parentSpanId}-01` },
    );
    const completedOk = okSpan.end('ok');

    const errSpan = startSpan('POST /api/labs/ch01-orders-idor/launch');
    const completedErr = errSpan.end('error', new Error('Upstream lab-hub timeout'));

    const payload = buildOtlpTracePayload([completedOk, completedErr], {
      serviceName: 'try2at-portal-prod',
      serviceVersion: '2.4.0',
      environment: 'production',
    });

    assert.equal(payload.resourceSpans.length, 1);
    const rs = payload.resourceSpans[0]!;
    const svcAttr = rs.resource.attributes.find((a) => a.key === 'service.name');
    assert.equal(svcAttr?.value.stringValue, 'try2at-portal-prod');

    assert.equal(rs.scopeSpans.length, 1);
    assert.equal(rs.scopeSpans[0]!.scope.name, 'try2at.telemetry');

    const spans = rs.scopeSpans[0]!.spans;
    assert.equal(spans.length, 2);

    const s0 = spans[0]!;
    assert.equal(s0.traceId, parentTrace);
    assert.equal(s0.parentSpanId, parentSpanId);
    assert.equal(s0.name, 'GET /api/labs');
    assert.equal(s0.kind, 2);
    assert.equal(s0.status.code, 1);
    assert.match(s0.startTimeUnixNano, /^\d{19}$/);
    assert.ok(BigInt(s0.endTimeUnixNano) >= BigInt(s0.startTimeUnixNano));
    assert.equal(s0.attributes.find((a) => a.key === 'http.status_code')?.value.intValue, '200');
    assert.equal(s0.attributes.find((a) => a.key === 'try2at.cached')?.value.boolValue, true);
    assert.equal(
      s0.attributes.find((a) => a.key === 'http.latency_ratio')?.value.doubleValue,
      0.25,
    );
    const authAttr = s0.attributes.find((a) => a.key === 'authorization');
    assert.equal(authAttr?.value.stringValue, '[REDACTED]');

    const s1 = spans[1]!;
    assert.equal(s1.status.code, 2);
    assert.match(s1.status.message ?? '', /Upstream lab-hub timeout/);
  });

  it('forwards OTEL_EXPORTER_OTLP_HEADERS + custom headers to resolved /v1/traces endpoint', async () => {
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT = 'https://otel.try2at.internal:4318';
    process.env.OTEL_EXPORTER_OTLP_HEADERS = 'x-api-key=abc%20123,x-tenant=prod';
    process.env.OTEL_SERVICE_NAME = 'try2at-edge-portal';

    assert.equal(
      resolveOtlpTracesUrl('https://otel.try2at.internal:4318'),
      'https://otel.try2at.internal:4318/v1/traces',
    );
    assert.equal(
      resolveOtlpTracesUrl('https://otel.try2at.internal:4318/v1/traces'),
      'https://otel.try2at.internal:4318/v1/traces',
    );
    assert.deepEqual(parseOtlpHeaders('x-api-key=abc%20123, x-tenant=prod'), {
      'x-api-key': 'abc 123',
      'x-tenant': 'prod',
    });

    const captured: { url: string; headers: Record<string, string>; body: OtlpTracePayload }[] = [];
    const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      captured.push({
        url: String(input),
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: JSON.parse(String(init?.body ?? '{}')) as OtlpTracePayload,
      });
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    const span = startSpan('GET /api/healthz', { 'http.method': 'GET' }).end('ok');
    const result = await exportSpansToOtlp([span], {
      headers: { 'x-extra': 'batch-s4' },
      fetchImpl: mockFetch,
    });

    assert.equal(result.ok, true);
    assert.equal(result.exported, 1);
    assert.equal(result.status, 200);
    assert.equal(captured.length, 1);
    assert.equal(captured[0]!.url, 'https://otel.try2at.internal:4318/v1/traces');
    assert.equal(captured[0]!.headers['x-api-key'], 'abc 123');
    assert.equal(captured[0]!.headers['x-tenant'], 'prod');
    assert.equal(captured[0]!.headers['x-extra'], 'batch-s4');
    assert.equal(captured[0]!.headers['content-type'], 'application/json');
    assert.equal(captured[0]!.body.resourceSpans[0]!.scopeSpans[0]!.spans.length, 1);
  });

  it('handles collector HTTP errors and network failures non-blockingly without throwing', async () => {
    const span = startSpan('POST /api/labs/ch01-orders-idor/submit').end('ok');

    const failHttpFetch = (async () =>
      new Response('unavailable', { status: 503 })) as typeof fetch;
    const httpRes = await exportSpansToOtlp([span], {
      endpoint: 'https://otel.example.test',
      fetchImpl: failHttpFetch,
    });
    assert.equal(httpRes.ok, false);
    assert.equal(httpRes.status, 503);
    assert.equal(httpRes.exported, 0);

    const networkErrFetch = (async () => {
      throw new Error('ECONNREFUSED 127.0.0.1:4318');
    }) as typeof fetch;
    const netRes = await exportSpansToOtlp([span], {
      endpoint: 'https://otel.example.test',
      fetchImpl: networkErrFetch,
    });
    assert.equal(netRes.ok, false);
    assert.equal(netRes.exported, 0);
    assert.match(netRes.error ?? '', /ECONNREFUSED/);
  });

  it('OtlpTraceExporter enforces bounded queue size and flushes cleanly via flushTelemetry()', async () => {
    const batches: OtlpTracePayload[] = [];
    const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      batches.push(JSON.parse(String(init?.body ?? '{}')) as OtlpTracePayload);
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    const exporter = new OtlpTraceExporter({
      endpoint: 'https://collector.try2at.test',
      maxQueueSize: 3,
      maxBatchSize: 10,
      autoFlush: false,
      fetchImpl: mockFetch,
    });
    setGlobalOtlpExporter(exporter);

    for (let i = 1; i <= 5; i++) {
      startSpan(`span-${i}`).end('ok');
    }

    assert.equal(exporter.pendingCount(), 3);
    assert.equal(exporter.getDroppedCount(), 2);

    const flushRes = await flushTelemetry();
    assert.equal(flushRes.ok, true);
    assert.equal(flushRes.exported, 3);
    assert.equal(exporter.pendingCount(), 0);
    assert.equal(batches.length, 1);
    const names = batches[0]!.resourceSpans[0]!.scopeSpans[0]!.spans.map((s) => s.name);
    assert.deepEqual(names, ['span-3', 'span-4', 'span-5']);

    await exporter.shutdown();
  });
});
