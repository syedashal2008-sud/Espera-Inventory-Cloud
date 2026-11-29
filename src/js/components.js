// Shared formatting, escaping, status rendering, CSV export, and toast helpers

import { icon } from './icons.js';

export function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function fmtNum(n) {
  return Number(n || 0).toLocaleString('en-US');
}

export function fmtCurrency(n) {
  return Number(n || 0).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: n >= 1000 ? 0 : 2,
  });
}

export function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function fmtRelative(iso) {
  if (!iso) return '—';
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return fmtDate(iso);
}

// Unboxed semantic status rendering (never hue-only: always icon/symbol + explicit label)
export function renderStatusLabel(status) {
  const s = String(status || '').toLowerCase();
  if (['healthy', 'operational', 'completed', 'inbound', 'transfer in'].includes(s)) {
    return `<span class="status-text status-nominal">${icon('check', 13)}<span>${esc(status)}</span></span>`;
  }
  if (['low stock', 'low', 'near capacity', 'pending', 'in transit', 'adjustment'].includes(s)) {
    return `<span class="status-text status-warning">${icon('alert', 13)}<span>${esc(status)}</span></span>`;
  }
  if (['critical', 'out of stock', 'cancelled', 'outbound', 'transfer out'].includes(s)) {
    const ic = s === 'outbound' || s === 'transfer out' ? icon('arrowUpRight', 13) : icon('alert', 13);
    const cls = s === 'outbound' || s === 'transfer out' ? 'status-neutral' : 'status-critical';
    return `<span class="status-text ${cls}">${ic}<span>${esc(status)}</span></span>`;
  }
  return `<span class="status-text status-info"><span>${esc(status)}</span></span>`;
}

export function renderEmptyState({ title, description, actionLabel, actionAttr }) {
  return `
    <div class="empty-state">
      <div style="color: var(--text-muted);">${icon('boxes', 28)}</div>
      <div class="empty-state-title">${esc(title)}</div>
      <div class="empty-state-desc">${esc(description)}</div>
      ${
        actionLabel
          ? `<button type="button" class="btn btn-primary btn-sm" ${actionAttr}>${esc(actionLabel)}</button>`
          : ''
      }
    </div>
  `;
}

export function exportToCsv(filename, headers, rows) {
  const escapeCell = (val) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replaceAll('"', '""')}"`;
    }
    return str;
  };
  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function showToast(message, tone = 'info') {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = 'toast';
  const color =
    tone === 'success'
      ? '#4ade80'
      : tone === 'warning'
        ? '#fbbf24'
        : tone === 'danger'
          ? '#f87171'
          : '#60a5fa';
  el.innerHTML = `
    <div class="toast-left">
      <span style="color:${color}; display:inline-flex;">${icon(tone === 'danger' || tone === 'warning' ? 'alert' : 'check', 15)}</span>
      <span>${esc(message)}</span>
    </div>
    <button type="button" class="modal-close-btn" style="color:#94a3b8;width:24px;height:24px;" aria-label="Dismiss notification">
      ${icon('close', 14)}
    </button>
  `;
  const closeBtn = el.querySelector('button');
  const remove = () => {
    if (el.parentNode) el.parentNode.removeChild(el);
  };
  closeBtn.addEventListener('click', remove);
  stack.appendChild(el);
  setTimeout(remove, 4200);
}
