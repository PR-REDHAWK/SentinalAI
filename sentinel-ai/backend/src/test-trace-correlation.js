const {
  TraceCorrelationBuffer,
  extractTraceContext,
  normalizeTraceId,
  normalizeSpanId,
  normalizeTraceSpans,
  correlateTracePayload
} = require('./services/traceCorrelator');

const runTraceCorrelationTests = () => {
  console.log('🧪 Starting Trace Correlation & Context Extraction Tests...\n');
  let passed = 0;
  let failed = 0;

  const assert = (condition, message) => {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  };

  // Test 1: W3C traceparent extraction
  console.log('--- Test 1: W3C traceparent Header Extraction ---');
  const tpCtx = extractTraceContext({
    traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
    message: 'Request timed out'
  });
  assert(tpCtx.traceId === '4bf92f3577b34da6a3ce929d0e0e4736', 'Extracted 32-char traceId from traceparent');
  assert(tpCtx.spanId === '00f067aa0ba902b7', 'Extracted 16-char spanId from traceparent');

  // Test 2: Datadog 64-bit decimal ID normalization
  console.log('\n--- Test 2: Datadog 64-bit Decimal ID Normalization ---');
  const ddCtx = extractTraceContext({
    'dd.trace_id': '1234567890123456789',
    'dd.span_id': '987654321098765432',
    message: 'Datadog APM log'
  });
  assert(ddCtx.traceId === BigInt('1234567890123456789').toString(16).padStart(16, '0'), `Normalized Datadog trace_id (${ddCtx.traceId})`);
  assert(ddCtx.spanId === BigInt('987654321098765432').toString(16).padStart(16, '0'), `Normalized Datadog span_id (${ddCtx.spanId})`);

  // Test 3: Regex fallback on unstructured text logs
  console.log('\n--- Test 3: Unstructured Text Regex Fallback ---');
  const textCtx = extractTraceContext({
    message: 'ERROR upstream failed trace_id=abcdef0123456789abcdef0123456789 span_id=1122334455667788'
  });
  assert(textCtx.traceId === 'abcdef0123456789abcdef0123456789', 'Extracted traceId via compiled regex fallback');
  assert(textCtx.spanId === '1122334455667788', 'Extracted spanId via compiled regex fallback');

  // Test 4: Out-of-order log-then-span joining
  console.log('\n--- Test 4: Out-of-Order Log-Then-Span Join ---');
  const buf = new TraceCorrelationBuffer(15000);
  const now = Date.now();
  const traceId = '4bf92f3577b34da6a3ce929d0e0e4736';
  const spanId = 'a1b2c3d4e5f60002';

  const { correlatedCount, uncorrelatedLogs } = buf.ingestLogs([
    { timestamp: new Date(now).toISOString(), level: 'ERROR', trace_id: traceId, span_id: spanId, message: 'DB pool exhausted' },
    { timestamp: new Date(now).toISOString(), level: 'INFO', message: 'Standalone cron heartbeat without trace context' }
  ], now);

  assert(correlatedCount === 1, '1 log buffered with trace context');
  assert(uncorrelatedLogs.length === 1 && uncorrelatedLogs[0].traceId === null, 'Log without traceId preserved in uncorrelatedLogs');

  const result = correlateTracePayload({
    spans: [{
      traceId,
      spanId,
      parentSpanId: '00f067aa0ba902b7',
      process: 'postgres-primary',
      operation: 'SELECT FOR UPDATE',
      durationMs: 4100,
      baselineP95Ms: 25,
      status: 'ERROR'
    }]
  }, buf, now + 500);

  assert(result.traceBuffer.length === 1, 'Span normalized into traceBuffer');
  assert(result.traceBuffer[0].correlatedLogs.length === 1, 'Previously buffered log joined onto span.correlatedLogs');
  assert(result.traceBuffer[0].correlatedLogs[0].message === 'DB pool exhausted', 'Joined log message matches');

  // Test 5: Out-of-order span-then-log joining
  console.log('\n--- Test 5: Out-of-Order Span-Then-Log Join ---');
  const buf2 = new TraceCorrelationBuffer(15000);
  const spanRes = correlateTracePayload({
    resourceSpans: [{
      resource: { attributes: [{ key: 'service.name', value: { stringValue: 'checkout-service' } }] },
      scopeSpans: [{
        spans: [{
          traceId: '11112222333344445555666677778888',
          spanId: 'aaaa1111bbbb2222',
          parentSpanId: '',
          name: 'POST /checkout',
          startTimeUnixNano: String((now - 2000) * 1e6),
          endTimeUnixNano: String(now * 1e6),
          status: { code: 2 },
          attributes: [{ key: 'http.status_code', value: { intValue: 504 } }]
        }]
      }]
    }]
  }, buf2, now);

  assert(spanRes.traceBuffer[0].process === 'checkout-service', 'OTLP span normalized process name');
  assert(spanRes.traceBuffer[0].status === 'ERROR' && spanRes.traceBuffer[0].httpStatusCode === 504, 'OTLP span status and httpStatusCode parsed');

  buf2.ingestLogs([{
    traceparent: '00-11112222333344445555666677778888-aaaa1111bbbb2222-01',
    level: 'ERROR',
    message: 'Late arriving 504 timeout log'
  }], now + 1000);

  assert(spanRes.traceBuffer[0].correlatedLogs.length === 1, 'Late-arriving log attached to previously buffered span');

  console.log(`\n==============================================`);
  console.log(`Trace Correlation Test Results: ${passed} Passed, ${failed} Failed`);
  console.log(`==============================================\n`);

  if (failed > 0) process.exit(1);
};

runTraceCorrelationTests();
