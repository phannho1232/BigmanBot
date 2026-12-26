---
name: koc-studio-sync
description: "Đồng bộ hai chiều Bảng Quản Trị Booking KOC, Hoa Hồng Affiliate & Mẫu Thử qua memory/koc-studio.md với cơ chế đọc JSON & nhập Batch siêu tiết kiệm token."
tags: ecommerce, koc, affiliate, shopee-ams, tiktok-shop
---

# Đồng bộ Bảng Quản Trị KOC & Affiliate (`koc-studio-sync`)

Giao diện 3 tab Book KOC đọc và lưu dữ liệu trực tiếp tại `memory/koc-studio.md` qua công cụ `<skillDir>/scripts/koc-studio.mjs`.

## Quy tắc Đọc JSON Siêu Tiết Kiệm Token (BẮT BUỘC — Cấm lật trang chụp `snapshot`)

1. **Dùng công cụ lõi `agent_browser_json` đọc JSON API Affiliate Center / Shopee AMS (0 token bơm hook):**
   - Mở Affiliate Center / Tìm kiếm Creator / Quản lý Mẫu thử hoặc danh sách sản phẩm hoa hồng bằng `agent_browser_open({ url, noSnapshot: true })`.
   - Gọi `agent_browser_json({ source: "network", action: "list" })` rồi `action: "read"` hoặc `action: "save"` để lấy danh sách KOC (handle, followers, GMV 30d, tỷ lệ đăng bài) hoặc danh sách SKU hoa hồng dưới dạng **JSON thuần** — **TUYỆT ĐỐI KHÔNG** lật trang chụp `agent_browser_snapshot` từng dòng.
2. **Ghi hàng loạt bằng 1 lệnh (`batch-json` hoặc `import-csv`):**
   - Dùng `batch-json` để đẩy hàng chục/trăm SKU hoặc KOC vào `memory/koc-studio.md` chỉ trong **1 lần ghi nguyên tử**.

## Các lệnh CLI của `koc-studio.mjs`

```sh
node "<skillDir>/scripts/koc-studio.mjs" criteria
node "<skillDir>/scripts/koc-studio.mjs" browser-hook
node "<skillDir>/scripts/koc-studio.mjs" batch-json /tmp/koc-sync.json
# Định dạng JSON: { "skus": [...], "kocs": [...] }

node "<skillDir>/scripts/koc-studio.mjs" import-csv /path/to/exported-affiliate-skus.csv
node "<skillDir>/scripts/koc-studio.mjs" upsert-sku --name "Tên SP" --price 299000 --open 8 --target 12
node "<skillDir>/scripts/koc-studio.mjs" upsert --handle "@creator" --name "Tên KOC" --followers 25000 --gmv 85000000 --stage pending
node "<skillDir>/scripts/koc-studio.mjs" set-stage --handle "@creator" --stage invited --note "Đã gửi lời mời Target"
```
