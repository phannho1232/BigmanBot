---
name: ecommerce-pricing
description: "Tính giá bán có lãi, kiểm toán giá Flash Sale/Voucher, tra cứu biểu phí chính thức 3.696 ngành hàng Shopee & TikTok Shop, tính thuế Việt Nam, dự phòng hoàn hàng và Break-Even ROAS bằng công cụ pricing-calc.mjs."
tags: ecommerce, pricing, shopee, tiktok-shop
---

# Định giá Sản phẩm TMĐT Việt Nam (Shopee · TikTok Shop · Đơn ngoài)

Công cụ tính giá chính xác đi kèm ngay trong thư mục của skill này: `<thư-mục-chứa-SKILL.md>/scripts/pricing-calc.mjs`, dùng bộ biểu phí chính thức 3.696 ngành hàng cấp 3 (`data/shopee-fees.json` gồm 1.656 ngành Shopee và `data/tiktok-fees.json` gồm 2.040 ngành TikTok Shop, phiên bản dữ liệu `2026-09-15`).

## Quy tắc bắt buộc

1. **Tuyệt đối không nhẩm phí sàn hay tính giá bằng tay.** Mọi con số giá bán đề xuất, giá hòa vốn, phí sàn, thuế, lợi nhuận kỳ vọng và Break-Even ROAS phải chạy qua `node "<skillDir>/scripts/pricing-calc.mjs"`.
2. **Xác định đúng ngành hàng cấp 3 trước khi tính.** Khi người dùng chỉ nói tên sản phẩm (ví dụ "áo polo nam", "kem chống nắng", "nồi chiên không dầu"), chạy `--search` trước hoặc truyền `--product "<tên sản phẩm>"` và báo rõ ngành cấp 3 đã khớp + tỷ lệ hoa hồng đang dùng để chủ shop xác nhận.
3. **Lưu thông số mặc định của shop vào `memory/pricing-profile.md`** (loại shop Marketplace/Mall, chế độ thuế, chi phí đóng gói, tỷ lệ hoàn hàng, phí hoàn về, biên lợi nhuận mục tiêu, bảng SKU) để các lần tính sau không phải hỏi lại từ đầu.
4. **Cảnh báo lỗ ngay lập tức** khi tổng chiết khấu shop + Voucher + Flash Sale + Affiliate + Ads khiến `expectedProfitPerOrder < 0` hoặc biên ròng kỳ vọng thấp hơn mục tiêu.

## Lệnh sử dụng `pricing-calc.mjs`

Thay `<skillDir>` bằng chính thư mục chứa tệp `SKILL.md` này (thường là `skills/ecommerce-pricing` trong thư mục làm việc của bot).

### 1. Tra cứu ngành hàng & biểu phí chính thức (3.696 ngành)

```sh
node "<skillDir>/scripts/pricing-calc.mjs" --search "áo polo" --platform shopee --limit 10
node "<skillDir>/scripts/pricing-calc.mjs" --search "polo shirt" --platform tiktok --shop-type mall --limit 10
```

### 2. Tính giá bán đạt biên lợi nhuận / lãi ròng mục tiêu (`--mode target`)

```sh
node "<skillDir>/scripts/pricing-calc.mjs" --mode target \
  --platform tiktok --shop-type marketplace \
  --product "áo polo nam" \
  --cost 85000 --packaging 5000 --handling 3000 \
  --seller-discount 10 --affiliate 10 --ads-percent 12 \
  --programs tiktok_vxp \
  --tax-mode household_revenue --taxable-share 100 \
  --return-rate 5 --return-shipping 25000 --recovery-rate 85 \
  --target-mode margin --target 20 --rounding 1000
```

### 3. Kiểm toán giá bán hiện tại / Kịch bản Flash Sale (`--mode audit`)

```sh
node "<skillDir>/scripts/pricing-calc.mjs" --mode audit \
  --price 199000 --platform shopee --shop-type mall \
  --category shopee-120 --cost 75000 --packaging 4000 \
  --seller-discount 15 --platform-discount 15000 \
  --programs shopee_freeship --affiliate 8 --ads-percent 10 \
  --tax-mode household_revenue --return-rate 4 --return-shipping 20000
```

### 4. So sánh nhanh giá bán & biên lãi giữa Shopee / TikTok / Đơn ngoài

```sh
node "<skillDir>/scripts/pricing-calc.mjs" --compare-platforms \
  --product "áo polo" --cost 85000 --packaging 5000 \
  --affiliate 10 --ads-percent 10 --return-rate 5 --return-shipping 25000 \
  --target-mode margin --target 20
```

### 5. Quét độ nhạy giảm giá shop / Flash Sale (`--discount-sweep`)

```sh
node "<skillDir>/scripts/pricing-calc.mjs" --mode audit --price 250000 \
  --discount-sweep 0,5,10,15,20,25 \
  --platform tiktok --product "polo shirt" --cost 85000 --affiliate 10 --ads-percent 10
```

Thêm `--format json` vào bất kỳ lệnh nào khi cần lấy JSON đầy đủ để lập bảng so sánh nhiều SKU hoặc vẽ bảng trực quan.

