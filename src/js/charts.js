// Pure SVG responsive data visualization renderers with interactive tooltip metadata

import { esc, fmtCurrency, fmtNum } from './components.js';

export function renderWarehouseCapacityChart(warehouseStats) {
  if (!warehouseStats.length) return '';

  const width = 640;
  const height = 248;
  const pad = { top: 18, right: 20, bottom: 44, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(
    1000,
    ...warehouseStats.map((s) => Math.max(s.warehouse.capacity, s.totalUnits))
  );
  const yTicks = 4;
  const step = Math.ceil(maxVal / yTicks / 500) * 500;
  const yMax = step * yTicks;

  const gridLines = [];
  for (let i = 0; i <= yTicks; i++) {
    const val = i * step;
    const y = pad.top + plotH - (val / yMax) * plotH;
    gridLines.push(`
      <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />
      <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b" font-family="JetBrains Mono, monospace">${val >= 1000 ? `${(val / 1000).toFixed(1).replace(/\.0$/, '')}k` : val}</text>
    `);
  }

  const groupW = plotW / warehouseStats.length;
  const barW = Math.min(28, Math.max(16, groupW * 0.26));
  const gap = 6;

  const bars = warehouseStats
    .map((s, idx) => {
      const cx = pad.left + idx * groupW + groupW / 2;
      const capH = (s.warehouse.capacity / yMax) * plotH;
      const stkH = (s.totalUnits / yMax) * plotH;
      const capY = pad.top + plotH - capH;
      const stkY = pad.top + plotH - stkH;
      const fillColor =
        s.utilizationPct >= 85 ? '#dc2626' : s.utilizationPct >= 70 ? '#d97706' : '#2563eb';

      const tooltipHtml = `<strong>${esc(s.warehouse.name)}</strong><br/>Stock: ${fmtNum(s.totalUnits)} units<br/>Capacity: ${fmtNum(s.warehouse.capacity)} units (${s.utilizationPct}%)<br/>Value: ${fmtCurrency(s.totalValue)}`;

      return `
        <g data-tooltip="${esc(tooltipHtml)}" style="cursor:pointer;">
          <rect x="${cx - barW - gap / 2}" y="${capY}" width="${barW}" height="${capH}" rx="3" fill="#e2e8f0" />
          <rect x="${cx + gap / 2}" y="${stkY}" width="${barW}" height="${stkH}" rx="3" fill="${fillColor}" />
          <text x="${cx}" y="${height - 20}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155" font-family="JetBrains Mono, monospace">${esc(s.warehouse.id.replace('WH-', ''))}</text>
          <text x="${cx}" y="${height - 6}" text-anchor="middle" font-size="10.5" fill="#64748b">${s.utilizationPct}% used</text>
        </g>
      `;
    })
    .join('');

  return `
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-swatch" style="background:#e2e8f0;"></span>Facility Capacity</span>
      <span class="legend-item"><span class="legend-swatch" style="background:#2563eb;"></span>Available Stock (&lt;70%)</span>
      <span class="legend-item"><span class="legend-swatch" style="background:#d97706;"></span>High Utilization (70–84%)</span>
      <span class="legend-item"><span class="legend-swatch" style="background:#dc2626;"></span>Near Cap (&ge;85%)</span>
    </div>
    <div class="chart-container">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Warehouse capacity versus current available stock">
        ${gridLines.join('')}
        ${bars}
      </svg>
    </div>
  `;
}

export function renderMovementVelocityChart(movements, days = 7) {
  const width = 620;
  const height = 248;
  const pad = { top: 18, right: 16, bottom: 38, left: 44 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  // Build day buckets
  const buckets = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400 * 1000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    buckets.push({ key, label, inbound: 0, outbound: 0, transfers: 0 });
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));
  for (const m of movements) {
    const key = String(m.timestamp || '').slice(0, 10);
    const b = bucketMap.get(key);
    if (!b) continue;
    if (m.type === 'Inbound') b.inbound += Number(m.qty || 0);
    else if (m.type === 'Outbound') b.outbound += Number(m.qty || 0);
    else if (m.type === 'Transfer In' || m.type === 'Transfer Out') b.transfers += Number(m.qty || 0);
  }

  const maxVal = Math.max(
    100,
    ...buckets.map((b) => Math.max(b.inbound, b.outbound, b.transfers))
  );
  const yTicks = 4;
  const step = Math.ceil(maxVal / yTicks / 50) * 50;
  const yMax = step * yTicks;

  const gridLines = [];
  for (let i = 0; i <= yTicks; i++) {
    const val = i * step;
    const y = pad.top + plotH - (val / yMax) * plotH;
    gridLines.push(`
      <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />
      <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b" font-family="JetBrains Mono, monospace">${val}</text>
    `);
  }

  const groupW = plotW / buckets.length;
  const barW = Math.max(5, Math.min(14, (groupW - 8) / 3));

  const labelInterval = days > 10 ? 2 : 1;

  const groups = buckets
    .map((b, i) => {
      const cx = pad.left + i * groupW + groupW / 2;
      const inH = (b.inbound / yMax) * plotH;
      const outH = (b.outbound / yMax) * plotH;
      const trfH = (b.transfers / yMax) * plotH;

      const tooltipHtml = `<strong>${esc(b.label)}</strong><br/>Inbound: ${fmtNum(b.inbound)} units<br/>Outbound: ${fmtNum(b.outbound)} units<br/>Transfers: ${fmtNum(b.transfers)} units`;

      return `
        <g data-tooltip="${esc(tooltipHtml)}" style="cursor:pointer;">
          <rect x="${cx - barW * 1.6}" y="${pad.top + plotH - inH}" width="${barW}" height="${Math.max(2, inH)}" rx="2" fill="#16a34a" opacity="${b.inbound ? 0.92 : 0.18}" />
          <rect x="${cx - barW * 0.5}" y="${pad.top + plotH - outH}" width="${barW}" height="${Math.max(2, outH)}" rx="2" fill="#2563eb" opacity="${b.outbound ? 0.92 : 0.18}" />
          <rect x="${cx + barW * 0.6}" y="${pad.top + plotH - trfH}" width="${barW}" height="${Math.max(2, trfH)}" rx="2" fill="#d97706" opacity="${b.transfers ? 0.92 : 0.18}" />
          ${
            i % labelInterval === 0
              ? `<text x="${cx}" y="${height - 12}" text-anchor="middle" font-size="10.5" fill="#64748b">${esc(b.label)}</text>`
              : ''
          }
        </g>
      `;
    })
    .join('');

  return `
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-swatch" style="background:#16a34a;"></span>Inbound Receipts</span>
      <span class="legend-item"><span class="legend-swatch" style="background:#2563eb;"></span>Outbound Dispatches</span>
      <span class="legend-item"><span class="legend-swatch" style="background:#d97706;"></span>Warehouse Transfers</span>
    </div>
    <div class="chart-container">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Inbound, outbound, and transfer stock movement velocity">
        ${gridLines.join('')}
        ${groups}
      </svg>
    </div>
  `;
}

