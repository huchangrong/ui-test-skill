import { UIHealthReport, Defect, DefectLocation, DefectContext, DefectEvidence } from '../types/report';

interface DiffImageSet {
  before: string;
  after: string;
  diff: string;
}

interface InteractiveReportOptions {
  screenshots?: Record<string, string>;
  diffImages?: Record<string, DiffImageSet>;
}

function formatLocation(location?: DefectLocation): string {
  if (!location) return '';
  const parts: string[] = [];
  if (location.selector) parts.push(`<span class="loc-selector">${esc(location.selector)}</span>`);
  if (location.file_path) {
    let ref = esc(location.file_path);
    if (location.line) ref += `:${location.line}`;
    if (location.column) ref += `:${location.column}`;
    parts.push(`<span class="loc-file">${ref}</span>`);
  }
  if (location.url && !location.file_path) parts.push(`<span class="loc-url">${esc(location.url)}</span>`);
  if (location.function_name) parts.push(`<span class="loc-fn">${esc(location.function_name)}()</span>`);
  return parts.join(' ');
}

function renderContext(context?: DefectContext): string {
  if (!context) return '';
  const sections: string[] = [];

  if (context.environment) {
    const envParts: string[] = [];
    if (context.environment.browser) envParts.push(`Browser: ${esc(context.environment.browser)}`);
    if (context.environment.viewport) envParts.push(`Viewport: ${esc(context.environment.viewport)}`);
    if (context.environment.url) envParts.push(`URL: ${esc(context.environment.url)}`);
    if (context.environment.device) envParts.push(`Device: ${esc(context.environment.device)}`);
    if (envParts.length > 0) sections.push(`<div class="ctx-env">${envParts.join(' | ')}</div>`);
  }

  if (context.input_parameters && Object.keys(context.input_parameters).length > 0) {
    const params = Object.entries(context.input_parameters)
      .map(([k, v]) => `<code>${esc(k)}</code>: ${esc(String(v))}`)
      .join(', ');
    sections.push(`<div class="ctx-params"><strong>Input:</strong> ${params}</div>`);
  }

  if (context.comparison) {
    sections.push(`<div class="ctx-comparison">
      <div class="ctx-expected">Expected: ${esc(context.comparison.expected || 'N/A')}</div>
      <div class="ctx-actual">Actual: ${esc(context.comparison.actual || 'N/A')}</div>
    </div>`);
  }

  if (context.source_capability) {
    sections.push(`<div class="ctx-source">Source: <code>${esc(context.source_capability)}</code></div>`);
  }

  if (context.test_case) {
    sections.push(`<div class="ctx-testcase">Test case: <code>${esc(context.test_case)}</code></div>`);
  }

  if (sections.length === 0) return '';
  return `<div class="defect-context">${sections.join('')}</div>`;
}

function renderEvidence(evidence?: DefectEvidence): string {
  if (!evidence) return '';
  const items: string[] = [];

  if (evidence.screenshot_before) {
    items.push(`<div class="evidence-thumb" onclick="zoomImage('${esc(evidence.screenshot_before)}')"><img src="${esc(evidence.screenshot_before)}" alt="Before" loading="lazy"><div class="caption">Before</div></div>`);
  }
  if (evidence.screenshot_after) {
    items.push(`<div class="evidence-thumb" onclick="zoomImage('${esc(evidence.screenshot_after)}')"><img src="${esc(evidence.screenshot_after)}" alt="After" loading="lazy"><div class="caption">After</div></div>`);
  }
  if (evidence.diff_image) {
    items.push(`<div class="evidence-thumb" onclick="zoomImage('${esc(evidence.diff_image)}')"><img src="${esc(evidence.diff_image)}" alt="Diff" loading="lazy"><div class="caption">Diff</div></div>`);
  }
  if (evidence.dom_snippet) {
    const snippet = evidence.dom_snippet.length > 200 ? evidence.dom_snippet.substring(0, 200) + '...' : evidence.dom_snippet;
    items.push(`<div class="evidence-dom"><pre><code>${esc(snippet)}</code></pre></div>`);
  }

  if (items.length === 0) return '';
  return `<div class="defect-evidence">${items.join('')}</div>`;
}

