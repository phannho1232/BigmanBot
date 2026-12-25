---
name: cskh-studio-sync
description: "Đồng bộ hai chiều Trung Tâm Trực Ca CSKH, Xử Lý Đánh Giá & Kiểm Duyệt Vùng B qua memory/cskh-studio.md với cơ chế đọc JSON siêu tiết kiệm token."
tags: ecommerce, cskh, customer-care, shopee, tiktok-shop
---

# Đồng bộ Trung Tâm Trực Ca CSKH (`cskh-studio-sync`)

Giao diện 3 tab CSKH đọc và lưu dữ liệu trực tiếp tại `memory/cskh-studio.md` qua công cụ `<skillDir>/scripts/cskh-studio.mjs`.

## Quy tắc Đọc JSON Siêu Tiết Kiệm Token (BẮT BUỘC — Cấm cuộn chụp `snapshot` từng hội thoại)

1. **Hứng JSON API Hộp thư Chat & Đánh giá của sàn:**
   - Mở khung Chat / Quản lý Đánh giá trên Shopee hoặc TikTok Shop, lấy mã JS bằng `node "<skillDir>/scripts/cskh-studio.mjs" browser-hook` rồi chạy qua `agent_browser_eval` với `{ "world": "page" }`.
   - Gọi `window.__BMB_DRAIN__("")` hoặc `window.__BMB_DOM_JSON__(100)` trong `agent_browser_eval` để lấy toàn bộ danh sách hội thoại chưa trả lời, chỉ số % phản hồi Chat SLA và đánh giá 1–3 sao dưới dạng **JSON gọn nhẹ** — **TUYỆT ĐỐI KHÔNG** mở từng tin nhắn và gọi `agent_browser_snapshot` lặp lại.
2. **Ghi hàng loạt 1 lệnh (`batch-json`):**
   - Phân loại P0/P1/P2, soạn câu trả lời nháp tuân thủ Tường lửa Vùng B, và đẩy toàn bộ `sla`, `tickets`, `reviews` vào bảng trong **1 lệnh `batch-json` duy nhất**.

## Các lệnh CLI của `cskh-studio.mjs`

```sh
node "<skillDir>/scripts/cskh-studio.mjs" summary
node "<skillDir>/scripts/cskh-studio.mjs" browser-hook
node "<skillDir>/scripts/cskh-studio.mjs" batch-json /tmp/cskh-sync.json
# Định dạng JSON: { "sla": { "currentChatResponsePct": 96, "shopRating": 4.9 }, "tickets": [...], "reviews": [...] }

node "<skillDir>/scripts/cskh-studio.mjs" check-message --text "Nội dung tin nhắn dự kiến gửi khách"
node "<skillDir>/scripts/cskh-studio.mjs" set-sla --chat-pct 96 --rating 4.9
node "<skillDir>/scripts/cskh-studio.mjs" upsert-ticket --order "261225ABC" --customer "Nguyễn A" --priority P1 --msg "..." --reply "..."
node "<skillDir>/scripts/cskh-studio.mjs" upsert-review --order "261225ABC" --sku "Tên SP" --stars 2 --comment "..." --reply "..."
```