export function renderCategoryDistribution(products, getTotalStock) {
  const byCategory = new Map();
  let grandValue = 0;

  for (const p of products) {
    const qty = getTotalStock(p.sku);
    const val = qty * p.unitCost;
    grandValue += val;
    const prev = byCategory.get(p.category) || { category: p.category, qty: 0, value: 0, skus: 0 };
    prev.qty += qty;
    prev.value += val;
    prev.skus += 1;
    byCategory.set(p.category, prev);
  }

  const rows = [...byCategory.values()].sort((a, b) => b.value - a.value);
  const colors = ['#2563eb', '#0f766e', '#d97706', '#4f46e5', '#64748b'];

  return `
    <div class="category-list">
      ${rows
        .map((row, i) => {
          const pct = grandValue > 0 ? Math.round((row.value / grandValue) * 100) : 0;
          return `
            <div class="category-row">
              <div class="category-row-top">
                <span class="cell-primary">${esc(row.category)}</span>
                <span class="font-mono" style="font-size:12.5px; color:var(--text-secondary);">
                  ${fmtCurrency(row.value)} · ${pct}%
                </span>
              </div>
              <div class="capacity-bar-track">
                <div class="capacity-bar-fill" style="width:${pct}%; background:${colors[i % colors.length]};"></div>
              </div>
              <div class="cell-meta">
                <span>${row.skus} SKUs</span>
                <span aria-hidden="true">·</span>
                <span class="tabular-nums">${fmtNum(row.qty)} units on hand</span>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}
