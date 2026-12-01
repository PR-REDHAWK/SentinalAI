/**
 * Distributed Trace Ingestion & Out-of-Order Log-to-Trace Correlation
 * Phase 1 Extension:
 * - Normalizes OTLP JSON, Datadog APM, Jaeger, AWS X-Ray, and flat span payloads
 * - Extracts canonical traceId / spanId from structured fields, W3C traceparent, and regex fallback
 * - Maintains an O(N) sliding-window hash-map buffer (15s TTL) for out-of-order log/span joining
 */

const DEFAULT_BUFFER_TTL_MS = 15000;

// Compiled regexes for unstructured log trace extraction
const TRACE_ID_TEXT_REGEX = /trace[_-]?id[=:\s]+([a-f0-9]{16,32})/i;
const SPAN_ID_TEXT_REGEX = /span[_-]?id[=:\s]+([a-f0-9]{16})/i;
const W3C_TRACEPARENT_REGEX = /^00-([a-f0-9]{32})-([a-f0-9]{16})-[a-f0-9]{2}$/i;
const XRAY_TRACE_ID_REGEX = /^1-([a-f0-9]{8})-([a-f0-9]{24})$/i;
const DECIMAL_64_REGEX = /^\d{1,20}$/;

/**
 * Normalize trace IDs (hex, 64-bit decimal Datadog IDs, AWS X-Ray 1-hex-hex) to lowercase hex
 */
const normalizeTraceId = (raw) => {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;

  // AWS X-Ray format: 1-<8hex>-<24hex>
  const xrayMatch = XRAY_TRACE_ID_REGEX.exec(str);
  if (xrayMatch) {
    return `${xrayMatch[1]}${xrayMatch[2]}`.toLowerCase();
  }

  // Already 32-char or 16-char hex (containing a-f, or exact 32-char OTLP hex)
  if ((/^[a-f0-9]{32}$/i.test(str)) || (/^[a-f0-9]{16,32}$/i.test(str) && /[a-f]/i.test(str))) {
    return str.toLowerCase();
  }

  // 64-bit decimal (Datadog) -> 16-char (or 32-char) lowercase hex
  if (DECIMAL_64_REGEX.test(str)) {
    try {
      const hex = BigInt(str).toString(16);
      return hex.length <= 16 ? hex.padStart(16, '0') : hex.padStart(32, '0');
    } catch {
      return str.toLowerCase();
    }
  }

  if (/^[a-f0-9]{16,32}$/i.test(str)) {
    return str.toLowerCase();
  }

  return null;
};

/**
 * Normalize span IDs (hex or 64-bit decimal Datadog IDs) to 16-char lowercase hex
 */
const normalizeSpanId = (raw) => {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;

  if (/^[a-f0-9]{16}$/i.test(str)) {
    return str.toLowerCase();
  }

  if (DECIMAL_64_REGEX.test(str)) {
    try {
      return BigInt(str).toString(16).padStart(16, '0');
    } catch {
      return str.toLowerCase();
    }
  }

  if (/^[a-f0-9]{8,16}$/i.test(str)) {
    return str.toLowerCase().padStart(16, '0');
  }

  return null;
};

/**
 * Extract canonical { traceId, spanId } in strict priority order:
 * 1. Structured fields (trace_id, traceId, dd.trace_id, otel.trace_id, xray_trace_id, span_id, spanId, dd.span_id)
 * 2. W3C traceparent header (00-<traceId>-<spanId>-<flags>)
 * 3. Compiled regex fallback on unstructured text
 */
