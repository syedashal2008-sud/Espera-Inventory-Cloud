import './styles/app.css';
import { store } from './js/store.js';
import { icon } from './js/icons.js';
import { esc, fmtRelative, showToast } from './js/components.js';
import { closeDrawer, closeModal, openConfirmModal, openTransferModal } from './js/modals.js';
import { renderActiveView, uiState } from './js/views.js';

const NAV_ITEMS = [
  { group: 'Operations', id: 'overview', label: 'Overview', icon: 'dashboard' },
  { group: 'Operations', id: 'products', label: 'Products & SKUs', icon: 'package' },
  { group: 'Operations', id: 'warehouses', label: 'Warehouses', icon: 'warehouse' },
  { group: 'Operations', id: 'stock', label: 'Stock Ledger', icon: 'layers' },
  { group: 'Logistics & Governance', id: 'transfers', label: 'Transfers', icon: 'transfer' },
  { group: 'Logistics & Governance', id: 'alerts', label: 'Reorder Alerts', icon: 'alert' },
  { group: 'Logistics & Governance', id: 'reports', label: 'Stock Reports', icon: 'chart' },
  { group: 'Logistics & Governance', id: 'audit', label: 'Audit Log', icon: 'history' },
];

let notifPanelOpen = false;
let mobileSidebarOpen = false;

function buildShell() {
  const root = document.getElementById('app');
  root.innerHTML = `
    <div class="app-shell">
      <div class="sidebar-overlay" id="sidebar-overlay"></div>
      <aside class="sidebar" id="sidebar" aria-label="Primary Navigation">
        <div class="sidebar-brand">
          <a href="#overview" class="brand-lockup" id="brand-home-link">
            <span class="brand-mark">${icon('boxes', 16)}</span>
            <span>Espera Cloud</span>
          </a>
          <button type="button" class="sidebar-close-btn" id="sidebar-close-btn" aria-label="Close navigation menu">
            ${icon('close', 17)}
          </button>
        </div>

        <nav class="sidebar-nav" id="sidebar-nav"></nav>

        <div class="sidebar-footer">
          <div class="sidebar-footer-meta">
            <span>Ledger Storage</span>
            <span class="font-mono">LocalStorage</span>
          </div>
          <button type="button" class="btn-reset-demo" id="reset-demo-btn">
            ${icon('refresh', 14)}
            <span>Reset Demo Data</span>
          </button>
        </div>
      </aside>

      <div class="workspace">
        <header class="topbar">
          <div class="topbar-left">
            <button type="button" class="mobile-menu-btn" id="mobile-menu-btn" aria-label="Open navigation menu">
              ${icon('menu', 18)}
            </button>
            <div class="breadcrumb" id="topbar-breadcrumb"></div>
          </div>

          <div class="topbar-center">
            <div class="global-search-wrap">
              <span class="global-search-icon">${icon('search', 15)}</span>
              <input
                type="search"
                class="global-search-input"
                id="global-search-input"
                placeholder="Quick search SKU, transfer, or hub..."
                aria-label="Global inventory search"
              />
              <button type="button" class="global-search-clear" id="global-search-clear" hidden aria-label="Clear search">
                ${icon('close', 13)}
              </button>
            </div>
          </div>

          <div class="topbar-actions">
            <div class="notification-wrap">
              <button type="button" class="icon-btn" id="notif-toggle-btn" aria-expanded="false" aria-haspopup="true">
                ${icon('bell', 16)}
                <span class="btn-label-hide-sm">Alerts</span>
                <span class="notif-count-label" id="notif-unread-count"></span>
              </button>
              <div class="notification-panel" id="notification-panel" hidden role="region" aria-label="Inventory notifications"></div>
            </div>
            <button type="button" class="btn btn-primary" id="topbar-new-transfer">
              ${icon('transfer', 15)}
              <span class="btn-label-hide-sm">New Transfer</span>
            </button>
          </div>
        </header>

        <main class="main-content" id="main-content"></main>
      </div>
    </div>

    <div class="modal-backdrop" id="modal-backdrop" hidden>
      <div class="modal-dialog" id="modal-dialog" role="dialog" aria-modal="true"></div>
    </div>

    <div class="drawer-backdrop" id="drawer-backdrop" hidden>
      <aside class="drawer-panel" id="drawer-panel" role="dialog" aria-modal="true"></aside>
    </div>

    <div class="chart-tooltip" id="chart-tooltip" hidden></div>
    <div class="toast-stack" id="toast-stack" aria-live="polite"></div>
  `;
}

