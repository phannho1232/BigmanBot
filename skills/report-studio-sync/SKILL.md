---
name: report-studio-sync
description: "Đồng bộ hai chiều Bảng Báo Cáo Điều Hành 60 Giây (Net GMV, CIR/TACOS, Lãi Ròng & Sức Khỏe Shop) qua memory/report-studio.md với cơ chế đọc JSON siêu tiết kiệm token."
tags: ecommerce, report, analytics, shopee, tiktok-shop
---

# Đồng bộ Bảng Báo Cáo Điều Hành (`report-studio-sync`)

Giao diện 3 tab Báo Cáo đọc và lưu dữ liệu trực tiếp tại `memory/report-studio.md` qua công cụ `<skillDir>/scripts/report-studio.mjs`.

## Quy tắc Đọc JSON Siêu Tiết Kiệm Token (BẮT BUỘC — Cấm chụp `snapshot` lặp lại)

1. **Dùng công cụ lõi `agent_browser_json` đọc JSON API Data Compass / Phân tích Bán hàng & Account Health (0 token bơm hook):**
   - Mở trang Phân tích Bán hàng / Data Compass & Sức khỏe Gian hàng bằng `agent_browser_open({ url, noSnapshot: true })`.
   - Gọi `agent_browser_json({ source: "network", action: "list" })` rồi `action: "read"` hoặc `action: "save"` để đọc thẳng JSON chỉ số Gross GMV, hoàn/hủy, đơn hàng, CR%, chi phí Ads, điểm phạt & Top SKU — **TUYỆT ĐỐI KHÔNG** chụp `agent_browser_snapshot` nhiều lần.
2. **Ghi toàn bộ báo cáo bằng 1 lệnh (`batch-json`):**
   - Tổng hợp `metrics`, `health`, `roomNotes`, `skuMovers`, `actions` vào 1 JSON và gọi `batch-json` **1 lần duy nhất**.

## Các lệnh CLI của `report-studio.mjs`

```sh
node "<skillDir>/scripts/report-studio.mjs" summary
node "<skillDir>/scripts/report-studio.mjs" browser-hook
node "<skillDir>/scripts/report-studio.mjs" batch-json /tmp/report-sync.json
# Định dạng JSON: { "saveHistory": true, "metrics": {...}, "health": {...}, "roomNotes": {...}, "skuMovers": [...], "actions": [...] }

node "<skillDir>/scripts/report-studio.mjs" zalo-text
node "<skillDir>/scripts/report-studio.mjs" set-metrics --gross 25000000 --cancel 1500000 --orders 85 --ads 2800000
node "<skillDir>/scripts/report-studio.mjs" set-health --rating 4.9 --penalty 0 --late 0.4 --cancel 0.6 --chat 97
node "<skillDir>/scripts/report-studio.mjs" upsert-action --priority P1 --dept ads --task "Tối ưu ngân sách chiến dịch có CIR vượt trần"
```
