'use strict';
(function () {
  const { copySafe, setStatus } = window.ZagiInvoiceUI;
  let lastText = '';
  window.zagi.ready(() => {
    document.getElementById('pLookup').onclick = async () => {
      const code = document.getElementById('pTax').value.trim();
      setStatus(document.getElementById('pResult'), 'Đang tra cứu…');
      try {
        const r = await window.zagi.backend.call('lookupTax', { taxCode: code });
        lastText = `${r.companyName}\nMST: ${r.taxCode}\nĐC: ${r.address}`;
        setStatus(document.getElementById('pResult'), lastText);
        document.getElementById('pCopy').style.display = 'block';
      } catch (e) {
        setStatus(document.getElementById('pResult'), e.message || String(e), true);
      }
    };
    document.getElementById('pCopy').onclick = async () => {
      if (await copySafe(lastText)) setStatus(document.getElementById('pResult'), 'Đã copy!\n' + lastText);
    };
  });
})();
