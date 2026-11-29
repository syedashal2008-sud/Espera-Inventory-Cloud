// Modals and slide-over detail drawers for Espera Inventory Cloud

import { CATEGORIES } from './data.js';
import { store } from './store.js';
import { icon } from './icons.js';
import { esc, fmtCurrency, fmtDateTime, fmtNum, renderStatusLabel, showToast } from './components.js';

function getModalElements() {
  return {
    modalBackdrop: document.getElementById('modal-backdrop'),
    modalDialog: document.getElementById('modal-dialog'),
    drawerBackdrop: document.getElementById('drawer-backdrop'),
    drawerPanel: document.getElementById('drawer-panel'),
  };
}

export function closeModal() {
  const { modalBackdrop, modalDialog } = getModalElements();
  if (modalBackdrop) modalBackdrop.hidden = true;
  if (modalDialog) modalDialog.innerHTML = '';
}

export function closeDrawer() {
  const { drawerBackdrop, drawerPanel } = getModalElements();
  if (drawerBackdrop) drawerBackdrop.hidden = true;
  if (drawerPanel) drawerPanel.innerHTML = '';
}

function openModal(html, wide = false) {
  const { modalBackdrop, modalDialog } = getModalElements();
  modalDialog.className = wide ? 'modal-dialog is-wide' : 'modal-dialog';
  modalDialog.innerHTML = html;
  modalBackdrop.hidden = false;
  const closeBtn = modalDialog.querySelector('[data-close-modal]');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
}

function openDrawer(html) {
  const { drawerBackdrop, drawerPanel } = getModalElements();
  drawerPanel.innerHTML = html;
  drawerBackdrop.hidden = false;
  const closeBtn = drawerPanel.querySelector('[data-close-drawer]');
  if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
}

// ---------- Confirmation Modal ----------
export function openConfirmModal({ title, message, confirmLabel = 'Confirm', danger = false, onConfirm }) {
  openModal(`
    <div class="modal-header">
      <div>
        <h3 class="modal-title">${esc(title)}</h3>
      </div>
      <button type="button" class="modal-close-btn" data-close-modal aria-label="Close modal">${icon('close', 18)}</button>
    </div>
    <div class="modal-body">
      <p style="font-size:13.5px; color:var(--text-secondary); line-height:1.55;">${esc(message)}</p>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
      <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirm-modal-action">${esc(confirmLabel)}</button>
    </div>
  `);

  document.getElementById('confirm-modal-action').addEventListener('click', () => {
    closeModal();
    onConfirm();
  });
}

