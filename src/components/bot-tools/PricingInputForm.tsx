import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, RotateCcw, Save, Search, ShieldCheck, SlidersHorizontal, Sparkles } from "lucide-react";
import { Select } from "@/components/Select";
import { cn } from "@/lib/cn";
import {
  detectCategoryMatch,
  getAvailableCategories,
  getAvailablePrograms,
  getCategoryLabel,
  getOfficialCategory,
  searchCategories,
  type CostMode,
  type ExternalSalesChannel,
  type PricingInput,
  type PricingTarget,
  type ShopType,
  type TaxMode,
} from "@/lib/pricing-engine";

const numFmt = new Intl.NumberFormat("vi-VN");
const parseMoney = (raw: string) => Number(raw.replace(/[^0-9]/g, "")) || 0;
const parseNum = (raw: string) => {
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
};

const fieldCls =
  "h-9 w-full min-w-0 rounded-lg border border-hairline/50 bg-inset px-3 text-[13px] text-ink outline-none transition-colors focus:border-accent";

function MoneyField({
  label,
  value,
  onChange,
  suffix = "đ",
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  suffix?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block truncate text-[12px] text-ink-secondary">{label}</span>
      <div className="relative flex items-center">
        <input
          type="text"
          inputMode="numeric"
          dir="auto"
          value={value ? numFmt.format(value) : ""}
          placeholder="0"
          onChange={(event) => onChange(parseMoney(event.target.value))}
          className={cn(fieldCls, "pr-8 text-right font-mono font-medium tabular-nums")}
        />
        <span className="pointer-events-none absolute right-2.5 text-[12px] text-ink-tertiary">{suffix}</span>
      </div>
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  suffix = "%",
  max = 100,
  step = 0.5,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  suffix?: string;
  max?: number;
  step?: number;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block truncate text-[12px] text-ink-secondary">{label}</span>
      <div className="relative flex items-center">
        <input
          type="number"
          min={0}
          max={max}
          step={step}
          value={value}
          onChange={(event) => onChange(Math.min(max, parseNum(event.target.value)))}
          className={cn(fieldCls, "pr-8 text-right font-mono font-medium tabular-nums")}
        />
        <span className="pointer-events-none absolute right-2.5 text-[12px] text-ink-tertiary">{suffix}</span>
      </div>
    </label>
  );
}

