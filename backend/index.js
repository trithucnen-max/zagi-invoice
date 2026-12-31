'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { XinvoiceClient } = require('./xinvoiceClient');
const { cleanTaxCode, buildInvoicePayload, createWriteQueue, isPathInsideDir } = require('./helpers');

const enqueueWrite = createWriteQueue();

function getDataDir(ctx) {
  return (ctx && ctx.dataDir) || process.env.ZAGI_PLUGIN_DATA_DIR || path.join(os.tmpdir(), 'zagi-invoice');
}

async function readSettings(ctx) {
  if (ctx && ctx.zagi && ctx.zagi.settings && typeof ctx.zagi.settings.getAll === 'function') {
    return (await ctx.zagi.settings.getAll()) || {};
  }
  return {};
}

async function getHistory(ctx) {
  if (!ctx || !ctx.zagi || !ctx.zagi.storage) return [];
  const data = await ctx.zagi.storage.get('history');
  return Array.isArray(data) ? data : [];
}

async function pushHistory(ctx, entry) {
  if (!ctx || !ctx.zagi || !ctx.zagi.storage) return;
  await enqueueWrite(async () => {
    const list = await getHistory(ctx);
    const next = [entry, ...list.filter(x => x.id !== entry.id)].slice(0, 100);
    await ctx.zagi.storage.set('history', next);
  });
}

function makeClient(ctx) {
  return new XinvoiceClient(() => readSettings(ctx));
}

const commands = {
  async status(_params, ctx) {
    const s = await readSettings(ctx);
    const history = await getHistory(ctx);
    return {
      ok: true,
      hasGdtConfig: !!(s.gdtClientId && s.gdtApiKey),
      hasCassoConfig: !!(s.cassoAppId && s.cassoAppSecret),
      defaultSeriesNotation: String(s.defaultSeriesNotation || ''),
      defaultTaxRate: Number(s.defaultTaxRate ?? 8),
      historyCount: history.length,
    };
  },

  async identity(_params, ctx) {
    return makeClient(ctx).getIdentity();
  },

  async lookupTax(params = {}, ctx) {
    const code = cleanTaxCode(params.taxCode);
    if (code.length < 10) throw new Error('Mã số thuế không hợp lệ (tối thiểu 10 chữ số).');
    return makeClient(ctx).lookupTax(code);
  },

  async listInvoices(params = {}, ctx) {
    const s = await readSettings(ctx);
    if (s.cassoAppId && s.cassoAppSecret) {
      const remote = await makeClient(ctx).listInvoices({
        page: params.page || 1,
        pageSize: params.pageSize || 20,
        status: params.status || '',
        search: params.search || '',
      });
      const items = Array.isArray(remote) ? remote : (remote && Array.isArray(remote.items) ? remote.items : []);
      return { source: 'xinvoice', items };
    }
    return { source: 'local', items: await getHistory(ctx) };
  },

  async createDraft(params = {}, ctx) {
    const s = await readSettings(ctx);
    const { payload, totalAmount } = buildInvoicePayload(params, s);
    const res = await makeClient(ctx).createDraft(payload);
    const id = String((res && res.id) || '');
    const record = {
      id,
      status: 'DRAFT',
      seriesNotation: payload.seriesNotation,
      buyerName: payload.buyer.companyName || payload.buyer.name,
      taxCode: payload.buyer.taxCode,
      totalAmount,
      createdAt: Date.now(),
    };
    await pushHistory(ctx, record);
    return { id, status: 'DRAFT', totalAmount, seriesNotation: payload.seriesNotation };
  },

  async issueInvoice(params = {}, ctx) {
    const s = await readSettings(ctx);
    const client = makeClient(ctx);
    if (params.draftId && String(params.draftId).trim()) {
      const id = String(params.draftId).trim();
      const res = await client.issueDraft(id);
      return {
        id,
        invoiceNo: String((res && res.invoiceNo) || ''),
        status: String((res && res.status) || 'ISSUED'),
        totalAmount: Number((res && res.totalAmount) || 0),
      };
    }
    const { payload, totalAmount } = buildInvoicePayload(params, s);
    const res = await client.issueDirect(payload);
    const id = String((res && res.id) || '');
    const invoiceNo = String((res && res.invoiceNo) || '');
    await pushHistory(ctx, {
      id,
      invoiceNo,
      status: 'ISSUED',
      seriesNotation: payload.seriesNotation,
      buyerName: payload.buyer.companyName || payload.buyer.name,
      taxCode: payload.buyer.taxCode,
      totalAmount,
      createdAt: Date.now(),
    });
    return { id, invoiceNo, status: 'ISSUED', totalAmount };
  },

  async downloadFile(params = {}, ctx) {
    const id = String(params.invoiceId || params.id || '').trim();
    const kind = params.kind === 'xml' ? 'xml' : 'pdf';
    if (!id) throw new Error('Thiếu mã hoá đơn.');
    const safeId = id.replace(/[^\w-]/g, '_');
    const outDir = path.join(getDataDir(ctx), 'downloads');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, `invoice_${safeId}.${kind}`);
    if (!isPathInsideDir(outPath, outDir)) throw new Error('Đường dẫn lưu file không hợp lệ.');
    const buf = await makeClient(ctx).downloadFile(id, kind);
    fs.writeFileSync(outPath, buf);
    return { ok: true, filePath: outPath, bytes: buf.length };
  },

  async resendEmail(params = {}, ctx) {
    const invoiceId = String(params.invoiceId || params.id || '').trim();
    const rawEmails = Array.isArray(params.emails) ? params.emails : String(params.emails || '').split(/[,\s;]+/);
    const emails = rawEmails.map(x => String(x || '').trim()).filter(Boolean);
    if (!invoiceId) throw new Error('Thiếu mã hoá đơn.');
    if (!emails.length) throw new Error('Vui lòng nhập ít nhất 1 email người nhận.');
    await makeClient(ctx).resendEmail(invoiceId, emails);
    return { ok: true, invoiceId, sentTo: emails.join(', ') };
  },
};

const nodes = {
  'invoice.lookupTax': async (cfg, _run, ctx) => commands.lookupTax(cfg || {}, ctx),
  'invoice.createDraft': async (cfg, _run, ctx) => commands.createDraft(cfg || {}, ctx),
  'invoice.issue': async (cfg, _run, ctx) => commands.issueInvoice(cfg || {}, ctx),
  'invoice.resendEmail': async (cfg, _run, ctx) => commands.resendEmail(cfg || {}, ctx),
};

const routes = {
  'GET /status': async (_req, ctx) => commands.status({}, ctx),
  'GET /tax/:taxCode': async (req, ctx) => commands.lookupTax({ taxCode: req.params && req.params.taxCode }, ctx),
  'GET /invoices': async (req, ctx) => commands.listInvoices((req && req.query) || {}, ctx),
  'POST /invoices/draft': async (req, ctx) => commands.createDraft((req && req.body) || {}, ctx),
  'POST /invoices/issue': async (req, ctx) => commands.issueInvoice((req && req.body) || {}, ctx),
};

module.exports = {
  async activate() {},
  commands,
  nodes,
  routes,
};
