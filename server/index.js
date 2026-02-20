// ============================================================================
// CWAAP Unified Config Mapper - Express Server
// Uses API-KEY + Context authentication
// ============================================================================

const express = require('express');
const cors = require('cors');
const path = require('path');
const CloudWAFAPI = require('./cwapi');
const { AVAILABLE_FIELDS, extractAllData, convertToCSV } = require('./dataExtractor');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Serve static files
app.use(express.static(path.join(__dirname, '..', 'public')));

// ============================================================================
// GET /api/fields — Return available field definitions
// ============================================================================
app.get('/api/fields', (req, res) => {
  const categories = {};
  AVAILABLE_FIELDS.forEach(f => {
    if (!categories[f.category]) categories[f.category] = [];
    categories[f.category].push({ key: f.key, label: f.label });
  });
  res.json({
    fields: AVAILABLE_FIELDS.map(f => ({ key: f.key, label: f.label, category: f.category })),
    categories
  });
});

// ============================================================================
// POST /api/export — Export data as CSV (non-streaming)
// ============================================================================
app.post('/api/export', async (req, res) => {
  try {
    const { apiKey, context, selectedFields, appNameFilter } = req.body;

    if (!apiKey || !context) {
      return res.status(400).json({ success: false, error: 'API Key and Context are required.' });
    }

    const api = new CloudWAFAPI(apiKey, context);

    // Validate credentials
    await api.validate();

    // Fetch applications
    const appData = await api.fetchAllApplications(appNameFilter || 'ALL');
    const apps = appData.content || [];

    if (apps.length === 0) {
      return res.status(404).json({ success: false, error: 'No applications found.' });
    }

    // Extract data
    const extracted = extractAllData(apps, selectedFields);
    const csv = convertToCSV(extracted, selectedFields);

    // Send CSV
    const filename = `CWAAP_Unified_Config_${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (error) {
    console.error('Export error:', error.message);
    const statusCode = error.response?.status || 500;
    const errorMessage = error.response?.data?.message || error.message || 'Export failed';
    res.status(statusCode).json({ success: false, error: errorMessage });
  }
});

// ============================================================================
// POST /api/export-stream — Export with SSE progress streaming
// ============================================================================
app.post('/api/export-stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const { apiKey, context, selectedFields, appNameFilter } = req.body;

    if (!apiKey || !context) {
      sendEvent('error', { error: 'API Key and Context are required.' });
      return res.end();
    }
    if (!selectedFields || selectedFields.length === 0) {
      sendEvent('error', { error: 'Please select at least one field to export.' });
      return res.end();
    }

    // Phase 1: Validate credentials
    sendEvent('progress', { step: 'auth', message: 'Validating API Key and Context...', phase: 1, totalPhases: 5 });
    const api = new CloudWAFAPI(apiKey, context);
    await api.validate();
    sendEvent('progress', { step: 'auth_done', message: 'Credentials validated', phase: 1, totalPhases: 5 });

    // Phase 2: Fetch applications
    sendEvent('progress', { step: 'fetch', message: 'Fetching application data...', phase: 2, totalPhases: 5 });
    const appData = await api.fetchAllApplications(
      appNameFilter || 'ALL',
      (progressMsg) => {
        sendEvent('progress', { step: 'fetch', message: progressMsg, phase: 2, totalPhases: 5 });
      }
    );

    const apps = appData.content || [];
    if (apps.length === 0) {
      sendEvent('error', { error: 'No applications found.' });
      return res.end();
    }
    sendEvent('progress', { step: 'fetch_done', message: `Fetched ${apps.length} application(s)`, phase: 2, totalPhases: 5 });

    // Phase 3: Extract data
    sendEvent('progress', { step: 'extract', message: `Extracting data from ${apps.length} application(s)...`, phase: 3, totalPhases: 5 });
    const extracted = extractAllData(apps, selectedFields);
    sendEvent('progress', { step: 'extract_done', message: `Data extracted (${selectedFields.length} fields)`, phase: 3, totalPhases: 5 });

    // Phase 4: Generate CSV
    sendEvent('progress', { step: 'csv', message: 'Generating CSV file...', phase: 4, totalPhases: 5 });
    const csv = convertToCSV(extracted, selectedFields);
    sendEvent('progress', { step: 'csv_done', message: 'CSV generated', phase: 4, totalPhases: 5 });

    // Phase 5: Done
    sendEvent('progress', { step: 'done', message: 'Export complete!', phase: 5, totalPhases: 5 });

    const csvBase64 = Buffer.from(csv, 'utf-8').toString('base64');
    const filename = `CWAAP_Unified_Config_${new Date().toISOString().slice(0, 10)}.csv`;

    sendEvent('result', {
      csv: csvBase64,
      filename,
      totalApps: apps.length,
      totalFields: selectedFields.length
    });
    res.end();

  } catch (error) {
    console.error('Export stream error:', error.message);
    const errorMessage = error.response?.data?.message || error.message || 'Export failed';
    sendEvent('error', { error: errorMessage });
    res.end();
  }
});

// ============================================================================
// POST /api/preview-stream — Preview with SSE progress streaming
// ============================================================================
app.post('/api/preview-stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const { apiKey, context, selectedFields, appNameFilter } = req.body;

    if (!apiKey || !context) {
      sendEvent('error', { error: 'API Key and Context are required.' });
      return res.end();
    }
    if (!selectedFields || selectedFields.length === 0) {
      sendEvent('error', { error: 'Please select at least one field to preview.' });
      return res.end();
    }

    // Phase 1: Validate
    sendEvent('progress', { step: 'auth', message: 'Validating API Key and Context...', phase: 1, totalPhases: 4 });
    const api = new CloudWAFAPI(apiKey, context);
    await api.validate();
    sendEvent('progress', { step: 'auth_done', message: 'Credentials validated', phase: 1, totalPhases: 4 });

    // Phase 2: Fetch
    sendEvent('progress', { step: 'fetch', message: 'Fetching application data...', phase: 2, totalPhases: 4 });
    const appData = await api.fetchAllApplications(
      appNameFilter || 'ALL',
      (progressMsg) => {
        sendEvent('progress', { step: 'fetch', message: progressMsg, phase: 2, totalPhases: 4 });
      }
    );

    const apps = appData.content || [];
    if (apps.length === 0) {
      sendEvent('error', { error: 'No applications found.' });
      return res.end();
    }
    sendEvent('progress', { step: 'fetch_done', message: `Fetched ${apps.length} application(s)`, phase: 2, totalPhases: 4 });

    // Phase 3: Extract
    sendEvent('progress', { step: 'extract', message: `Extracting data from ${apps.length} application(s)...`, phase: 3, totalPhases: 4 });
    const extracted = extractAllData(apps, selectedFields);
    sendEvent('progress', { step: 'extract_done', message: `Data extracted (${selectedFields.length} fields)`, phase: 3, totalPhases: 4 });

    // Build labels map
    const fieldMap = {};
    AVAILABLE_FIELDS.forEach(f => { fieldMap[f.key] = f.label; });

    const headers = selectedFields.map(key => ({ key, label: fieldMap[key] || key }));

    // Phase 4: Done
    sendEvent('progress', { step: 'done', message: 'Preview ready!', phase: 4, totalPhases: 4 });
    sendEvent('result', {
      headers,
      preview: extracted.slice(0, 5),
      totalApps: apps.length,
      totalFields: selectedFields.length
    });
    res.end();

  } catch (error) {
    console.error('Preview stream error:', error.message);
    const errorMessage = error.response?.data?.message || error.message || 'Preview failed';
    sendEvent('error', { error: errorMessage });
    res.end();
  }
});

// ============================================================================
// POST /api/preview — Preview data (non-streaming)
// ============================================================================
app.post('/api/preview', async (req, res) => {
  try {
    const { apiKey, context, selectedFields, appNameFilter } = req.body;

    if (!apiKey || !context) {
      return res.status(400).json({ success: false, error: 'API Key and Context are required.' });
    }

    const api = new CloudWAFAPI(apiKey, context);
    await api.validate();

    const appData = await api.fetchAllApplications(appNameFilter || 'ALL');
    const apps = appData.content || [];

    if (apps.length === 0) {
      return res.status(404).json({ success: false, error: 'No applications found.' });
    }

    const extracted = extractAllData(apps, selectedFields);

    // Build labels map
    const fieldMap = {};
    AVAILABLE_FIELDS.forEach(f => { fieldMap[f.key] = f.label; });

    const headers = selectedFields.map(key => ({ key, label: fieldMap[key] || key }));

    res.json({
      headers,
      preview: extracted.slice(0, 5),
      totalApps: apps.length,
      totalFields: selectedFields.length
    });
  } catch (error) {
    console.error('Preview error:', error.message);
    const statusCode = error.response?.status || 500;
    const errorMessage = error.response?.data?.message || error.message || 'Preview failed';
    res.status(statusCode).json({ success: false, error: errorMessage });
  }
});

// ============================================================================
// Catch-all — serve index.html
// ============================================================================
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`CWAAP Unified Config Mapper server running on port ${PORT}`);
});
