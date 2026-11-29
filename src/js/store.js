// Reactive localStorage-backed inventory & transfer ledger store

import { createSeedState } from './data.js';

const STORAGE_KEY = 'espera_inventory_cloud_v1';

class InventoryStore {
  constructor() {
    this.listeners = new Set();
    this.state = this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.warehouses) && Array.isArray(parsed.products)) {
          return parsed;
        }
      }
    } catch {
      // Fallback to fresh seed on corrupted storage
    }
    const seeded = createSeedState();
    this.persist(seeded);
    return seeded;
  }

  persist(nextState = this.state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch {
      // Ignore quota errors in restricted browsing contexts
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    this.persist();
    this.listeners.forEach((fn) => fn(this.state));
  }

  resetDemoData() {
    this.state = createSeedState();
    this.notify();
  }

  getState() {
    return this.state;
  }

  // ---------- Computed Selectors ----------

  getWarehouseById(id) {
    return this.state.warehouses.find((w) => w.id === id) || null;
  }

  getProductBySku(sku) {
    return this.state.products.find((p) => p.sku === sku) || null;
  }

  getStockRecord(warehouseId, sku) {
    const whMap = this.state.stockMatrix[warehouseId] || {};
    return whMap[sku] || { qty: 0, bin: 'UNASSIGNED' };
  }

  getStockQty(warehouseId, sku) {
    return this.getStockRecord(warehouseId, sku).qty;
  }

  getProductTotalStock(sku) {
    return this.state.warehouses.reduce((sum, wh) => sum + this.getStockQty(wh.id, sku), 0);
  }

  getProductReservedInTransit(sku) {
    return this.state.transfers
      .filter((t) => t.sku === sku && (t.status === 'Pending' || t.status === 'In Transit'))
      .reduce((sum, t) => sum + t.qty, 0);
  }

  getWarehouseStats(warehouseId) {
    const wh = this.getWarehouseById(warehouseId);
    if (!wh) return null;
    let totalUnits = 0;
    let totalValue = 0;
    let skuCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    for (const product of this.state.products) {
      const qty = this.getStockQty(warehouseId, product.sku);
      totalUnits += qty;
      totalValue += qty * product.unitCost;
      if (qty > 0) skuCount += 1;
      if (qty === 0) outOfStockCount += 1;
      else if (qty <= product.reorderPoint) lowStockCount += 1;
    }

    const utilizationPct = wh.capacity > 0 ? Math.min(100, Math.round((totalUnits / wh.capacity) * 100)) : 0;

    return {
      warehouse: wh,
      totalUnits,
      totalValue,
      skuCount,
      lowStockCount,
      outOfStockCount,
      alertCount: lowStockCount + outOfStockCount,
      utilizationPct,
    };
  }

  getLowStockAlerts() {
    const alerts = [];
    for (const wh of this.state.warehouses) {
      for (const product of this.state.products) {
        const record = this.getStockRecord(wh.id, product.sku);
        const qty = record.qty;
        if (qty <= product.reorderPoint) {
          const severity = qty === 0 ? 'Critical' : qty <= Math.floor(product.reorderPoint * 0.45) ? 'Critical' : 'Low';
          const deficit = Math.max(1, product.reorderPoint * 2 - qty);

          // Find best surplus warehouse for smart rebalancing suggestion
          let bestSource = null;
          let maxSurplus = 0;
          for (const candidate of this.state.warehouses) {
            if (candidate.id === wh.id) continue;
            const cQty = this.getStockQty(candidate.id, product.sku);
            const surplus = cQty - product.reorderPoint;
            if (surplus > maxSurplus) {
              maxSurplus = surplus;
              bestSource = { warehouse: candidate, available: cQty, surplus };
            }
          }

          // Check if an open transfer already targets this warehouse+sku
          const incomingTransfer = this.state.transfers.find(
            (t) =>
              t.toWarehouseId === wh.id &&
              t.sku === product.sku &&
              (t.status === 'Pending' || t.status === 'In Transit')
          );

          alerts.push({
            warehouse: wh,
            product,
            qty,
            bin: record.bin,
            reorderPoint: product.reorderPoint,
            deficit,
            severity,
            bestSource,
            incomingTransfer,
          });
        }
      }
    }

    return alerts.sort((a, b) => {
      if (a.qty === 0 && b.qty !== 0) return -1;
      if (b.qty === 0 && a.qty !== 0) return 1;
      return a.qty / a.reorderPoint - b.qty / b.reorderPoint;
    });
  }

  getDashboardSummary() {
    const totalProducts = this.state.products.length;
    let totalUnits = 0;
    let totalValuation = 0;
    let totalCapacity = 0;

    for (const wh of this.state.warehouses) {
      totalCapacity += wh.capacity;
      for (const product of this.state.products) {
        const qty = this.getStockQty(wh.id, product.sku);
        totalUnits += qty;
        totalValuation += qty * product.unitCost;
      }
    }

    const alerts = this.getLowStockAlerts();
    const pendingTransfers = this.state.transfers.filter(
      (t) => t.status === 'Pending' || t.status === 'In Transit'
    );
    const pendingTransferUnits = pendingTransfers.reduce((s, t) => s + t.qty, 0);
    const utilizationPct = totalCapacity > 0 ? Math.round((totalUnits / totalCapacity) * 100) : 0;

    return {
      totalProducts,
      totalWarehouses: this.state.warehouses.length,
      totalUnits,
      totalValuation,
      totalCapacity,
      utilizationPct,
      alertCount: alerts.length,
      criticalAlertCount: alerts.filter((a) => a.qty === 0 || a.severity === 'Critical').length,
      pendingTransfersCount: pendingTransfers.length,
      pendingTransferUnits,
    };
  }

  // ---------- Internal Helpers ----------

  _nextId(prefix, key) {
    const num = this.state.seq[key] || 1;
    this.state.seq[key] = num + 1;
    return `${prefix}-${num}`;
  }

  _setStockQty(warehouseId, sku, qty, bin) {
    if (!this.state.stockMatrix[warehouseId]) {
      this.state.stockMatrix[warehouseId] = {};
    }
    const existing = this.state.stockMatrix[warehouseId][sku] || { qty: 0, bin: 'A-01-01' };
    this.state.stockMatrix[warehouseId][sku] = {
      qty: Math.max(0, Number(qty)),
      bin: bin || existing.bin,
    };
  }

  _addAudit({ actor = 'Operations Admin', action, entity, warehouse, delta, details }) {
    const entry = {
      id: this._nextId('AUD', 'audit'),
      timestamp: new Date().toISOString(),
      actor,
      action,
      entity,
      warehouse,
      delta,
      details,
    };
    this.state.auditLogs.unshift(entry);
  }

  _addNotification({ title, message, severity = 'info', targetView = 'overview' }) {
    const item = {
      id: this._nextId('NTF', 'notif'),
      title,
      message,
      severity,
      timestamp: new Date().toISOString(),
      read: false,
      targetView,
    };
    this.state.notifications.unshift(item);
    if (this.state.notifications.length > 30) {
      this.state.notifications = this.state.notifications.slice(0, 30);
    }
  }

  // ---------- Mutations ----------

  markAllNotificationsRead() {
    this.state.notifications = this.state.notifications.map((n) => ({ ...n, read: true }));
    this.notify();
  }

  markNotificationRead(id) {
    this.state.notifications = this.state.notifications.map((n) =>
      n.id === id ? { ...n, read: true } : n
    );
    this.notify();
  }

  createProduct(payload) {
    const sku = payload.sku.trim().toUpperCase();
    if (this.getProductBySku(sku)) {
      return { ok: false, error: `SKU "${sku}" already exists in the catalog.` };
    }

    const product = {
      sku,
      name: payload.name.trim(),
      category: payload.category,
      unitCost: Number(payload.unitCost),
      reorderPoint: Number(payload.reorderPoint),
      supplier: payload.supplier.trim(),
      unit: payload.unit.trim() || 'Units',
      description: payload.description.trim(),
    };

    this.state.products.unshift(product);

    // Initialize zero balance across warehouses, plus optional initial stock
    for (const wh of this.state.warehouses) {
      const isInitWh = payload.initialWarehouseId === wh.id && Number(payload.initialQty) > 0;
      const qty = isInitWh ? Number(payload.initialQty) : 0;
      this._setStockQty(wh.id, sku, qty, payload.initialBin || 'STG-01');
    }

    this._addAudit({
      action: 'SKU Created',
      entity: `${sku} · ${product.name}`,
      warehouse: payload.initialWarehouseId || 'Global Catalog',
      delta: Number(payload.initialQty) > 0 ? `+${payload.initialQty} ${product.unit}` : 'New SKU',
      details: `Added to ${product.category} at $${product.unitCost.toFixed(2)}/unit (Threshold: ${product.reorderPoint}).`,
    });

    if (payload.initialWarehouseId && Number(payload.initialQty) > 0) {
      const wh = this.getWarehouseById(payload.initialWarehouseId);
      this.state.movements.unshift({
        id: this._nextId('MOV', 'movement'),
        type: 'Inbound',
        sku,
        warehouseId: payload.initialWarehouseId,
        qty: Number(payload.initialQty),
        reference: payload.reference || 'INIT-STOCK',
        party: product.supplier,
        actor: 'Operations Admin',
        timestamp: new Date().toISOString(),
        notes: `Initial stock allocation at ${wh ? wh.name : payload.initialWarehouseId}.`,
      });
    }

    this.notify();
    return { ok: true, product };
  }

  updateProduct(sku, updates) {
    const idx = this.state.products.findIndex((p) => p.sku === sku);
    if (idx === -1) return { ok: false, error: 'Product not found.' };

    const prev = this.state.products[idx];
    const next = {
      ...prev,
      name: updates.name.trim(),
      category: updates.category,
      unitCost: Number(updates.unitCost),
      reorderPoint: Number(updates.reorderPoint),
      supplier: updates.supplier.trim(),
      unit: updates.unit.trim() || prev.unit,
      description: updates.description.trim(),
    };

    this.state.products[idx] = next;

    this._addAudit({
      action: 'SKU Updated',
      entity: `${sku} · ${next.name}`,
      warehouse: 'Global Catalog',
      delta: prev.reorderPoint !== next.reorderPoint ? `Threshold ${prev.reorderPoint} → ${next.reorderPoint}` : 'Metadata updated',
      details: `Updated cost ($${next.unitCost.toFixed(2)}), supplier (${next.supplier}), and threshold (${next.reorderPoint}).`,
    });

    this.notify();
    return { ok: true, product: next };
  }

  deleteProduct(sku) {
    const product = this.getProductBySku(sku);
    if (!product) return { ok: false, error: 'Product not found.' };

    const openTransfers = this.state.transfers.filter(
      (t) => t.sku === sku && (t.status === 'Pending' || t.status === 'In Transit')
    );
    if (openTransfers.length > 0) {
      return {
        ok: false,
        error: `Cannot delete ${sku} while ${openTransfers.length} active transfer(s) are open.`,
      };
    }

    this.state.products = this.state.products.filter((p) => p.sku !== sku);
    for (const wh of this.state.warehouses) {
      if (this.state.stockMatrix[wh.id]) {
        delete this.state.stockMatrix[wh.id][sku];
      }
    }

    this._addAudit({
      action: 'SKU Archived',
      entity: `${sku} · ${product.name}`,
      warehouse: 'All Warehouses',
      delta: 'Removed',
      details: `Removed SKU and cleared warehouse bin allocations.`,
    });

    this.notify();
    return { ok: true };
  }

  createWarehouse(payload) {
    const code = payload.code.trim().toUpperCase();
    const id = payload.id ? payload.id.trim().toUpperCase() : `WH-${code.slice(0, 6)}`;
    if (this.state.warehouses.some((w) => w.id === id || w.code === code)) {
      return { ok: false, error: `Warehouse ID or code "${code}" already exists.` };
    }

    const warehouse = {
      id,
      code,
      name: payload.name.trim(),
      region: payload.region.trim(),
      location: payload.location.trim(),
      manager: payload.manager.trim(),
      capacity: Number(payload.capacity),
      status: payload.status || 'Operational',
      notes: payload.notes.trim(),
    };

    this.state.warehouses.push(warehouse);
    this.state.stockMatrix[id] = {};
    for (const p of this.state.products) {
      this._setStockQty(id, p.sku, 0, 'REC-01');
    }

    this._addAudit({
      action: 'Warehouse Added',
      entity: `${warehouse.code} · ${warehouse.name}`,
      warehouse: warehouse.id,
      delta: `Cap ${warehouse.capacity.toLocaleString()}`,
      details: `Opened facility in ${warehouse.location} managed by ${warehouse.manager}.`,
    });

    this.notify();
    return { ok: true, warehouse };
  }

  updateWarehouse(id, updates) {
    const idx = this.state.warehouses.findIndex((w) => w.id === id);
    if (idx === -1) return { ok: false, error: 'Warehouse not found.' };
    const prev = this.state.warehouses[idx];
    const next = {
      ...prev,
      name: updates.name.trim(),
      region: updates.region.trim(),
      location: updates.location.trim(),
      manager: updates.manager.trim(),
      capacity: Number(updates.capacity),
      status: updates.status,
      notes: updates.notes.trim(),
    };
    this.state.warehouses[idx] = next;

    this._addAudit({
      action: 'Warehouse Updated',
      entity: `${next.code} · ${next.name}`,
      warehouse: next.id,
      delta: prev.capacity !== next.capacity ? `Cap ${prev.capacity} → ${next.capacity}` : next.status,
      details: `Updated manager (${next.manager}), status (${next.status}), and capacity (${next.capacity.toLocaleString()}).`,
    });

    this.notify();
    return { ok: true, warehouse: next };
  }

  recordStockMovement({ type, warehouseId, sku, qty, reference, party, actor = 'Operations Admin', bin, notes }) {
    const wh = this.getWarehouseById(warehouseId);
    const product = this.getProductBySku(sku);
    const amount = Number(qty);

    if (!wh || !product) return { ok: false, error: 'Invalid warehouse or product selected.' };
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, error: 'Quantity must be greater than zero.' };
    }

    const currentRecord = this.getStockRecord(warehouseId, sku);
    const prevQty = currentRecord.qty;
    let nextQty = prevQty;

    if (type === 'Inbound') {
      nextQty = prevQty + amount;
    } else if (type === 'Outbound') {
      if (amount > prevQty) {
        return {
          ok: false,
          error: `Insufficient stock at ${wh.name}. Available: ${prevQty} ${product.unit}, requested: ${amount}.`,
        };
      }
      nextQty = prevQty - amount;
    } else if (type === 'Adjustment') {
      // Adjustment sets exact new count when `qty` is passed as target, or delta? Let's treat payload.mode === 'set' or handle signed?
      // Wait: if called with Adjustment, let's support `qty` as exact new stock count via separate method adjustStockCount, or keep delta clean.
      nextQty = prevQty + amount;
    }

    this._setStockQty(warehouseId, sku, nextQty, bin || currentRecord.bin);

    const mov = {
      id: this._nextId('MOV', 'movement'),
      type,
      sku,
      warehouseId,
      qty: amount,
      reference: reference.trim() || (type === 'Inbound' ? 'PO-MANUAL' : 'SO-MANUAL'),
      party: party.trim() || (type === 'Inbound' ? product.supplier : 'Direct Dispatch'),
      actor,
      timestamp: new Date().toISOString(),
      notes: notes.trim(),
    };
    this.state.movements.unshift(mov);

    const sign = type === 'Outbound' ? '-' : '+';
    this._addAudit({
      actor,
      action: `Stock ${type}`,
      entity: `${sku} · ${product.name}`,
      warehouse: `${wh.id} (${wh.location})`,
      delta: `${sign}${amount} (${prevQty} → ${nextQty})`,
      details: `${mov.reference} · ${mov.party}${mov.notes ? ` — ${mov.notes}` : ''}`,
    });

    if (type === 'Outbound' && nextQty <= product.reorderPoint) {
      this._addNotification({
        title: `${nextQty === 0 ? 'Out of Stock' : 'Low Stock Alert'}: ${sku}`,
        message: `${wh.name} dropped to ${nextQty} ${product.unit} (Threshold: ${product.reorderPoint}) after ${mov.reference}.`,
        severity: nextQty === 0 ? 'critical' : 'warning',
        targetView: 'alerts',
      });
    }

    this.notify();
    return { ok: true, movement: mov, nextQty };
  }

  adjustStockLevel({ warehouseId, sku, newQty, bin, reason, actor = 'Operations Admin' }) {
    const wh = this.getWarehouseById(warehouseId);
    const product = this.getProductBySku(sku);
    const target = Number(newQty);

    if (!wh || !product) return { ok: false, error: 'Invalid warehouse or SKU.' };
    if (!Number.isFinite(target) || target < 0) {
      return { ok: false, error: 'Adjusted stock level cannot be negative.' };
    }

    const current = this.getStockRecord(warehouseId, sku);
    const diff = target - current.qty;
    this._setStockQty(warehouseId, sku, target, bin || current.bin);

    const mov = {
      id: this._nextId('MOV', 'movement'),
      type: 'Adjustment',
      sku,
      warehouseId,
      qty: Math.abs(diff),
      reference: `ADJ-${Date.now().toString().slice(-5)}`,
      party: 'Cycle Count Verification',
      actor,
      timestamp: new Date().toISOString(),
      notes: reason.trim() || `Physical count updated (${current.qty} → ${target}).`,
    };
    this.state.movements.unshift(mov);

    this._addAudit({
      actor,
      action: 'Cycle Adjustment',
      entity: `${sku} · ${product.name}`,
      warehouse: wh.id,
      delta: `${diff >= 0 ? '+' : ''}${diff} (${current.qty} → ${target})`,
      details: mov.notes,
    });

    this.notify();
    return { ok: true };
  }

  createTransfer({ fromWarehouseId, toWarehouseId, sku, qty, priority, carrier, notes, instantComplete = false, actor = 'Operations Admin' }) {
    if (fromWarehouseId === toWarehouseId) {
      return { ok: false, error: 'Source and destination warehouses must be different.' };
    }

    const fromWh = this.getWarehouseById(fromWarehouseId);
    const toWh = this.getWarehouseById(toWarehouseId);
    const product = this.getProductBySku(sku);
    const amount = Number(qty);

    if (!fromWh || !toWh || !product) {
      return { ok: false, error: 'Please select valid warehouses and SKU.' };
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, error: 'Transfer quantity must be greater than zero.' };
    }

    const sourceQty = this.getStockQty(fromWarehouseId, sku);
    if (amount > sourceQty) {
      return {
        ok: false,
        error: `Insufficient available stock at ${fromWh.name}. Available: ${sourceQty} ${product.unit}, requested: ${amount}.`,
      };
    }

    // Deduct from source immediately (reserved / outbound)
    const nextSourceQty = sourceQty - amount;
    this._setStockQty(fromWarehouseId, sku, nextSourceQty);

    const now = new Date().toISOString();
    const id = `TRF-2026-0${this.state.seq.transfer++}`;
    const status = instantComplete ? 'Completed' : priority === 'Express' ? 'In Transit' : 'Pending';

    const transfer = {
      id,
      sku,
      fromWarehouseId,
      toWarehouseId,
      qty: amount,
      priority: priority || 'Standard',
      carrier: carrier.trim() || 'Espera Dedicated Fleet',
      status,
      createdAt: now,
      updatedAt: now,
      createdBy: actor,
      notes: notes.trim(),
    };

    this.state.transfers.unshift(transfer);

    // Log outbound transfer movement
    this.state.movements.unshift({
      id: this._nextId('MOV', 'movement'),
      type: 'Transfer Out',
      sku,
      warehouseId: fromWarehouseId,
      qty: amount,
      reference: id,
      party: `To ${toWh.id} (${toWh.location})`,
      actor,
      timestamp: now,
      notes: notes.trim() || `Transfer dispatched via ${transfer.carrier}.`,
    });

    if (instantComplete) {
      const destQty = this.getStockQty(toWarehouseId, sku);
      const nextDestQty = destQty + amount;
      this._setStockQty(toWarehouseId, sku, nextDestQty);

      this.state.movements.unshift({
        id: this._nextId('MOV', 'movement'),
        type: 'Transfer In',
        sku,
        warehouseId: toWarehouseId,
        qty: amount,
        reference: id,
        party: `From ${fromWh.id} (${fromWh.location})`,
        actor,
        timestamp: now,
        notes: `Instant ledger receipt at ${toWh.name}.`,
      });

      this._addAudit({
        actor,
        action: 'Transfer Completed',
        entity: `${id} · ${sku}`,
        warehouse: `${fromWh.id} → ${toWh.id}`,
        delta: `${amount} ${product.unit}`,
        details: `Instant transfer completed (${fromWh.name} ${sourceQty}→${nextSourceQty}, ${toWh.name} ${destQty}→${nextDestQty}).`,
      });
    } else {
      this._addAudit({
        actor,
        action: 'Transfer Created',
        entity: `${id} · ${sku}`,
        warehouse: `${fromWh.id} → ${toWh.id}`,
        delta: `-${amount} Reserved`,
        details: `${status} via ${transfer.carrier}. Source ${fromWh.id} (${sourceQty} → ${nextSourceQty}).`,
      });

      this._addNotification({
        title: `Transfer ${id} ${status}`,
        message: `${amount}× ${product.name} scheduled from ${fromWh.name} to ${toWh.name}.`,
        severity: 'info',
        targetView: 'transfers',
      });
    }

    if (nextSourceQty <= product.reorderPoint) {
      this._addNotification({
        title: `Low Stock Warning: ${sku}`,
        message: `${fromWh.name} now has ${nextSourceQty} ${product.unit} after dispatching ${id}.`,
        severity: 'warning',
        targetView: 'alerts',
      });
    }

    this.notify();
    return { ok: true, transfer };
  }

  advanceTransferStatus(transferId, nextStatus, actor = 'Operations Admin') {
    const idx = this.state.transfers.findIndex((t) => t.id === transferId);
    if (idx === -1) return { ok: false, error: 'Transfer not found.' };

    const trf = this.state.transfers[idx];
    if (trf.status === 'Completed' || trf.status === 'Cancelled') {
      return { ok: false, error: `Transfer ${transferId} is already ${trf.status}.` };
    }

    const fromWh = this.getWarehouseById(trf.fromWarehouseId);
    const toWh = this.getWarehouseById(trf.toWarehouseId);
    const product = this.getProductBySku(trf.sku);
    const now = new Date().toISOString();

    const updated = { ...trf, status: nextStatus, updatedAt: now };
    this.state.transfers[idx] = updated;

    if (nextStatus === 'In Transit') {
      this._addAudit({
        actor,
        action: 'Transfer In Transit',
        entity: `${trf.id} · ${trf.sku}`,
        warehouse: `${trf.fromWarehouseId} → ${trf.toWarehouseId}`,
        delta: `${trf.qty} ${product ? product.unit : 'Units'}`,
        details: `Carrier ${trf.carrier} departed ${fromWh ? fromWh.name : trf.fromWarehouseId}.`,
      });
    } else if (nextStatus === 'Completed') {
      const destPrev = this.getStockQty(trf.toWarehouseId, trf.sku);
      const destNext = destPrev + trf.qty;
      this._setStockQty(trf.toWarehouseId, trf.sku, destNext);

      this.state.movements.unshift({
        id: this._nextId('MOV', 'movement'),
        type: 'Transfer In',
        sku: trf.sku,
        warehouseId: trf.toWarehouseId,
        qty: trf.qty,
        reference: trf.id,
        party: `From ${trf.fromWarehouseId} (${fromWh ? fromWh.location : ''})`,
        actor,
        timestamp: now,
        notes: `Confirmed receipt into ${toWh ? toWh.name : trf.toWarehouseId}.`,
      });

      this._addAudit({
        actor,
        action: 'Transfer Completed',
        entity: `${trf.id} · ${trf.sku}`,
        warehouse: `${trf.fromWarehouseId} → ${trf.toWarehouseId}`,
        delta: `+${trf.qty} (${destPrev} → ${destNext})`,
        details: `Destination ${toWh ? toWh.name : trf.toWarehouseId} confirmed receipt.`,
      });

      this._addNotification({
        title: `Transfer Completed: ${trf.id}`,
        message: `${trf.qty}× ${product ? product.name : trf.sku} received at ${toWh ? toWh.name : trf.toWarehouseId}.`,
        severity: 'info',
        targetView: 'transfers',
      });
    } else if (nextStatus === 'Cancelled') {
      // Return reserved stock back to source warehouse
      const srcPrev = this.getStockQty(trf.fromWarehouseId, trf.sku);
      const srcNext = srcPrev + trf.qty;
      this._setStockQty(trf.fromWarehouseId, trf.sku, srcNext);

      this.state.movements.unshift({
        id: this._nextId('MOV', 'movement'),
        type: 'Adjustment',
        sku: trf.sku,
        warehouseId: trf.fromWarehouseId,
        qty: trf.qty,
        reference: trf.id,
        party: 'Transfer Cancellation Return',
        actor,
        timestamp: now,
        notes: `Returned reserved stock from cancelled transfer ${trf.id}.`,
      });

      this._addAudit({
        actor,
        action: 'Transfer Cancelled',
        entity: `${trf.id} · ${trf.sku}`,
        warehouse: `${trf.fromWarehouseId} → ${trf.toWarehouseId}`,
        delta: `+${trf.qty} Returned (${srcPrev} → ${srcNext})`,
        details: `Transfer cancelled; reserved inventory restored to ${fromWh ? fromWh.name : trf.fromWarehouseId}.`,
      });
    }

    this.notify();
    return { ok: true, transfer: updated };
  }
}

export const store = new InventoryStore();
