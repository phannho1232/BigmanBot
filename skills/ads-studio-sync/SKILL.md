---
name: ads-studio-sync
description: "Đồng bộ hai chiều Bảng Quản Lý Quảng Cáo Sàn TMĐT, Điểm Hòa Vốn ROAS & Kiểm Toán Chiến Dịch qua memory/ads-studio.md với cơ chế đọc JSON & nhập Batch siêu tiết kiệm token."
tags: ecommerce, ads, gmv-max, shopee-ads, tiktok-ads
---

# Đồng bộ Bảng Quản Lý Quảng Cáo (`ads-studio-sync`)

Giao diện Quản Lý Quảng Cáo đọc và lưu dữ liệu trực tiếp tại `memory/ads-studio.md` qua công cụ `<skillDir>/scripts/ads-studio.mjs`.

## Quy tắc Đọc JSON Siêu Tiết Kiệm Token (BẮT BUỘC — Cấm lật trang chụp `snapshot`)

1. **Hứng JSON API Trình quản lý Quảng cáo & Khuyến mãi của sàn:**
   - Ngay khi mở trang TikTok Ads / GMV Max / Shopee Ads / Khuyến mãi sàn, lấy mã JS qua `node "<skillDir>/scripts/ads-studio.mjs" browser-hook` và truyền vào `agent_browser_eval` với `{ "world": "page" }`.
   - Gọi `window.__BMB_DRAIN__("")` hoặc `window.__BMB_DOM_JSON__(120)` để đọc Số dư Ví Quảng cáo, toàn bộ danh sách chiến dịch GMV Max & Camp Thủ Công (chi tiêu, GMV, số đơn, ROI, CTR, CR), từ khóa và chương trình khuyến mãi sàn dưới dạng **JSON thuần** — **TUYỆT ĐỐI KHÔNG** bấm lật từng trang kèm `agent_browser_snapshot`.
2. **Ghi hàng loạt bằng 1 lệnh (`batch-json` hoặc `import-csv`):**
   - Gom tất cả `wallet`, `skus`, `campaigns`, `keywords`, `promoCampaigns` vào 1 JSON và ghi bằng **1 lệnh `batch-json` duy nhất**.

## Các lệnh CLI của `ads-studio.mjs`

```sh
node "<skillDir>/scripts/ads-studio.mjs" summary
node "<skillDir>/scripts/ads-studio.mjs" browser-hook
node "<skillDir>/scripts/ads-studio.mjs" batch-json /tmp/ads-sync.json
# Định dạng JSON: { "wallet": { "balanceVnd": 1500000 }, "skus": [...], "campaigns": [...], "keywords": [...], "promoCampaigns": [...] }

node "<skillDir>/scripts/ads-studio.mjs" import-csv /path/to/exported-ads-report.csv
node "<skillDir>/scripts/ads-studio.mjs" set-wallet --balance 1500000
node "<skillDir>/scripts/ads-studio.mjs" upsert-campaign --name "GMV Max · Nhóm Chủ Lực" --format gmv_max --status active --budget 500000 --spend 320000 --gmv 1850000 --orders 6
node "<skillDir>/scripts/ads-studio.mjs" upsert-promo --program "Flash Sale 12H" --type "Flash Sale" --promo-price 199000 --voucher-pct 5 --lock-qty 30
node "<skillDir>/scripts/ads-studio.mjs" upsert-keyword --keyword "áo sơ mi nữ" --match exact --clicks 35 --spend 70000 --orders 3 --gmv 950000
```