export function PricingInputForm({
  productName,
  onProductNameChange,
  mode,
  onModeChange,
  auditPrice,
  onAuditPriceChange,
  input,
  onChangeInput,
  onChangeShopType,
  target,
  onChangeTarget,
  onSaveSnapshot,
  onReset,
}: {
  productName: string;
  onProductNameChange: (next: string) => void;
  mode: "target" | "audit";
  onModeChange: (next: "target" | "audit") => void;
  auditPrice: number;
  onAuditPriceChange: (next: number) => void;
  input: PricingInput;
  onChangeInput: (patch: Partial<PricingInput>) => void;
  onChangeShopType: (shopType: ShopType) => void;
  target: PricingTarget;
  onChangeTarget: (patch: Partial<PricingTarget>) => void;
  onSaveSnapshot: () => void;
  onReset: () => void;
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [catQuery, setCatQuery] = useState("");

  const available = useMemo(
    () => getAvailableCategories(input.platform, input.shopType),
    [input.platform, input.shopType],
  );
  const selectedCategory = useMemo(
    () => getOfficialCategory(input.categoryId) ?? available[0],
    [input.categoryId, available],
  );
  const level1List = useMemo(
    () => [...new Set(available.map((item) => item.level1))],
    [available],
  );
  const activeLevel1 = selectedCategory?.level1 ?? level1List[0] ?? "";
  const level2List = useMemo(
    () => [...new Set(available.filter((item) => item.level1 === activeLevel1).map((item) => item.level2))],
    [available, activeLevel1],
  );
  const activeLevel2 = level2List.includes(selectedCategory?.level2 ?? "")
    ? selectedCategory!.level2
    : (level2List[0] ?? "");
  const level3List = useMemo(
    () => available.filter((item) => item.level1 === activeLevel1 && item.level2 === activeLevel2),
    [available, activeLevel1, activeLevel2],
  );

  const autoMatch = useMemo(
    () => detectCategoryMatch(productName, input.platform, input.shopType),
    [productName, input.platform, input.shopType],
  );
  const searchHits = useMemo(
    () => (catQuery.trim().length >= 2 ? searchCategories(catQuery, input.platform, input.shopType, 8) : []),
    [catQuery, input.platform, input.shopType],
  );
  const programs = useMemo(
    () => getAvailablePrograms(input.platform, input.shopType),
    [input.platform, input.shopType],
  );

  const toggleProgram = (programId: string) => {
    const has = input.enabledProgramIds.includes(programId);
    onChangeInput({
      enabledProgramIds: has
        ? input.enabledProgramIds.filter((id) => id !== programId)
        : [...input.enabledProgramIds, programId],
    });
  };

  return (
    <div className="flex flex-col gap-3.5">
      <section className="rounded-2xl border border-hairline/50 bg-card p-4">
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-hairline/40 bg-inset p-1" role="group" aria-label="Chế độ tính giá">
          <button
            type="button"
            aria-pressed={mode === "target"}
            onClick={() => onModeChange("target")}
            className={cn(
              "h-8 rounded-lg text-[13px] font-medium transition-colors",
              mode === "target" ? "bg-raised text-ink shadow-xs" : "text-ink-secondary hover:text-ink",
            )}
          >
            Tính giá mục tiêu
          </button>
          <button
            type="button"
            aria-pressed={mode === "audit"}
            onClick={() => onModeChange("audit")}
            className={cn(
              "h-8 rounded-lg text-[13px] font-medium transition-colors",
              mode === "audit" ? "bg-raised text-ink shadow-xs" : "text-ink-secondary hover:text-ink",
            )}
          >
            Thẩm định giá bán
          </button>
        </div>

        <div className="mt-3.5 space-y-3">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="pricing-product-name" className="text-[12px] font-medium text-ink-secondary">
                Tên sản phẩm
              </label>
              {autoMatch && autoMatch.category.id !== input.categoryId && (
                <button
                  type="button"
                  onClick={() => onChangeInput({ categoryId: autoMatch.category.id })}
                  className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent-text hover:bg-accent/25"
                >
                  <Sparkles size={11} />
                  Áp dụng: {autoMatch.category.level3}
                </button>
              )}
            </div>
            <input
              id="pricing-product-name"
              type="text"
              dir="auto"
              value={productName}
              placeholder="Ví dụ: Áo polo nam thể thao, Kem chống nắng..."
              onChange={(event) => {
                const next = event.target.value;
                onProductNameChange(next);
                const detected = detectCategoryMatch(next, input.platform, input.shopType);
                if (detected && detected.confidence === "high") {
                  onChangeInput({ categoryId: detected.category.id });
                }
              }}
              className={fieldCls}
            />
          </div>

          {mode === "audit" && (
            <MoneyField
              label="Giá niêm yết đang kiểm toán"
              value={auditPrice}
              onChange={onAuditPriceChange}
            />
          )}

          {input.platform !== "external" ? (
            <>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-hairline/40 bg-inset p-1" role="group" aria-label="Loại gian hàng">
                <button
                  type="button"
                  aria-pressed={input.shopType === "marketplace"}
                  onClick={() => onChangeShopType("marketplace")}
                  className={cn(
                    "h-8 rounded-lg text-[12px] font-medium transition-colors",
                    input.shopType === "marketplace" ? "bg-raised text-ink" : "text-ink-secondary hover:text-ink",
                  )}
                >
                  Shop thường
                </button>
                <button
                  type="button"
                  aria-pressed={input.shopType === "mall"}
                  onClick={() => onChangeShopType("mall")}
                  className={cn(
                    "h-8 rounded-lg text-[12px] font-medium transition-colors",
                    input.shopType === "mall" ? "bg-raised text-ink" : "text-ink-secondary hover:text-ink",
                  )}
                >
                  Shop Mall (Chính hãng)
                </button>
              </div>

              <div className="space-y-2.5 rounded-xl border border-hairline/40 bg-panel/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-success">
                    Ngành hàng chính thức sàn
                  </span>
                  <span className="font-mono text-[11px] text-ink-tertiary">
                    {available.length.toLocaleString("vi-VN")} ngành
                  </span>
                </div>

                <div className="relative">
                  <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-tertiary" />
                  <input
                    type="text"
                    dir="auto"
                    aria-label="Tìm nhanh ngành hàng"
                    value={catQuery}
                    onChange={(event) => setCatQuery(event.target.value)}
                    placeholder="Tìm nhanh ngành cấp 3 (vd: áo polo, kem chống nắng)..."
                    className={cn(fieldCls, "h-8 pl-8 text-[12px]")}
                  />
                  {searchHits.length > 0 && (
                    <div className="mt-1 max-h-44 overflow-y-auto rounded-lg border border-hairline/50 bg-menu p-1 shadow-lg">
                      {searchHits.map((cat) => {
                        const rate = input.shopType === "mall" ? cat.mallRate : cat.marketplaceRate;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              onChangeInput({ categoryId: cat.id });
                              setCatQuery("");
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[12px] text-ink hover:bg-menu-hover"
                          >
                            <span className="min-w-0 truncate">{getCategoryLabel(cat)}</span>
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-accent-text">{rate}%</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <label className="block">
                  <span className="mb-1 block text-[11px] text-ink-secondary">Ngành cấp 1</span>
                  <Select
                    size="sm"
                    className="w-full"
                    value={activeLevel1}
                    onChange={(event) => {
                      const nextL1 = event.target.value;
                      const first = available.find((item) => item.level1 === nextL1);
                      if (first) onChangeInput({ categoryId: first.id });
                    }}
                  >
                    {level1List.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </Select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-[11px] text-ink-secondary">Ngành cấp 2</span>
                  <Select
                    size="sm"
                    className="w-full"
                    value={activeLevel2}
                    onChange={(event) => {
                      const nextL2 = event.target.value;
                      const first = available.find((item) => item.level1 === activeLevel1 && item.level2 === nextL2);
                      if (first) onChangeInput({ categoryId: first.id });
                    }}
                  >
                    {level2List.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </Select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-[11px] text-ink-secondary">Ngành cấp 3 (Chi tiết theo biểu phí)</span>
                  <Select
                    size="sm"
                    className="w-full"
                    value={selectedCategory?.id ?? ""}
                    onChange={(event) => onChangeInput({ categoryId: event.target.value })}
                  >
                    {level3List.map((item) => {
                      const rate = input.shopType === "mall" ? item.mallRate : item.marketplaceRate;
                      return (
                        <option key={item.id} value={item.id}>
                          {item.level3} ({rate}%)
                        </option>
                      );
                    })}
                  </Select>
                </label>
              </div>
            </>
          ) : (
            <label className="block">
              <span className="mb-1 block text-[12px] text-ink-secondary">Kênh bán trực tiếp</span>
              <Select
                size="sm"
                className="w-full"
                value={input.externalChannel}
                onChange={(event) => onChangeInput({ externalChannel: event.target.value as ExternalSalesChannel })}
              >
                <option value="facebook">Facebook / Messenger / Zalo</option>
                <option value="website">Website / Landing Page</option>
                <option value="youtube">YouTube Shopping</option>
                <option value="other">Kênh tự chốt khác</option>
              </Select>
            </label>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-hairline/50 bg-card p-4">
        <h3 className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-ink">
          <ShieldCheck size={15} className="text-success" />
          Chi phí trực tiếp & Mục tiêu lợi nhuận
        </h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <MoneyField
            label="Giá vốn / sản phẩm (COGS)"
            value={input.costPerUnit}
            onChange={(costPerUnit) => onChangeInput({ costPerUnit })}
          />
          <NumberField
            label="Số lượng / đơn"
            value={input.quantity}
            onChange={(qty) => onChangeInput({ quantity: Math.max(1, Math.round(qty)) })}
            suffix="SP"
            max={9999}
            step={1}
          />
          <MoneyField
            label="Đóng gói & Phụ kiện"
            value={input.packagingCost}
            onChange={(packagingCost) => onChangeInput({ packagingCost })}
          />
          <div className="min-w-0">
            <span className="mb-1 block truncate text-[12px] text-ink-secondary">Ngân sách Ads / Marketing</span>
            <div className="flex gap-1.5">
              <Select
                size="sm"
                className="w-[96px] shrink-0"
                aria-label="Đơn vị chi phí Ads"
                value={input.marketingMode}
                onChange={(event) => onChangeInput({ marketingMode: event.target.value as CostMode })}
              >
                <option value="percent">% GMV</option>
                <option value="fixed">VNĐ</option>
              </Select>
              {input.marketingMode === "percent" ? (
                <div className="relative flex min-w-0 flex-1 items-center">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    aria-label="Tỷ lệ Ads"
                    value={input.marketingValue}
                    onChange={(event) => onChangeInput({ marketingValue: Math.min(100, parseNum(event.target.value)) })}
                    className={cn(fieldCls, "pr-7 text-right font-mono font-medium tabular-nums")}
                  />
                  <span className="pointer-events-none absolute right-2.5 text-[12px] text-ink-tertiary">%</span>
                </div>
              ) : (
                <div className="relative flex min-w-0 flex-1 items-center">
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Chi phí Ads cố định"
                    value={input.marketingValue ? numFmt.format(input.marketingValue) : ""}
                    placeholder="0"
                    onChange={(event) => onChangeInput({ marketingValue: parseMoney(event.target.value) })}
                    className={cn(fieldCls, "pr-7 text-right font-mono font-medium tabular-nums")}
                  />
                  <span className="pointer-events-none absolute right-2.5 text-[12px] text-ink-tertiary">đ</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {mode === "target" && (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_110px]">
            <div className="min-w-0">
              <span className="mb-1 block text-[12px] text-ink-secondary">Lợi nhuận mong muốn đạt được</span>
              <div className="flex gap-1.5">
                <Select
                  size="sm"
                  className="w-[140px] shrink-0"
                  aria-label="Loại mục tiêu lợi nhuận"
                  value={target.mode}
                  onChange={(event) =>
                    onChangeTarget({
                      mode: event.target.value as "margin" | "fixed",
                      value: event.target.value === "margin" ? 20 : 50_000,
                    })
                  }
                >
                  <option value="margin">% Doanh thu thực</option>
                  <option value="fixed">VNĐ / đơn</option>
                </Select>
                {target.mode === "margin" ? (
                  <div className="relative flex min-w-0 flex-1 items-center">
                    <input
                      type="number"
                      min={0}
                      max={95}
                      step={1}
                      aria-label="Biên lợi nhuận mục tiêu"
                      value={target.value}
                      onChange={(event) => onChangeTarget({ value: Math.min(95, parseNum(event.target.value)) })}
                      className={cn(fieldCls, "pr-7 text-right font-mono font-medium tabular-nums")}
                    />
                    <span className="pointer-events-none absolute right-2.5 text-[12px] text-ink-tertiary">%</span>
                  </div>
                ) : (
                  <div className="relative flex min-w-0 flex-1 items-center">
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Lãi mục tiêu cố định"
                      value={target.value ? numFmt.format(target.value) : ""}
                      placeholder="0"
                      onChange={(event) => onChangeTarget({ value: parseMoney(event.target.value) })}
                      className={cn(fieldCls, "pr-7 text-right font-mono font-medium tabular-nums")}
                    />
                    <span className="pointer-events-none absolute right-2.5 text-[12px] text-ink-tertiary">đ</span>
                  </div>
                )}
              </div>
            </div>
            <label className="block min-w-0">
              <span className="mb-1 block truncate text-[12px] text-ink-secondary">Làm tròn giá</span>
              <Select
                size="sm"
                className="w-full"
                value={String(target.roundingStep)}
                onChange={(event) => onChangeTarget({ roundingStep: Number(event.target.value) })}
              >
                <option value="100">100 đ</option>
                <option value="500">500 đ</option>
                <option value="1000">1.000 đ</option>
                <option value="5000">5.000 đ</option>
                <option value="10000">10.000 đ</option>
              </Select>
            </label>
          </div>
        )}

        <div className="mt-3.5 border-t border-hairline/40 pt-3">
          <button
            type="button"
            aria-expanded={advancedOpen}
            aria-controls="pricing-advanced-panel"
            onClick={() => setAdvancedOpen((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[12px] font-medium text-ink-secondary hover:bg-ink/[0.06] hover:text-ink"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal size={13} />
              Khuyến mãi, Affiliate, Thuế VN & Rủi ro hoàn hàng
            </span>
            {advancedOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          <div id="pricing-advanced-panel" hidden={!advancedOpen} className="mt-3 space-y-3">
            {programs.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-hairline/40 bg-panel/60 p-2.5">
                <div className="text-[11px] font-semibold text-ink-secondary">Chương trình phí sàn</div>
                {programs.map((program) => (
                  <label key={program.id} className="flex cursor-pointer items-start gap-2 text-[12px] text-ink">
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-accent"
                      checked={input.enabledProgramIds.includes(program.id)}
                      onChange={() => toggleProgram(program.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{program.name}</span>{" "}
                      <span className="font-mono text-[11px] text-ink-secondary">({program.rate}%{program.cap ? `, trần ${numFmt.format(program.cap)}đ` : ""})</span>
                    </span>
                  </label>
                ))}
                {input.platform === "tiktok" && (
                  <label className="flex cursor-pointer items-start gap-2 text-[12px] text-ink">
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-accent"
                      checked={input.transactionOverride === 5}
                      onChange={(event) => onChangeInput({ transactionOverride: event.target.checked ? 5 : null })}
                    />
                    <span>Ưu đãi TikTok GMV Max (giảm phí giao dịch xuống 5%)</span>
                  </label>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <NumberField
                label="Chiết khấu / Voucher shop"
                value={input.sellerDiscountRate}
                onChange={(sellerDiscountRate) => onChangeInput({ sellerDiscountRate })}
              />
              <NumberField
                label="Hoa hồng Affiliate / KOC"
                value={input.affiliateRate}
                onChange={(affiliateRate) => onChangeInput({ affiliateRate })}
              />
              <MoneyField
                label="Voucher / Trợ giá sàn"
                value={input.platformDiscount}
                onChange={(platformDiscount) => onChangeInput({ platformDiscount })}
              />
              <MoneyField
                label="Phí vận chuyển shop chịu"
                value={input.sellerShippingCost}
                onChange={(sellerShippingCost) => onChangeInput({ sellerShippingCost })}
              />
              <MoneyField
                label="Nhân công xử lý đơn"
                value={input.handlingCost}
                onChange={(handlingCost) => onChangeInput({ handlingCost })}
              />
              <MoneyField
                label="Chi phí cố định phân bổ"
                value={input.overheadCost}
                onChange={(overheadCost) => onChangeInput({ overheadCost })}
              />
            </div>

            {input.platform === "external" && (
              <div className="grid grid-cols-3 gap-2">
                <NumberField
                  label="Phí cổng TT"
                  value={input.commissionOverride ?? 0}
                  onChange={(value) => onChangeInput({ commissionOverride: value })}
                />
                <NumberField
                  label="Phí COD"
                  value={input.transactionOverride ?? 0}
                  onChange={(value) => onChangeInput({ transactionOverride: value })}
                />
                <MoneyField
                  label="Phí đơn cố định"
                  value={input.fixedFeeOverride ?? 0}
                  onChange={(value) => onChangeInput({ fixedFeeOverride: value })}
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[12px] text-ink-secondary">Chế độ thuế Việt Nam</span>
                <Select
                  size="sm"
                  className="w-full"
                  value={input.taxMode}
                  onChange={(event) => onChangeInput({ taxMode: event.target.value as TaxMode })}
                >
                  <option value="household_revenue">Hộ KD theo doanh thu (1% GTGT + 0.5% TNCN)</option>
                  <option value="household_exempt">Miễn thuế / dưới ngưỡng (0%)</option>
                  <option value="profit_based">Doanh nghiệp theo lợi nhuận (TNDN)</option>
                  <option value="manual">Tự nhập % trên doanh thu</option>
                </Select>
              </label>
              {input.taxMode === "household_revenue" && (
                <NumberField
                  label="Tỷ trọng DT chịu TNCN"
                  value={input.taxableRevenueShare}
                  onChange={(taxableRevenueShare) => onChangeInput({ taxableRevenueShare })}
                />
              )}
              {input.taxMode === "profit_based" && (
                <NumberField
                  label="Thuế suất TNDN"
                  value={input.profitTaxRate}
                  onChange={(profitTaxRate) => onChangeInput({ profitTaxRate })}
                />
              )}
              {input.taxMode === "manual" && (
                <NumberField
                  label="Tỷ lệ thuế tự nhập"
                  value={input.manualRevenueTaxRate}
                  onChange={(manualRevenueTaxRate) => onChangeInput({ manualRevenueTaxRate })}
                />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <NumberField
                label="Tỷ lệ hoàn hàng"
                value={input.returnRate}
                onChange={(returnRate) => onChangeInput({ returnRate })}
              />
              <MoneyField
                label="Phí ship hoàn về"
                value={input.returnShippingCost}
                onChange={(returnShippingCost) => onChangeInput({ returnShippingCost })}
              />
              <NumberField
                label="Tỷ lệ giao thất bại"
                value={input.deliveryFailureRate}
                onChange={(deliveryFailureRate) => onChangeInput({ deliveryFailureRate })}
              />
              <NumberField
                label="Tỷ lệ hủy đơn"
                value={input.cancellationRate}
                onChange={(cancellationRate) => onChangeInput({ cancellationRate })}
              />
              <NumberField
                label="Thu hồi hàng hoàn"
                value={input.returnedInventoryRecoveryRate}
                onChange={(returnedInventoryRecoveryRate) => onChangeInput({ returnedInventoryRecoveryRate })}
              />
              <NumberField
                label="Dự phòng hư hỏng"
                value={input.damageRate}
                onChange={(damageRate) => onChangeInput({ damageRate })}
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={onSaveSnapshot}
            className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-success px-4 text-[13px] font-semibold text-success-ink transition-opacity hover:opacity-90"
          >
            <Save size={15} />
            Lưu kết quả vào lịch sử
          </button>
          <button
            type="button"
            onClick={onReset}
            title="Đặt lại thông số mặc định"
            aria-label="Đặt lại thông số mặc định"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-hairline/50 bg-control text-ink-secondary hover:bg-raised hover:text-ink"
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </section>
    </div>
  );
}