const extractTraceContext = (input) => {
  if (!input) return { traceId: null, spanId: null };

  if (typeof input === 'string') {
    const tpMatch = W3C_TRACEPARENT_REGEX.exec(input.trim());
    if (tpMatch) {
      return {
        traceId: tpMatch[1].toLowerCase(),
        spanId: tpMatch[2].toLowerCase()
      };
    }
    const tMatch = TRACE_ID_TEXT_REGEX.exec(input);
    const sMatch = SPAN_ID_TEXT_REGEX.exec(input);
    return {
      traceId: tMatch ? normalizeTraceId(tMatch[1]) : null,
      spanId: sMatch ? normalizeSpanId(sMatch[1]) : null
    };
  }

  if (typeof input !== 'object') return { traceId: null, spanId: null };

  // 1. Structured fields
  const rawTrace =
    input.trace_id ??
    input.traceId ??
    input['dd.trace_id'] ??
    input.dd?.trace_id ??
    input['otel.trace_id'] ??
    input.xray_trace_id ??
    input.attributes?.['trace.id'] ??
    input.attributes?.traceId ??
    null;

  const rawSpan =
    input.span_id ??
    input.spanId ??
    input['dd.span_id'] ??
    input.dd?.span_id ??
    input['otel.span_id'] ??
    input.attributes?.['span.id'] ??
    input.attributes?.spanId ??
    null;

  let traceId = normalizeTraceId(rawTrace);
  let spanId = normalizeSpanId(rawSpan);

  // 2. W3C traceparent header
  if (!traceId || !spanId) {
    const traceparent =
      input.traceparent ??
      input.headers?.traceparent ??
      input.headers?.Traceparent ??
      input.attributes?.traceparent ??
      null;
    if (typeof traceparent === 'string') {
      const tpMatch = W3C_TRACEPARENT_REGEX.exec(traceparent.trim());
      if (tpMatch) {
        if (!traceId) traceId = tpMatch[1].toLowerCase();
        if (!spanId) spanId = tpMatch[2].toLowerCase();
      }
    }
  }

  // 3. Compiled regex fallback on unstructured text message
  if (!traceId || !spanId) {
    const text = input.message || input.msg || input.text || input.line || '';
    if (typeof text === 'string' && text.length > 0) {
      if (!traceId) {
        const tMatch = TRACE_ID_TEXT_REGEX.exec(text);
        if (tMatch) traceId = normalizeTraceId(tMatch[1]);
      }
      if (!spanId) {
        const sMatch = SPAN_ID_TEXT_REGEX.exec(text);
        if (sMatch) spanId = normalizeSpanId(sMatch[1]);
      }
    }
  }

  return { traceId, spanId };
};

/**
 * Infer domainCluster from span metadata
 */
const inferDomainCluster = (processName = '', operation = '', attributes = {}) => {
  if (attributes.domainCluster) return attributes.domainCluster;
  const combined = `${processName} ${operation} ${attributes['db.system'] || ''} ${attributes['peer.service'] || ''}`.toLowerCase();
  if (/postgres|mysql|mongo|redis|db\.|sql|query|select |insert |update |rds/.test(combined)) return 'Database';
  if (/stripe|twilio|auth0|external|http\.client|api\.|downstream|payment-processor/.test(combined)) return 'Dependency';
  if (/gateway|ingress|alb|elb|nginx|proxy|route/.test(combined)) return 'Traffic';
  if (/k8s|kube|pod|container/.test(combined)) return 'Container';
  if (/deploy|release|rollout/.test(combined)) return 'Deployment';
  if (/cpu|worker|compute/.test(combined)) return 'Compute';
  if (/mem|heap|oom/.test(combined)) return 'Memory';
  return 'Application';
};

/**
 * Normalize OTLP attributes array [{ key, value: { stringValue | intValue | ... } }] to plain object
 */
const parseOtlpAttributes = (attrs) => {
  if (!attrs) return {};
  if (!Array.isArray(attrs)) return { ...attrs };
  const out = {};
  for (const attr of attrs) {
    if (!attr || !attr.key) continue;
    const v = attr.value || {};
    out[attr.key] = v.stringValue ?? v.intValue ?? v.doubleValue ?? v.boolValue ?? v;
  }
  return out;
};

/**
 * Normalize incoming trace payloads (OTLP JSON, Datadog APM, Jaeger, AWS X-Ray, or flat spans)
 * into the canonical traceBuffer schema.
 */
