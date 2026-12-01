const Incident = require('../models/Incident');
const asyncHandler = require('../middleware/asyncHandler');

// @desc    Create a new incident
// @route   POST /api/incidents
// @access  Public (Placeholder for auth)
exports.createIncident = asyncHandler(async (req, res, next) => {
  const incident = await Incident.create(req.body);

  res.status(201).json({
    success: true,
    message: "Incident created successfully",
    data: incident
  });
});

// @desc    Get all incidents
// @route   GET /api/incidents
// @access  Public
exports.getAllIncidents = asyncHandler(async (req, res, next) => {
  const incidents = await Incident.find().sort({ createdAt: -1 }).lean();
  const TimelineEvent = require('../models/TimelineEvent');

  // Fetch timelines for all incidents
  for (let incident of incidents) {
    incident.timeline = await TimelineEvent.find({ incidentId: incident._id }).sort({ timestamp: 1 });
  }

  res.status(200).json({
    success: true,
    message: "Incidents retrieved successfully",
    count: incidents.length,
    data: incidents
  });
});

// @desc    Get single incident
// @route   GET /api/incidents/:id
// @access  Public
exports.getIncidentById = asyncHandler(async (req, res, next) => {
  const incident = await Incident.findById(req.params.id).lean();

  if (!incident) {
    return res.status(404).json({
      success: false,
      message: "Incident not found",
      errors: []
    });
  }

  const TimelineEvent = require('../models/TimelineEvent');
  const timeline = await TimelineEvent.find({ incidentId: incident._id }).sort({ timestamp: 1 });
  incident.timeline = timeline;

  res.status(200).json({
    success: true,
    message: "Incident retrieved successfully",
    data: incident
  });
});

// @desc    Download Causal Trace DAG JSON for an incident
// @route   GET /api/incidents/:id/dag.json
// @access  Public
exports.getIncidentDagJson = asyncHandler(async (req, res, next) => {
  const incident = await Incident.findById(req.params.id).lean();

  if (!incident) {
    return res.status(404).json({
      success: false,
      message: "Incident not found",
      errors: []
    });
  }

  if (!incident.causalDagJson) {
    return res.status(404).json({
      success: false,
      message: "No Causal Trace DAG available for this incident",
      errors: []
    });
  }

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="sentinel_trace_causal_dag_${incident._id}.json"`);
  res.status(200).json(incident.causalDagJson);
});

// @desc    Update incident
// @route   PUT /api/incidents/:id
// @access  Public
exports.updateIncident = asyncHandler(async (req, res, next) => {
  let incident = await Incident.findById(req.params.id);

  if (!incident) {
    return res.status(404).json({
      success: false,
      message: "Incident not found",
      errors: []
    });
  }

  const oldStatus = incident.status;
  const { _id, id, timeline, createdAt, updatedAt, ...safeUpdates } = req.body;
  
  incident = await Incident.findByIdAndUpdate(req.params.id, safeUpdates, {
    new: true,
    runValidators: true
  });

  const TimelineEvent = require('../models/TimelineEvent');
  if (req.body.status === 'Resolved' && oldStatus !== 'Resolved') {
    await TimelineEvent.create({
      incidentId: incident._id,
      event: 'resolution',
      title: 'Incident Resolved',
      description: `Status changed to Resolved`
    });
  }

  // Fetch complete incident with timeline to emit
  const completeIncident = await Incident.findById(incident._id).lean();
  completeIncident.timeline = await TimelineEvent.find({ incidentId: incident._id }).sort({ timestamp: 1 });

  const io = req.app.get('io');
  if (io) {
    io.emit('incident-updated', completeIncident);
  }

  res.status(200).json({
    success: true,
    message: "Incident updated successfully",
    data: completeIncident
  });
});

// @desc    Delete incident
// @route   DELETE /api/incidents/:id
// @access  Public
exports.deleteIncident = asyncHandler(async (req, res, next) => {
  const incident = await Incident.findById(req.params.id);

  if (!incident) {
    return res.status(404).json({
      success: false,
      message: "Incident not found",
      errors: []
    });
  }

  await incident.deleteOne();

  res.status(200).json({
    success: true,
    message: "Incident deleted successfully",
    data: {}
  });
});
