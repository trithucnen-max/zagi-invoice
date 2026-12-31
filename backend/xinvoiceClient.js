'use strict';

const GDT_BASE = 'https://api.xinvoice.vn';
const CASSO_BASE = 'https://openapi.casso.vn';

class XinvoiceClient {
  constructor(getSettings) {
    this.getSettings = getSettings;
    this.tokenCache = { accessToken: '', expiresAt: 0 };
  }

  async lookupTax(taxCode) {
    const s = await this.getSettings();
    if (!s.gdtClientId || !s.gdtApiKey) {
      throw new Error('Chưa cấu hình Xinvoice GDT Client ID / API Key trong Cài đặt.');
    }
    const url = `${GDT_BASE}/gdt-api/tax-payer/${encodeURIComponent(taxCode)}`;
    const res = await globalThis.fetch(url, {
      headers: {
        'client-id': s.gdtClientId,
        'api-key': s.gdtApiKey,
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `Lỗi tra cứu MST (HTTP ${res.status})`);
    const d = data.data || data;
    return {
      taxCode: String(d.taxID || d.taxCode || taxCode),
      companyName: String(d.name || d.companyName || ''),
      address: String(d.address || ''),
      taxDepartment: String(d.taxDepartment || ''),
      status: String(d.status || ''),
    };
  }

  async getAccessToken(force = false) {
    if (!force && this.tokenCache.accessToken && Date.now() < this.tokenCache.expiresAt - 60_000) {
      return this.tokenCache.accessToken;
    }
    const s = await this.getSettings();
    if (!s.cassoAppId || !s.cassoAppSecret) {
      throw new Error('Chưa cấu hình Casso OpenAPI App ID / App Secret trong Cài đặt.');
    }
    const body = new URLSearchParams({
      app_id: s.cassoAppId,
      app_secret: s.cassoAppSecret,
    });
    const res = await globalThis.fetch(`${CASSO_BASE}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token) {
      throw new Error(data.message || `Không lấy được token Casso OpenAPI (HTTP ${res.status})`);
    }
    this.tokenCache = {
      accessToken: data.access_token,
      expiresAt: Date.now() + (Number(data.expires_in) || 86_400) * 1000,
    };
    return this.tokenCache.accessToken;
  }

  async apiRequest(method, endpoint, body) {
    let token = await this.getAccessToken(false);
    const send = t => globalThis.fetch(`${CASSO_BASE}${endpoint}`, {
      method,
      headers: {
        Authorization: `Bearer ${t}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    let res = await send(token);
    if (res.status === 401) {
      token = await this.getAccessToken(true);
      res = await send(token);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || data.code || `Xinvoice API error (HTTP ${res.status})`);
    return data.data !== undefined ? data.data : data;
  }

  getIdentity() {
    return this.apiRequest('GET', '/xinvoice/v1/identity');
  }

  listInvoices(params = {}) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.apiRequest('GET', `/xinvoice/v1/invoices${suffix}`);
  }

  createDraft(payload) {
    return this.apiRequest('POST', '/xinvoice/v1/invoices/draft', payload);
  }

  issueDirect(payload) {
    return this.apiRequest('POST', '/xinvoice/v1/invoices/issue', payload);
  }

  issueDraft(id) {
    return this.apiRequest('POST', `/xinvoice/v1/invoices/${encodeURIComponent(id)}/issue`);
  }

  resendEmail(id, emails) {
    return this.apiRequest('POST', `/xinvoice/v1/invoices/${encodeURIComponent(id)}/resend-email`, { emails });
  }

  async downloadFile(id, kind) {
    const ext = kind === 'xml' ? 'xml' : 'pdf';
    let token = await this.getAccessToken(false);
    const send = t => globalThis.fetch(`${CASSO_BASE}/xinvoice/v1/invoices/${encodeURIComponent(id)}/download/${ext}`, {
      headers: { Authorization: `Bearer ${t}` },
    });
    let res = await send(token);
    if (res.status === 401) {
      token = await this.getAccessToken(true);
      res = await send(token);
    }
    if (!res.ok) throw new Error(`Không tải được file ${ext.toUpperCase()} (HTTP ${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }
}

module.exports = { XinvoiceClient };
