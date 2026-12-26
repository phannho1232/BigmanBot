---
name: warehouse-studio-sync
description: "Đồng bộ hai chiều Bảng Quản Trị Kho Vận, Tồn Kho Đa Sàn & SLA Giao Hàng qua memory/warehouse-studio.md với cơ chế đọc JSON & nhập Batch siêu tiết kiệm token."
tags: ecommerce, warehouse, inventory, shopee, tiktok-shop
---

# Đồng bộ Bảng Quản Trị Kho Vận (`warehouse-studio-sync`)

Giao diện 3 tab Kho Vận đọc và lưu dữ liệu trực tiếp tại `memory/warehouse-studio.md` qua công cụ `<skillDir>/scripts/warehouse-studio.mjs`.

## Quy tắc Đọc JSON Siêu Tiết Kiệm Token (BẮT BUỘC — Cấm lật trang chụp `snapshot`)

1. **Ưu tiên số 1 — Dùng công cụ lõi `agent_browser_json` (bắt JSON mạng thụ động 0 token, không cần bơm hook):**
   - Mở trang Quản lý Sản phẩm / Đơn hàng / Trả hàng trên Shopee Seller Center hoặc TikTok Shop Seller Center bằng `agent_browser_open({ url, noSnapshot: true })`.
   - Gọi `agent_browser_json({ source: "network", action: "list" })` để xem danh sách gói JSON API gốc của sàn đã tự động bắt được, rồi gọi `action: "read"` (hoặc `action: "save"` để lưu thẳng nguyên gói JSON lớn ra tệp `.json` cho Node/Python xử lý với **0 token mỗi dòng**). **TUYỆT ĐỐI KHÔNG** bấm lật từng trang kèm `agent_browser_snapshot`.
   - *(Dự phòng nếu cần gọi phân trang trực tiếp: `node "<skillDir>/scripts/warehouse-studio.mjs" browser-hook` + `agent_browser_eval` `world: "page"`).*
2. **Ưu tiên số 2 — Với gian hàng lớn (> 200 SKU hoặc > 200 đơn):**
   - Bấm nút **Xuất file Excel / CSV** chính thức trên Seller Center, sau đó chạy lệnh `import-csv` của `warehouse-studio.mjs` để nạp toàn bộ hàng nghìn mã vào bảng trong `< 1 giây` (tốn **0 token AI**).
3. **Ghi hàng loạt bằng 1 lệnh duy nhất (`batch-json`):**
   - Gom tất cả `lots`, `orders`, `returns` vào 1 tệp JSON tạm (hoặc truyền qua `stdin`) và gọi `batch-json` **1 lần duy nhất**, không gọi `upsert-lot` lặp lẻ từng dòng.

## Các lệnh CLI của `warehouse-studio.mjs`

```sh
# 1. Xem tóm tắt tồn kho, ngưỡng cảnh báo & số lượng hiện tại
node "<skillDir>/scripts/warehouse-studio.mjs" summary

# 2. In đoạn mã JS hứng JSON cho agent_browser_eval (world: "page")
node "<skillDir>/scripts/warehouse-studio.mjs" browser-hook

# 3. Ghi hàng loạt nhiều SKU/lô, đơn hàng & kiện hoàn trong 1 lệnh nguyên tử (tự xóa dữ liệu mẫu)
node "<skillDir>/scripts/warehouse-studio.mjs" batch-json /tmp/warehouse-sync.json
# Định dạng JSON: { "replaceLots": false, "lots": [...], "orders": [...], "returns": [...] }

# 4. Nhập thẳng từ file CSV/TSV xuất từ Shopee / TikTok Shop / POS (0 token)
node "<skillDir>/scripts/warehouse-studio.mjs" import-csv /path/to/exported-products.csv

# 5. Cập nhật lẻ từng mục khi cần
node "<skillDir>/scripts/warehouse-studio.mjs" upsert-lot --code "SKU-01" --name "Tên SP" --spec "Đỏ · Size M" --pos 50 --channel 48 --exp ""
node "<skillDir>/scripts/warehouse-studio.mjs" upsert-order --order "261225ABC" --sku "Áo sơ mi × 1" --cutoff "14:00 hôm nay" --carrier "SPX" --stage "waiting_pack"
node "<skillDir>/scripts/warehouse-studio.mjs" upsert-return --order "261225RET" --tracking "SPX999" --sku "Áo sơ mi" --reason "bom_nguyen_seal" --seal true
```