// ---------- Product Create / Edit Modal ----------
export function openProductModal(editSku = null) {
  const state = store.getState();
  const existing = editSku ? store.getProductBySku(editSku) : null;
  const isEdit = Boolean(existing);

  openModal(
    `
    <div class="modal-header">
      <div>
        <h3 class="modal-title">${isEdit ? `Edit Product · ${esc(existing.sku)}` : 'Register New Product / SKU'}</h3>
        <div class="modal-subtitle">${isEdit ? 'Update catalog pricing, supplier, and reorder threshold.' : 'Create a new SKU and optionally allocate initial warehouse stock.'}</div>
      </div>
      <button type="button" class="modal-close-btn" data-close-modal aria-label="Close modal">${icon('close', 18)}</button>
    </div>
    <form id="product-form" class="modal-body">
      <div id="product-form-error" class="form-error" hidden></div>
      <div class="form-grid">
        <div class="form-field">
          <label class="form-label" for="prod-sku">SKU Code</label>
          <input class="form-input font-mono" id="prod-sku" name="sku" required placeholder="ESP-SRV-450" value="${isEdit ? esc(existing.sku) : ''}" ${isEdit ? 'readonly style="background:var(--bg-canvas);"' : ''} />
        </div>
        <div class="form-field">
          <label class="form-label" for="prod-category">Category</label>
          <select class="form-select" id="prod-category" name="category" required>
            ${CATEGORIES.map(
              (c) => `<option value="${esc(c)}" ${existing?.category === c ? 'selected' : ''}>${esc(c)}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-field is-full">
          <label class="form-label" for="prod-name">Product Name</label>
          <input class="form-input" id="prod-name" name="name" required placeholder="e.g. 48V Hot-Swap Redundant PSU" value="${isEdit ? esc(existing.name) : ''}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="prod-cost">Unit Cost (USD)</label>
          <input class="form-input font-mono" id="prod-cost" name="unitCost" type="number" step="0.01" min="0.01" required value="${isEdit ? existing.unitCost : ''}" placeholder="245.00" />
        </div>
        <div class="form-field">
          <label class="form-label" for="prod-reorder">Reorder Threshold (per hub)</label>
          <input class="form-input font-mono" id="prod-reorder" name="reorderPoint" type="number" min="1" required value="${isEdit ? existing.reorderPoint : 40}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="prod-supplier">Primary Supplier</label>
          <input class="form-input" id="prod-supplier" name="supplier" required placeholder="e.g. Apex MicroSystems" value="${isEdit ? esc(existing.supplier) : ''}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="prod-unit">Unit of Measure</label>
          <input class="form-input" id="prod-unit" name="unit" required value="${isEdit ? esc(existing.unit) : 'Units'}" placeholder="Units, Packs, Coils" />
        </div>
        ${
          !isEdit
            ? `
          <div class="form-field">
            <label class="form-label" for="prod-init-wh">Initial Stock Warehouse</label>
            <select class="form-select" id="prod-init-wh" name="initialWarehouseId">
              <option value="">None (Catalog Only)</option>
              ${state.warehouses
                .map((w) => `<option value="${esc(w.id)}">${esc(w.name)} (${esc(w.id)})</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="prod-init-qty">Initial Quantity &amp; Bin</label>
            <div style="display:flex; gap:8px;">
              <input class="form-input font-mono" id="prod-init-qty" name="initialQty" type="number" min="0" value="0" placeholder="Qty" />
              <input class="form-input font-mono" name="initialBin" placeholder="Bin e.g. A-01" style="max-width:110px;" />
            </div>
          </div>
        `
            : ''
        }
        <div class="form-field is-full">
          <label class="form-label" for="prod-desc">Technical Specification / Notes</label>
          <textarea class="form-textarea" id="prod-desc" name="description" rows="2" placeholder="Optional hardware or handling specifications...">${isEdit ? esc(existing.description) : ''}</textarea>
        </div>
      </div>
    </form>
    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
      <button type="submit" form="product-form" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Product'}</button>
    </div>
  `,
    true
  );

  const form = document.getElementById('product-form');
  const errEl = document.getElementById('product-form-error');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const payload = Object.fromEntries(fd.entries());

    const result = isEdit
      ? store.updateProduct(existing.sku, payload)
      : store.createProduct(payload);

    if (!result.ok) {
      errEl.textContent = result.error;
      errEl.hidden = false;
      return;
    }

    closeModal();
    showToast(isEdit ? `Updated ${existing.sku}.` : `Created SKU ${result.product.sku}.`, 'success');
  });
}

