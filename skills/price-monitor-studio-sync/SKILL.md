---
name: price-monitor-studio-sync
description: "Đồng bộ hai chiều Trung Tâm Giám Sát Phá Giá Sàn TMĐT (Bảng giá sàn MAP, Whitelist shop & Bằng chứng vi phạm) qua memory/price-monitor-studio.md với cơ chế đọc JSON siêu tiết kiệm token."
tags: ecommerce, price-monitoring, map, shopee, tiktok-shop, lazada
---

# Đồng bộ Trung Tâm Giám Sát Phá Giá (`price-monitor-studio-sync`)

Giao diện 3 tab Giám Sát Phá Giá đọc và lưu dữ liệu trực tiếp tại `memory/price-monitor-studio.md` qua công cụ `<skillDir>/scripts/price-monitor-studio.mjs`.

## Quy tắc Đọc JSON Siêu Tiết Kiệm Token (BẮT BUỘC — Cấm chụp `snapshot` từng thẻ sản phẩm)

1. **Dùng công cụ lõi `agent_browser_json` đọc JSON API Tìm kiếm sản phẩm Shopee / TikTok Shop / Lazada (0 token bơm hook):**
   - Mở trang tìm kiếm trên sàn bằng `agent_browser_open({ url, noSnapshot: true })`.
   - Gọi `agent_browser_json({ source: "network", action: "list", filter: "search" })` rồi `action: "read"` hoặc `action: "save"` để lấy **50–60 sản phẩm/trang** (tên SP, giá bán, tên shop, link URL) chỉ bằng **1 cục JSON nhỏ** — **TUYỆT ĐỐI KHÔNG** bấm chụp `agent_browser_snapshot` toàn trang danh sách.
   - Chỉ mở chi tiết và chụp ảnh màn hình bằng chứng (`evidence/`) đối với đúng những shop **thực sự vi phạm giá sàn** và **không nằm trong Whitelist**.
2. **Ghi kết quả hàng loạt bằng 1 lệnh (`batch-json` hoặc `import-csv`):**
   - Dùng `batch-json` để nạp danh sách ca vi phạm mới hoặc danh sách SKU giá sàn trong 1 lần ghi nguyên tử.

## Các lệnh CLI của `price-monitor-studio.mjs`

```sh
node "<skillDir>/scripts/price-monitor-studio.mjs" summary
node "<skillDir>/scripts/price-monitor-studio.mjs" browser-hook
node "<skillDir>/scripts/price-monitor-studio.mjs" batch-json /tmp/price-sync.json
# Định dạng JSON: { "skus": [...], "whitelist": [...], "violations": [...] }

node "<skillDir>/scripts/price-monitor-studio.mjs" import-csv /path/to/map-price-list.csv
node "<skillDir>/scripts/price-monitor-studio.mjs" list-skus
node "<skillDir>/scripts/price-monitor-studio.mjs" list-whitelist
node "<skillDir>/scripts/price-monitor-studio.mjs" add-violation --platform shopee --shop "Shop ABC" --product "Tên SP" --listed 179000 --floor 220000 --url "https://..." --evidence "evidence/abc.png"
```
