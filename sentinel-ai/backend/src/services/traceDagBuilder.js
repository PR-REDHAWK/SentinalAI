/**
 * Causal Trace DAG Builder
 * Phase 4 Extension: @dagrejs/graphlib Topological Causal Trace DAG & JSON Export
 * 
 * Constructs a directed acyclic graph from normalized traceBuffer spans + temporal
 * deployment markers, isolates pinpointedRootNodes vs suppressedSymptomNodes,
 * computes the criticalPath, and outputs the strict sentinel_trace_causal_dag JSON schema.
 */

const { Graph, alg } = require('@dagrejs/graphlib');

const DAG_SCHEMA_URL = 'https://sentinel-ai.dev/schemas/causal-trace-dag-v1.json';
const DAG_VERSION = '1.1.0';

/**
 * Determine edge relationType and protocol from target span metadata
 */
const classifyEdge = (sourceNode, targetNode) => {
  if (sourceNode.role === 'TRIGGER_MARKER') {
    return {
      relationType: 'TEMPORAL_DEPLOYMENT_CORRELATION',
      protocol: 'CI/CD'
    };
  }
  if (targetNode.domainCluster === 'Database') {
    return {
      relationType: 'TRACE_DB_QUERY',
      protocol: targetNode.attributes?.['db.system'] || 'SQL/TCP'
    };
  }
  return {
    relationType: 'TRACE_RPC_CALL',
    protocol: targetNode.attributes?.['rpc.system'] || (targetNode.httpStatusCode ? 'HTTP' : 'RPC')
  };
};

/**
 * Build the Causal Trace DAG JSON using @dagrejs/graphlib
 */
