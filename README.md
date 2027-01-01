# Zagi Invoice (Xinvoice / Casso)

> **Trạng thái: Beta** — Tính năng đang tiếp tục hoàn thiện. Mọi góp ý hoặc báo lỗi vui lòng gửi về email: **dinhthuyduong86@gmail.com**.

Plugin hoá đơn điện tử chuẩn **Nghị định 123/2020/NĐ-CP** và **Thông tư 78/2021/TT-BTC** tích hợp trực tiếp trong **Zagi 4** qua dịch vụ **Xinvoice (Casso)**.

- **Plugin ID:** `io.github.trithucnen-max.invoice`
- **Phiên bản:** `v1.0.0`
- **Tương thích:** Zagi `>= 4.0.0`

## 1. Tính năng chính
- **Tra cứu Mã số Thuế (GDT API):** tự điền Tên công ty, Địa chỉ, Cơ quan thuế ngay trên trang chính hoặc panel cạnh khung chat.
- **Lập hoá đơn nháp (`DRAFT`) & Phát hành trực tiếp (`ISSUED`):** hỗ trợ đầy đủ thuế suất `-2` (KKNT), `-1` (KCT), `0%`, `5%`, `8%`, `10%` và phương thức thanh toán `CK`, `TM`, `TM/CK`.
- **Tải file pháp lý PDF/XML:** tải trực tiếp không giới hạn dung lượng 5 MB.
- **Gửi lại email hoá đơn** cho khách hàng.

## 2. Cài đặt & Cấu hình
1. Mở **Zagi → Công cụ → Ứng dụng, API & Webhook → Kho ứng dụng** → cài **Zagi Invoice (Xinvoice)** và bật lên.
2. Vào phần **Cài đặt** của plugin và điền 2 tầng xác thực:
   - **Tra cứu MST (GDT API):** `Xinvoice GDT Client ID` và `Xinvoice GDT API Key` (cấp tại `xinvoice.vn`).
   - **Hoá đơn điện tử (Casso OpenAPI):** `Casso OpenAPI App ID` và `Casso OpenAPI App Secret` (tạo ứng dụng tại `open.casso.vn`).
   - **Ký hiệu hoá đơn mặc định:** ví dụ `1C26TAA` (phải là ký hiệu đang hoạt động trong tài khoản Xinvoice).
   - **Thuế suất mặc định:** mặc định `8%`.

## 3. Hướng dẫn sử dụng
- **Trang chính (`Hoá đơn (Xinvoice)`):**
  1. Nhập MST vào ô **1. Tra cứu Mã số Thuế** → bấm **Tra cứu MST** (tự động điền xuống form bên dưới).
  2. Điền tên hàng hoá/dịch vụ, số lượng, đơn giá, chọn thuế suất & thanh toán.
  3. Bấm **Tạo hoá đơn nháp** (để kiểm tra trước) hoặc **Phát hành trực tiếp** (có hộp xác nhận trước khi ký số gửi cơ quan thuế).
  4. Ở bảng danh sách: bấm **Phát hành** cho hoá đơn nháp hoặc **PDF** để tải bản thể hiện.
- **Panel cạnh khung chat (`Hoá đơn / MST`):** tra nhanh MST khi đang chat với khách và bấm **Copy thông tin**.

## 4. Workflow Nodes
| Node Type | Chức năng | Outputs (`{{ $node.<id>.<field> }}`) |
|---|---|---|
| `invoice.lookupTax` | Tra cứu MST qua GDT | `taxCode`, `companyName`, `address`, `taxDepartment`, `status` |
| `invoice.createDraft` | Tạo hoá đơn nháp | `id`, `status`, `totalAmount`, `seriesNotation` |
| `invoice.issue` | Phát hành hoá đơn (từ nháp hoặc trực tiếp) | `id`, `invoiceNo`, `status`, `totalAmount` |
| `invoice.resendEmail` | Gửi lại email hoá đơn | `ok`, `invoiceId`, `sentTo` |

**Ví dụ Workflow:** `Khi nhận thanh toán (Casso/SePay)` → `invoice.lookupTax` → `invoice.issue` → `Gửi tin nhắn Zalo báo số hoá đơn cho khách`.

## 5. Public REST API
Base URL: `http://127.0.0.1:9900/api/v1/plugins/io.github.trithucnen-max.invoice`

| Method | Path | Scope | Mô tả |
|---|---|---|---|
| `GET` | `/status` | `any` | Trạng thái cấu hình GDT / Casso |
| `GET` | `/tax/:taxCode` | `erp:read` | Tra cứu MST |
| `GET` | `/invoices` | `erp:read` | Danh sách hoá đơn |
| `POST` | `/invoices/draft` | `erp:read` | Lập hoá đơn nháp |
| `POST` | `/invoices/issue` | `erp:read` | Phát hành hoá đơn |

## 6. Xử lý lỗi thường gặp
- **Báo thiếu Tên công ty khi có MST:** theo chuẩn NĐ 123, đã nhập `taxCode` thì bắt buộc phải có `companyName` (bấm **Tra cứu MST** để tự điền).
- **Lỗi `HTTP 401`:** token Casso hết hạn — plugin sẽ tự lấy lại token mới; nếu vẫn lỗi hãy kiểm tra lại `App ID` / `App Secret`.
- **Không thấy file PDF:** file được lưu trong `plugin-data/default/io.github.trithucnen-max.invoice/downloads/`.
