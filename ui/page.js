'use strict';
(function () {
  const { escapeHtml, formatVnd, setStatus } = window.ZagiInvoiceUI;
  const $ = id => document.getElementById(id);

  function call(cmd, params) {
    return window.zagi.backend.call(cmd, params || {});
  }

  function askConfirm(message) {
    return new Promise(resolve => {
      const modal = $('confirmModal');
      $('confirmMsg').textContent = message;
      modal.classList.add('open');
      const done = val => {
        modal.classList.remove('open');
        $('confirmOk').onclick = null;
        $('confirmCancel').onclick = null;
        resolve(val);
      };
      $('confirmOk').onclick = () => done(true);
      $('confirmCancel').onclick = () => done(false);
    });
  }

  function readForm() {
    return {
      companyName: $('buyerCompany').value.trim(),
      taxCode: $('buyerTax').value.trim(),
      buyerName: $('buyerName').value.trim(),
      email: $('buyerEmail').value.trim(),
      address: $('buyerAddress').value.trim(),
      itemName: $('itemName').value.trim(),
      quantity: Number($('itemQty').value) || 1,
      unitPrice: Number($('itemPrice').value) || 0,
      taxRate: Number($('itemTax').value),
      paymentMethod: $('payMethod').value,
    };
  }

  async function refresh() {
    try {
      const st = await call('status');
      const ready = st.hasCassoConfig ? 'Đã kết nối Xinvoice OpenAPI' : 'Chưa cấu hình Casso App ID/Secret';
      const gdt = st.hasGdtConfig ? ' · GDT sẵn sàng' : ' · Chưa cấu hình GDT';
      setStatus($('statusText'), ready + gdt, !st.hasCassoConfig);
      const list = await call('listInvoices');
      $('listSource').textContent = list.source || 'local';
      const rows = Array.isArray(list.items) ? list.items : [];
      if (!rows.length) {
        $('invoiceBody').innerHTML = '<tr><td colspan="6" class="muted">Chưa có hoá đơn nào.</td></tr>';
        return;
      }
      $('invoiceBody').innerHTML = rows.map(r => `
        <tr>
          <td>${escapeHtml(r.invoiceNo || r.id || '')}</td>
          <td>${escapeHtml(r.buyerName || (r.buyer && r.buyer.companyName) || '')}</td>
          <td>${escapeHtml(r.taxCode || (r.buyer && r.buyer.taxCode) || '')}</td>
          <td>${escapeHtml(formatVnd(r.totalAmount || 0))}</td>
          <td><span class="badge">${escapeHtml(r.status || 'DRAFT')}</span></td>
          <td>${r.status === 'DRAFT' ? `<button type="button" data-issue="${escapeHtml(r.id)}">Phát hành</button>` : `<button type="button" data-pdf="${escapeHtml(r.id)}">PDF</button>`}</td>
        </tr>
      `).join('');
      $('invoiceBody').querySelectorAll('[data-issue]').forEach(btn => {
        btn.onclick = async () => {
          if (!await askConfirm('Phát hành hoá đơn nháp ' + btn.dataset.issue + '?')) return;
          try {
            await call('issueInvoice', { draftId: btn.dataset.issue });
            setStatus($('formStatus'), 'Đã phát hành hoá đơn.');
            refresh();
          } catch (e) { setStatus($('formStatus'), e.message || String(e), true); }
        };
      });
      $('invoiceBody').querySelectorAll('[data-pdf]').forEach(btn => {
        btn.onclick = async () => {
          try {
            const res = await call('downloadFile', { invoiceId: btn.dataset.pdf, kind: 'pdf' });
            setStatus($('formStatus'), 'Đã tải PDF: ' + res.filePath);
          } catch (e) { setStatus($('formStatus'), e.message || String(e), true); }
        };
      });
    } catch (e) {
      setStatus($('statusText'), e.message || String(e), true);
    }
  }

  function init() {
    $('btnRefresh').onclick = refresh;
    $('btnLookup').onclick = async () => {
      const code = $('taxInput').value.trim();
      setStatus($('taxResult'), 'Đang tra cứu…');
      try {
        const res = await call('lookupTax', { taxCode: code });
        $('buyerTax').value = res.taxCode || code;
        $('buyerCompany').value = res.companyName || '';
        $('buyerAddress').value = res.address || '';
        setStatus($('taxResult'), `${res.companyName} — ${res.address}`);
      } catch (e) {
        setStatus($('taxResult'), e.message || String(e), true);
      }
    };
    $('btnDraft').onclick = async () => {
      try {
        const res = await call('createDraft', readForm());
        setStatus($('formStatus'), `Đã tạo nháp: ${res.id} (${formatVnd(res.totalAmount)})`);
        refresh();
      } catch (e) { setStatus($('formStatus'), e.message || String(e), true); }
    };
    $('btnIssue').onclick = async () => {
      if (!await askConfirm('Xác nhận ký số & phát hành hoá đơn trực tiếp?')) return;
      try {
        const res = await call('issueInvoice', readForm());
        setStatus($('formStatus'), `Đã phát hành: ${res.invoiceNo || res.id}`);
        refresh();
      } catch (e) { setStatus($('formStatus'), e.message || String(e), true); }
    };
    refresh();
  }

  window.zagi.ready(init);
})();
