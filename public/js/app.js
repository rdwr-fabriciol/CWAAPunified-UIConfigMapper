/* ============================================================================
   CWAAP Unified Config Mapper – Front-end Logic (vanilla JS)
   Uses API-KEY + Context authentication
   ============================================================================ */
(function () {
  'use strict';

  const API = '';            // same origin

  let allFields      = [];   // { key, label, category }
  let selectedFields  = new Set();
  let expandedCats    = new Set();
  let searchTerm      = '';

  // Shortcuts
  const $  = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];

  function catIcon(cat) {
    const map = {
      'Basic Info': '📋',
      'Network': '🌐',
      'Security': '🛡️',
      'SSL/TLS': '🔒',
      'Settings': '⚙️',
      'Advanced': '🔧'
    };
    return map[cat] || '📁';
  }

  document.addEventListener('DOMContentLoaded', () => {
    fetchFields();
    wireUI();
  });

  async function fetchFields() {
    try {
      const res = await fetch(API + '/api/fields');
      const data = await res.json();
      allFields = data.fields || [];
      // Select all by default
      allFields.forEach(f => selectedFields.add(f.key));
      renderFields();
      updateButtons();
    } catch (e) {
      console.error('Failed to load fields', e);
      const container = $('#field-categories');
      if (container) container.innerHTML =
        '<div style="padding:40px;text-align:center;color:#e74c3c">Failed to load fields. Is the server running?</div>';
    }
  }

  function renderFields() {
    const container = $('#field-categories');
    if (!container) return;
    const lowerSearch = searchTerm.toLowerCase();

    // Group by category
    const cats = {};
    allFields.forEach(f => {
      if (lowerSearch && !f.label.toLowerCase().includes(lowerSearch) && !f.key.toLowerCase().includes(lowerSearch)) return;
      if (!cats[f.category]) cats[f.category] = [];
      cats[f.category].push(f);
    });

    if (Object.keys(cats).length === 0) {
      container.innerHTML = '<div style="padding:30px;text-align:center;color:#888">No fields match your search.</div>';
      return;
    }

    let html = '';
    for (const [cat, fields] of Object.entries(cats)) {
      const expanded = expandedCats.has(cat);
      const allSelected = fields.every(f => selectedFields.has(f.key));
      const someSelected = fields.some(f => selectedFields.has(f.key));
      const countSel = fields.filter(f => selectedFields.has(f.key)).length;

      html += `<div class="field-category">
        <div class="category-header" data-cat="${cat}">
          <span class="category-toggle">${expanded ? '▾' : '▸'}</span>
          <span class="category-icon">${catIcon(cat)}</span>
          <span class="category-name">${cat}</span>
          <span class="category-count">${countSel}/${fields.length}</span>
          <label class="category-checkbox-wrapper" title="Toggle all in ${cat}">
            <input type="checkbox" class="cat-check" data-cat="${cat}"
              ${allSelected ? 'checked' : ''} ${someSelected && !allSelected ? 'indeterminate' : ''} />
          </label>
        </div>
        <div class="category-fields" style="display:${expanded ? 'block' : 'none'}">
          ${fields.map(f => `
            <label class="field-item">
              <input type="checkbox" class="field-check" data-key="${f.key}" ${selectedFields.has(f.key) ? 'checked' : ''} />
              <span class="field-label">${f.label}</span>
            </label>`).join('')}
        </div>
      </div>`;
    }
    container.innerHTML = html;

    // Set indeterminate state  
    container.querySelectorAll('.cat-check').forEach(cb => {
      const cat = cb.dataset.cat;
      const fields = allFields.filter(f => f.category === cat);
      const allSel = fields.every(f => selectedFields.has(f.key));
      const someSel = fields.some(f => selectedFields.has(f.key));
      cb.indeterminate = someSel && !allSel;
    });

    updateFieldCount();
  }

  function updateFieldCount() {
    const counter = $('#field-count');
    if (counter) counter.textContent = `${selectedFields.size} / ${allFields.length}`;
    const summary = $('#summary-fields');
    if (summary) summary.textContent = selectedFields.size;
  }

  function updateButtons() {
    const btnExport  = $('#btn-export');
    const btnPreview = $('#btn-preview');
    const hasFields  = selectedFields.size > 0;
    if (btnExport)  btnExport.disabled  = !hasFields;
    if (btnPreview) btnPreview.disabled = !hasFields;
  }

  function wireUI() {
    const container   = $('#field-categories');
    const searchInput = $('#field-search');
    const searchClear = $('#search-clear');
    const btnSelectAll   = $('#btn-select-all');
    const btnDeselectAll = $('#btn-deselect-all');
    const btnExport  = $('#btn-export');
    const btnPreview = $('#btn-preview');

    // API Key toggle
    const apikeyToggle = $('#apikey-toggle');
    const apikeyInput  = $('#api-key');
    if (apikeyToggle && apikeyInput) {
      apikeyToggle.addEventListener('click', () => {
        apikeyInput.type = apikeyInput.type === 'password' ? 'text' : 'password';
      });
    }

    // Field event delegation
    if (container) {
      container.addEventListener('click', (e) => {
        const header = e.target.closest('.category-header');
        if (header && !e.target.closest('.category-checkbox-wrapper')) {
          const cat = header.dataset.cat;
          if (expandedCats.has(cat)) expandedCats.delete(cat);
          else expandedCats.add(cat);
          renderFields();
          return;
        }
      });

      container.addEventListener('change', (e) => {
        if (e.target.classList.contains('field-check')) {
          const key = e.target.dataset.key;
          if (e.target.checked) selectedFields.add(key);
          else selectedFields.delete(key);
          renderFields();
          updateButtons();
        } else if (e.target.classList.contains('cat-check')) {
          const cat = e.target.dataset.cat;
          const fields = allFields.filter(f => f.category === cat);
          fields.forEach(f => {
            if (e.target.checked) selectedFields.add(f.key);
            else selectedFields.delete(f.key);
          });
          renderFields();
          updateButtons();
        }
      });
    }

    // Search
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        searchTerm = searchInput.value;
        if (searchClear) searchClear.style.display = searchTerm ? 'block' : 'none';
        renderFields();
      });
    }
    if (searchClear) {
      searchClear.addEventListener('click', () => {
        searchTerm = '';
        if (searchInput) searchInput.value = '';
        searchClear.style.display = 'none';
        renderFields();
      });
    }

    // Select / Deselect All
    if (btnSelectAll) {
      btnSelectAll.addEventListener('click', () => {
        allFields.forEach(f => selectedFields.add(f.key));
        renderFields();
        updateButtons();
      });
    }
    if (btnDeselectAll) {
      btnDeselectAll.addEventListener('click', () => {
        selectedFields.clear();
        renderFields();
        updateButtons();
      });
    }

    // Export / Preview
    if (btnExport) btnExport.addEventListener('click', handleExport);
    if (btnPreview) btnPreview.addEventListener('click', handlePreview);

    // Modal close
    const modalClose = $('#modal-close');
    const modal = $('#preview-modal');
    if (modalClose) modalClose.addEventListener('click', () => { if (modal) modal.style.display = 'none'; });
    if (modal) modal.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });
  }

  // ── Credentials ──
  function getCredentials() {
    return {
      apiKey: ($('#api-key') || {}).value || '',
      context: ($('#context') || {}).value || '',
      appNameFilter: ($('#app-filter') || {}).value || 'ALL'
    };
  }

  function validateCredentials() {
    const creds = getCredentials();
    if (!creds.apiKey || !creds.context) {
      showStatus('error', 'Please enter your API Key and Context (Tenant ID).');
      return null;
    }
    return creds;
  }

  // ── Export ──
  async function handleExport() {
    const creds = validateCredentials();
    if (!creds) return;
    const fields = [...selectedFields];
    if (fields.length === 0) { showStatus('error', 'Select at least one field.'); return; }

    showStatus('info', 'Starting export...');
    showProgress();
    try {
      const result = await readSSEStream(API + '/api/export-stream', { ...creds, selectedFields: fields });
      // result.csv is base64-encoded
      const csvBytes = atob(result.csv);
      const blob = new Blob([csvBytes], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename || 'export.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      showStatus('success', `Exported ${result.totalApps} app(s), ${result.totalFields} field(s).`);
    } catch (err) {
      showStatus('error', err.message || 'Export failed.');
    } finally {
      clearProgress();
    }
  }

  // ── Preview ──
  async function handlePreview() {
    const creds = validateCredentials();
    if (!creds) return;
    const fields = [...selectedFields];
    if (fields.length === 0) { showStatus('error', 'Select at least one field.'); return; }

    showStatus('info', 'Loading preview...');
    showProgress();
    try {
      const data = await readSSEStream(API + '/api/preview-stream', { ...creds, selectedFields: fields });
      renderPreview(data.headers, data.preview, data.totalApps);
      showStatus('success', `Preview: ${data.totalApps} app(s), ${data.totalFields} field(s).`);
    } catch (err) {
      showStatus('error', err.message || 'Preview failed.');
    } finally {
      clearProgress();
    }
  }

  // ── SSE Stream Reader ──
  function readSSEStream(url, body) {
    return new Promise((resolve, reject) => {
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }).then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = '';

        function processChunk() {
          reader.read().then(({ done, value }) => {
            if (done) {
              reject(new Error('Stream ended without result'));
              return;
            }
            buffer += decoder.decode(value, { stream: true });

            // Process complete lines
            const lines = buffer.split('\n');
            buffer = lines.pop(); // Keep incomplete line

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) {
                currentEvent = '';
                continue;
              }
              if (trimmed.startsWith('event:')) {
                currentEvent = trimmed.substring(6).trim();
                continue;
              }
              if (trimmed.startsWith('data:')) {
                const dataStr = trimmed.substring(5).trim();
                try {
                  const parsed = JSON.parse(dataStr);
                  if (currentEvent === 'progress') {
                    updateProgress(parsed);
                  } else if (currentEvent === 'error') {
                    reject(new Error(parsed.error || 'Server error'));
                    return;
                  } else if (currentEvent === 'result') {
                    resolve(parsed);
                    return;
                  }
                } catch (e) {
                  console.warn('SSE parse error:', e, dataStr);
                }
              }
            }

            processChunk();
          }).catch(reject);
        }

        processChunk();
      }).catch(reject);
    });
  }

  // ── Progress UI ──
  const PHASE_LABELS = {
    1: 'Validating Credentials',
    2: 'Fetching Data',
    3: 'Extracting Fields',
    4: 'Generating Output',
    5: 'Complete'
  };

  function showProgress() {
    // Remove existing
    clearProgress();
    const panel = document.createElement('div');
    panel.id = 'progress-panel';
    panel.className = 'progress-panel';
    panel.innerHTML = `
      <div class="progress-header">Processing...</div>
      <div class="progress-bar-container">
        <div class="progress-bar" id="progress-bar" style="width:0%"></div>
      </div>
      <div class="progress-steps" id="progress-steps"></div>
      <div class="progress-message" id="progress-message">Initializing...</div>
    `;
    const status = $('#status');
    if (status) status.parentNode.insertBefore(panel, status);
  }

  function updateProgress(data) {
    const bar = $('#progress-bar');
    const msg = $('#progress-message');
    const steps = $('#progress-steps');

    if (data.phase && data.totalPhases) {
      const pct = Math.round((data.phase / data.totalPhases) * 100);
      if (bar) bar.style.width = pct + '%';

      // Update steps
      if (steps) {
        let html = '';
        for (let i = 1; i <= data.totalPhases; i++) {
          const label = PHASE_LABELS[i] || `Step ${i}`;
          const cls = i < data.phase ? 'done' : i === data.phase ? 'active' : '';
          html += `<div class="progress-step ${cls}">
            <span class="step-dot">${i < data.phase ? '✓' : i}</span>
            <span class="step-label">${label}</span>
          </div>`;
        }
        steps.innerHTML = html;
      }
    }

    if (msg && data.message) {
      msg.textContent = data.message;
    }
  }

  function clearProgress() {
    const panel = $('#progress-panel');
    if (panel) panel.remove();
  }

  // ── Preview Render ──
  function renderPreview(headers, rows, totalApps) {
    const thead = $('#preview-thead');
    const tbody = $('#preview-tbody');
    const modal = $('#preview-modal');
    if (!thead || !tbody || !modal) return;

    thead.innerHTML = '<tr>' + headers.map(h => `<th>${h.label}</th>`).join('') + '</tr>';
    tbody.innerHTML = rows.map(row =>
      '<tr>' + headers.map(h => `<td>${row[h.key] !== undefined ? row[h.key] : ''}</td>`).join('') + '</tr>'
    ).join('');

    // Show total count note
    if (rows.length < totalApps) {
      tbody.innerHTML += `<tr><td colspan="${headers.length}" style="text-align:center;color:#888;font-style:italic">
        Showing ${rows.length} of ${totalApps} applications
      </td></tr>`;
    }

    modal.style.display = 'flex';
  }

  // ── Status ──
  function showStatus(type, message) {
    const el = $('#status');
    if (!el) return;
    const colors = { success: '#27ae60', error: '#e74c3c', info: '#3498db' };
    const icons  = { success: '✅', error: '❌', info: 'ℹ️' };
    el.innerHTML = `<div style="margin-top:12px;padding:10px 14px;border-radius:8px;background:${colors[type]}15;
      color:${colors[type]};border:1px solid ${colors[type]}33;font-size:0.9em;">
      ${icons[type] || ''} ${message}
    </div>`;
    if (type === 'info') setTimeout(() => { if (el.textContent.includes(message)) el.innerHTML = ''; }, 10000);
  }

})();