function esc(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function generateInteractiveHTMLReport(
  report: UIHealthReport,
  options?: InteractiveReportOptions
): string {
  const screenshots = options?.screenshots || {};
  const diffImages = options?.diffImages || {};
  const defects = report.defects || [];
  const actions = report.actions || [];
  const metrics = report.metrics || {};
  const telemetry = report.telemetry || {};
  const environment = report.environment || {};

  const severityColor: Record<string, string> = {
    critical: '#dc2626', high: '#ea580c', medium: '#ca8a04', low: '#16a34a',
  };
  const statusColor: Record<string, string> = { OK: '#16a34a', WARNING: '#ca8a04', ERROR: '#dc2626' };
  const scoreColor = report.health_score >= 80 ? '#16a34a' : report.health_score >= 50 ? '#ca8a04' : '#dc2626';
  const gaugeOffset = 251.2 - (251.2 * report.health_score / 100);

  const defectsJson = JSON.stringify(defects).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  const screenshotsJson = JSON.stringify(screenshots).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  const diffImagesJson = JSON.stringify(diffImages).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');

  const defectTypes = [...new Set(defects.map(d => d.type))];
  const defectSubTypes = [...new Set(defects.filter(d => d.sub_type).map(d => d.sub_type!))];

  const defectsHtml = defects.map(d => `
<div class="defect-item" data-severity="${d.severity}" data-type="${d.type}" data-subtype="${d.sub_type || ''}">
<span class="severity-badge" style="background:${severityColor[d.severity]}">${d.severity.toUpperCase()}</span>
<span class="defect-type">${d.type}${d.sub_type ? `<span class="subtype-badge">${d.sub_type}</span>` : ''}</span>
<div class="defect-info">
<div class="defect-desc">${d.description}</div>
${d.location ? `<div class="defect-location">${formatLocation(d.location)}</div>` : ''}
${renderContext(d.context)}
${renderEvidence(d.evidence)}
${d.ai_assisted ? '<div style="font-size:.6875rem;color:var(--accent);margin-top:4px">AI Assisted</div>' : ''}
</div>
</div>`).join('');

  const actionsHtml = actions.map(a => `
<div class="action-item">
<div class="action-header">
<span class="action-type ${a.type}">${a.type.replace('_', ' ').toUpperCase()}</span>
${a.confidence != null ? `<span style="font-size:.75rem;color:var(--text2)">Confidence: ${Math.round(a.confidence * 100)}%</span>` : ''}
</div>
<div class="action-desc">${a.description}</div>
${a.suggested_fix ? `<div class="action-fix">${a.suggested_fix}</div>` : ''}
${a.confidence != null ? `<div class="confidence-bar"><div class="confidence-fill" style="width:${a.confidence * 100}%"></div></div>` : ''}
</div>`).join('');

  const metricsHtml = Object.entries(metrics).map(([k, v]) => `
<div class="metric-item">
<div class="metric-value">${typeof v === 'number' ? (v < 1 ? v.toFixed(3) : v.toFixed(1)) : v}</div>
<div class="metric-name">${k}</div>
</div>`).join('');

  const envRows = [
    environment.name ? `<tr><td>Name</td><td>${environment.name}</td></tr>` : '',
    environment.base_url ? `<tr><td>Base URL</td><td>${environment.base_url}</td></tr>` : '',
    environment.browser ? `<tr><td>Browser</td><td>${environment.browser}</td></tr>` : '',
    environment.viewport ? `<tr><td>Viewport</td><td>${environment.viewport}</td></tr>` : '',
  ].filter(Boolean).join('');

  const diffSectionsHtml = Object.entries(diffImages).map(([key, imgs]) => `
<div class="diff-section">
<h3>${key}</h3>
<div class="comparison-container" onmousedown="startCompare(event,this)" ontouchstart="startCompare(event,this)">
<img src="${imgs.before}" alt="Before" draggable="false">
<div class="comparison-after">
<img src="${imgs.after}" alt="After" draggable="false">
</div>
<div class="comparison-slider"></div>
</div>
<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">
<div class="screenshot-card">
<img src="${imgs.before}" alt="Before" onclick="zoomImage(this.src)">
<div class="caption">Before</div>
</div>
<div class="screenshot-card">
<img src="${imgs.after}" alt="After" onclick="zoomImage(this.src)">
<div class="caption">After</div>
</div>
<div class="screenshot-card" style="position:relative">
<img src="${imgs.diff}" alt="Diff" onclick="zoomImage(this.src)">
<div class="caption">Diff (click to annotate)</div>
<div class="annotation-layer" id="annotation-${key.replace(/[^a-zA-Z0-9]/g,'_')}" onclick="addAnnotation(event,this)"></div>
</div>
</div>
</div>`).join('');

  const screenshotsHtml = Object.entries(screenshots).map(([key, src]) => `
<div class="screenshot-card">
<img src="${src}" alt="${key}" onclick="zoomImage(this.src)">
<div class="caption">${key}</div>
</div>`).join('');

  const telemetryPhases = telemetry.phases
    ? `<div style="margin-bottom:12px"><strong>Phases:</strong><pre style="font-size:.8125rem;background:var(--bg);padding:12px;border-radius:var(--radius);border:1px solid var(--border);overflow-x:auto">${JSON.stringify(telemetry.phases, null, 2)}</pre></div>` : '';
  const telemetryAiUsage = telemetry.ai_usage && Object.keys(telemetry.ai_usage).length > 0
    ? `<div style="margin-bottom:12px"><strong>AI Usage:</strong><pre style="font-size:.8125rem;background:var(--bg);padding:12px;border-radius:var(--radius);border:1px solid var(--border);overflow-x:auto">${JSON.stringify(telemetry.ai_usage, null, 2)}</pre></div>` : '';
  const telemetrySelectorStats = telemetry.selector_stats && Object.keys(telemetry.selector_stats).length > 0
    ? `<div style="margin-bottom:12px"><strong>Selector Stats:</strong><pre style="font-size:.8125rem;background:var(--bg);padding:12px;border-radius:var(--radius);border:1px solid var(--border);overflow-x:auto">${JSON.stringify(telemetry.selector_stats, null, 2)}</pre></div>` : '';
  const telemetryMemory = telemetry.memory_peak_mb != null
    ? `<div><strong>Memory Peak:</strong> ${telemetry.memory_peak_mb} MB</div>` : '';

  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>UI Health Report - ${report.run_id}</title>
<style>
:root{--bg:#ffffff;--surface:#f8fafc;--surface2:#f1f5f9;--text:#0f172a;--text2:#475569;--border:#e2e8f0;--accent:#3b82f6;--accent2:#2563eb;--radius:8px;--shadow:0 1px 3px rgba(0,0,0,.1)}
[data-theme="dark"]{--bg:#0f172a;--surface:#1e293b;--surface2:#334155;--text:#f1f5f9;--text2:#94a3b8;--border:#475569;--accent:#60a5fa;--accent2:#3b82f6}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:var(--bg);color:var(--text);line-height:1.6;transition:background .3s,color .3s}
.container{max-width:1200px;margin:0 auto;padding:24px}
header{display:flex;justify-content:space-between;align-items:center;padding:16px 24px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);margin-bottom:24px}
header h1{font-size:1.25rem;font-weight:700}
.header-actions{display:flex;gap:8px;align-items:center}
.btn{padding:8px 16px;border:1px solid var(--border);border-radius:var(--radius);background:var(--surface);color:var(--text);cursor:pointer;font-size:.875rem;transition:all .2s}
.btn:hover{background:var(--surface2);border-color:var(--accent)}
.btn-primary{background:var(--accent);color:#fff;border-color:var(--accent)}
.btn-primary:hover{background:var(--accent2)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin-bottom:24px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:20px;transition:box-shadow .2s}
.card:hover{box-shadow:var(--shadow)}
.card h2{font-size:1rem;font-weight:600;margin-bottom:12px;color:var(--text2)}
.gauge-container{display:flex;flex-direction:column;align-items:center;padding:16px 0}
.gauge{position:relative;width:180px;height:100px;overflow:hidden}
.gauge svg{width:180px;height:100px}
.gauge-label{position:absolute;bottom:0;left:50%;transform:translateX(-50%);font-size:2rem;font-weight:800;color:${scoreColor}}
.gauge-sublabel{font-size:.75rem;color:var(--text2);margin-top:4px}
.section{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);margin-bottom:24px;overflow:hidden}
.section-header{display:flex;justify-content:space-between;align-items:center;padding:16px 20px;border-bottom:1px solid var(--border);cursor:pointer;user-select:none}
.section-header h2{font-size:1rem;font-weight:600}
.section-header .chevron{transition:transform .2s;font-size:.75rem;color:var(--text2)}
.section-header.collapsed .chevron{transform:rotate(-90deg)}
.section-body{padding:20px}
.section-body.hidden{display:none}
.filter-bar{display:flex;gap:8px;align-items:center;margin-bottom:16px;flex-wrap:wrap}
.filter-bar select,.filter-bar input{padding:6px 12px;border:1px solid var(--border);border-radius:var(--radius);background:var(--bg);color:var(--text);font-size:.875rem}
.defect-list{display:flex;flex-direction:column;gap:8px}
.defect-item{display:flex;align-items:flex-start;gap:12px;padding:12px;border:1px solid var(--border);border-radius:var(--radius);background:var(--bg);flex-wrap:wrap}
.severity-badge{padding:2px 8px;border-radius:4px;font-size:.75rem;font-weight:600;color:#fff;white-space:nowrap;min-width:64px;text-align:center}
.defect-type{font-weight:600;font-size:.875rem;margin-right:4px}
.subtype-badge{font-size:.6875rem;font-weight:400;background:var(--surface2);color:var(--text2);padding:1px 6px;border-radius:3px;margin-left:4px}
.defect-info{flex:1;min-width:0}
.defect-desc{font-size:.8125rem;color:var(--text2);margin-top:2px}
.defect-location{font-size:.75rem;color:var(--text2);margin-top:4px;font-family:monospace}
.loc-selector{background:var(--surface2);padding:1px 4px;border-radius:3px}
.loc-file,.loc-url,.loc-fn{color:var(--accent)}
.defect-context{margin-top:6px;padding:8px;background:var(--surface);border-radius:4px;font-size:.75rem;color:var(--text2)}
.ctx-env,.ctx-params,.ctx-source,.ctx-testcase{margin-bottom:2px}
.ctx-comparison{display:flex;gap:16px;margin-top:2px}
.ctx-expected{color:#16a34a}
.ctx-actual{color:#dc2626}
.defect-evidence{display:flex;gap:8px;margin-top:6px;flex-wrap:wrap}
.evidence-thumb{width:120px;border:1px solid var(--border);border-radius:4px;overflow:hidden;cursor:zoom-in}
.evidence-thumb img{width:100%;display:block}
.evidence-thumb .caption{padding:2px 4px;font-size:.625rem;text-align:center;background:var(--surface2)}
.evidence-dom{flex:1;min-width:200px}
.evidence-dom pre{background:var(--surface2);padding:6px;border-radius:4px;font-size:.6875rem;overflow-x:auto}
.action-list{display:flex;flex-direction:column;gap:8px}
.action-item{padding:12px;border:1px solid var(--border);border-radius:var(--radius);background:var(--bg)}
.action-header{display:flex;justify-content:space-between;align-items:center}
.action-type{font-size:.75rem;font-weight:600;padding:2px 8px;border-radius:4px}
.action-type.auto_fixable{background:#dcfce7;color:#166534}
.action-type.needs_human{background:#fef3c7;color:#92400e}
.action-desc{font-size:.875rem;margin-top:8px}
.action-fix{font-size:.8125rem;color:var(--text2);margin-top:4px;font-family:monospace;background:var(--surface2);padding:8px;border-radius:4px}
.confidence-bar{height:4px;background:var(--border);border-radius:2px;margin-top:8px;overflow:hidden}
.confidence-fill{height:100%;background:var(--accent);border-radius:2px;transition:width .5s}
.screenshot-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
.screenshot-card{border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;background:var(--bg)}
.screenshot-card img{width:100%;display:block;cursor:zoom-in}
.screenshot-card .caption{padding:8px 12px;font-size:.8125rem;color:var(--text2);background:var(--surface)}
.comparison-container{position:relative;width:100%;overflow:hidden;border:1px solid var(--border);border-radius:var(--radius);cursor:col-resize;user-select:none;margin-bottom:16px}
.comparison-container img{display:block;width:100%;height:auto}
.comparison-after{position:absolute;top:0;left:0;width:50%;height:100%;overflow:hidden}
.comparison-after img{width:200%;max-width:none}
.comparison-slider{position:absolute;top:0;left:50%;width:3px;height:100%;background:#fff;transform:translateX(-50%);z-index:2;pointer-events:none}
.comparison-slider::after{content:'';position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:32px;height:32px;background:#fff;border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,.3)}
.annotation-layer{position:absolute;top:0;left:0;width:100%;height:100%;z-index:3;cursor:crosshair}
.annotation-layer .marker{position:absolute;width:20px;height:20px;border:2px solid #dc2626;border-radius:50%;transform:translate(-50%,-50%);pointer-events:none}
.annotation-layer .marker::after{content:attr(data-label);position:absolute;top:-22px;left:50%;transform:translateX(-50%);font-size:10px;background:#dc2626;color:#fff;padding:1px 4px;border-radius:2px;white-space:nowrap}
.diff-section{margin-bottom:16px}
.diff-section h3{font-size:.875rem;font-weight:600;margin-bottom:8px}
.zoom-overlay{display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,.85);z-index:1000;cursor:zoom-out;align-items:center;justify-content:center}
.zoom-overlay.active{display:flex}
.zoom-overlay img{max-width:95%;max-height:95%;object-fit:contain}
.metric-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px}
.metric-item{text-align:center;padding:12px;background:var(--bg);border:1px solid var(--border);border-radius:var(--radius)}
.metric-value{font-size:1.5rem;font-weight:700;color:var(--accent)}
.metric-name{font-size:.75rem;color:var(--text2);margin-top:4px}
.env-table{width:100%;border-collapse:collapse}
.env-table td{padding:8px 12px;border-bottom:1px solid var(--border);font-size:.875rem}
.env-table td:first-child{font-weight:600;color:var(--text2);width:140px}
@media print{.btn,.filter-bar,.header-actions{display:none!important}.section-body.hidden{display:block!important}.section-body{display:block!important}header{box-shadow:none}}
@keyframes gaugeAnim{from{stroke-dashoffset:251.2}to{stroke-dashoffset:var(--target-offset)}}
</style>
</head>
<body>
<div class="container">
<header>
<h1>UI Health Report</h1>
<div class="header-actions">
<button class="btn" onclick="toggleTheme()" id="themeBtn">Dark Mode</button>
<button class="btn btn-primary" onclick="window.print()">Export PDF</button>
</div>
</header>

<div class="grid">
<div class="card">
<h2>Health Score</h2>
<div class="gauge-container">
<div class="gauge">
<svg viewBox="0 0 180 100">
<path d="M 10 90 A 80 80 0 0 1 170 90" fill="none" stroke="var(--border)" stroke-width="12" stroke-linecap="round"/>
<path id="gaugeArc" d="M 10 90 A 80 80 0 0 1 170 90" fill="none" stroke="${scoreColor}" stroke-width="12" stroke-linecap="round" stroke-dasharray="251.2" stroke-dashoffset="251.2" style="--target-offset:${gaugeOffset};animation:gaugeAnim 1.5s ease-out forwards"/>
</svg>
<div class="gauge-label">${report.health_score}</div>
</div>
<div class="gauge-sublabel">out of 100</div>
</div>
</div>

<div class="card">
<h2>Status</h2>
<div style="display:flex;flex-direction:column;gap:8px">
<div style="display:flex;align-items:center;gap:8px">
<span style="width:12px;height:12px;border-radius:50%;background:${statusColor[report.status]}"></span>
<span style="font-weight:700;font-size:1.125rem">${report.status}</span>
</div>
<div style="font-size:.8125rem;color:var(--text2)">Run: ${report.run_id}</div>
<div style="font-size:.8125rem;color:var(--text2)">${new Date(report.timestamp).toISOString()}</div>
${report.degradation_level != null ? `<div style="font-size:.8125rem;color:var(--text2)">Degradation Level: ${report.degradation_level}</div>` : ''}
</div>
</div>

<div class="card">
<h2>Environment</h2>
<table class="env-table">
${envRows}
</table>
</div>

<div class="card">
<h2>Metrics</h2>
<div class="metric-grid">
${metricsHtml}
</div>
</div>
</div>

<div class="section">
<div class="section-header" onclick="toggleSection(this)">
<h2>Defects (${defects.length})</h2>
<span class="chevron">&#9660;</span>
</div>
<div class="section-body">
<div class="filter-bar">
<label style="font-size:.875rem;color:var(--text2)">Severity:</label>
<select id="severityFilter" onchange="filterDefects()">
<option value="all">All</option>
<option value="critical">Critical</option>
<option value="high">High</option>
<option value="medium">Medium</option>
<option value="low">Low</option>
</select>
<label style="font-size:.875rem;color:var(--text2);margin-left:8px">Type:</label>
<select id="typeFilter" onchange="filterDefects()">
<option value="all">All</option>
${defectTypes.map(t => `<option value="${t}">${t}</option>`).join('')}
</select>
${defectSubTypes.length > 0 ? `<label style="font-size:.875rem;color:var(--text2);margin-left:8px">Sub-type:</label>
<select id="subtypeFilter" onchange="filterDefects()">
<option value="all">All</option>
${defectSubTypes.map(s => `<option value="${s}">${s}</option>`).join('')}
</select>` : ''}
</div>
<div class="defect-list" id="defectList">
${defectsHtml}
</div>
</div>
</div>

<div class="section">
<div class="section-header" onclick="toggleSection(this)">
<h2>Actions (${actions.length})</h2>
<span class="chevron">&#9660;</span>
</div>
<div class="section-body">
<div class="action-list">
${actionsHtml}
</div>
</div>
</div>

${Object.keys(diffImages).length > 0 ? `
<div class="section">
<div class="section-header" onclick="toggleSection(this)">
<h2>Visual Comparison</h2>
<span class="chevron">&#9660;</span>
</div>
<div class="section-body">
${diffSectionsHtml}
</div>
</div>
` : ''}

${Object.keys(screenshots).length > 0 ? `
<div class="section">
<div class="section-header" onclick="toggleSection(this)">
<h2>Screenshots</h2>
<span class="chevron">&#9660;</span>
</div>
<div class="section-body">
<div class="screenshot-grid">
${screenshotsHtml}
</div>
</div>
</div>
` : ''}

${Object.keys(telemetry).length > 0 ? `
<div class="section">
<div class="section-header" onclick="toggleSection(this)">
<h2>Telemetry</h2>
<span class="chevron">&#9660;</span>
</div>
<div class="section-body">
${telemetryPhases}
${telemetryAiUsage}
${telemetrySelectorStats}
${telemetryMemory}
</div>
</div>
` : ''}
</div>

<div class="zoom-overlay" id="zoomOverlay" onclick="closeZoom()">
<img id="zoomImage" src="" alt="Zoomed">
</div>

<script>
(function(){
var defectsData=${defectsJson};
var screenshotsData=${screenshotsJson};
var diffImagesData=${diffImagesJson};
var annotationCounter=0;

window.toggleSection=function(header){
header.classList.toggle('collapsed');
var body=header.nextElementSibling;
body.classList.toggle('hidden');
};

window.toggleTheme=function(){
var html=document.documentElement;
var current=html.getAttribute('data-theme');
var next=current==='dark'?'light':'dark';
html.setAttribute('data-theme',next);
document.getElementById('themeBtn').textContent=next==='dark'?'Light Mode':'Dark Mode';
};

window.filterDefects=function(){
var severity=document.getElementById('severityFilter').value;
var type=document.getElementById('typeFilter').value;
var subtypeEl=document.getElementById('subtypeFilter');
var subtype=subtypeEl?subtypeEl.value:'all';
var items=document.querySelectorAll('.defect-item');
items.forEach(function(item){
var showSeverity=severity==='all'||item.getAttribute('data-severity')===severity;
var showType=type==='all'||item.getAttribute('data-type')===type;
var showSubtype=subtype==='all'||item.getAttribute('data-subtype')===subtype;
if(showSeverity&&showType&&showSubtype){
item.style.display='flex';
}else{
item.style.display='none';
}
});
};

window.startCompare=function(e,container){
e.preventDefault();
var moveHandler=function(ev){
ev.preventDefault();
var rect=container.getBoundingClientRect();
var clientX=ev.touches?ev.touches[0].clientX:ev.clientX;
var x=clientX-rect.left;
var pct=Math.max(0,Math.min(1,x/rect.width));
container.querySelector('.comparison-after').style.width=(pct*100)+'%';
container.querySelector('.comparison-slider').style.left=(pct*100)+'%';
};
var upHandler=function(){
document.removeEventListener('mousemove',moveHandler);
document.removeEventListener('mouseup',upHandler);
document.removeEventListener('touchmove',moveHandler);
document.removeEventListener('touchend',upHandler);
};
document.addEventListener('mousemove',moveHandler);
document.addEventListener('mouseup',upHandler);
document.addEventListener('touchmove',moveHandler);
document.addEventListener('touchend',upHandler);
moveHandler(e);
};

window.zoomImage=function(src){
document.getElementById('zoomImage').src=src;
document.getElementById('zoomOverlay').classList.add('active');
};

window.closeZoom=function(){
document.getElementById('zoomOverlay').classList.remove('active');
};

document.addEventListener('keydown',function(e){
if(e.key==='Escape'){closeZoom();}
});

window.addAnnotation=function(e,layer){
var rect=layer.getBoundingClientRect();
var x=((e.clientX-rect.left)/rect.width*100).toFixed(1);
var y=((e.clientY-rect.top)/rect.height*100).toFixed(1);
annotationCounter++;
var marker=document.createElement('div');
marker.className='marker';
marker.setAttribute('data-label','Note '+annotationCounter);
marker.style.left=x+'%';
marker.style.top=y+'%';
layer.appendChild(marker);
};
})();
</script>
</body>
</html>`;
}