## Tham số đầy đủ

| Cờ CLI | Ý nghĩa | Mặc định |
|---|---|---|
| `--platform` | `shopee`, `tiktok`, `external` | `shopee` |
| `--shop-type` | `marketplace` (shop thường) hoặc `mall` | `marketplace` |
| `--category` / `--product` | Mã ngành chính thức (vd `shopee-1`) hoặc tên SP để tự nhận diện | Ngành mặc định |
| `--cost`, `--qty` | Giá vốn 1 đơn vị (VNĐ) và số lượng trong đơn | `0`, `1` |
| `--packaging`, `--handling`, `--overhead`, `--seller-shipping` | Chi phí đóng gói, nhân công xử lý, chi phí cố định phân bổ, phí ship shop chịu (VNĐ) | `0` |
| `--buyer-shipping`, `--platform-discount` | Phí ship khách trả, trợ giá/voucher sàn (VNĐ) | `0` |
| `--seller-discount` | Chiết khấu/Voucher của shop (%) | `0` |
| `--affiliate` | Hoa hồng KOC/Affiliate (%). Riêng TikTok tính trên giá khách trả SP sau voucher sàn | `0` |
| `--ads-percent` / `--ads-fixed` | Chi phí Ads theo % doanh thu SP hoặc cố định VNĐ/đơn | `0` |
| `--programs` | Chương trình phí tùy chọn: `shopee_freeship` (Shopee Mall 6%, trần 50K), `tiktok_vxp` (TikTok 5%, trần 50K) | Rỗng |
| `--commission`, `--transaction`, `--fixed-fee` | Ghi đè phí hoa hồng (%), phí giao dịch (%, vd `5` cho ưu đãi GMV Max TikTok), phí đơn cố định (VNĐ) | Theo biểu phí sàn |
| `--tax-mode` | `household_exempt` (0%), `household_revenue` (1% GTGT + 0.5% TNCN × `--taxable-share`), `profit_based` (`--profit-tax`% trên lợi nhuận trước thuế), `manual` (`--manual-tax`% doanh thu) | `household_revenue` |
| `--cancel-rate`, `--cancel-cost` | Tỷ lệ hủy trước giao (%) và chi phí hủy (VNĐ) | `0`, `0` |
| `--fail-rate` | Tỷ lệ giao thất bại trên phần đơn không hủy (%) | `0` |
| `--return-rate`, `--return-shipping`, `--non-refundable-fee` | Tỷ lệ hoàn trả trên đơn đã giao (%), phí ship hoàn về, phí sàn không hoàn (VNĐ) | `0`, `0`, `0` |
| `--recovery-rate`, `--damage-rate` | Tỷ lệ thu hồi hàng hoàn về bán lại (%) và tỷ lệ dự phòng hư hỏng (%) | `85`, `0` |
| `--target-mode`, `--target`, `--rounding` | `margin` (% biên ròng kỳ vọng) hoặc `fixed` (VNĐ lãi kỳ vọng/đơn); bước làm tròn giá | `margin`, `20`, `1000` |

## Logic khác biệt trọng yếu giữa các sàn

- **Shopee:** Phí giao dịch mặc định `6%` tính trên `(productRevenue + buyerShippingFee)`. Không có phí cố định theo đơn. Gói `shopee_freeship` (`6%`, trần `50.000đ`) chỉ áp dụng cho Shopee Mall.
- **TikTok Shop:** Phí giao dịch mặc định `6%` (hoặc `5%` khi có ưu đãi GMV Max) tính trên `(customerPayment + platformDiscount)`. Phí xử lý đơn cố định `3.000đ/đơn` giao thành công. Gói `tiktok_vxp` (`5%`, trần `50.000đ`) áp dụng cho cả Marketplace và Mall. Hoa hồng Affiliate tính trên `customerProductPayment = productRevenue - platformDiscount`.
- **Đơn ngoài (`external`):** Toàn bộ phí sàn mặc định `0%`; dùng `--commission` (phí cổng thanh toán), `--transaction` (phí COD/đối tác), `--fixed-fee` (phí xử lý đơn) khi có.

## Cấu trúc trình bày câu trả lời

Luôn trình bày ngắn gọn, rõ ràng theo đúng 5 phần:
1. **Ngành hàng & Biểu phí áp dụng** (nêu rõ mã ngành, tên ngành cấp 3, hoa hồng %, giao dịch %, phí cố định, chương trình bật kèm).
2. **Giá niêm yết đề xuất & Giá hòa vốn** (kèm giá sau giảm shop và số tiền khách thanh toán).
3. **Bảng bóc tách từng khoản phí, thuế và tiền đối soát về ví (Payout)**.
4. **Chỉ số hiệu quả sống còn:** Lợi nhuận kỳ vọng/đơn, Biên ròng kỳ vọng (%), ROI trên giá vốn (%), Ngân sách Ads tối đa hòa vốn (Max CPO), và **Break-Even ROAS**.
5. **Cảnh báo rủi ro & Gợi ý hành động** (nếu biên mỏng, lỗ vốn, chưa nhập phí ship hoàn, hay dùng mức ưu đãi GMV Max 5%).