const normalizeTraceSpans = (rawPayload = {}) => {
  const spans = [];

  // Format A: OTLP JSON (resourceSpans[].scopeSpans[].spans[])
  if (Array.isArray(rawPayload.resourceSpans)) {
    for (const rs of rawPayload.resourceSpans) {
      const resAttrs = parseOtlpAttributes(rs.resource?.attributes);
      const serviceName = resAttrs['service.name'] || 'unknown-service';
      const scopeSpans = rs.scopeSpans || rs.instrumentationLibrarySpans || [];
      for (const ss of scopeSpans) {
        for (const s of ss.spans || []) {
          const attrs = parseOtlpAttributes(s.attributes);
          const startNs = Number(s.startTimeUnixNano || 0);
          const endNs = Number(s.endTimeUnixNano || startNs);
          const durationMs = typeof s.durationMs === 'number'
            ? s.durationMs
            : Math.max(1, Math.round((endNs - startNs) / 1e6));
          const httpStatusCode = attrs['http.status_code'] ? Number(attrs['http.status_code']) : null;
          const isError = s.status?.code === 2 || s.status?.code === 'STATUS_CODE_ERROR' || (httpStatusCode && httpStatusCode >= 500);

          spans.push({
            traceId: normalizeTraceId(s.traceId),
            spanId: normalizeSpanId(s.spanId),
            parentSpanId: normalizeSpanId(s.parentSpanId),
            process: attrs['service.name'] || serviceName,
            operation: s.name || 'unknown-operation',
            domainCluster: inferDomainCluster(serviceName, s.name, attrs),
            startTime: startNs ? new Date(Math.floor(startNs / 1e6)).toISOString() : (s.startTime || new Date().toISOString()),
            durationMs,
            baselineP95Ms: Number(attrs['baseline.p95_ms'] || s.baselineP95Ms || Math.max(10, Math.round(durationMs * 0.2))),
            status: isError ? 'ERROR' : 'OK',
            httpStatusCode,
            attributes: attrs,
            correlatedLogs: []
          });
        }
      }
    }
    return spans;
  }

  // Format B: Jaeger (data[].spans[])
  if (Array.isArray(rawPayload.data) && rawPayload.data[0]?.spans) {
    for (const trace of rawPayload.data) {
      const processes = trace.processes || {};
      for (const s of trace.spans || []) {
        const procName = processes[s.processID]?.serviceName || 'unknown-service';
        const attrs = {};
        for (const tag of s.tags || []) {
          attrs[tag.key] = tag.value;
        }
        const parentRef = (s.references || []).find(r => r.refType === 'CHILD_OF');
        const durationMs = Math.max(1, Math.round((s.duration || 1000) / 1000));
        const httpStatusCode = attrs['http.status_code'] ? Number(attrs['http.status_code']) : null;
        const isError = Boolean(attrs.error) || (httpStatusCode && httpStatusCode >= 500);

        spans.push({
          traceId: normalizeTraceId(s.traceID || trace.traceID),
          spanId: normalizeSpanId(s.spanID),
          parentSpanId: normalizeSpanId(parentRef?.spanID || s.parentSpanID || null),
          process: procName,
          operation: s.operationName || 'unknown-operation',
          domainCluster: inferDomainCluster(procName, s.operationName, attrs),
          startTime: s.startTime ? new Date(Math.floor(s.startTime / 1000)).toISOString() : new Date().toISOString(),
          durationMs,
          baselineP95Ms: Number(attrs['baseline.p95_ms'] || 100),
          status: isError ? 'ERROR' : 'OK',
          httpStatusCode,
          attributes: attrs,
          correlatedLogs: []
        });
      }
    }
    return spans;
  }

  // Format C: AWS X-Ray (Segments[])
  if (Array.isArray(rawPayload.Segments)) {
    for (const seg of rawPayload.Segments) {
      const doc = typeof seg.Document === 'string' ? JSON.parse(seg.Document) : (seg.Document || seg);
      const durationMs = typeof doc.durationMs === 'number'
        ? doc.durationMs
        : Math.max(1, Math.round(((doc.end_time || 0) - (doc.start_time || 0)) * 1000));
      const httpStatusCode = doc.http?.response?.status || null;
      const isError = Boolean(doc.error || doc.fault) || (httpStatusCode && httpStatusCode >= 500);
      const attrs = { ...(doc.annotations || {}), ...(doc.metadata || {}) };

      spans.push({
        traceId: normalizeTraceId(doc.trace_id),
        spanId: normalizeSpanId(doc.id),
        parentSpanId: normalizeSpanId(doc.parent_id || null),
        process: doc.name || 'aws-xray-service',
        operation: doc.http?.request?.url || doc.name || 'xray-segment',
        domainCluster: inferDomainCluster(doc.name, doc.origin, attrs),
        startTime: doc.start_time ? new Date(Math.floor(doc.start_time * 1000)).toISOString() : new Date().toISOString(),
        durationMs,
        baselineP95Ms: Number(attrs.baselineP95Ms || 100),
        status: isError ? 'ERROR' : 'OK',
        httpStatusCode,
        attributes: attrs,
        correlatedLogs: []
      });
    }
    return spans;
  }

  // Format D: Datadog APM or Flat SentinelAI spans[] / traceBuffer[]
  const rawSpans = rawPayload.spans || rawPayload.traceBuffer || [];
  for (const s of rawSpans) {
    const attrs = s.meta || s.attributes || {};
    const durationMs = typeof s.durationMs === 'number'
      ? s.durationMs
      : (typeof s.duration === 'number' ? Math.max(1, Math.round(s.duration / 1e6)) : 100);
    const httpStatusCode = s.httpStatusCode ?? (attrs['http.status_code'] ? Number(attrs['http.status_code']) : null);
    const isError = s.status === 'ERROR' || s.error === 1 || (httpStatusCode && httpStatusCode >= 500);
    const proc = s.process || s.service || 'unknown-service';
    const op = s.operation || s.resource || s.name || 'unknown-operation';

    spans.push({
      traceId: normalizeTraceId(s.traceId || s.trace_id || rawPayload.traceId || rawPayload.trace_id),
      spanId: normalizeSpanId(s.spanId || s.span_id),
      parentSpanId: normalizeSpanId(s.parentSpanId || s.parent_id || null),
      process: proc,
      operation: op,
      domainCluster: s.domainCluster || inferDomainCluster(proc, op, attrs),
      startTime: s.startTime || (s.start ? new Date(Math.floor(s.start / 1e6)).toISOString() : new Date().toISOString()),
      durationMs,
      baselineP95Ms: Number(s.baselineP95Ms || attrs['baseline.p95_ms'] || 100),
      status: isError ? 'ERROR' : 'OK',
      httpStatusCode,
      attributes: attrs,
      correlatedLogs: Array.isArray(s.correlatedLogs) ? [...s.correlatedLogs] : []
    });
  }

  return spans;
};

