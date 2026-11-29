// Modular view renderers for every section of Espera Inventory Cloud

import { CATEGORIES } from './data.js';
import { store } from './store.js';
import { icon } from './icons.js';
import {
  esc,
  exportToCsv,
  fmtCurrency,
  fmtDateTime,
  fmtNum,
  fmtRelative,
  renderEmptyState,
  renderStatusLabel,
  showToast,
} from './components.js';
import {
  renderCategoryDistribution,
  renderMovementVelocityChart,
  renderWarehouseCapacityChart,
} from './charts.js';
import {
  openConfirmModal,
  openProductDrawer,
  openProductModal,
  openStockMovementModal,
  openTransferModal,
  openWarehouseDrawer,
  openWarehouseModal,
} from './modals.js';

// Persistent UI filter state across renders
export const uiState = {
  activeView: 'overview',
  globalSearch: '',
  chartDays: 7,
  products: {
    search: '',
    category: 'ALL',
    health: 'ALL',
    sortBy: 'sku',
    sortDir: 'asc',
  },
  warehouses: {
    tab: 'directory', // 'directory' | 'compare'
    compareIds: ['WH-US-E', 'WH-US-W', 'WH-EU-C', 'WH-AP-SG'],
    compareCategory: 'ALL',
  },
  stock: {
    tab: 'matrix', // 'matrix' | 'ledger'
    warehouseId: 'ALL',
    category: 'ALL',
    movementType: 'ALL',
    search: '',
  },
  transfers: {
    status: 'ALL',
    warehouseId: 'ALL',
    search: '',
  },
  alerts: {
    warehouseId: 'ALL',
    severity: 'ALL',
  },
  reports: {
    tab: 'valuation', // 'valuation' | 'health' | 'capacity' | 'throughput'
    warehouseId: 'ALL',
  },
  audit: {
    action: 'ALL',
    search: '',
  },
};

function getProductHealth(product) {
  const state = store.getState();
  let hasZero = false;
  let hasLow = false;
  for (const wh of state.warehouses) {
    const q = store.getStockQty(wh.id, product.sku);
    if (q === 0) hasZero = true;
    else if (q <= product.reorderPoint) hasLow = true;
  }
  if (hasZero) return 'Critical';
  if (hasLow) return 'Low Stock';
  return 'Healthy';
}

// =========================================================================
// 1. OVERVIEW DASHBOARD
// =========================================================================
function renderOverview(container, navigate) {
  const state = store.getState();
  const summary = store.getDashboardSummary();
  const whStats = state.warehouses.map((w) => store.getWarehouseStats(w.id));
  const alerts = store.getLowStockAlerts();
  const recentLogs = state.auditLogs.slice(0, 7);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Multi-Warehouse Operations Overview</h1>
        <p class="page-subtitle">Real-time stock valuation, regional hub capacity, pending transfers, and reorder exposure across ${summary.totalWarehouses} facilities.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="ov-btn-movement">${icon('plus', 15)}<span>Record Stock</span></button>
        <button type="button" class="btn btn-primary" id="ov-btn-transfer">${icon('transfer', 15)}<span>New Transfer</span></button>
      </div>
    </div>

    <div class="kpi-grid">
      <button type="button" class="kpi-card is-clickable" data-nav-jump="products">
        <div class="kpi-label"><span>Total Products (SKUs)</span>${icon('package', 15)}</div>
        <div class="kpi-value">${fmtNum(summary.totalProducts)}</div>
        <div class="kpi-meta">${CATEGORIES.length} active categories</div>
      </button>

      <button type="button" class="kpi-card is-clickable" data-nav-jump="stock">
        <div class="kpi-label"><span>Available Stock</span>${icon('layers', 15)}</div>
        <div class="kpi-value">${fmtNum(summary.totalUnits)}</div>
        <div class="kpi-meta font-mono">${fmtCurrency(summary.totalValuation)} total value</div>
      </button>

      <button type="button" class="kpi-card is-clickable" data-nav-jump="alerts">
        <div class="kpi-label"><span>Low-Stock Alerts</span>${icon('alert', 15)}</div>
        <div class="kpi-value" style="color:${summary.alertCount > 0 ? 'var(--status-warning)' : 'var(--status-success)'};">${fmtNum(summary.alertCount)}</div>
        <div class="kpi-meta">${fmtNum(summary.criticalAlertCount)} critical / out of stock</div>
      </button>

      <button type="button" class="kpi-card is-clickable" data-nav-jump="warehouses">
        <div class="kpi-label"><span>Warehouse Capacity</span>${icon('warehouse', 15)}</div>
        <div class="kpi-value">${summary.utilizationPct}%</div>
        <div class="kpi-meta font-mono">${fmtNum(summary.totalUnits)} / ${fmtNum(summary.totalCapacity)} units</div>
      </button>

      <button type="button" class="kpi-card is-clickable" data-nav-jump="transfers">
        <div class="kpi-label"><span>Pending Transfers</span>${icon('truck', 15)}</div>
        <div class="kpi-value">${fmtNum(summary.pendingTransfersCount)}</div>
        <div class="kpi-meta font-mono">${fmtNum(summary.pendingTransferUnits)} units in pipeline</div>
      </button>
    </div>

    <div class="grid-2-col">
      <section class="panel">
        <div class="panel-header">
          <div class="panel-title-group">
            <h2 class="panel-title">Warehouse Capacity &amp; Stock Utilization</h2>
            <p class="panel-subtitle">Available stock volume vs. facility ceiling across regional hubs</p>
          </div>
          <button type="button" class="link-btn" data-nav-jump="warehouses">Compare Hubs</button>
        </div>
        <div class="panel-body">
          ${renderWarehouseCapacityChart(whStats)}
        </div>
      </section>

      <section class="panel">
        <div class="panel-header">
          <div class="panel-title-group">
            <h2 class="panel-title">Inventory Movement Velocity</h2>
            <p class="panel-subtitle">Daily inbound receipts, outbound dispatches, and transfers</p>
          </div>
          <div class="segmented-group" role="group" aria-label="Movement chart timeframe">
            <button type="button" class="segmented-btn ${uiState.chartDays === 7 ? 'is-active' : ''}" data-chart-days="7">7 Days</button>
            <button type="button" class="segmented-btn ${uiState.chartDays === 14 ? 'is-active' : ''}" data-chart-days="14">14 Days</button>
          </div>
        </div>
        <div class="panel-body">
          ${renderMovementVelocityChart(state.movements, uiState.chartDays)}
        </div>
      </section>
    </div>

    <div class="grid-asymmetric">
      <section class="panel">
        <div class="panel-header">
          <div class="panel-title-group">
            <h2 class="panel-title">Priority Reorder &amp; Threshold Alerts</h2>
            <p class="panel-subtitle">SKU-warehouse pairs currently at or below reorder threshold</p>
          </div>
          <button type="button" class="link-btn" data-nav-jump="alerts">View All (${alerts.length})</button>
        </div>
        <div class="panel-body panel-body-flush">
          ${
            alerts.length
              ? `
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>SKU &amp; Product</th>
                    <th>Warehouse</th>
                    <th class="th-num">On Hand</th>
                    <th class="th-num">Min</th>
                    <th>Severity</th>
                    <th class="th-num">Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${alerts
                    .slice(0, 6)
                    .map(
                      (a) => `
                    <tr>
                      <td>
                        <div class="cell-primary">${esc(a.product.name)}</div>
                        <div class="cell-meta font-mono">${esc(a.product.sku)}</div>
                      </td>
                      <td>
                        <div class="cell-primary">${esc(a.warehouse.name)}</div>
                        <div class="cell-meta font-mono">${esc(a.warehouse.id)}</div>
                      </td>
                      <td class="td-num font-mono">${fmtNum(a.qty)}</td>
                      <td class="td-num font-mono">${fmtNum(a.reorderPoint)}</td>
                      <td>${renderStatusLabel(a.qty === 0 ? 'Out of Stock' : a.severity)}</td>
                      <td class="td-num">
                        ${
                          a.bestSource
                            ? `<button type="button" class="btn btn-secondary btn-sm" data-ov-rebalance="${esc(a.product.sku)}|${esc(a.bestSource.warehouse.id)}|${esc(a.warehouse.id)}|${Math.min(a.bestSource.surplus, a.deficit)}">Rebalance</button>`
                            : `<button type="button" class="btn btn-secondary btn-sm" data-ov-inbound="${esc(a.product.sku)}|${esc(a.warehouse.id)}">Inbound</button>`
                        }
                      </td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          `
              : renderEmptyState({
                  title: 'All Warehouse Stock Healthy',
                  description: 'No SKUs are currently below their configured reorder thresholds.',
                })
          }
        </div>
      </section>

      <div style="display:flex; flex-direction:column; gap:20px;">
        <section class="panel">
          <div class="panel-header">
            <div class="panel-title-group">
              <h2 class="panel-title">Recent Inventory Activities</h2>
              <p class="panel-subtitle">Latest stock movements and transfer events</p>
            </div>
            <button type="button" class="link-btn" data-nav-jump="audit">Audit Log</button>
          </div>
          <div class="activity-list">
            ${recentLogs
              .map(
                (log) => `
              <div class="activity-row">
                <div class="activity-main">
                  <div class="activity-summary">${esc(log.action)} · <span class="font-mono" style="font-size:12px;">${esc(log.entity)}</span></div>
                  <div class="activity-meta">
                    <span class="font-mono">${esc(log.warehouse)}</span>
                    <span aria-hidden="true">·</span>
                    <span>${esc(log.actor)}</span>
                    <span aria-hidden="true">·</span>
                    <span>${fmtRelative(log.timestamp)}</span>
                  </div>
                </div>
                <div class="activity-delta">${esc(log.delta)}</div>
              </div>
            `
              )
              .join('')}
          </div>
        </section>

        <section class="panel">
          <div class="panel-header">
            <div class="panel-title-group">
              <h2 class="panel-title">Valuation by Category</h2>
              <p class="panel-subtitle">Share of total on-hand inventory value</p>
            </div>
          </div>
          <div class="panel-body">
            ${renderCategoryDistribution(state.products, (sku) => store.getProductTotalStock(sku))}
          </div>
        </section>
      </div>
    </div>
  `;

  container.querySelector('#ov-btn-movement').addEventListener('click', () => openStockMovementModal());
  container.querySelector('#ov-btn-transfer').addEventListener('click', () => openTransferModal());

  container.querySelectorAll('[data-nav-jump]').forEach((el) => {
    el.addEventListener('click', () => navigate(el.dataset.navJump));
  });

  container.querySelectorAll('[data-chart-days]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.chartDays = Number(btn.dataset.chartDays);
      renderOverview(container, navigate);
    });
  });

  container.querySelectorAll('[data-ov-rebalance]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [sku, fromWarehouseId, toWarehouseId, suggestedQty] = btn.dataset.ovRebalance.split('|');
      openTransferModal({ sku, fromWarehouseId, toWarehouseId, suggestedQty });
    });
  });

  container.querySelectorAll('[data-ov-inbound]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [sku, warehouseId] = btn.dataset.ovInbound.split('|');
      openStockMovementModal({ type: 'Inbound', sku, warehouseId });
    });
  });
}

