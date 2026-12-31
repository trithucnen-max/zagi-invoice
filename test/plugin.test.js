'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const backend = require('../backend/index.js');
const { cleanTaxCode, buildInvoicePayload, isPathInsideDir } = require('../backend/helpers.js');

const ROOT = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'zagi-plugin.json'), 'utf8'));

test('manifest contract matches backend nodes and routes', () => {
  assert.equal(manifest.apiVersion, 1);
  assert.ok(manifest.permissions.includes('workflow:nodes'));
  for (const n of manifest.contributes.workflowNodes) {
    assert.equal(typeof backend.nodes[n.type], 'function', `missing node ${n.type}`);
  }
  for (const r of manifest.contributes.routes) {
    const key = `${r.method} ${r.path}`;
    assert.equal(typeof backend.routes[key], 'function', `missing route ${key}`);
  }
});

test('UI has no inline scripts or blocked confirm/alert calls', () => {
  for (const file of ['ui/page.html', 'ui/chat-panel.html', 'ui/page.js', 'ui/chat-panel.js']) {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.ok(!/<script(?![^>]*src=)/i.test(src), `inline script in ${file}`);
    assert.ok(!/\bwindow\.(confirm|alert|prompt)\s*\(/.test(src), `blocked modal in ${file}`);
  }
});

test('buildInvoicePayload enforces buyer companyName when taxCode is given', () => {
  assert.throws(() => buildInvoicePayload({ taxCode: '0316794479', itemName: 'Gói A', unitPrice: 100000 }, { defaultSeriesNotation: '1C26TAA' }));
  const { payload, totalAmount } = buildInvoicePayload({
    taxCode: '0316794479',
    companyName: 'CTY TNHH DEMO',
    itemName: 'Gói A',
    quantity: 2,
    unitPrice: 100000,
    taxRate: 10,
  }, { defaultSeriesNotation: '1C26TAA' });
  assert.equal(payload.buyer.taxCode, '0316794479');
  assert.equal(totalAmount, 220000);
});

test('cleanTaxCode and isPathInsideDir guard inputs', () => {
  assert.equal(cleanTaxCode('0316 794 479-001'), '0316794479-001');
  assert.equal(isPathInsideDir('/tmp/a/file.pdf', '/tmp/a'), true);
  assert.equal(isPathInsideDir('/tmp/b/file.pdf', '/tmp/a'), false);
});

test('status command works without credentials', async () => {
  const res = await backend.commands.status({}, {});
  assert.equal(res.ok, true);
  assert.equal(res.hasCassoConfig, false);
});