const buildCausalTraceDag = ({
  incidentId = 'pending',
  normalizedTelemetry = {},
  anomalyReport = {},
  incidentIdentification = {},
  evidenceCorrelation = {}
} = {}) => {
  const traceBuffer = Array.isArray(normalizedTelemetry.traceBuffer) ? normalizedTelemetry.traceBuffer : [];
  const traceId = normalizedTelemetry.traceId || traceBuffer.find(s => s.traceId)?.traceId || 'unknown-trace';
  const generatedAt = new Date().toISOString();

  const g = new Graph({ directed: true });

  // Index spans by spanId
  const spanById = new Map();
  const nodeMap = new Map();

  for (const span of traceBuffer) {
    if (!span.spanId) continue;
    spanById.set(span.spanId, span);

    const baseline = Math.max(span.baselineP95Ms || 100, 1);
    const deviationRatio = typeof span.deviationRatio === 'number'
      ? span.deviationRatio
      : Number((span.durationMs / baseline).toFixed(2));
    const anomalyScore = typeof span.anomalyScore === 'number'
      ? span.anomalyScore
      : Math.min(100, Math.round(deviationRatio >= 3 ? 70 + Math.min(30, (deviationRatio - 3) * 5) : deviationRatio * 20));

    const nodeId = span.spanId;
    const nodeObj = {
      id: nodeId,
      spanId: span.spanId,
      parentSpanId: span.parentSpanId || null,
      process: span.process || 'unknown-service',
      operation: span.operation || 'unknown-operation',
      domainCluster: span.domainCluster || 'Application',
      role: 'PROPAGATOR', // refined after topological analysis
      isRootCause: false,
      telemetry: {
        durationMs: span.durationMs || 0,
        baselineP95Ms: baseline,
        deviationRatio,
        anomalyScore,
        status: span.status || 'OK',
        httpStatusCode: span.httpStatusCode ?? null
      },
      correlatedLogs: Array.isArray(span.correlatedLogs) ? span.correlatedLogs : [],
      externalEvidenceRef: span.externalEvidenceRef || null,
      _startTimeMs: span.startTime ? new Date(span.startTime).getTime() : Date.now(),
      _attributes: span.attributes || {}
    };

    g.setNode(nodeId, nodeObj);
    nodeMap.set(nodeId, nodeObj);
  }

  // Add parentSpanId -> spanId edges
  const rawEdges = [];
  for (const node of nodeMap.values()) {
    if (node.parentSpanId && nodeMap.has(node.parentSpanId)) {
      const parent = nodeMap.get(node.parentSpanId);
      const { relationType, protocol } = classifyEdge(parent, node);
      const leadLagMs = Math.max(0, (node._startTimeMs || 0) - (parent._startTimeMs || 0));
      const edgeId = `${parent.id}->${node.id}`;
      const edgeObj = {
        id: edgeId,
        source: parent.id,
        target: node.id,
        relationType,
        protocol,
        leadLagMs,
        isCriticalPath: false,
        evidenceWeight: Number(Math.min(1, Math.max(0.4, (node.telemetry.anomalyScore || 50) / 100)).toFixed(2)),
        evidenceType: 'SUPPORTING'
      };
      g.setEdge(parent.id, node.id, edgeObj);
      rawEdges.push(edgeObj);
    }
  }

  // Correlate recent deployments as TRIGGER_MARKER nodes
  const deployments = Array.isArray(normalizedTelemetry.deployments) ? normalizedTelemetry.deployments : [];
  const refMs = normalizedTelemetry.timestamp ? new Date(normalizedTelemetry.timestamp).getTime() : Date.now();
  deployments.forEach((dep, idx) => {
    const depMs = dep.deployedAt ? new Date(dep.deployedAt).getTime() : refMs - 600000;
    const diffMins = (refMs - depMs) / 60000;
    if (diffMins >= 0 && diffMins <= 90) {
      const markerId = `trigger-deploy-${idx + 1}`;
      const markerNode = {
        id: markerId,
        spanId: null,
        parentSpanId: null,
        process: dep.service || normalizedTelemetry.service || 'ci-cd-pipeline',
        operation: `Deployment ${dep.version || 'latest'} (${dep.commit || 'HEAD'})`,
        domainCluster: 'Deployment',
        role: 'TRIGGER_MARKER',
        isRootCause: true,
        telemetry: {
          durationMs: 0,
          baselineP95Ms: 0,
          deviationRatio: 1,
          anomalyScore: 85,
          status: dep.status === 'degraded' ? 'ERROR' : 'OK',
          httpStatusCode: null
        },
        correlatedLogs: [],
        externalEvidenceRef: null,
        _startTimeMs: depMs,
        _attributes: {}
      };
      g.setNode(markerId, markerNode);
      nodeMap.set(markerId, markerNode);

      // Link trigger marker to matching service span or entry point
      const targetSpan = Array.from(nodeMap.values()).find(n => n.spanId && n.process === markerNode.process)
        || Array.from(nodeMap.values()).find(n => n.spanId && !n.parentSpanId);
      if (targetSpan) {
        const edgeObj = {
          id: `${markerId}->${targetSpan.id}`,
          source: markerId,
          target: targetSpan.id,
          relationType: 'TEMPORAL_DEPLOYMENT_CORRELATION',
          protocol: 'CI/CD',
          leadLagMs: Math.max(0, (targetSpan._startTimeMs || refMs) - depMs),
          isCriticalPath: false,
          evidenceWeight: 0.85,
          evidenceType: 'SUPPORTING'
        };
        g.setEdge(markerId, targetSpan.id, edgeObj);
        rawEdges.push(edgeObj);
      }
    }
  });

  // Topological sort (cycle-safe)
  let topoOrder = [];
  try {
    topoOrder = alg.topsort(g);
  } catch {
    topoOrder = g.nodes();
  }

  // Classify node roles: ENTRY_POINT, LEAF_BOTTLENECK, PROPAGATOR, TRIGGER_MARKER
  const pinpointedRootNodes = [];
  const suppressedSymptomNodes = [];

  for (const nodeId of topoOrder) {
    const node = nodeMap.get(nodeId);
    if (!node) continue;
    if (node.role === 'TRIGGER_MARKER') {
      pinpointedRootNodes.push(node.process);
      continue;
    }

    const outEdges = g.outEdges(nodeId) || [];
    const childNodes = outEdges.map(e => nodeMap.get(e.w)).filter(Boolean);
    const hasFailingChild = childNodes.some(c => c.telemetry.status === 'ERROR' || c.telemetry.anomalyScore >= 60);
    const isDegradedSelf = node.telemetry.status === 'ERROR' || node.telemetry.anomalyScore >= 60;

    if (outEdges.length === 0 && isDegradedSelf) {
      node.role = 'LEAF_BOTTLENECK';
      node.isRootCause = true;
      pinpointedRootNodes.push(node.process);
    } else if (!node.parentSpanId || !nodeMap.has(node.parentSpanId)) {
      node.role = 'ENTRY_POINT';
      if (hasFailingChild) {
        node.isRootCause = false;
        suppressedSymptomNodes.push(node.process);
      } else if (isDegradedSelf && childNodes.length === 0) {
        node.role = 'LEAF_BOTTLENECK';
        node.isRootCause = true;
        pinpointedRootNodes.push(node.process);
      }
    } else {
      node.role = 'PROPAGATOR';
      if (hasFailingChild) {
        node.isRootCause = false;
        suppressedSymptomNodes.push(node.process);
      } else if (isDegradedSelf) {
        node.role = 'LEAF_BOTTLENECK';
        node.isRootCause = true;
        pinpointedRootNodes.push(node.process);
      }
    }
  }

  // Compute Critical Path: highest-latency blocking call chain from ENTRY_POINT to LEAF_BOTTLENECK
  const criticalPathIds = [];
  const entryNode = Array.from(nodeMap.values()).find(n => n.role === 'ENTRY_POINT')
    || Array.from(nodeMap.values()).find(n => n.spanId);

  if (entryNode) {
    let curr = entryNode;
    const visited = new Set();
    while (curr && !visited.has(curr.id)) {
      visited.add(curr.id);
      criticalPathIds.push(curr.id);
      const outEdges = g.outEdges(curr.id) || [];
      if (outEdges.length === 0) break;

      let bestEdge = null;
      let bestScore = -1;
      for (const e of outEdges) {
        const child = nodeMap.get(e.w);
        if (!child) continue;
        const weight = (child.telemetry.anomalyScore || 0) * 1000 + (child.telemetry.durationMs || 0);
        if (weight > bestScore) {
          bestScore = weight;
          bestEdge = e;
        }
      }
      if (!bestEdge) break;
      const edgeData = g.edge(bestEdge);
      if (edgeData) edgeData.isCriticalPath = true;
      curr = nodeMap.get(bestEdge.w);
    }
  }

  const criticalPath = criticalPathIds.map(id => nodeMap.get(id)?.process).filter(Boolean);

  // Build contradicting evidence for healthy sibling/domain nodes
  const contradictingEvidence = [];
  for (const node of nodeMap.values()) {
    if (node.spanId && node.telemetry.status === 'OK' && node.telemetry.anomalyScore < 30) {
      contradictingEvidence.push({
        process: node.process,
        domainCluster: node.domainCluster,
        signal: `${node.operation} duration ${node.telemetry.durationMs}ms (within baseline ${node.telemetry.baselineP95Ms}ms)`,
        ruledOutHypothesis: `${node.domainCluster} degradation on ${node.process}`
      });
    }
  }

  const primaryHypothesis = incidentIdentification?.primaryHypothesis || {};
  const activeDomainClusters = Array.from(new Set(
    Array.from(nodeMap.values())
      .filter(n => n.telemetry.anomalyScore >= 50 || n.telemetry.status === 'ERROR' || n.role === 'TRIGGER_MARKER')
      .map(n => n.domainCluster)
  ));

  const cleanNodes = Array.from(nodeMap.values()).map(({ _startTimeMs, _attributes, ...rest }) => rest);

  return {
    $schema: DAG_SCHEMA_URL,
    dagVersion: DAG_VERSION,
    incidentId: String(incidentId),
    traceId,
    generatedAt,
    pipelineMetadata: {
      classification: primaryHypothesis.incidentType || 'UNKNOWN_ANOMALY',
      confidence: Number(((primaryHypothesis.confidence || 0) / 100).toFixed(2)),
      overallAnomalyScore: anomalyReport?.overallAnomalyScore ?? 0,
      severity: anomalyReport?.highestSeverity || primaryHypothesis.severity || 'HIGH',
      activeDomainClusters
    },
    nodes: cleanNodes,
    edges: rawEdges,
    contradictingEvidence,
    dagSummary: {
      criticalPath,
      suppressedSymptomNodes: Array.from(new Set(suppressedSymptomNodes)),
      pinpointedRootNodes: Array.from(new Set(pinpointedRootNodes))
    }
  };
};

module.exports = {
  buildCausalTraceDag,
  DAG_SCHEMA_URL,
  DAG_VERSION
};