// =========================================================================
// 2. PRODUCTS & SKU MANAGEMENT
// =========================================================================
function renderProducts(container) {
  const state = store.getState();
  const f = uiState.products;
  const query = (f.search || uiState.globalSearch).trim().toLowerCase();

  const enriched = state.products.map((p) => {
    const totalStock = store.getProductTotalStock(p.sku);
    const inTransit = store.getProductReservedInTransit(p.sku);
    const value = totalStock * p.unitCost;
    const health = getProductHealth(p);
    return { ...p, totalStock, inTransit, value, health };
  });

  const filtered = enriched
    .filter((p) => {
      if (f.category !== 'ALL' && p.category !== f.category) return false;
      if (f.health !== 'ALL' && p.health !== f.health) return false;
      if (query) {
        const hay = `${p.sku} ${p.name} ${p.category} ${p.supplier}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dir = f.sortDir === 'asc' ? 1 : -1;
      if (f.sortBy === 'unitCost' || f.sortBy === 'totalStock' || f.sortBy === 'value') {
        return (a[f.sortBy] - b[f.sortBy]) * dir;
      }
      return String(a[f.sortBy]).localeCompare(String(b[f.sortBy])) * dir;
    });

  const sortArrow = (col) =>
    f.sortBy === col ? (f.sortDir === 'asc' ? '↑' : '↓') : icon('sort', 12);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Product &amp; SKU Catalog</h1>
        <p class="page-subtitle">Manage master SKUs, reorder thresholds, unit valuations, and per-warehouse inventory breakdowns.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="prod-export-csv">${icon('download', 15)}<span>Export CSV</span></button>
        <button type="button" class="btn btn-primary" id="prod-add-btn">${icon('plus', 15)}<span>Add Product / SKU</span></button>
      </div>
    </div>

    <section class="panel">
      <div class="toolbar">
        <div class="toolbar-filters">
          <input type="search" class="input-control input-search" id="prod-search" placeholder="Search SKU, name, supplier..." value="${esc(f.search)}" />
          <select class="select-control" id="prod-cat-filter" aria-label="Filter by category">
            <option value="ALL">All Categories</option>
            ${CATEGORIES.map((c) => `<option value="${esc(c)}" ${f.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
          <div class="segmented-group" role="group" aria-label="Filter by stock health">
            ${['ALL', 'Healthy', 'Low Stock', 'Critical']
              .map(
                (st) =>
                  `<button type="button" class="segmented-btn ${f.health === st ? 'is-active' : ''}" data-prod-health="${st}">${st === 'ALL' ? 'All Status' : st}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="cell-meta font-mono">${filtered.length} of ${enriched.length} SKUs</div>
      </div>

      <div class="panel-body panel-body-flush">
        ${
          filtered.length
            ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th><button type="button" class="sort-btn" data-sort="sku">SKU ${sortArrow('sku')}</button></th>
                  <th><button type="button" class="sort-btn" data-sort="name">Product Name ${sortArrow('name')}</button></th>
                  <th>Category</th>
                  <th class="th-num"><button type="button" class="sort-btn" data-sort="unitCost">Unit Cost ${sortArrow('unitCost')}</button></th>
                  <th class="th-num"><button type="button" class="sort-btn" data-sort="totalStock">Total Stock ${sortArrow('totalStock')}</button></th>
                  <th class="th-num">Min / Hub</th>
                  <th class="th-num"><button type="button" class="sort-btn" data-sort="value">Valuation ${sortArrow('value')}</button></th>
                  <th>Network Health</th>
                  <th class="th-num">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${filtered
                  .map(
                    (p) => `
                  <tr class="is-clickable-row" data-inspect-sku="${esc(p.sku)}">
                    <td class="font-mono" style="font-weight:500;">${esc(p.sku)}</td>
                    <td>
                      <div class="cell-primary">${esc(p.name)}</div>
                      <div class="cell-meta">${esc(p.supplier)}${p.inTransit > 0 ? ` · ${fmtNum(p.inTransit)} in transit` : ''}</div>
                    </td>
                    <td>${esc(p.category)}</td>
                    <td class="td-num font-mono">${fmtCurrency(p.unitCost)}</td>
                    <td class="td-num font-mono" style="font-weight:600;">${fmtNum(p.totalStock)}</td>
                    <td class="td-num font-mono">${fmtNum(p.reorderPoint)}</td>
                    <td class="td-num font-mono">${fmtCurrency(p.value)}</td>
                    <td>${renderStatusLabel(p.health)}</td>
                    <td class="td-num">
                      <div class="row-actions">
                        <button type="button" class="btn btn-secondary btn-sm" data-sku-inspect="${esc(p.sku)}" title="Inspect SKU details">Inspect</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-sku-edit="${esc(p.sku)}" aria-label="Edit ${esc(p.sku)}">${icon('edit', 13)}</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-sku-delete="${esc(p.sku)}" aria-label="Delete ${esc(p.sku)}">${icon('trash', 13)}</button>
                      </div>
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
            : renderEmptyState({
                title: 'No matching SKUs found',
                description: 'Adjust your search query or category filters, or add a new SKU to the catalog.',
                actionLabel: 'Reset Filters',
                actionAttr: 'id="prod-reset-filters"',
              })
        }
      </div>
    </section>
  `;

  container.querySelector('#prod-add-btn').addEventListener('click', () => openProductModal());
  container.querySelector('#prod-export-csv').addEventListener('click', () => {
    exportToCsv(
      'espera-sku-catalog.csv',
      ['SKU', 'Name', 'Category', 'Supplier', 'Unit Cost', 'Total Stock', 'Reorder Threshold', 'Total Valuation', 'Health'],
      filtered.map((p) => [
        p.sku,
        p.name,
        p.category,
        p.supplier,
        p.unitCost.toFixed(2),
        p.totalStock,
        p.reorderPoint,
        p.value.toFixed(2),
        p.health,
      ])
    );
    showToast('Exported SKU catalog CSV.', 'success');
  });

  const searchInput = container.querySelector('#prod-search');
  searchInput.addEventListener('input', (e) => {
    f.search = e.target.value;
    renderProducts(container);
    const next = container.querySelector('#prod-search');
    if (next) {
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    }
  });

  container.querySelector('#prod-cat-filter').addEventListener('change', (e) => {
    f.category = e.target.value;
    renderProducts(container);
  });

  container.querySelectorAll('[data-prod-health]').forEach((btn) => {
    btn.addEventListener('click', () => {
      f.health = btn.dataset.prodHealth;
      renderProducts(container);
    });
  });

  container.querySelectorAll('[data-sort]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const col = btn.dataset.sort;
      if (f.sortBy === col) f.sortDir = f.sortDir === 'asc' ? 'desc' : 'asc';
      else {
        f.sortBy = col;
        f.sortDir = 'asc';
      }
      renderProducts(container);
    });
  });

  container.querySelectorAll('[data-inspect-sku]').forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      openProductDrawer(row.dataset.inspectSku);
    });
  });

  container.querySelectorAll('[data-sku-inspect]').forEach((btn) => {
    btn.addEventListener('click', () => openProductDrawer(btn.dataset.skuInspect));
  });

  container.querySelectorAll('[data-sku-edit]').forEach((btn) => {
    btn.addEventListener('click', () => openProductModal(btn.dataset.skuEdit));
  });

  container.querySelectorAll('[data-sku-delete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sku = btn.dataset.skuDelete;
      openConfirmModal({
        title: `Archive SKU ${sku}`,
        message: `Are you sure you want to remove ${sku} and clear its stock balances across all regional warehouses? Historical audit logs will be preserved.`,
        confirmLabel: 'Remove SKU',
        danger: true,
        onConfirm: () => {
          const res = store.deleteProduct(sku);
          if (!res.ok) showToast(res.error, 'danger');
          else showToast(`Removed ${sku} from catalog.`, 'info');
        },
      });
    });
  });

  const resetBtn = container.querySelector('#prod-reset-filters');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      f.search = '';
      f.category = 'ALL';
      f.health = 'ALL';
      renderProducts(container);
    });
  }
}

// =========================================================================
// 3. WAREHOUSE DIRECTORY & COMPARISON
// =========================================================================
function renderWarehouses(container) {
  const state = store.getState();
  const wf = uiState.warehouses;
  const statsList = state.warehouses.map((w) => store.getWarehouseStats(w.id));

  // Ensure compareIds stay valid if a warehouse was added
  if (wf.compareIds.length < 2) {
    wf.compareIds = state.warehouses.slice(0, 4).map((w) => w.id);
  }

  const comparedStats = statsList.filter((s) => wf.compareIds.includes(s.warehouse.id));

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Regional Warehouses &amp; Comparison</h1>
        <p class="page-subtitle">Monitor regional hub capacities, facility managers, stock allocations, and cross-warehouse SKU balance.</p>
      </div>
      <div class="page-actions">
        <div class="segmented-group" role="group" aria-label="Warehouse view mode">
          <button type="button" class="segmented-btn ${wf.tab === 'directory' ? 'is-active' : ''}" data-wh-tab="directory">Facility Directory</button>
          <button type="button" class="segmented-btn ${wf.tab === 'compare' ? 'is-active' : ''}" data-wh-tab="compare">Compare Hubs</button>
        </div>
        <button type="button" class="btn btn-primary" id="wh-add-btn">${icon('plus', 15)}<span>Add Warehouse</span></button>
      </div>
    </div>

    ${
      wf.tab === 'directory'
        ? `
      <div class="warehouse-grid">
        ${statsList
          .map((s) => {
            const w = s.warehouse;
            const fillClass =
              s.utilizationPct >= 85 ? 'is-critical' : s.utilizationPct >= 70 ? 'is-warning' : '';
            return `
            <article class="warehouse-item">
              <div class="warehouse-item-head">
                <div>
                  <div class="cell-meta font-mono">${esc(w.id)} · ${esc(w.code)}</div>
                  <h2 style="font-size:16px; margin-top:2px;">${esc(w.name)}</h2>
                  <div class="cell-meta" style="margin-top:2px;">${esc(w.location)} · ${esc(w.region)}</div>
                </div>
                ${renderStatusLabel(w.status)}
              </div>

              <div class="capacity-cell">
                <div style="display:flex; justify-content:space-between; font-size:12px;">
                  <span style="color:var(--text-secondary);">Capacity Utilization</span>
                  <span class="font-mono" style="font-weight:600;">${s.utilizationPct}% (${fmtNum(s.totalUnits)} / ${fmtNum(w.capacity)})</span>
                </div>
                <div class="capacity-bar-track">
                  <div class="capacity-bar-fill ${fillClass}" style="width:${s.utilizationPct}%;"></div>
                </div>
              </div>

              <div class="warehouse-metrics">
                <div class="metric-pair">
                  <span class="metric-pair-label">Active SKUs</span>
                  <span class="metric-pair-val">${s.skuCount} / ${state.products.length}</span>
                </div>
                <div class="metric-pair">
                  <span class="metric-pair-label">Valuation</span>
                  <span class="metric-pair-val">${fmtCurrency(s.totalValue)}</span>
                </div>
                <div class="metric-pair">
                  <span class="metric-pair-label">Low Alerts</span>
                  <span class="metric-pair-val" style="color:${s.alertCount > 0 ? 'var(--status-warning)' : 'var(--status-success)'};">${s.alertCount}</span>
                </div>
              </div>

              <div class="warehouse-item-foot">
                <span class="cell-meta">Lead: ${esc(w.manager)}</span>
                <div class="row-actions">
                  <button type="button" class="btn btn-secondary btn-sm" data-wh-inspect="${esc(w.id)}">Stock Roster</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-wh-edit="${esc(w.id)}" aria-label="Edit ${esc(w.name)}">${icon('edit', 13)}</button>
                </div>
              </div>
            </article>
          `;
          })
          .join('')}
      </div>
    `
        : `
      <section class="panel">
        <div class="toolbar">
          <div class="toolbar-filters">
            <span class="cell-primary" style="font-size:13px;">Compare Facilities:</span>
            ${state.warehouses
              .map((w) => {
                const active = wf.compareIds.includes(w.id);
                return `
                  <button type="button" class="btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}" data-compare-toggle="${esc(w.id)}">
                    ${esc(w.id.replace('WH-', ''))} · ${esc(w.location.split(',')[0])}
                  </button>
                `;
              })
              .join('')}
          </div>
          <select class="select-control" id="compare-cat-filter" aria-label="Filter comparison by category">
            <option value="ALL">All Categories</option>
            ${CATEGORIES.map((c) => `<option value="${esc(c)}" ${wf.compareCategory === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
        </div>

        <div class="panel-body">
          ${renderWarehouseCapacityChart(comparedStats)}
        </div>

        <div class="panel-body panel-body-flush" style="border-top:1px solid var(--border-hairline);">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Comparison Metric</th>
                  ${comparedStats.map((s) => `<th class="th-num">${esc(s.warehouse.name)}<div class="cell-meta font-mono" style="justify-content:flex-end;">${esc(s.warehouse.id)}</div></th>`).join('')}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="cell-primary">Region &amp; Site Lead</td>
                  ${comparedStats.map((s) => `<td class="td-num">${esc(s.warehouse.location)}<div class="cell-meta" style="justify-content:flex-end;">${esc(s.warehouse.manager)}</div></td>`).join('')}
                </tr>
                <tr>
                  <td class="cell-primary">Available Stock Units</td>
                  ${comparedStats.map((s) => `<td class="td-num font-mono" style="font-weight:600;">${fmtNum(s.totalUnits)}</td>`).join('')}
                </tr>
                <tr>
                  <td class="cell-primary">Max Capacity / Utilization</td>
                  ${comparedStats.map((s) => `<td class="td-num font-mono">${fmtNum(s.warehouse.capacity)} (${s.utilizationPct}%)</td>`).join('')}
                </tr>
                <tr>
                  <td class="cell-primary">Inventory Valuation</td>
                  ${comparedStats.map((s) => `<td class="td-num font-mono">${fmtCurrency(s.totalValue)}</td>`).join('')}
                </tr>
                <tr>
                  <td class="cell-primary">Reorder / Out-of-Stock Alerts</td>
                  ${comparedStats.map((s) => `<td class="td-num font-mono" style="color:${s.alertCount > 0 ? 'var(--status-warning)' : 'var(--status-success)'};">${s.alertCount} (${s.outOfStockCount} zero)</td>`).join('')}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-header">
          <div class="panel-title-group">
            <h2 class="panel-title">SKU-by-SKU Cross-Warehouse Allocation Matrix</h2>
            <p class="panel-subtitle">Identify surplus hubs vs. deficit locations for immediate rebalancing</p>
          </div>
        </div>
        <div class="panel-body panel-body-flush">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>SKU &amp; Product</th>
                  <th class="th-num">Threshold</th>
                  ${comparedStats.map((s) => `<th class="th-num">${esc(s.warehouse.id.replace('WH-', ''))}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${state.products
                  .filter((p) => wf.compareCategory === 'ALL' || p.category === wf.compareCategory)
                  .map(
                    (p) => `
                  <tr>
                    <td>
                      <div class="cell-primary">${esc(p.name)}</div>
                      <div class="cell-meta font-mono">${esc(p.sku)} · ${esc(p.category)}</div>
                    </td>
                    <td class="td-num font-mono">${fmtNum(p.reorderPoint)}</td>
                    ${comparedStats
                      .map((s) => {
                        const qty = store.getStockQty(s.warehouse.id, p.sku);
                        const color =
                          qty === 0
                            ? 'var(--status-danger)'
                            : qty <= p.reorderPoint
                              ? 'var(--status-warning)'
                              : 'var(--text-primary)';
                        return `<td class="td-num font-mono" style="color:${color}; font-weight:${qty <= p.reorderPoint ? 600 : 400};">${fmtNum(qty)}</td>`;
                      })
                      .join('')}
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    `
    }
  `;

  container.querySelector('#wh-add-btn').addEventListener('click', () => openWarehouseModal());
  container.querySelectorAll('[data-wh-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      wf.tab = btn.dataset.whTab;
      renderWarehouses(container);
    });
  });

  container.querySelectorAll('[data-wh-inspect]').forEach((btn) => {
    btn.addEventListener('click', () => openWarehouseDrawer(btn.dataset.whInspect));
  });

  container.querySelectorAll('[data-wh-edit]').forEach((btn) => {
    btn.addEventListener('click', () => openWarehouseModal(btn.dataset.whEdit));
  });

  container.querySelectorAll('[data-compare-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.compareToggle;
      if (wf.compareIds.includes(id)) {
        if (wf.compareIds.length <= 2) {
          showToast('Select at least 2 warehouses for comparison.', 'warning');
          return;
        }
        wf.compareIds = wf.compareIds.filter((x) => x !== id);
      } else {
        wf.compareIds = [...wf.compareIds, id];
      }
      renderWarehouses(container);
    });
  });

  const catSel = container.querySelector('#compare-cat-filter');
  if (catSel) {
    catSel.addEventListener('change', (e) => {
      wf.compareCategory = e.target.value;
      renderWarehouses(container);
    });
  }
}

// =========================================================================
// 4. STOCK MONITORING & INBOUND/OUTBOUND LEDGER
// =========================================================================
function renderStockLedger(container) {
  const state = store.getState();
  const sf = uiState.stock;
  const query = (sf.search || uiState.globalSearch).trim().toLowerCase();

  // Build flat SKU × Warehouse records for Stock Matrix
  const matrixRows = [];
  for (const wh of state.warehouses) {
    if (sf.warehouseId !== 'ALL' && wh.id !== sf.warehouseId) continue;
    for (const prod of state.products) {
      if (sf.category !== 'ALL' && prod.category !== sf.category) continue;
      if (query) {
        const hay = `${wh.id} ${wh.name} ${prod.sku} ${prod.name} ${prod.category}`.toLowerCase();
        if (!hay.includes(query)) continue;
      }
      const rec = store.getStockRecord(wh.id, prod.sku);
      const status =
        rec.qty === 0 ? 'Out of Stock' : rec.qty <= prod.reorderPoint ? 'Low Stock' : 'Healthy';
      matrixRows.push({ warehouse: wh, product: prod, qty: rec.qty, bin: rec.bin, status });
    }
  }

  const movementRows = state.movements.filter((m) => {
    if (sf.warehouseId !== 'ALL' && m.warehouseId !== sf.warehouseId) return false;
    if (sf.movementType !== 'ALL' && m.type !== sf.movementType) return false;
    if (query) {
      const prod = store.getProductBySku(m.sku);
      const hay = `${m.id} ${m.sku} ${prod?.name || ''} ${m.reference} ${m.party} ${m.warehouseId}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Stock Level Monitoring &amp; Movement Ledger</h1>
        <p class="page-subtitle">Inspect live warehouse bin balances and record inbound supplier receipts or outbound dispatches.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="stk-outbound-btn">${icon('arrowUpRight', 15)}<span>Outbound Dispatch</span></button>
        <button type="button" class="btn btn-primary" id="stk-inbound-btn">${icon('arrowDownLeft', 15)}<span>Inbound Receipt</span></button>
      </div>
    </div>

    <section class="panel">
      <div class="toolbar">
        <div class="toolbar-filters">
          <div class="segmented-group" role="group" aria-label="Stock view tabs">
            <button type="button" class="segmented-btn ${sf.tab === 'matrix' ? 'is-active' : ''}" data-stk-tab="matrix">Stock Level Matrix</button>
            <button type="button" class="segmented-btn ${sf.tab === 'ledger' ? 'is-active' : ''}" data-stk-tab="ledger">Inbound &amp; Outbound Records</button>
          </div>
          <input type="search" class="input-control input-search" id="stk-search" placeholder="Search SKU, reference, bin..." value="${esc(sf.search)}" />
          <select class="select-control" id="stk-wh-filter" aria-label="Filter by warehouse">
            <option value="ALL">All Warehouses</option>
            ${state.warehouses.map((w) => `<option value="${esc(w.id)}" ${sf.warehouseId === w.id ? 'selected' : ''}>${esc(w.name)} (${esc(w.id)})</option>`).join('')}
          </select>
          ${
            sf.tab === 'matrix'
              ? `
            <select class="select-control" id="stk-cat-filter" aria-label="Filter by category">
              <option value="ALL">All Categories</option>
              ${CATEGORIES.map((c) => `<option value="${esc(c)}" ${sf.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
            </select>
          `
              : `
            <select class="select-control" id="stk-type-filter" aria-label="Filter by movement type">
              <option value="ALL">All Movement Types</option>
              ${['Inbound', 'Outbound', 'Transfer In', 'Transfer Out', 'Adjustment']
                .map((t) => `<option value="${t}" ${sf.movementType === t ? 'selected' : ''}>${t}</option>`)
                .join('')}
            </select>
          `
          }
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="stk-export-csv">${icon('download', 14)}<span>Export CSV</span></button>
      </div>

      <div class="panel-body panel-body-flush">
        ${
          sf.tab === 'matrix'
            ? matrixRows.length
              ? `
              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Warehouse</th>
                      <th>SKU &amp; Product</th>
                      <th>Bin</th>
                      <th class="th-num">On Hand</th>
                      <th class="th-num">Reorder Min</th>
                      <th class="th-num">Value</th>
                      <th>Status</th>
                      <th class="th-num">Quick Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${matrixRows
                      .map(
                        (r) => `
                      <tr>
                        <td>
                          <div class="cell-primary">${esc(r.warehouse.name)}</div>
                          <div class="cell-meta font-mono">${esc(r.warehouse.id)}</div>
                        </td>
                        <td>
                          <div class="cell-primary">${esc(r.product.name)}</div>
                          <div class="cell-meta font-mono">${esc(r.product.sku)} · ${esc(r.product.category)}</div>
                        </td>
                        <td class="font-mono">${esc(r.bin)}</td>
                        <td class="td-num font-mono" style="font-weight:600;">${fmtNum(r.qty)}</td>
                        <td class="td-num font-mono">${fmtNum(r.product.reorderPoint)}</td>
                        <td class="td-num font-mono">${fmtCurrency(r.qty * r.product.unitCost)}</td>
                        <td>${renderStatusLabel(r.status)}</td>
                        <td class="td-num">
                          <div class="row-actions">
                            <button type="button" class="btn btn-secondary btn-sm" data-row-mov="Inbound|${esc(r.warehouse.id)}|${esc(r.product.sku)}">+ In</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-row-mov="Outbound|${esc(r.warehouse.id)}|${esc(r.product.sku)}">- Out</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-row-mov="Adjustment|${esc(r.warehouse.id)}|${esc(r.product.sku)}">Adjust</button>
                          </div>
                        </td>
                      </tr>
                    `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>
            `
              : renderEmptyState({
                  title: 'No matching stock records',
                  description: 'Try clearing the warehouse or category filter.',
                })
            : movementRows.length
              ? `
              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Movement ID</th>
                      <th>Type</th>
                      <th>Timestamp</th>
                      <th>Warehouse</th>
                      <th>SKU &amp; Product</th>
                      <th>Reference &amp; Party</th>
                      <th class="th-num">Quantity</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${movementRows
                      .map((m) => {
                        const prod = store.getProductBySku(m.sku);
                        const wh = store.getWarehouseById(m.warehouseId);
                        const isNeg = m.type === 'Outbound' || m.type === 'Transfer Out';
                        return `
                        <tr>
                          <td class="font-mono" style="font-weight:500;">${esc(m.id)}</td>
                          <td>${renderStatusLabel(m.type)}</td>
                          <td class="font-mono" style="font-size:12px; color:var(--text-secondary);">${fmtDateTime(m.timestamp)}</td>
                          <td>
                            <div class="cell-primary">${esc(wh ? wh.name : m.warehouseId)}</div>
                            <div class="cell-meta font-mono">${esc(m.warehouseId)}</div>
                          </td>
                          <td>
                            <div class="cell-primary">${esc(prod ? prod.name : m.sku)}</div>
                            <div class="cell-meta font-mono">${esc(m.sku)}</div>
                          </td>
                          <td>
                            <div class="cell-primary font-mono" style="font-size:12.5px;">${esc(m.reference)}</div>
                            <div class="cell-meta">${esc(m.party)}${m.notes ? ` · ${esc(m.notes)}` : ''}</div>
                          </td>
                          <td class="td-num font-mono" style="font-weight:600; color:${isNeg ? 'var(--text-primary)' : 'var(--status-success)'};">
                            ${m.type === 'Adjustment' ? '' : isNeg ? '-' : '+'}${fmtNum(m.qty)}
                          </td>
                        </tr>
                      `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>
            `
              : renderEmptyState({
                  title: 'No movement records match filter',
                  description: 'Record an inbound receipt or outbound dispatch to populate the ledger.',
                  actionLabel: 'Record Inbound',
                  actionAttr: 'id="stk-empty-inbound"',
                })
        }
      </div>
    </section>
  `;

  container.querySelector('#stk-inbound-btn').addEventListener('click', () => {
    openStockMovementModal({ type: 'Inbound' });
  });
  container.querySelector('#stk-outbound-btn').addEventListener('click', () => {
    openStockMovementModal({ type: 'Outbound' });
  });

  container.querySelectorAll('[data-stk-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sf.tab = btn.dataset.stkTab;
      renderStockLedger(container);
    });
  });

  const searchEl = container.querySelector('#stk-search');
  searchEl.addEventListener('input', (e) => {
    sf.search = e.target.value;
    renderStockLedger(container);
    const next = container.querySelector('#stk-search');
    if (next) {
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    }
  });

  container.querySelector('#stk-wh-filter').addEventListener('change', (e) => {
    sf.warehouseId = e.target.value;
    renderStockLedger(container);
  });

  const catEl = container.querySelector('#stk-cat-filter');
  if (catEl) {
    catEl.addEventListener('change', (e) => {
      sf.category = e.target.value;
      renderStockLedger(container);
    });
  }

  const typeEl = container.querySelector('#stk-type-filter');
  if (typeEl) {
    typeEl.addEventListener('change', (e) => {
      sf.movementType = e.target.value;
      renderStockLedger(container);
    });
  }

  container.querySelectorAll('[data-row-mov]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [type, warehouseId, sku] = btn.dataset.rowMov.split('|');
      openStockMovementModal({ type, warehouseId, sku });
    });
  });

  container.querySelector('#stk-export-csv').addEventListener('click', () => {
    if (sf.tab === 'matrix') {
      exportToCsv(
        'espera-stock-matrix.csv',
        ['Warehouse ID', 'Warehouse Name', 'SKU', 'Product', 'Bin', 'On Hand', 'Threshold', 'Valuation', 'Status'],
        matrixRows.map((r) => [
          r.warehouse.id,
          r.warehouse.name,
          r.product.sku,
          r.product.name,
          r.bin,
          r.qty,
          r.product.reorderPoint,
          (r.qty * r.product.unitCost).toFixed(2),
          r.status,
        ])
      );
    } else {
      exportToCsv(
        'espera-movement-ledger.csv',
        ['Movement ID', 'Type', 'Timestamp', 'Warehouse', 'SKU', 'Quantity', 'Reference', 'Party', 'Notes'],
        movementRows.map((m) => [
          m.id,
          m.type,
          m.timestamp,
          m.warehouseId,
          m.sku,
          m.qty,
          m.reference,
          m.party,
          m.notes,
        ])
      );
    }
    showToast('Exported CSV report.', 'success');
  });

  const emptyIn = container.querySelector('#stk-empty-inbound');
  if (emptyIn) {
    emptyIn.addEventListener('click', () => openStockMovementModal({ type: 'Inbound' }));
  }
}

// =========================================================================
// 5. WAREHOUSE TRANSFERS & HISTORY
// =========================================================================
function renderTransfers(container) {
  const state = store.getState();
  const tf = uiState.transfers;
  const query = (tf.search || uiState.globalSearch).trim().toLowerCase();

  const filtered = state.transfers.filter((t) => {
    if (tf.status !== 'ALL' && t.status !== tf.status) return false;
    if (tf.warehouseId !== 'ALL' && t.fromWarehouseId !== tf.warehouseId && t.toWarehouseId !== tf.warehouseId) {
      return false;
    }
    if (query) {
      const prod = store.getProductBySku(t.sku);
      const hay = `${t.id} ${t.sku} ${prod?.name || ''} ${t.fromWarehouseId} ${t.toWarehouseId} ${t.carrier}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const counts = {
    Pending: state.transfers.filter((t) => t.status === 'Pending').length,
    InTransit: state.transfers.filter((t) => t.status === 'In Transit').length,
    Completed: state.transfers.filter((t) => t.status === 'Completed').length,
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Warehouse-to-Warehouse Transfer Ledger</h1>
        <p class="page-subtitle">Schedule inter-facility rebalancing, dispatch shipments, and confirm destination receipts.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="trf-export-csv">${icon('download', 15)}<span>Export CSV</span></button>
        <button type="button" class="btn btn-primary" id="trf-create-btn">${icon('transfer', 15)}<span>Create Transfer</span></button>
      </div>
    </div>

    <div class="kpi-grid" style="grid-template-columns: repeat(3, minmax(0, 1fr));">
      <div class="kpi-card">
        <div class="kpi-label"><span>Pending Dispatch</span>${icon('history', 15)}</div>
        <div class="kpi-value">${counts.Pending}</div>
        <div class="kpi-meta">Stock reserved at origin hub</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>In Transit</span>${icon('truck', 15)}</div>
        <div class="kpi-value">${counts.InTransit}</div>
        <div class="kpi-meta">Active carrier manifests</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Completed Receipts</span>${icon('check', 15)}</div>
        <div class="kpi-value">${counts.Completed}</div>
        <div class="kpi-meta">Reconciled into destination bins</div>
      </div>
    </div>

    <section class="panel">
      <div class="toolbar">
        <div class="toolbar-filters">
          <div class="segmented-group" role="group" aria-label="Filter transfers by status">
            ${['ALL', 'Pending', 'In Transit', 'Completed', 'Cancelled']
              .map(
                (st) =>
                  `<button type="button" class="segmented-btn ${tf.status === st ? 'is-active' : ''}" data-trf-status="${st}">${st === 'ALL' ? 'All Transfers' : st}</button>`
              )
              .join('')}
          </div>
          <input type="search" class="input-control input-search" id="trf-search" placeholder="Search Transfer ID, SKU, carrier..." value="${esc(tf.search)}" />
          <select class="select-control" id="trf-wh-filter" aria-label="Filter by warehouse">
            <option value="ALL">All Warehouses</option>
            ${state.warehouses.map((w) => `<option value="${esc(w.id)}" ${tf.warehouseId === w.id ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}
          </select>
        </div>
        <span class="cell-meta font-mono">${filtered.length} transfer(s)</span>
      </div>

      <div class="panel-body panel-body-flush">
        ${
          filtered.length
            ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Transfer ID</th>
                  <th>Product / SKU</th>
                  <th>Route (Origin → Destination)</th>
                  <th class="th-num">Qty</th>
                  <th>Priority &amp; Carrier</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th class="th-num">Workflow Actions</th>
                </tr>
              </thead>
              <tbody>
                ${filtered
                  .map((t) => {
                    const prod = store.getProductBySku(t.sku);
                    const fromWh = store.getWarehouseById(t.fromWarehouseId);
                    const toWh = store.getWarehouseById(t.toWarehouseId);
                    return `
                    <tr>
                      <td class="font-mono" style="font-weight:600;">${esc(t.id)}</td>
                      <td>
                        <div class="cell-primary">${esc(prod ? prod.name : t.sku)}</div>
                        <div class="cell-meta font-mono">${esc(t.sku)}</div>
                      </td>
                      <td>
                        <div class="cell-primary font-mono" style="font-size:12.5px;">${esc(t.fromWarehouseId)} → ${esc(t.toWarehouseId)}</div>
                        <div class="cell-meta">${esc(fromWh?.location || '')} to ${esc(toWh?.location || '')}</div>
                      </td>
                      <td class="td-num font-mono" style="font-weight:600;">${fmtNum(t.qty)}</td>
                      <td>
                        <div class="cell-primary">${esc(t.priority)}</div>
                        <div class="cell-meta">${esc(t.carrier)}</div>
                      </td>
                      <td>${renderStatusLabel(t.status)}</td>
                      <td class="font-mono" style="font-size:12px; color:var(--text-muted);">${fmtRelative(t.updatedAt)}</td>
                      <td class="td-num">
                        <div class="row-actions">
                          ${
                            t.status === 'Pending'
                              ? `
                            <button type="button" class="btn btn-secondary btn-sm" data-trf-advance="${esc(t.id)}|In Transit">Dispatch</button>
                            <button type="button" class="btn btn-primary btn-sm" data-trf-advance="${esc(t.id)}|Completed">Receive</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-trf-cancel="${esc(t.id)}">Cancel</button>
                          `
                              : t.status === 'In Transit'
                                ? `
                            <button type="button" class="btn btn-primary btn-sm" data-trf-advance="${esc(t.id)}|Completed">Confirm Receipt</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-trf-cancel="${esc(t.id)}">Cancel</button>
                          `
                                : `<span class="cell-meta">${esc(t.createdBy)}</span>`
                          }
                        </div>
                      </td>
                    </tr>
                  `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        `
            : renderEmptyState({
                title: 'No transfers match current filters',
                description: 'Create a warehouse-to-warehouse transfer to rebalance inventory across hubs.',
                actionLabel: 'Create Transfer',
                actionAttr: 'id="trf-empty-create"',
              })
        }
      </div>
    </section>
  `;

  container.querySelector('#trf-create-btn').addEventListener('click', () => openTransferModal());
  const emptyCreate = container.querySelector('#trf-empty-create');
  if (emptyCreate) emptyCreate.addEventListener('click', () => openTransferModal());

  container.querySelector('#trf-export-csv').addEventListener('click', () => {
    exportToCsv(
      'espera-transfers-ledger.csv',
      ['Transfer ID', 'SKU', 'From Warehouse', 'To Warehouse', 'Quantity', 'Priority', 'Carrier', 'Status', 'Created At', 'Notes'],
      filtered.map((t) => [
        t.id,
        t.sku,
        t.fromWarehouseId,
        t.toWarehouseId,
        t.qty,
        t.priority,
        t.carrier,
        t.status,
        t.createdAt,
        t.notes,
      ])
    );
    showToast('Exported transfers CSV.', 'success');
  });

  container.querySelectorAll('[data-trf-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      tf.status = btn.dataset.trfStatus;
      renderTransfers(container);
    });
  });

  const searchEl = container.querySelector('#trf-search');
  searchEl.addEventListener('input', (e) => {
    tf.search = e.target.value;
    renderTransfers(container);
    const next = container.querySelector('#trf-search');
    if (next) {
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    }
  });

  container.querySelector('#trf-wh-filter').addEventListener('change', (e) => {
    tf.warehouseId = e.target.value;
    renderTransfers(container);
  });

  container.querySelectorAll('[data-trf-advance]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [id, nextStatus] = btn.dataset.trfAdvance.split('|');
      const res = store.advanceTransferStatus(id, nextStatus);
      if (!res.ok) showToast(res.error, 'danger');
      else showToast(`Transfer ${id} updated to ${nextStatus}.`, 'success');
    });
  });

  container.querySelectorAll('[data-trf-cancel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.trfCancel;
      openConfirmModal({
        title: `Cancel Transfer ${id}`,
        message: `Cancelling ${id} will immediately return the reserved stock quantity back to the source warehouse.`,
        confirmLabel: 'Cancel Transfer & Restore Stock',
        danger: true,
        onConfirm: () => {
          const res = store.advanceTransferStatus(id, 'Cancelled');
          if (!res.ok) showToast(res.error, 'danger');
          else showToast(`Cancelled ${id} and restored source stock.`, 'info');
        },
      });
    });
  });
}

// =========================================================================
// 6. REORDER THRESHOLD ALERTS
// =========================================================================
function renderAlerts(container) {
  const state = store.getState();
  const af = uiState.alerts;
  const allAlerts = store.getLowStockAlerts();

  const filtered = allAlerts.filter((a) => {
    if (af.warehouseId !== 'ALL' && a.warehouse.id !== af.warehouseId) return false;
    if (af.severity !== 'ALL' && a.severity !== af.severity) return false;
    return true;
  });

  const criticalCount = allAlerts.filter((a) => a.severity === 'Critical').length;
  const lowCount = allAlerts.filter((a) => a.severity === 'Low').length;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Reorder Threshold Alerts</h1>
        <p class="page-subtitle">Automated threshold monitoring with surplus-hub rebalancing suggestions and one-click replenishment.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" id="alt-inbound-btn">${icon('plus', 15)}<span>Log Purchase Inbound</span></button>
      </div>
    </div>

    <div class="kpi-grid" style="grid-template-columns: repeat(3, minmax(0, 1fr));">
      <div class="kpi-card">
        <div class="kpi-label"><span>Total Active Alerts</span>${icon('alert', 15)}</div>
        <div class="kpi-value">${allAlerts.length}</div>
        <div class="kpi-meta">SKU-warehouse pairs below threshold</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Critical / Zero Stock</span>${icon('alert', 15)}</div>
        <div class="kpi-value" style="color:var(--status-danger);">${criticalCount}</div>
        <div class="kpi-meta">Immediate fulfillment risk</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Low Stock Warnings</span>${icon('alert', 15)}</div>
        <div class="kpi-value" style="color:var(--status-warning);">${lowCount}</div>
        <div class="kpi-meta">Approaching safety buffer</div>
      </div>
    </div>

    <section class="panel">
      <div class="toolbar">
        <div class="toolbar-filters">
          <div class="segmented-group" role="group" aria-label="Filter by alert severity">
            ${['ALL', 'Critical', 'Low']
              .map(
                (sev) =>
                  `<button type="button" class="segmented-btn ${af.severity === sev ? 'is-active' : ''}" data-alt-sev="${sev}">${sev === 'ALL' ? 'All Severities' : sev}</button>`
              )
              .join('')}
          </div>
          <select class="select-control" id="alt-wh-filter" aria-label="Filter alerts by warehouse">
            <option value="ALL">All Warehouses</option>
            ${state.warehouses.map((w) => `<option value="${esc(w.id)}" ${af.warehouseId === w.id ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}
          </select>
        </div>
        <span class="cell-meta font-mono">${filtered.length} alert(s)</span>
      </div>

      <div class="panel-body panel-body-flush">
        ${
          filtered.length
            ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Warehouse &amp; Bin</th>
                  <th>SKU &amp; Product</th>
                  <th class="th-num">On Hand</th>
                  <th class="th-num">Threshold</th>
                  <th>Rebalance / Inbound Status</th>
                  <th class="th-num">Resolution</th>
                </tr>
              </thead>
              <tbody>
                ${filtered
                  .map(
                    (a) => `
                  <tr>
                    <td>${renderStatusLabel(a.qty === 0 ? 'Out of Stock' : a.severity)}</td>
                    <td>
                      <div class="cell-primary">${esc(a.warehouse.name)}</div>
                      <div class="cell-meta font-mono">${esc(a.warehouse.id)} · Bin ${esc(a.bin)}</div>
                    </td>
                    <td>
                      <div class="cell-primary">${esc(a.product.name)}</div>
                      <div class="cell-meta font-mono">${esc(a.product.sku)}</div>
                    </td>
                    <td class="td-num font-mono" style="font-weight:600; color:${a.qty === 0 ? 'var(--status-danger)' : 'var(--status-warning)'};">${fmtNum(a.qty)}</td>
                    <td class="td-num font-mono">${fmtNum(a.reorderPoint)}</td>
                    <td>
                      ${
                        a.incomingTransfer
                          ? `<div class="cell-primary font-mono" style="font-size:12.5px; color:var(--accent);">${esc(a.incomingTransfer.id)} (${esc(a.incomingTransfer.status)})</div>
                             <div class="cell-meta">+${fmtNum(a.incomingTransfer.qty)} incoming from ${esc(a.incomingTransfer.fromWarehouseId)}</div>`
                          : a.bestSource
                            ? `<div class="cell-primary">Surplus at ${esc(a.bestSource.warehouse.name)}</div>
                               <div class="cell-meta font-mono">${fmtNum(a.bestSource.available)} available (${fmtNum(a.bestSource.surplus)} surplus)</div>`
                            : `<div class="cell-meta">No hub surplus — supplier PO recommended</div>`
                      }
                    </td>
                    <td class="td-num">
                      <div class="row-actions">
                        ${
                          a.bestSource
                            ? `<button type="button" class="btn btn-primary btn-sm" data-alt-rebalance="${esc(a.product.sku)}|${esc(a.bestSource.warehouse.id)}|${esc(a.warehouse.id)}|${Math.min(a.bestSource.surplus, a.deficit)}">Transfer Surplus</button>`
                            : ''
                        }
                        <button type="button" class="btn btn-secondary btn-sm" data-alt-inbound="${esc(a.product.sku)}|${esc(a.warehouse.id)}">Inbound PO</button>
                      </div>
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
            : renderEmptyState({
                title: 'Zero Active Reorder Alerts',
                description: 'All filtered warehouses have sufficient stock above configured thresholds.',
              })
        }
      </div>
    </section>
  `;

  container.querySelector('#alt-inbound-btn').addEventListener('click', () => {
    openStockMovementModal({ type: 'Inbound' });
  });

  container.querySelectorAll('[data-alt-sev]').forEach((btn) => {
    btn.addEventListener('click', () => {
      af.severity = btn.dataset.altSev;
      renderAlerts(container);
    });
  });

  container.querySelector('#alt-wh-filter').addEventListener('change', (e) => {
    af.warehouseId = e.target.value;
    renderAlerts(container);
  });

  container.querySelectorAll('[data-alt-rebalance]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [sku, fromWarehouseId, toWarehouseId, suggestedQty] = btn.dataset.altRebalance.split('|');
      openTransferModal({ sku, fromWarehouseId, toWarehouseId, suggestedQty });
    });
  });

  container.querySelectorAll('[data-alt-inbound]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [sku, warehouseId] = btn.dataset.altInbound.split('|');
      openStockMovementModal({ type: 'Inbound', sku, warehouseId });
    });
  });
}

// =========================================================================
// 7. DETAILED STOCK REPORTS
// =========================================================================
function renderReports(container) {
  const state = store.getState();
  const rf = uiState.reports;
  const whStats = state.warehouses.map((w) => store.getWarehouseStats(w.id));

  // Valuation by Category × Warehouse
  const categorySummaries = CATEGORIES.map((cat) => {
    const prods = state.products.filter((p) => p.category === cat);
    let units = 0;
    let value = 0;
    for (const p of prods) {
      const q =
        rf.warehouseId === 'ALL'
          ? store.getProductTotalStock(p.sku)
          : store.getStockQty(rf.warehouseId, p.sku);
      units += q;
      value += q * p.unitCost;
    }
    return { category: cat, skuCount: prods.length, units, value };
  });

  const totalReportValue = categorySummaries.reduce((s, r) => s + r.value, 0);

  // Throughput summary per warehouse
  const throughputRows = state.warehouses.map((w) => {
    const whMoves = state.movements.filter((m) => m.warehouseId === w.id);
    const inbound = whMoves.filter((m) => m.type === 'Inbound').reduce((s, m) => s + m.qty, 0);
    const outbound = whMoves.filter((m) => m.type === 'Outbound').reduce((s, m) => s + m.qty, 0);
    const trfIn = whMoves.filter((m) => m.type === 'Transfer In').reduce((s, m) => s + m.qty, 0);
    const trfOut = whMoves.filter((m) => m.type === 'Transfer Out').reduce((s, m) => s + m.qty, 0);
    return { warehouse: w, inbound, outbound, trfIn, trfOut, net: inbound + trfIn - outbound - trfOut };
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Stock Valuation &amp; Operational Reports</h1>
        <p class="page-subtitle">Detailed financial valuation, warehouse capacity exposure, and movement throughput ledgers.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" id="rep-export-csv">${icon('download', 15)}<span>Download Report CSV</span></button>
      </div>
    </div>

    <section class="panel">
      <div class="toolbar">
        <div class="toolbar-filters">
          <div class="segmented-group" role="group" aria-label="Report tabs">
            <button type="button" class="segmented-btn ${rf.tab === 'valuation' ? 'is-active' : ''}" data-rep-tab="valuation">Valuation by Category</button>
            <button type="button" class="segmented-btn ${rf.tab === 'capacity' ? 'is-active' : ''}" data-rep-tab="capacity">Warehouse Capacity</button>
            <button type="button" class="segmented-btn ${rf.tab === 'throughput' ? 'is-active' : ''}" data-rep-tab="throughput">Movement Throughput</button>
            <button type="button" class="segmented-btn ${rf.tab === 'health' ? 'is-active' : ''}" data-rep-tab="health">SKU Exposure</button>
          </div>
          ${
            rf.tab === 'valuation'
              ? `
            <select class="select-control" id="rep-wh-filter" aria-label="Filter report by warehouse">
              <option value="ALL">All Warehouses (Consolidated)</option>
              ${state.warehouses.map((w) => `<option value="${esc(w.id)}" ${rf.warehouseId === w.id ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}
            </select>
          `
              : ''
          }
        </div>
        <span class="cell-meta font-mono">Generated ${fmtDateTime(new Date().toISOString())}</span>
      </div>

      <div class="panel-body panel-body-flush">
        ${
          rf.tab === 'valuation'
            ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Product Category</th>
                  <th class="th-num">SKUs</th>
                  <th class="th-num">Units On Hand</th>
                  <th class="th-num">Inventory Valuation</th>
                  <th class="th-num">Share of Value</th>
                </tr>
              </thead>
              <tbody>
                ${categorySummaries
                  .map((c) => {
                    const share = totalReportValue > 0 ? ((c.value / totalReportValue) * 100).toFixed(1) : '0.0';
                    return `
                    <tr>
                      <td class="cell-primary">${esc(c.category)}</td>
                      <td class="td-num font-mono">${c.skuCount}</td>
                      <td class="td-num font-mono">${fmtNum(c.units)}</td>
                      <td class="td-num font-mono" style="font-weight:600;">${fmtCurrency(c.value)}</td>
                      <td class="td-num font-mono">${share}%</td>
                    </tr>
                  `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        `
            : rf.tab === 'capacity'
              ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Facility</th>
                  <th>Region</th>
                  <th class="th-num">Current Units</th>
                  <th class="th-num">Max Capacity</th>
                  <th class="th-num">Available Headroom</th>
                  <th class="th-num">Utilization</th>
                  <th class="th-num">Valuation</th>
                </tr>
              </thead>
              <tbody>
                ${whStats
                  .map(
                    (s) => `
                  <tr>
                    <td>
                      <div class="cell-primary">${esc(s.warehouse.name)}</div>
                      <div class="cell-meta font-mono">${esc(s.warehouse.id)}</div>
                    </td>
                    <td>${esc(s.warehouse.region)}</td>
                    <td class="td-num font-mono">${fmtNum(s.totalUnits)}</td>
                    <td class="td-num font-mono">${fmtNum(s.warehouse.capacity)}</td>
                    <td class="td-num font-mono">${fmtNum(Math.max(0, s.warehouse.capacity - s.totalUnits))}</td>
                    <td class="td-num font-mono" style="font-weight:600;">${s.utilizationPct}%</td>
                    <td class="td-num font-mono">${fmtCurrency(s.totalValue)}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
              : rf.tab === 'throughput'
                ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Warehouse</th>
                  <th class="th-num">Inbound Units</th>
                  <th class="th-num">Outbound Units</th>
                  <th class="th-num">Transfers In</th>
                  <th class="th-num">Transfers Out</th>
                  <th class="th-num">Net Flow</th>
                </tr>
              </thead>
              <tbody>
                ${throughputRows
                  .map(
                    (r) => `
                  <tr>
                    <td>
                      <div class="cell-primary">${esc(r.warehouse.name)}</div>
                      <div class="cell-meta font-mono">${esc(r.warehouse.id)}</div>
                    </td>
                    <td class="td-num font-mono" style="color:var(--status-success);">+${fmtNum(r.inbound)}</td>
                    <td class="td-num font-mono">-${fmtNum(r.outbound)}</td>
                    <td class="td-num font-mono" style="color:var(--status-success);">+${fmtNum(r.trfIn)}</td>
                    <td class="td-num font-mono">-${fmtNum(r.trfOut)}</td>
                    <td class="td-num font-mono" style="font-weight:600;">${r.net >= 0 ? '+' : ''}${fmtNum(r.net)}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
                : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th class="th-num">Global Stock</th>
                  <th class="th-num">Reserved In Transit</th>
                  <th class="th-num">Unit Cost</th>
                  <th class="th-num">Total Valuation</th>
                  <th>Health</th>
                </tr>
              </thead>
              <tbody>
                ${state.products
                  .map((p) => {
                    const tot = store.getProductTotalStock(p.sku);
                    const trf = store.getProductReservedInTransit(p.sku);
                    return `
                    <tr>
                      <td class="font-mono">${esc(p.sku)}</td>
                      <td class="cell-primary">${esc(p.name)}</td>
                      <td class="td-num font-mono">${fmtNum(tot)}</td>
                      <td class="td-num font-mono">${fmtNum(trf)}</td>
                      <td class="td-num font-mono">${fmtCurrency(p.unitCost)}</td>
                      <td class="td-num font-mono">${fmtCurrency(tot * p.unitCost)}</td>
                      <td>${renderStatusLabel(getProductHealth(p))}</td>
                    </tr>
                  `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        `
        }
      </div>
    </section>
  `;

  container.querySelectorAll('[data-rep-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rf.tab = btn.dataset.repTab;
      renderReports(container);
    });
  });

  const whSel = container.querySelector('#rep-wh-filter');
  if (whSel) {
    whSel.addEventListener('change', (e) => {
      rf.warehouseId = e.target.value;
      renderReports(container);
    });
  }

  container.querySelector('#rep-export-csv').addEventListener('click', () => {
    if (rf.tab === 'valuation') {
      exportToCsv(
        'espera-valuation-report.csv',
        ['Category', 'SKUs', 'Units On Hand', 'Valuation USD'],
        categorySummaries.map((c) => [c.category, c.skuCount, c.units, c.value.toFixed(2)])
      );
    } else if (rf.tab === 'capacity') {
      exportToCsv(
        'espera-capacity-report.csv',
        ['Warehouse ID', 'Name', 'Region', 'Current Units', 'Capacity', 'Utilization %', 'Valuation USD'],
        whStats.map((s) => [
          s.warehouse.id,
          s.warehouse.name,
          s.warehouse.region,
          s.totalUnits,
          s.warehouse.capacity,
          s.utilizationPct,
          s.totalValue.toFixed(2),
        ])
      );
    } else if (rf.tab === 'throughput') {
      exportToCsv(
        'espera-throughput-report.csv',
        ['Warehouse ID', 'Name', 'Inbound', 'Outbound', 'Transfers In', 'Transfers Out', 'Net Flow'],
        throughputRows.map((r) => [
          r.warehouse.id,
          r.warehouse.name,
          r.inbound,
          r.outbound,
          r.trfIn,
          r.trfOut,
          r.net,
        ])
      );
    } else {
      exportToCsv(
        'espera-sku-exposure-report.csv',
        ['SKU', 'Product', 'Global Stock', 'In Transit', 'Unit Cost', 'Valuation USD', 'Health'],
        state.products.map((p) => {
          const tot = store.getProductTotalStock(p.sku);
          return [
            p.sku,
            p.name,
            tot,
            store.getProductReservedInTransit(p.sku),
            p.unitCost.toFixed(2),
            (tot * p.unitCost).toFixed(2),
            getProductHealth(p),
          ];
        })
      );
    }
    showToast('Downloaded stock report CSV.', 'success');
  });
}

// =========================================================================
// 8. COMPLETE AUDIT LOG
// =========================================================================
function renderAuditLog(container) {
  const state = store.getState();
  const af = uiState.audit;
  const query = (af.search || uiState.globalSearch).trim().toLowerCase();

  const uniqueActions = [...new Set(state.auditLogs.map((l) => l.action))];

  const filtered = state.auditLogs.filter((l) => {
    if (af.action !== 'ALL' && l.action !== af.action) return false;
    if (query) {
      const hay = `${l.id} ${l.action} ${l.entity} ${l.warehouse} ${l.actor} ${l.details}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Inventory Audit &amp; Activity Ledger</h1>
        <p class="page-subtitle">Immutable chronological trail of all stock movements, transfers, SKU edits, and facility adjustments.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="aud-export-csv">${icon('download', 15)}<span>Export Audit CSV</span></button>
      </div>
    </div>

    <section class="panel">
      <div class="toolbar">
        <div class="toolbar-filters">
          <input type="search" class="input-control input-search" id="aud-search" placeholder="Search audit ID, SKU, actor, notes..." value="${esc(af.search)}" />
          <select class="select-control" id="aud-action-filter" aria-label="Filter by action type">
            <option value="ALL">All Event Types</option>
            ${uniqueActions.map((act) => `<option value="${esc(act)}" ${af.action === act ? 'selected' : ''}>${esc(act)}</option>`).join('')}
          </select>
        </div>
        <span class="cell-meta font-mono">${filtered.length} event(s)</span>
      </div>

      <div class="panel-body panel-body-flush">
        ${
          filtered.length
            ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Event ID</th>
                  <th>Timestamp</th>
                  <th>Action</th>
                  <th>Entity / Reference</th>
                  <th>Warehouse Scope</th>
                  <th>Delta</th>
                  <th>Actor</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                ${filtered
                  .map(
                    (l) => `
                  <tr>
                    <td class="font-mono" style="color:var(--text-muted); font-size:12px;">${esc(l.id)}</td>
                    <td class="font-mono" style="font-size:12px; white-space:nowrap;">${fmtDateTime(l.timestamp)}</td>
                    <td class="cell-primary" style="white-space:nowrap;">${esc(l.action)}</td>
                    <td class="font-mono" style="font-size:12.5px;">${esc(l.entity)}</td>
                    <td class="font-mono" style="font-size:12.5px;">${esc(l.warehouse)}</td>
                    <td class="font-mono" style="font-weight:600; white-space:nowrap;">${esc(l.delta)}</td>
                    <td style="white-space:nowrap;">${esc(l.actor)}</td>
                    <td style="color:var(--text-secondary); max-width:340px;">${esc(l.details)}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
            : renderEmptyState({
                title: 'No matching audit events',
                description: 'Clear the search or event type filter to view the complete ledger.',
              })
        }
      </div>
    </section>
  `;

  const searchEl = container.querySelector('#aud-search');
  searchEl.addEventListener('input', (e) => {
    af.search = e.target.value;
    renderAuditLog(container);
    const next = container.querySelector('#aud-search');
    if (next) {
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    }
  });

  container.querySelector('#aud-action-filter').addEventListener('change', (e) => {
    af.action = e.target.value;
    renderAuditLog(container);
  });

  container.querySelector('#aud-export-csv').addEventListener('click', () => {
    exportToCsv(
      'espera-audit-log.csv',
      ['Event ID', 'Timestamp', 'Actor', 'Action', 'Entity', 'Warehouse', 'Delta', 'Details'],
      filtered.map((l) => [l.id, l.timestamp, l.actor, l.action, l.entity, l.warehouse, l.delta, l.details])
    );
    showToast('Exported audit log CSV.', 'success');
  });
}

// Master View Dispatcher
export function renderActiveView(container, navigate) {
  switch (uiState.activeView) {
    case 'products':
      renderProducts(container);
      break;
    case 'warehouses':
      renderWarehouses(container);
      break;
    case 'stock':
      renderStockLedger(container);
      break;
    case 'transfers':
      renderTransfers(container);
      break;
    case 'alerts':
      renderAlerts(container);
      break;
    case 'reports':
      renderReports(container);
      break;
    case 'audit':
      renderAuditLog(container);
      break;
    case 'overview':
    default:
      renderOverview(container, navigate);
      break;
  }
}
