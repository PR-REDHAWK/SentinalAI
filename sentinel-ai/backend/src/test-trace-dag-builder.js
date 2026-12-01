const { buildCausalTraceDag, DAG_VERSION, DAG_SCHEMA_URL } = require('./services/traceDagBuilder');
const { normalizeTelemetry } = require('./services/telemetryNormalizer');
const { detectAnomalies } = require('./services/anomalyDetector');
const { identifyIncident } = require('./services/incidentIdentifier');
const { correlateEvidence } = require('./services/evidenceCorrelator');

const runTraceDagTests = () => {
  console.log('🧪 Starting @dagrejs/graphlib Causal Trace DAG Builder Tests...\n');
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

  const nowMs = Date.now();
  const traceId = '4bf92f3577b34da6a3ce929d0e0e4736';

  const rawTracePayload = {
    traceId,
    service: 'api-gateway',
    region: 'us-east-1',
    timestamp: new Date(nowMs).toISOString(),
    spans: [
      {
        traceId,
        spanId: '00f067aa0ba902b7',
        parentSpanId: null,
        process: 'api-gateway',
        operation: 'POST /api/v1/checkout',
        domainCluster: 'Traffic',
        startTime: new Date(nowMs - 4500).toISOString(),
        durationMs: 4420,
        baselineP95Ms: 180,
        status: 'ERROR',
        httpStatusCode: 504
      },
      {
        traceId,
        spanId: 'a1b2c3d4e5f60001',
        parentSpanId: '00f067aa0ba902b7',
        process: 'checkout-service',
        operation: 'createOrderTransaction',
        domainCluster: 'Application',
        startTime: new Date(nowMs - 4450).toISOString(),
        durationMs: 4310,
        baselineP95Ms: 140,
        status: 'ERROR',
        httpStatusCode: 500
      },
      {
        traceId,
        spanId: 'a1b2c3d4e5f60002',
        parentSpanId: 'a1b2c3d4e5f60001',
        process: 'postgres-primary',
        operation: 'SELECT * FROM pg_locks FOR UPDATE',
        domainCluster: 'Database',
        startTime: new Date(nowMs - 4380).toISOString(),
        durationMs: 4190,
        baselineP95Ms: 22,
        status: 'ERROR',
        attributes: { 'db.system': 'postgresql' }
      },
      {
        traceId,
        spanId: 'a1b2c3d4e5f60003',
        parentSpanId: 'a1b2c3d4e5f60001',
        process: 'redis-session-cache',
        operation: 'GET session:user_9281',
        domainCluster: 'Application',
        startTime: new Date(nowMs - 4430).toISOString(),
        durationMs: 3,
        baselineP95Ms: 5,
        status: 'OK'
      }
    ],
    logs: [
      {
        timestamp: new Date(nowMs - 4200).toISOString(),
        level: 'ERROR',
        traceparent: `00-${traceId}-a1b2c3d4e5f60002-01`,
        message: 'ERROR [postgres] remaining connection slots are reserved for superuser connections'
      }
    ],
    deployments: [
      {
        service: 'checkout-service',
        version: 'v4.3.0',
        deployedAt: new Date(nowMs - 10 * 60000).toISOString(),
        status: 'degraded',
        commit: 'f81a2c9'
      }
    ]
  };

  const normalized = normalizeTelemetry(rawTracePayload, 'traces');
  const anomalyReport = detectAnomalies(normalized);
  const identification = identifyIncident(normalized, anomalyReport);
  const correlation = correlateEvidence(normalized, anomalyReport, identification);
  const dag = buildCausalTraceDag({
    incidentId: 'inc-test-001',
    normalizedTelemetry: normalized,
    anomalyReport,
    incidentIdentification: identification,
    evidenceCorrelation: correlation
  });

  console.log('--- Test 1: Strict Causal DAG JSON Schema ---');
  assert(dag.$schema === DAG_SCHEMA_URL, 'DAG $schema matches v1 schema URL');
  assert(dag.dagVersion === DAG_VERSION, `DAG version is ${DAG_VERSION}`);
  assert(dag.incidentId === 'inc-test-001', 'incidentId preserved');
  assert(dag.traceId === traceId, 'traceId preserved');
  assert(typeof dag.pipelineMetadata.classification === 'string', 'pipelineMetadata.classification present');
  assert(dag.pipelineMetadata.confidence >= 0 && dag.pipelineMetadata.confidence <= 1, 'pipelineMetadata.confidence bounded 0-1');
  assert(Array.isArray(dag.nodes) && dag.nodes.length === 5, `5 nodes present (4 spans + 1 deployment trigger marker, got ${dag.nodes.length})`);
  assert(Array.isArray(dag.edges) && dag.edges.length === 4, `4 directed edges present (got ${dag.edges.length})`);

  console.log('\n--- Test 2: Topological Root-Cause Isolation & Symptom Suppression ---');
  assert(dag.dagSummary.pinpointedRootNodes.includes('postgres-primary'), 'postgres-primary isolated in pinpointedRootNodes');
  assert(dag.dagSummary.suppressedSymptomNodes.includes('api-gateway'), 'api-gateway suppressed as upstream symptom');
  assert(dag.dagSummary.suppressedSymptomNodes.includes('checkout-service'), 'checkout-service suppressed as propagator symptom');
  assert(dag.dagSummary.criticalPath.join('->') === 'api-gateway->checkout-service->postgres-primary', `Critical path isolated (${dag.dagSummary.criticalPath.join(' -> ')})`);

  const dbNode = dag.nodes.find(n => n.process === 'postgres-primary');
  assert(dbNode && dbNode.role === 'LEAF_BOTTLENECK' && dbNode.isRootCause === true, 'postgres-primary marked LEAF_BOTTLENECK + isRootCause: true');
  assert(dbNode.correlatedLogs.length === 1, 'postgres-primary node has correlated DB error log attached');

  const gwNode = dag.nodes.find(n => n.process === 'api-gateway');
  assert(gwNode && gwNode.role === 'ENTRY_POINT' && gwNode.isRootCause === false, 'api-gateway marked ENTRY_POINT + isRootCause: false');

  console.log('\n--- Test 3: Contradicting Evidence & Edge Typing ---');
  assert(dag.contradictingEvidence.some(c => c.process === 'redis-session-cache'), 'Healthy redis-session-cache recorded in contradictingEvidence');
  assert(dag.edges.some(e => e.relationType === 'TRACE_DB_QUERY' && e.isCriticalPath === true), 'TRACE_DB_QUERY critical-path edge marked');
  assert(dag.edges.some(e => e.relationType === 'TEMPORAL_DEPLOYMENT_CORRELATION'), 'TEMPORAL_DEPLOYMENT_CORRELATION edge marked');

  console.log(`\n==============================================`);
  console.log(`Trace DAG Builder Test Results: ${passed} Passed, ${failed} Failed`);
  console.log(`==============================================\n`);

  if (failed > 0) process.exit(1);
};

runTraceDagTests();