// ---------- Product Detail Drawer ----------
export function openProductDrawer(sku) {
  const product = store.getProductBySku(sku);
  if (!product) return;
  const state = store.getState();
  const totalQty = store.getProductTotalStock(sku);
  const inTransit = store.getProductReservedInTransit(sku);
  const totalValue = totalQty * product.unitCost;
  const recentMovements = state.movements.filter((m) => m.sku === sku).slice(0, 8);

  openDrawer(`
    <div class="modal-header">
      <div>
        <div class="cell-meta" style="margin-bottom:4px;">
          <span class="font-mono">${esc(product.sku)}</span>
          <span aria-hidden="true">·</span>
          <span>${esc(product.category)}</span>
        </div>
        <h3 class="modal-title">${esc(product.name)}</h3>
      </div>
      <button type="button" class="modal-close-btn" data-close-drawer aria-label="Close detail drawer">${icon('close', 18)}</button>
    </div>
    <div class="modal-body">
      <div class="kv-grid">
        <div class="kv-item">
          <span class="kv-label">Global On-Hand Stock</span>
          <span class="kv-value font-mono">${fmtNum(totalQty)} ${esc(product.unit)}</span>
        </div>
        <div class="kv-item">
          <span class="kv-label">Total Inventory Valuation</span>
          <span class="kv-value font-mono">${fmtCurrency(totalValue)}</span>
        </div>
        <div class="kv-item">
          <span class="kv-label">Unit Cost / Threshold</span>
          <span class="kv-value font-mono">${fmtCurrency(product.unitCost)} · Min ${fmtNum(product.reorderPoint)}</span>
        </div>
        <div class="kv-item">
          <span class="kv-label">In-Transit Reserved</span>
          <span class="kv-value font-mono">${fmtNum(inTransit)} ${esc(product.unit)}</span>
        </div>
        <div class="kv-item">
          <span class="kv-label">Primary Supplier</span>
          <span class="kv-value">${esc(product.supplier)}</span>
        </div>
        <div class="kv-item">
          <span class="kv-label">Specification</span>
          <span class="kv-value" style="font-weight:400; font-size:12.5px; color:var(--text-secondary);">${esc(product.description || '—')}</span>
        </div>
      </div>

      <div>
        <div class="drawer-section-title">Warehouse Stock Breakdown</div>
        <div class="table-wrap" style="border:1px solid var(--border-hairline); border-radius:var(--radius-sm);">
          <table class="data-table">
            <thead>
              <tr>
                <th>Warehouse</th>
                <th>Bin</th>
                <th class="th-num">Qty</th>
                <th>Status</th>
                <th class="th-num">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${state.warehouses
                .map((wh) => {
                  const rec = store.getStockRecord(wh.id, sku);
                  const status =
                    rec.qty === 0
                      ? 'Out of Stock'
                      : rec.qty <= product.reorderPoint
                        ? 'Low Stock'
                        : 'Healthy';
                  return `
                    <tr>
                      <td>
                        <div class="cell-primary">${esc(wh.name)}</div>
                        <div class="cell-meta font-mono">${esc(wh.id)}</div>
                      </td>
                      <td class="font-mono">${esc(rec.bin)}</td>
                      <td class="td-num font-mono">${fmtNum(rec.qty)}</td>
                      <td>${renderStatusLabel(status)}</td>
                      <td class="td-num">
                        <div class="row-actions">
                          <button type="button" class="btn btn-secondary btn-sm" data-drawer-inbound="${esc(wh.id)}">+ In</button>
                          <button type="button" class="btn btn-secondary btn-sm" data-drawer-transfer="${esc(wh.id)}">Transfer</button>
                        </div>
                      </td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <div class="drawer-section-title">Recent SKU Ledger Activity</div>
        ${
          recentMovements.length
            ? `
          <div style="border:1px solid var(--border-hairline); border-radius:var(--radius-sm);">
            ${recentMovements
              .map(
                (m) => `
              <div class="activity-row" style="padding:10px 14px;">
                <div class="activity-main">
                  <div class="activity-summary">${renderStatusLabel(m.type)} · ${esc(m.reference)}</div>
                  <div class="activity-meta">
                    <span class="font-mono">${esc(m.warehouseId)}</span>
                    <span aria-hidden="true">·</span>
                    <span>${esc(m.party)}</span>
                    <span aria-hidden="true">·</span>
                    <span>${fmtDateTime(m.timestamp)}</span>
                  </div>
                </div>
                <div class="activity-delta">${m.type === 'Outbound' || m.type === 'Transfer Out' ? '-' : '+'}${fmtNum(m.qty)}</div>
              </div>
            `
              )
              .join('')}
          </div>
        `
            : `<p class="form-hint">No movement records logged for this SKU yet.</p>`
        }
      </div>
    </div>
    <div class="modal-footer" style="justify-content:space-between;">
      <button type="button" class="btn btn-secondary" id="drawer-edit-sku">Edit SKU</button>
      <div style="display:flex; gap:8px;">
        <button type="button" class="btn btn-secondary" id="drawer-record-out">Outbound</button>
        <button type="button" class="btn btn-primary" id="drawer-record-in">Inbound Stock</button>
      </div>
    </div>
  `);

  const panel = document.getElementById('drawer-panel');
  panel.querySelector('#drawer-edit-sku').addEventListener('click', () => {
    closeDrawer();
    openProductModal(sku);
  });
  panel.querySelector('#drawer-record-in').addEventListener('click', () => {
    closeDrawer();
    openStockMovementModal({ type: 'Inbound', sku });
  });
  panel.querySelector('#drawer-record-out').addEventListener('click', () => {
    closeDrawer();
    openStockMovementModal({ type: 'Outbound', sku });
  });
  panel.querySelectorAll('[data-drawer-inbound]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeDrawer();
      openStockMovementModal({ type: 'Inbound', sku, warehouseId: btn.dataset.drawerInbound });
    });
  });
  panel.querySelectorAll('[data-drawer-transfer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeDrawer();
      openTransferModal({ sku, fromWarehouseId: btn.dataset.drawerTransfer });
    });
  });
}

// ---------- Warehouse Create / Edit Modal ----------
export function openWarehouseModal(editId = null) {
  const existing = editId ? store.getWarehouseById(editId) : null;
  const isEdit = Boolean(existing);

  openModal(`
    <div class="modal-header">
      <div>
        <h3 class="modal-title">${isEdit ? `Edit Facility · ${esc(existing.code)}` : 'Add Regional Warehouse'}</h3>
        <div class="modal-subtitle">${isEdit ? 'Modify capacity, facility lead, and operational status.' : 'Register a new regional distribution hub into the ledger.'}</div>
      </div>
      <button type="button" class="modal-close-btn" data-close-modal aria-label="Close modal">${icon('close', 18)}</button>
    </div>
    <form id="warehouse-form" class="modal-body">
      <div id="warehouse-form-error" class="form-error" hidden></div>
      <div class="form-grid">
        <div class="form-field">
          <label class="form-label" for="wh-code">Facility Code</label>
          <input class="form-input font-mono" id="wh-code" name="code" required placeholder="US-DAL-06" value="${isEdit ? esc(existing.code) : ''}" ${isEdit ? 'readonly style="background:var(--bg-canvas);"' : ''} />
        </div>
        <div class="form-field">
          <label class="form-label" for="wh-status">Operational Status</label>
          <select class="form-select" id="wh-status" name="status">
            ${['Operational', 'Near Capacity', 'Maintenance']
              .map((s) => `<option value="${s}" ${existing?.status === s ? 'selected' : ''}>${s}</option>`)
              .join('')}
          </select>
        </div>
        <div class="form-field is-full">
          <label class="form-label" for="wh-name">Warehouse Name</label>
          <input class="form-input" id="wh-name" name="name" required placeholder="Dallas Central Fulfillment Hub" value="${isEdit ? esc(existing.name) : ''}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="wh-region">Region</label>
          <input class="form-input" id="wh-region" name="region" required placeholder="North America South" value="${isEdit ? esc(existing.region) : ''}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="wh-location">City / Location</label>
          <input class="form-input" id="wh-location" name="location" required placeholder="Dallas, TX" value="${isEdit ? esc(existing.location) : ''}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="wh-manager">Site Manager</label>
          <input class="form-input" id="wh-manager" name="manager" required placeholder="Sarah Jenkins" value="${isEdit ? esc(existing.manager) : ''}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="wh-capacity">Max Unit Capacity</label>
          <input class="form-input font-mono" id="wh-capacity" name="capacity" type="number" min="500" required value="${isEdit ? existing.capacity : 8000}" />
        </div>
        <div class="form-field is-full">
          <label class="form-label" for="wh-notes">Facility Notes</label>
          <textarea class="form-textarea" id="wh-notes" name="notes" rows="2" placeholder="Dock hours, bonded storage notes, carrier cutoffs...">${isEdit ? esc(existing.notes) : ''}</textarea>
        </div>
      </div>
    </form>
    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
      <button type="submit" form="warehouse-form" class="btn btn-primary">${isEdit ? 'Save Facility' : 'Create Warehouse'}</button>
    </div>
  `);

  const form = document.getElementById('warehouse-form');
  const errEl = document.getElementById('warehouse-form-error');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(form).entries());
    const result = isEdit
      ? store.updateWarehouse(existing.id, payload)
      : store.createWarehouse(payload);

    if (!result.ok) {
      errEl.textContent = result.error;
      errEl.hidden = false;
      return;
    }

    closeModal();
    showToast(isEdit ? `Updated ${existing.name}.` : `Added ${result.warehouse.name}.`, 'success');
  });
}

// ---------- Warehouse Detail Drawer ----------
export function openWarehouseDrawer(warehouseId) {
  const stats = store.getWarehouseStats(warehouseId);
  if (!stats) return;
  const { warehouse } = stats;
  const products = store.getState().products;

  openDrawer(`
    <div class="modal-header">
      <div>
        <div class="cell-meta" style="margin-bottom:4px;">
          <span class="font-mono">${esc(warehouse.id)}</span>
          <span aria-hidden="true">·</span>
          <span>${esc(warehouse.region)}</span>
        </div>
        <h3 class="modal-title">${esc(warehouse.name)}</h3>
      </div>
      <button type="button" class="modal-close-btn" data-close-drawer aria-label="Close drawer">${icon('close', 18)}</button>
    </div>
    <div class="modal-body">
      <div class="kv-grid">
        <div class="kv-item">
          <span class="kv-label">Location &amp; Manager</span>
          <span class="kv-value">${esc(warehouse.location)} · ${esc(warehouse.manager)}</span>
        </div>
        <div class="kv-item">
          <span class="kv-label">Status</span>
          <span class="kv-value">${renderStatusLabel(warehouse.status)}</span>
        </div>
        <div class="kv-item">
          <span class="kv-label">Capacity Utilization</span>
          <span class="kv-value font-mono">${fmtNum(stats.totalUnits)} / ${fmtNum(warehouse.capacity)} (${stats.utilizationPct}%)</span>
        </div>
        <div class="kv-item">
          <span class="kv-label">On-Hand Valuation</span>
          <span class="kv-value font-mono">${fmtCurrency(stats.totalValue)}</span>
        </div>
      </div>

      <div>
        <div class="drawer-section-title">Facility SKU Roster (${products.length} Catalog Items)</div>
        <div class="table-wrap" style="border:1px solid var(--border-hairline); border-radius:var(--radius-sm);">
          <table class="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Bin</th>
                <th class="th-num">Qty</th>
                <th>Health</th>
              </tr>
            </thead>
            <tbody>
              ${products
                .map((p) => {
                  const rec = store.getStockRecord(warehouse.id, p.sku);
                  const st =
                    rec.qty === 0 ? 'Out of Stock' : rec.qty <= p.reorderPoint ? 'Low Stock' : 'Healthy';
                  return `
                    <tr>
                      <td>
                        <div class="cell-primary">${esc(p.name)}</div>
                        <div class="cell-meta font-mono">${esc(p.sku)}</div>
                      </td>
                      <td class="font-mono">${esc(rec.bin)}</td>
                      <td class="td-num font-mono">${fmtNum(rec.qty)}</td>
                      <td>${renderStatusLabel(st)}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
    <div class="modal-footer" style="justify-content:space-between;">
      <button type="button" class="btn btn-secondary" id="wh-drawer-edit">Edit Facility</button>
      <div style="display:flex; gap:8px;">
        <button type="button" class="btn btn-secondary" id="wh-drawer-transfer">Transfer Out</button>
        <button type="button" class="btn btn-primary" id="wh-drawer-inbound">Receive Inbound</button>
      </div>
    </div>
  `);

  const panel = document.getElementById('drawer-panel');
  panel.querySelector('#wh-drawer-edit').addEventListener('click', () => {
    closeDrawer();
    openWarehouseModal(warehouseId);
  });
  panel.querySelector('#wh-drawer-transfer').addEventListener('click', () => {
    closeDrawer();
    openTransferModal({ fromWarehouseId: warehouseId });
  });
  panel.querySelector('#wh-drawer-inbound').addEventListener('click', () => {
    closeDrawer();
    openStockMovementModal({ type: 'Inbound', warehouseId });
  });
}

// ---------- Inbound / Outbound / Adjustment Modal ----------
export function openStockMovementModal({ type = 'Inbound', warehouseId = '', sku = '' } = {}) {
  const state = store.getState();
  const defaultWh = warehouseId || state.warehouses[0]?.id || '';
  const defaultSku = sku || state.products[0]?.sku || '';

  openModal(`
    <div class="modal-header">
      <div>
        <h3 class="modal-title">Record Inventory Movement</h3>
        <div class="modal-subtitle">Log inbound supplier receipts, outbound dispatches, or physical cycle adjustments.</div>
      </div>
      <button type="button" class="modal-close-btn" data-close-modal aria-label="Close modal">${icon('close', 18)}</button>
    </div>
    <form id="movement-form" class="modal-body">
      <div id="movement-form-error" class="form-error" hidden></div>

      <div class="form-field">
        <span class="form-label">Movement Type</span>
        <div class="segmented-group" id="mov-type-tabs" style="width:fit-content;">
          <button type="button" class="segmented-btn ${type === 'Inbound' ? 'is-active' : ''}" data-mov-type="Inbound">Inbound Receipt</button>
          <button type="button" class="segmented-btn ${type === 'Outbound' ? 'is-active' : ''}" data-mov-type="Outbound">Outbound Dispatch</button>
          <button type="button" class="segmented-btn ${type === 'Adjustment' ? 'is-active' : ''}" data-mov-type="Adjustment">Cycle Count Set</button>
        </div>
        <input type="hidden" name="type" id="mov-type-input" value="${esc(type)}" />
      </div>

      <div class="form-grid">
        <div class="form-field">
          <label class="form-label" for="mov-wh">Warehouse</label>
          <select class="form-select" id="mov-wh" name="warehouseId" required>
            ${state.warehouses
              .map(
                (w) =>
                  `<option value="${esc(w.id)}" ${w.id === defaultWh ? 'selected' : ''}>${esc(w.name)} (${esc(w.id)})</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="mov-sku">Product / SKU</label>
          <select class="form-select" id="mov-sku" name="sku" required>
            ${state.products
              .map(
                (p) =>
                  `<option value="${esc(p.sku)}" ${p.sku === defaultSku ? 'selected' : ''}>${esc(p.sku)} · ${esc(p.name)}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      <div id="mov-stock-preview" class="inline-banner is-info"></div>

      <div class="form-grid">
        <div class="form-field">
          <label class="form-label" for="mov-qty" id="mov-qty-label">${type === 'Adjustment' ? 'New Counted Quantity' : 'Quantity'}</label>
          <input class="form-input font-mono" id="mov-qty" name="qty" type="number" min="${type === 'Adjustment' ? 0 : 1}" required placeholder="e.g. 50" />
        </div>
        <div class="form-field">
          <label class="form-label" for="mov-ref">Reference / PO / Order #</label>
          <input class="form-input font-mono" id="mov-ref" name="reference" placeholder="${type === 'Inbound' ? 'PO-44950' : 'SO-88310'}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="mov-party" id="mov-party-label">${type === 'Inbound' ? 'Supplier / Origin' : 'Recipient / Destination'}</label>
          <input class="form-input" id="mov-party" name="party" placeholder="${type === 'Inbound' ? 'Supplier name' : 'Customer or site'}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="mov-bin">Bin Location</label>
          <input class="form-input font-mono" id="mov-bin" name="bin" placeholder="A-01-04" />
        </div>
        <div class="form-field is-full">
          <label class="form-label" for="mov-notes">Ledger Notes</label>
          <input class="form-input" id="mov-notes" name="notes" placeholder="QC verification, dock door, or cycle count reason..." />
        </div>
      </div>
    </form>
    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
      <button type="submit" form="movement-form" class="btn btn-primary" id="mov-submit-btn">Commit Ledger Entry</button>
    </div>
  `);

  const form = document.getElementById('movement-form');
  const typeInput = document.getElementById('mov-type-input');
  const whSelect = document.getElementById('mov-wh');
  const skuSelect = document.getElementById('mov-sku');
  const binInput = document.getElementById('mov-bin');
  const qtyInput = document.getElementById('mov-qty');
  const qtyLabel = document.getElementById('mov-qty-label');
  const partyLabel = document.getElementById('mov-party-label');
  const preview = document.getElementById('mov-stock-preview');
  const errEl = document.getElementById('movement-form-error');

  function updatePreview() {
    const whId = whSelect.value;
    const skuVal = skuSelect.value;
    const rec = store.getStockRecord(whId, skuVal);
    const prod = store.getProductBySku(skuVal);
    const currentType = typeInput.value;

    binInput.value = rec.bin;
    qtyInput.min = currentType === 'Adjustment' ? '0' : '1';
    qtyLabel.textContent = currentType === 'Adjustment' ? 'New Physical Stock Count' : 'Quantity';
    partyLabel.textContent =
      currentType === 'Inbound'
        ? 'Supplier / Origin'
        : currentType === 'Outbound'
          ? 'Customer / Destination'
          : 'Audit Team / Reason';

    preview.innerHTML = `
      <span>Current balance at <strong class="font-mono">${esc(whId)}</strong> (Bin <span class="font-mono">${esc(rec.bin)}</span>): <strong class="font-mono">${fmtNum(rec.qty)} ${esc(prod?.unit || 'Units')}</strong></span>
      <span class="font-mono">Threshold: ${fmtNum(prod?.reorderPoint || 0)}</span>
    `;
  }

  updatePreview();
  whSelect.addEventListener('change', updatePreview);
  skuSelect.addEventListener('change', updatePreview);

  form.querySelectorAll('[data-mov-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      form.querySelectorAll('[data-mov-type]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      typeInput.value = btn.dataset.movType;
      updatePreview();
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const data = Object.fromEntries(fd.entries());
    let res;

    if (data.type === 'Adjustment') {
      res = store.adjustStockLevel({
        warehouseId: data.warehouseId,
        sku: data.sku,
        newQty: data.qty,
        bin: data.bin,
        reason: data.notes || data.party || 'Cycle count adjustment',
      });
    } else {
      res = store.recordStockMovement(data);
    }

    if (!res.ok) {
      errEl.textContent = res.error;
      errEl.hidden = false;
      return;
    }

    closeModal();
    showToast(`${data.type} ledger entry recorded for ${data.sku}.`, 'success');
  });
}

// ---------- Warehouse-to-Warehouse Transfer Modal ----------
export function openTransferModal({
  fromWarehouseId = '',
  toWarehouseId = '',
  sku = '',
  suggestedQty = '',
} = {}) {
  const state = store.getState();
  const defaultFrom = fromWarehouseId || state.warehouses[0]?.id || '';
  const defaultTo =
    toWarehouseId ||
    state.warehouses.find((w) => w.id !== defaultFrom)?.id ||
    state.warehouses[1]?.id ||
    '';
  const defaultSku = sku || state.products[0]?.sku || '';

  openModal(
    `
    <div class="modal-header">
      <div>
        <h3 class="modal-title">Create Warehouse-to-Warehouse Transfer</h3>
        <div class="modal-subtitle">Reserve stock at source hub and schedule regional ledger transfer.</div>
      </div>
      <button type="button" class="modal-close-btn" data-close-modal aria-label="Close modal">${icon('close', 18)}</button>
    </div>
    <form id="transfer-form" class="modal-body">
      <div id="transfer-form-error" class="form-error" hidden></div>
      <div class="form-grid">
        <div class="form-field">
          <label class="form-label" for="trf-from">Source Warehouse</label>
          <select class="form-select" id="trf-from" name="fromWarehouseId" required>
            ${state.warehouses
              .map(
                (w) =>
                  `<option value="${esc(w.id)}" ${w.id === defaultFrom ? 'selected' : ''}>${esc(w.name)} (${esc(w.id)})</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="trf-to">Destination Warehouse</label>
          <select class="form-select" id="trf-to" name="toWarehouseId" required>
            ${state.warehouses
              .map(
                (w) =>
                  `<option value="${esc(w.id)}" ${w.id === defaultTo ? 'selected' : ''}>${esc(w.name)} (${esc(w.id)})</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-field is-full">
          <label class="form-label" for="trf-sku">Product / SKU</label>
          <select class="form-select" id="trf-sku" name="sku" required>
            ${state.products
              .map(
                (p) =>
                  `<option value="${esc(p.sku)}" ${p.sku === defaultSku ? 'selected' : ''}>${esc(p.sku)} · ${esc(p.name)}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      <div id="trf-balance-banner" class="inline-banner is-info"></div>

      <div class="form-grid">
        <div class="form-field">
          <label class="form-label" for="trf-qty">Transfer Quantity</label>
          <input class="form-input font-mono" id="trf-qty" name="qty" type="number" min="1" required value="${suggestedQty ? Number(suggestedQty) : ''}" placeholder="e.g. 40" />
        </div>
        <div class="form-field">
          <label class="form-label" for="trf-priority">Dispatch Priority</label>
          <select class="form-select" id="trf-priority" name="priority">
            <option value="Standard">Standard (Pending Dispatch)</option>
            <option value="Express">Express (Immediate In Transit)</option>
            <option value="Rebalance">Network Rebalance</option>
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="trf-carrier">Carrier / Fleet</label>
          <input class="form-input" id="trf-carrier" name="carrier" value="Espera Dedicated Freight" required />
        </div>
        <div class="form-field">
          <label class="form-label" for="trf-mode">Execution Mode</label>
          <select class="form-select" id="trf-mode" name="instantComplete">
            <option value="false">Track Pipeline (Pending / In Transit)</option>
            <option value="true">Instant Ledger Completion</option>
          </select>
        </div>
        <div class="form-field is-full">
          <label class="form-label" for="trf-notes">Transfer Manifest Notes</label>
          <input class="form-input" id="trf-notes" name="notes" placeholder="Rebalancing rationale or pallet manifest reference..." />
        </div>
      </div>
    </form>
    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
      <button type="submit" form="transfer-form" class="btn btn-primary">Submit Transfer Order</button>
    </div>
  `,
    true
  );

  const form = document.getElementById('transfer-form');
  const fromSelect = document.getElementById('trf-from');
  const toSelect = document.getElementById('trf-to');
  const skuSelect = document.getElementById('trf-sku');
  const banner = document.getElementById('trf-balance-banner');
  const errEl = document.getElementById('transfer-form-error');

  function updateBalancePreview() {
    const src = fromSelect.value;
    const dst = toSelect.value;
    const skuVal = skuSelect.value;
    const srcQty = store.getStockQty(src, skuVal);
    const dstQty = store.getStockQty(dst, skuVal);
    const prod = store.getProductBySku(skuVal);

    if (src === dst) {
      banner.className = 'inline-banner is-warning';
      banner.innerHTML = `<span>Source and destination warehouses cannot be the same facility.</span>`;
      return;
    }

    banner.className = srcQty === 0 ? 'inline-banner is-warning' : 'inline-banner is-info';
    banner.innerHTML = `
      <span>Source <strong class="font-mono">${esc(src)}</strong> available: <strong class="font-mono">${fmtNum(srcQty)} ${esc(prod?.unit || 'Units')}</strong></span>
      <span>Destination <strong class="font-mono">${esc(dst)}</strong> current: <strong class="font-mono">${fmtNum(dstQty)} ${esc(prod?.unit || 'Units')}</strong></span>
    `;
  }

  updateBalancePreview();
  fromSelect.addEventListener('change', updateBalancePreview);
  toSelect.addEventListener('change', updateBalancePreview);
  skuSelect.addEventListener('change', updateBalancePreview);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const result = store.createTransfer({
      ...data,
      instantComplete: data.instantComplete === 'true',
    });

    if (!result.ok) {
      errEl.textContent = result.error;
      errEl.hidden = false;
      return;
    }

    closeModal();
    showToast(
      `Transfer ${result.transfer.id} created (${result.transfer.status}).`,
      'success'
    );
  });
}