/**
 * Sliding-window O(N) Hash-Map Correlation Buffer
 * Keyed as Map<traceId, Map<spanId, LogEntry[]>> with 15s TTL
 */
class TraceCorrelationBuffer {
  constructor(ttlMs = DEFAULT_BUFFER_TTL_MS) {
    this.ttlMs = ttlMs;
    this.logBuffer = new Map();  // Map<traceId, Map<spanIdKey, Array<LogEntry & { ingestedAt }>>>
    this.spanBuffer = new Map(); // Map<traceId, Array<Span & { ingestedAt }>>
  }

  prune(nowMs = Date.now()) {
    for (const [traceId, spanMap] of this.logBuffer.entries()) {
      for (const [spanKey, entries] of spanMap.entries()) {
        const fresh = entries.filter(e => (nowMs - e.ingestedAt) <= this.ttlMs);
        if (fresh.length === 0) {
          spanMap.delete(spanKey);
        } else {
          spanMap.set(spanKey, fresh);
        }
      }
      if (spanMap.size === 0) {
        this.logBuffer.delete(traceId);
      }
    }

    for (const [traceId, spans] of this.spanBuffer.entries()) {
      const fresh = spans.filter(s => (nowMs - s.ingestedAt) <= this.ttlMs);
      if (fresh.length === 0) {
        this.spanBuffer.delete(traceId);
      } else {
        this.spanBuffer.set(traceId, fresh);
      }
    }
  }

  clear() {
    this.logBuffer.clear();
    this.spanBuffer.clear();
  }

