const express = require('express');
const {
  datadogWebhook,
  prometheusWebhook,
  cloudwatchWebhook,
  kubernetesWebhook,
  tracesWebhook
} = require('../controllers/WebhookController');

const router = express.Router();

router.post('/datadog', datadogWebhook);
router.post('/prometheus', prometheusWebhook);
router.post('/cloudwatch', cloudwatchWebhook);
router.post('/kubernetes', kubernetesWebhook);
router.post('/traces', tracesWebhook);

module.exports = router;