function navigate(viewId) {
  const valid = NAV_ITEMS.some((i) => i.id === viewId);
  uiState.activeView = valid ? viewId : 'overview';
  mobileSidebarOpen = false;
  syncMobileSidebar();
  renderApp();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function syncMobileSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  if (!sidebar || !overlay) return;
  sidebar.classList.toggle('is-open', mobileSidebarOpen);
  overlay.classList.toggle('is-open', mobileSidebarOpen);
}

function renderSidebarNav() {
  const nav = document.getElementById('sidebar-nav');
  const summary = store.getDashboardSummary();
  const state = store.getState();

  const counts = {
    products: state.products.length,
    warehouses: state.warehouses.length,
    transfers: summary.pendingTransfersCount || null,
    alerts: summary.alertCount || null,
  };

  const groups = ['Operations', 'Logistics & Governance'];
  nav.innerHTML = groups
    .map((group) => {
      const items = NAV_ITEMS.filter((i) => i.group === group);
      return `
        <div>
          <div class="nav-group-label">${esc(group)}</div>
          <div class="nav-list">
            ${items
              .map((item) => {
                const isActive = uiState.activeView === item.id;
                const count = counts[item.id];
                const isAlertCount = item.id === 'alerts' && count > 0;
                return `
                  <button type="button" class="nav-item ${isActive ? 'is-active' : ''}" data-nav-id="${item.id}">
                    <span class="nav-item-left">
                      ${icon(item.icon, 16)}
                      <span>${esc(item.label)}</span>
                    </span>
                    ${
                      count
                        ? `<span class="nav-count ${isAlertCount ? 'is-alert' : ''}">${count}</span>`
                        : ''
                    }
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    })
    .join('');

  nav.querySelectorAll('[data-nav-id]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.navId));
  });
}

function renderTopbar() {
  const activeItem = NAV_ITEMS.find((i) => i.id === uiState.activeView) || NAV_ITEMS[0];
  const breadcrumb = document.getElementById('topbar-breadcrumb');
  breadcrumb.innerHTML = `
    <span class="breadcrumb-root">Espera Inventory Cloud</span>
    <span aria-hidden="true">/</span>
    <span class="breadcrumb-current">${esc(activeItem.label)}</span>
  `;

  const notifications = store.getState().notifications;
  const unreadCount = notifications.filter((n) => !n.read).length;
  const unreadEl = document.getElementById('notif-unread-count');
  unreadEl.textContent = unreadCount > 0 ? String(unreadCount) : '';

  const panel = document.getElementById('notification-panel');
  const toggleBtn = document.getElementById('notif-toggle-btn');
  toggleBtn.setAttribute('aria-expanded', String(notifPanelOpen));
  panel.hidden = !notifPanelOpen;

  if (notifPanelOpen) {
    panel.innerHTML = `
      <div class="notif-header">
        <span class="notif-header-title">Notifications (${unreadCount} unread)</span>
        <button type="button" class="link-btn" id="notif-mark-all">Mark all read</button>
      </div>
      <div class="notif-list">
        ${
          notifications.length
            ? notifications
                .map(
                  (n) => `
              <button type="button" class="notif-item ${n.read ? '' : 'is-unread'}" data-notif-id="${esc(n.id)}" data-notif-view="${esc(n.targetView || 'overview')}">
                <div class="notif-item-top">
                  <span>${esc(n.title)}</span>
                  <span style="font-size:11px; color:${n.severity === 'critical' ? 'var(--status-danger)' : n.severity === 'warning' ? 'var(--status-warning)' : 'var(--accent)'};">${esc(n.severity)}</span>
                </div>
                <div class="notif-item-body">${esc(n.message)}</div>
                <div class="notif-item-meta">
                  <span>${fmtRelative(n.timestamp)}</span>
                  ${n.read ? '' : '<span aria-hidden="true">·</span><span style="color:var(--accent); font-weight:500;">Unread</span>'}
                </div>
              </button>
            `
                )
                .join('')
            : `<div class="empty-state" style="padding:28px 16px;"><div class="empty-state-desc">No notifications right now.</div></div>`
        }
      </div>
    `;

    const markAll = panel.querySelector('#notif-mark-all');
    if (markAll) {
      markAll.addEventListener('click', (e) => {
        e.stopPropagation();
        store.markAllNotificationsRead();
      });
    }

    panel.querySelectorAll('[data-notif-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.markNotificationRead(btn.dataset.notifId);
        notifPanelOpen = false;
        navigate(btn.dataset.notifView);
      });
    });
  }
}

