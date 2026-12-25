---
name: warehouse-studio-sync
description: "Đồng bộ hai chiều Bảng Quản Trị Kho Vận, Tồn Kho Đa Sàn & SLA Giao Hàng qua memory/warehouse-studio.md với cơ chế đọc JSON & nhập Batch siêu tiết kiệm token."
tags: ecommerce, warehouse, inventory, shopee, tiktok-shop
---

# Đồng bộ Bảng Quản Trị Kho Vận (`warehouse-studio-sync`)

Giao diện 3 tab Kho Vận đọc và lưu dữ liệu trực tiếp tại `memory/warehouse-studio.md` qua công cụ `<skillDir>/scripts/warehouse-studio.mjs`.

## Quy tắc Đọc JSON Siêu Tiết Kiệm Token (BẮT BUỘC — Cấm lật trang chụp `snapshot`)

1. **Ưu tiên số 1 — Hứng JSON API gốc của sàn hoặc gọi `fetch` JSON ngay trong tab đang đăng nhập:**
   - Ngay khi mở trang Quản lý Sản phẩm / Đơn hàng / Trả hàng trên Shopee Seller Center hoặc TikTok Shop Seller Center, chạy `node "<skillDir>/scripts/warehouse-studio.mjs" browser-hook` để lấy mã JS rồi truyền vào `agent_browser_eval` với `{ "world": "page" }`.
   - Sau khi trang tải (hoặc reload nhẹ / đổi bộ lọc), chỉ cần gọi `agent_browser_eval` (`world: "page"`): `window.__BMB_DRAIN__("")` để lấy thẳng mảng **JSON gốc** (100–200 SKU/đơn mỗi lượt) hoặc `window.__BMB_DOM_JSON__(150)` để đọc bảng dạng JSON rút gọn — **TUYỆT ĐỐI KHÔNG** bấm lật từng trang kèm `agent_browser_snapshot`.
   - Nếu API danh sách có phân trang (`page_no` / `cursor`), dùng `window.__BMB_FETCH_JSON__(url)` trong 1 vòng lặp `agent_browser_eval` để gom toàn bộ các trang JSON trong vài giây.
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