  /**
   * Ingest logs into sliding buffer; attach to already-buffered spans if spans arrived first
   */
  ingestLogs(logs = [], nowMs = Date.now()) {
    this.prune(nowMs);
    const uncorrelatedLogs = [];
    let correlatedCount = 0;

    for (const rawLog of logs) {
      const { traceId, spanId } = extractTraceContext(rawLog);
      const normalizedLog = {
        timestamp: rawLog.timestamp || new Date(nowMs).toISOString(),
        level: rawLog.level || (/error|fatal|exception/i.test(rawLog.message || '') ? 'ERROR' : 'INFO'),
        message: rawLog.message || String(rawLog),
        traceId,
        spanId
      };

      if (!traceId) {
        uncorrelatedLogs.push(normalizedLog);
        continue;
      }

      if (!this.logBuffer.has(traceId)) {
        this.logBuffer.set(traceId, new Map());
      }
      const spanMap = this.logBuffer.get(traceId);
      const spanKey = spanId || '__trace__';
      if (!spanMap.has(spanKey)) {
        spanMap.set(spanKey, []);
      }
      spanMap.get(spanKey).push({ ...normalizedLog, ingestedAt: nowMs });
      correlatedCount++;

      // Out-of-order join: if spans for this trace already arrived, attach immediately
      const existingSpans = this.spanBuffer.get(traceId);
      if (existingSpans) {
        for (const sp of existingSpans) {
          if (!spanId || sp.spanId === spanId) {
            const exists = sp.correlatedLogs.some(l => l.timestamp === normalizedLog.timestamp && l.message === normalizedLog.message);
            if (!exists) {
              sp.correlatedLogs.push({
                timestamp: normalizedLog.timestamp,
                level: normalizedLog.level,
                message: normalizedLog.message
              });
            }
          }
        }
      }
    }

    return { correlatedCount, uncorrelatedLogs };
  }

  /**
   * Ingest spans into sliding buffer and O(1) join any buffered logs onto span.correlatedLogs
   */
  ingestSpans(spans = [], nowMs = Date.now()) {
    this.prune(nowMs);

    for (const span of spans) {
      if (!span.traceId) continue;

      if (!this.spanBuffer.has(span.traceId)) {
        this.spanBuffer.set(span.traceId, []);
      }
      this.spanBuffer.get(span.traceId).push({ ...span, ingestedAt: nowMs });

      const spanMap = this.logBuffer.get(span.traceId);
      if (spanMap) {
        const matched = [
          ...(span.spanId ? (spanMap.get(span.spanId) || []) : []),
          ...(spanMap.get('__trace__') || [])
        ];
        for (const logEntry of matched) {
          const exists = span.correlatedLogs.some(l => l.timestamp === logEntry.timestamp && l.message === logEntry.message);
          if (!exists) {
            span.correlatedLogs.push({
              timestamp: logEntry.timestamp,
              level: logEntry.level,
              message: logEntry.message
            });
          }
        }
      }
    }

    return spans;
  }
}

const defaultCorrelationBuffer = new TraceCorrelationBuffer(DEFAULT_BUFFER_TTL_MS);

/**
 * Full trace + log correlation entrypoint for incoming trace webhooks
 */
const correlateTracePayload = (rawPayload = {}, buffer = defaultCorrelationBuffer, nowMs = Date.now()) => {
  const spans = normalizeTraceSpans(rawPayload);
  const inlineLogs = Array.isArray(rawPayload.logs) ? rawPayload.logs : [];
  const { uncorrelatedLogs } = buffer.ingestLogs(inlineLogs, nowMs);
  buffer.ingestSpans(spans, nowMs);

  const traceId = spans.find(s => s.traceId)?.traceId || normalizeTraceId(rawPayload.traceId || rawPayload.trace_id) || null;
  return {
    traceId,
    traceBuffer: spans,
    uncorrelatedLogs
  };
};

module.exports = {
  TraceCorrelationBuffer,
  defaultCorrelationBuffer,
  extractTraceContext,
  normalizeTraceId,
  normalizeSpanId,
  normalizeTraceSpans,
  correlateTracePayload,
  inferDomainCluster
};
