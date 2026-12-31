'use strict';
(function () {
  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[ch]));
  }

  function formatVnd(v) {
    return Math.round(Number(v) || 0).toLocaleString('vi-VN') + ' ₫';
  }

  async function copySafe(text) {
    const str = String(text || '');
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) return true;
    } catch {}
    return false;
  }

  function setStatus(el, msg, isError) {
    if (!el) return;
    el.textContent = msg || '';
    el.style.color = isError ? 'var(--dp-danger, #dc2626)' : 'var(--dp-text-muted, #64748b)';
  }

  window.ZagiInvoiceUI = { escapeHtml, formatVnd, copySafe, setStatus };
})();
