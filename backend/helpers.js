'use strict';
const path = require('node:path');

const VALID_TAX_RATES = new Set([-2, -1, 0, 5, 8, 10]);
const VALID_PAYMENT_METHODS = new Set(['TM', 'CK', 'TM/CK']);

function isPathInsideDir(targetPath, baseDir) {
  if (!targetPath || !baseDir) return false;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  const rel = path.relative(resolvedBase, resolvedTarget);
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function createWriteQueue() {
  let chain = Promise.resolve();
  return fn => {
    const next = chain.then(fn, fn);
    chain = next.catch(() => {});
    return next;
  };
}

function cleanTaxCode(raw) {
  return String(raw || '').replace(/[^\d-]/g, '').trim();
}

function normalizeItems(items, defaultTaxRate = 8) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) throw new Error('Hoá đơn phải có ít nhất 1 hàng hoá hoặc dịch vụ.');
  return list.map(raw => {
    const name = String(raw.name || '').trim();
    if (!name) throw new Error('Tên hàng hoá/dịch vụ không được để trống.');
    const quantity = Number(raw.quantity ?? 1);
    const unitPrice = Number(raw.unitPrice ?? 0);
    const discountAmount = Number(raw.discountAmount ?? 0);
    const taxRate = VALID_TAX_RATES.has(Number(raw.taxRate)) ? Number(raw.taxRate) : Number(defaultTaxRate);
    if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Số lượng phải lớn hơn 0.');
    if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new Error('Đơn giá không hợp lệ.');
    const amount = Math.max(0, Math.round(quantity * unitPrice - discountAmount));
    const taxAmount = taxRate > 0 ? Math.round((amount * taxRate) / 100) : 0;
    return {
      name,
      unit: String(raw.unit || 'Cái').trim() || 'Cái',
      quantity,
      unitPrice,
      amount,
      taxRate,
      taxAmount,
      totalAmount: amount + taxAmount,
      discountAmount,
    };
  });
}

function buildInvoicePayload(input = {}, defaults = {}) {
  const buyer = input.buyer || {};
  const taxCode = cleanTaxCode(buyer.taxCode ?? input.taxCode);
  const companyName = String(buyer.companyName ?? input.companyName ?? '').trim();
  const buyerName = String(buyer.name ?? input.buyerName ?? companyName).trim();
  if (taxCode && !companyName) {
    throw new Error('Khi nhập Mã số thuế người mua, bắt buộc phải có Tên công ty.');
  }
  const seriesNotation = String(input.seriesNotation || defaults.defaultSeriesNotation || '').trim();
  if (!seriesNotation) {
    throw new Error('Chưa có ký hiệu hoá đơn (seriesNotation). Vui lòng cấu hình trong Cài đặt.');
  }
  const paymentMethod = VALID_PAYMENT_METHODS.has(input.paymentMethod) ? input.paymentMethod : 'CK';
  const rawItems = Array.isArray(input.items) && input.items.length
    ? input.items
    : [{
        name: input.itemName,
        unit: input.unit || 'Gói',
        quantity: input.quantity ?? 1,
        unitPrice: input.unitPrice ?? 0,
        taxRate: input.taxRate ?? defaults.defaultTaxRate ?? 8,
      }];
  const items = normalizeItems(rawItems, defaults.defaultTaxRate ?? 8);
  const totalAmount = items.reduce((sum, it) => sum + it.totalAmount, 0);
  return {
    payload: {
      seriesNotation,
      issueDate: input.issueDate || new Date().toISOString(),
      currency: 'VND',
      exchangeRate: 1,
      paymentMethod,
      buyer: {
        name: buyerName || 'Khách lẻ',
        companyName,
        taxCode,
        address: String(buyer.address ?? input.address ?? '').trim(),
        email: String(buyer.email ?? input.email ?? '').trim(),
        phone: String(buyer.phone ?? input.phone ?? '').trim(),
      },
      items,
      note: String(input.note || '').trim(),
    },
    totalAmount,
  };
}

function formatVnd(value) {
  return `${Math.round(Number(value) || 0).toLocaleString('vi-VN')} ₫`;
}

module.exports = {
  VALID_TAX_RATES,
  VALID_PAYMENT_METHODS,
  isPathInsideDir,
  createWriteQueue,
  cleanTaxCode,
  normalizeItems,
  buildInvoicePayload,
  formatVnd,
};