function renderApp() {
  renderSidebarNav();
  renderTopbar();
  const main = document.getElementById('main-content');
  renderActiveView(main, navigate);
}

function bindGlobalEvents() {
  document.getElementById('brand-home-link').addEventListener('click', (e) => {
    e.preventDefault();
    navigate('overview');
  });

  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    mobileSidebarOpen = true;
    syncMobileSidebar();
  });

  document.getElementById('sidebar-close-btn').addEventListener('click', () => {
    mobileSidebarOpen = false;
    syncMobileSidebar();
  });

  document.getElementById('sidebar-overlay').addEventListener('click', () => {
    mobileSidebarOpen = false;
    syncMobileSidebar();
  });

  document.getElementById('topbar-new-transfer').addEventListener('click', () => {
    openTransferModal();
  });

  document.getElementById('reset-demo-btn').addEventListener('click', () => {
    openConfirmModal({
      title: 'Reset Demo Ledger Data',
      message:
        'Restore all regional warehouses, SKU catalog items, stock balances, transfers, and audit logs back to the initial seeded enterprise state?',
      confirmLabel: 'Reset Ledger',
      danger: true,
      onConfirm: () => {
        store.resetDemoData();
        showToast('Demo inventory ledger restored.', 'info');
      },
    });
  });

  // Global search
  const searchInput = document.getElementById('global-search-input');
  const clearBtn = document.getElementById('global-search-clear');

  searchInput.addEventListener('input', (e) => {
    uiState.globalSearch = e.target.value;
    clearBtn.hidden = !uiState.globalSearch;
    if (uiState.activeView === 'overview' && uiState.globalSearch.trim().length >= 2) {
      uiState.activeView = 'products';
      renderSidebarNav();
      renderTopbar();
    }
    renderActiveView(document.getElementById('main-content'), navigate);
  });

  clearBtn.addEventListener('click', () => {
    uiState.globalSearch = '';
    searchInput.value = '';
    clearBtn.hidden = true;
    renderActiveView(document.getElementById('main-content'), navigate);
    searchInput.focus();
  });

  // Notification toggle
  document.getElementById('notif-toggle-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    notifPanelOpen = !notifPanelOpen;
    renderTopbar();
  });

  document.addEventListener('click', (e) => {
    if (notifPanelOpen && !e.target.closest('.notification-wrap')) {
      notifPanelOpen = false;
      renderTopbar();
    }
  });

  // Backdrop clicks for modal and drawer
  document.getElementById('modal-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  });

  document.getElementById('drawer-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'drawer-backdrop') closeDrawer();
  });

  // Escape key closes overlays
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
      closeDrawer();
      if (notifPanelOpen) {
        notifPanelOpen = false;
        renderTopbar();
      }
      if (mobileSidebarOpen) {
        mobileSidebarOpen = false;
        syncMobileSidebar();
      }
    }
  });

  // SVG Chart Tooltip delegation
  const tooltip = document.getElementById('chart-tooltip');
  document.addEventListener('mousemove', (e) => {
    const target = e.target.closest('[data-tooltip]');
    if (!target) {
      if (!tooltip.hidden) tooltip.hidden = true;
      return;
    }
    tooltip.innerHTML = target.dataset.tooltip;
    tooltip.hidden = false;
    const pad = 14;
    const rect = tooltip.getBoundingClientRect();
    let left = e.clientX + pad;
    let top = e.clientY + pad;
    if (left + rect.width > window.innerWidth - 12) {
      left = e.clientX - rect.width - pad;
    }
    if (top + rect.height > window.innerHeight - 12) {
      top = e.clientY - rect.height - pad;
    }
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  });
}

// Bootstrap Application
buildShell();
bindGlobalEvents();
renderApp();
store.subscribe(() => renderApp());
