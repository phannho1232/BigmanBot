import { useMemo, useState } from "react";
import { AlertTriangle, Check, Copy, Info, Layers, MessageSquare, PieChart, Receipt, Scale, TrendingUp } from "lucide-react";
import { cn } from "@/lib/cn";
import { copyText } from "@/lib/copy-text";
import {
  compareAcrossPlatforms,
  evaluatePrice,
  FEE_DATA_VERSION,
  formatPlatformLabel,
  formatPricingAiPrompt,
  formatPricingReportText,
  formatVnd,
  getFeeProfile,
  type PricingInput,
  type PricingResult,
  type PricingTarget,
} from "@/lib/pricing-engine";

type DetailTab = "structure" | "fees" | "scenario100" | "compare";

export function PricingResultsPanel({
  productName,
  mode,
  auditPrice,
  input,
  target,
  result,
  onSendToChat,
}: {
  productName: string;
  mode: "target" | "audit";
  auditPrice: number;
  input: PricingInput;
  target: PricingTarget;
  result: PricingResult;
  onSendToChat: (prompt: string) => void;
}) {
  const [tab, setTab] = useState<DetailTab>("structure");
  const [copied, setCopied] = useState(false);
  const ev = result.evaluation;
  const profile = useMemo(
    () => getFeeProfile(input.platform, input.shopType, input.categoryId),
    [input.platform, input.shopType, input.categoryId],
  );
  const comparisonRows = useMemo(
    () => (tab === "compare" ? compareAcrossPlatforms(input, productName, mode, auditPrice, target) : []),
    [tab, input, productName, mode, auditPrice, target],
  );
  const sweepScenarios = useMemo(() => {
    if (tab !== "scenario100") return [];
    const baseList = ev.listPrice;
    return [0, 5, 10, 15, 20].map((discount) => ({
      discount,
      evaluation: evaluatePrice({ ...input, sellerDiscountRate: discount }, baseList),
    }));
  }, [tab, input, ev.listPrice]);

  const costSegments = useMemo(() => {
    const items = [
      { label: input.platform === "external" ? "Phí cổng & COD" : "Phí nền tảng sàn", value: ev.platformFees, color: "var(--identity-purple)" },
      { label: "Giá vốn hàng bán", value: ev.cogs, color: "var(--identity-blue)" },
      { label: "Đóng gói & Vận hành", value: ev.operatingCosts, color: "var(--identity-cyan)" },
      { label: "Ads & Marketing", value: ev.marketingCost, color: "var(--identity-orange)" },
      { label: "Affiliate / KOC", value: ev.affiliateCost, color: "var(--identity-pink)" },
      { label: "Nghĩa vụ Thuế", value: ev.tax, color: "var(--color-danger)" },
    ].filter((item) => item.value > 0);
    const total = items.reduce((sum, item) => sum + item.value, 0);
    let cursor = 0;
    const gradient = items
      .map((item) => {
        const start = cursor;
        cursor += total > 0 ? (item.value / total) * 100 : 0;
        return `${item.color} ${start}% ${cursor}%`;
      })
      .join(", ");
    return { items, total, gradient };
  }, [ev, input.platform]);

  const handleCopy = async () => {
    const text = formatPricingReportText(productName, input, mode, result);
    const status = await copyText(text);
    if (status === "copied") {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const losing = ev.expectedProfitPerOrder < 0;
  const allWarnings = [
    ...(result.error ? [result.error] : []),
    ...(losing
      ? [`Cảnh báo lỗ vốn: Lợi nhuận kỳ vọng đang âm (${formatVnd(ev.expectedProfitPerOrder)}/đơn). Giá hòa vốn tối thiểu là ${formatVnd(result.breakEvenPrice)}.`]
      : []),
    ...ev.warnings,
  ];

  const ordersSuccess = Math.round(ev.weights.success * 100);
  const ordersReturned = Math.round(ev.weights.returned * 100);
  const ordersFailed = Math.round(ev.weights.deliveryFailed * 100);
  const ordersCancelled = Math.max(0, 100 - ordersSuccess - ordersReturned - ordersFailed);

  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <section className="relative overflow-hidden rounded-2xl border border-hairline/50 bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                {mode === "target" ? "Giá niêm yết đề xuất" : "Giá niêm yết đang thẩm định"}
              </span>
              <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] font-medium text-ink">
                {formatPlatformLabel(input.platform, input.shopType)}
              </span>
            </div>
            <div className={cn("mt-1.5 font-mono text-[32px] font-bold leading-tight tracking-tight tabular-nums", losing ? "text-danger" : "text-success")}>
              {result.feasible ? formatVnd(ev.listPrice) : "Không khả thi"}
            </div>
            <p className="mt-1 text-[12px] text-ink-secondary">
              Doanh thu sau chiết khấu shop:{" "}
              <span className="font-mono font-medium text-ink">{formatVnd(ev.productRevenue)}</span>
              {input.platformDiscount > 0 && (
                <> · Khách trả SP: <span className="font-mono font-medium text-ink">{formatVnd(ev.customerProductPayment)}</span></>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
            >
              {copied ? <Check size={13} className="text-success" /> : <Copy size={13} />}
              {copied ? "Đã sao chép" : "Sao chép báo cáo"}
            </button>
            <button
              type="button"
              onClick={() => onSendToChat(formatPricingAiPrompt(productName, input, mode, result))}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3 text-[12px] font-medium text-accent-ink hover:opacity-90"
            >
              <MessageSquare size={13} />
              Gửi AI phân tích
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-hairline/40 pt-4 sm:grid-cols-4">
          <HeroStat label="Sàn giải ngân về" value={formatVnd(ev.payout)} tone="ink" />
          <HeroStat label="Lãi đơn thành công" value={formatVnd(ev.profitOnSuccess)} tone={ev.profitOnSuccess >= 0 ? "success" : "danger"} />
          <HeroStat label="Lãi kỳ vọng / mỗi đơn" value={formatVnd(ev.expectedProfitPerOrder)} tone={ev.expectedProfitPerOrder >= 0 ? "success" : "danger"} />
          <HeroStat label="Biên lợi nhuận ròng" value={`${ev.expectedMargin.toFixed(1)}%`} tone={ev.expectedMargin >= 15 ? "success" : ev.expectedMargin >= 0 ? "warning" : "danger"} />
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard label="Giá hòa vốn" value={formatVnd(result.breakEvenPrice)} hint="Gỡ vốn ngay ở mức" tone="warning" />
        <KpiCard label="ROI trên vốn" value={`${ev.roiOnCogs.toFixed(1)}%`} hint="Hiệu suất đồng vốn" tone={ev.roiOnCogs >= 0 ? "success" : "danger"} />
        <KpiCard label="Ads tối đa / đơn" value={formatVnd(ev.maximumMarketingCost)} hint="Trần chi phí an toàn" tone="ink" />
        <KpiCard
          label="ROAS hòa vốn"
          value={ev.breakEvenRoas === null ? "—" : `${ev.breakEvenRoas.toFixed(2)}x`}
          hint="Ngưỡng tối thiểu"
          tone="ink"
        />
      </div>

      {allWarnings.length > 0 && (
        <div role="status" className="space-y-1.5 rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-[12px] text-ink">
          {allWarnings.map((warning) => (
            <div key={warning} className="flex items-start gap-2">
              <AlertTriangle size={14} className="mt-0.5 shrink-0 text-warning" />
              <span>{warning}</span>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Phân tích chi tiết">
        {[
          { id: "structure" as const, label: "Cơ cấu chi phí", icon: PieChart },
          { id: "fees" as const, label: "Chi tiết Phí", icon: Receipt },
          { id: "scenario100" as const, label: "Kịch bản 100 đơn", icon: TrendingUp },
          { id: "compare" as const, label: "So sánh đa sàn", icon: Scale },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors",
              tab === id ? "bg-ink text-panel" : "bg-raised/70 text-ink-secondary hover:bg-raised hover:text-ink",
            )}
          >
            <Icon size={13} />
            {label}
          </button>
        ))}
      </div>

      {tab === "structure" && (
        <section className="rounded-2xl border border-hairline/50 bg-card p-5">
          <div className="mb-4">
            <h3 className="text-[14px] font-semibold text-ink">Cơ cấu tỷ trọng chi phí đơn thành công</h3>
            <p className="text-[12px] text-ink-secondary">
              Tỷ lệ phân bổ chi phí cấu thành nên một đơn hàng giao thành công.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-[176px_1fr] md:items-center">
            <div
              className="relative mx-auto size-40 rounded-full"
              style={{
                background: costSegments.total > 0 ? `conic-gradient(${costSegments.gradient})` : "var(--color-raised)",
              }}
            >
              <div className="absolute inset-6 flex flex-col items-center justify-center rounded-full bg-card text-center">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-tertiary">Tổng chi phí</span>
                <strong className="mt-0.5 font-mono text-[13px] font-bold text-ink tabular-nums">
                  {formatVnd(costSegments.total)}
                </strong>
              </div>
            </div>
            <div className="space-y-3">
              {costSegments.items.map((item) => {
                const pct = costSegments.total > 0 ? (item.value / costSegments.total) * 100 : 0;
                return (
                  <div key={item.label}>
                    <div className="mb-1 flex items-center justify-between gap-3 text-[12px]">
                      <span className="font-medium text-ink-secondary">{item.label}</span>
                      <span className="font-mono font-medium text-ink tabular-nums">
                        {pct.toFixed(1)}% · {formatVnd(item.value)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-raised">
                      <div className="h-full rounded-full transition-all duration-300" style={{ width: `${pct}%`, backgroundColor: item.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {tab === "fees" && (
        <section className="overflow-hidden rounded-2xl border border-hairline/50 bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="border-b border-hairline/40 bg-panel/70 text-ink-secondary">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Khoản mục</th>
                  <th className="px-4 py-2.5 text-right font-medium">Cơ sở / Tỷ lệ</th>
                  <th className="px-4 py-2.5 text-right font-medium">Số tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline/30 font-mono tabular-nums">
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-ink">Doanh thu SP sau chiết khấu shop</td>
                  <td className="px-4 py-2.5 text-right text-ink-secondary">Giảm {input.sellerDiscountRate}%</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-ink">{formatVnd(ev.productRevenue)}</td>
                </tr>
                {ev.fees.map((fee) => (
                  <tr key={fee.id}>
                    <td className="px-4 py-2 font-sans text-ink-secondary">{fee.name}</td>
                    <td className="px-4 py-2 text-right text-ink-tertiary">
                      {fee.rate === null ? "Cố định/đơn" : `${fee.rate}% × ${formatVnd(fee.base)}`}
                    </td>
                    <td className="px-4 py-2 text-right text-danger">-{formatVnd(fee.amount)}</td>
                  </tr>
                ))}
                <tr className="bg-panel/40">
                  <td className="px-4 py-2.5 font-sans font-semibold text-ink">Tiền sàn giải ngân về ví (Payout)</td>
                  <td className="px-4 py-2.5 text-right text-ink-secondary">
                    Phí sàn: {ev.productRevenue > 0 ? ((ev.platformFees / ev.productRevenue) * 100).toFixed(1) : "0.0"}%
                  </td>
                  <td className="px-4 py-2.5 text-right font-semibold text-ink">{formatVnd(ev.payout)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2 font-sans text-ink-secondary">Giá vốn hàng bán (COGS)</td>
                  <td className="px-4 py-2 text-right text-ink-tertiary">{input.quantity} × {formatVnd(input.costPerUnit)}</td>
                  <td className="px-4 py-2 text-right text-danger">-{formatVnd(ev.cogs)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2 font-sans text-ink-secondary">Đóng gói, xử lý, vận hành & ship shop</td>
                  <td className="px-4 py-2 text-right text-ink-tertiary">—</td>
                  <td className="px-4 py-2 text-right text-danger">-{formatVnd(ev.operatingCosts)}</td>
                </tr>
                {ev.affiliateCost > 0 && (
                  <tr>
                    <td className="px-4 py-2 font-sans text-ink-secondary">Hoa hồng Affiliate / KOC</td>
                    <td className="px-4 py-2 text-right text-ink-tertiary">{input.affiliateRate}%</td>
                    <td className="px-4 py-2 text-right text-danger">-{formatVnd(ev.affiliateCost)}</td>
                  </tr>
                )}
                {ev.marketingCost > 0 && (
                  <tr>
                    <td className="px-4 py-2 font-sans text-ink-secondary">Quảng cáo / Marketing</td>
                    <td className="px-4 py-2 text-right text-ink-tertiary">
                      {input.marketingMode === "fixed" ? "Cố định/đơn" : `${input.marketingValue}%`}
                    </td>
                    <td className="px-4 py-2 text-right text-danger">-{formatVnd(ev.marketingCost)}</td>
                  </tr>
                )}
                <tr>
                  <td className="px-4 py-2 font-sans text-ink-secondary">Nghĩa vụ Thuế ({input.taxMode})</td>
                  <td className="px-4 py-2 text-right text-ink-tertiary">
                    DT {formatVnd(ev.revenueTax)} · LN {formatVnd(ev.profitTax)}
                  </td>
                  <td className="px-4 py-2 text-right text-danger">-{formatVnd(ev.tax)}</td>
                </tr>
                <tr className="bg-panel/60">
                  <td className="px-4 py-2.5 font-sans font-semibold text-ink">Lãi ròng 1 đơn giao thành công</td>
                  <td className="px-4 py-2.5 text-right text-ink-secondary">Biên kỳ vọng {ev.expectedMargin.toFixed(1)}%</td>
                  <td className={cn("px-4 py-2.5 text-right font-bold", ev.profitOnSuccess >= 0 ? "text-success" : "text-danger")}>
                    {formatVnd(ev.profitOnSuccess)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "scenario100" && (
        <section className="space-y-4 rounded-2xl border border-hairline/50 bg-card p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MiniBox label="Giao thành công" value={`${ordersSuccess} đơn`} sub={`+${formatVnd(ordersSuccess * ev.profitOnSuccess)}`} tone="success" />
            <MiniBox label="Đơn hoàn về" value={`${ordersReturned} đơn`} sub={`-${formatVnd(ordersReturned * ev.returnLoss)}`} tone={ordersReturned > 0 ? "danger" : "ink"} />
            <MiniBox label="Giao thất bại" value={`${ordersFailed} đơn`} sub={`-${formatVnd(ordersFailed * ev.deliveryFailureLoss)}`} tone={ordersFailed > 0 ? "warning" : "ink"} />
            <MiniBox label="Lãi ròng / 100 đơn" value={formatVnd(ev.expectedProfitPerOrder * 100)} sub={`Hủy: ${ordersCancelled} đơn`} tone={ev.expectedProfitPerOrder >= 0 ? "success" : "danger"} />
          </div>

          <div>
            <h4 className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-ink">
              <Layers size={13} className="text-accent-text" />
              Kiểm tra nhanh độ nhạy giảm giá Flash Sale / Voucher shop (từ giá niêm yết {formatVnd(ev.listPrice)})
            </h4>
            <div className="overflow-x-auto rounded-xl border border-hairline/40">
              <table className="w-full text-left text-[12px]">
                <thead className="border-b border-hairline/40 bg-panel/70 text-ink-secondary">
                  <tr>
                    <th className="px-3 py-2 font-medium">Giảm giá shop</th>
                    <th className="px-3 py-2 text-right font-medium">Giá sau giảm</th>
                    <th className="px-3 py-2 text-right font-medium">Phí sàn</th>
                    <th className="px-3 py-2 text-right font-medium">Lãi kỳ vọng/đơn</th>
                    <th className="px-3 py-2 text-right font-medium">Biên ròng</th>
                    <th className="px-3 py-2 text-right font-medium">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline/30 font-mono tabular-nums">
                  {sweepScenarios.map(({ discount, evaluation: row }) => {
                    const status = row.expectedProfitPerOrder < 0 ? "Lỗ" : row.expectedMargin < 10 ? "Mỏng" : "An toàn";
                    const tone = row.expectedProfitPerOrder < 0 ? "text-danger" : row.expectedMargin < 10 ? "text-warning" : "text-success";
                    return (
                      <tr key={discount}>
                        <td className="px-3 py-2 font-semibold text-ink">{discount}%</td>
                        <td className="px-3 py-2 text-right text-ink">{formatVnd(row.productRevenue)}</td>
                        <td className="px-3 py-2 text-right text-ink-secondary">{formatVnd(row.platformFees)}</td>
                        <td className={cn("px-3 py-2 text-right font-semibold", tone)}>{formatVnd(row.expectedProfitPerOrder)}</td>
                        <td className="px-3 py-2 text-right text-ink-secondary">{row.expectedMargin.toFixed(1)}%</td>
                        <td className={cn("px-3 py-2 text-right font-sans font-semibold", tone)}>{status}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {tab === "compare" && (
        <section className="overflow-hidden rounded-2xl border border-hairline/50 bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="border-b border-hairline/40 bg-panel/70 text-ink-secondary">
                <tr>
                  <th className="px-3.5 py-2.5 font-medium">Kênh bán</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Biểu phí sàn</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">{mode === "target" ? "Giá đề xuất" : "Giá kiểm toán"}</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Giá hòa vốn</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Lãi kỳ vọng</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Biên ròng</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">ROAS hòa vốn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline/30 font-mono tabular-nums">
                {comparisonRows.map((row) => {
                  const rowEv = row.result.evaluation;
                  const active = row.platform === input.platform && row.shopType === input.shopType;
                  return (
                    <tr key={row.label} className={active ? "bg-accent/10" : undefined}>
                      <td className="px-3.5 py-2.5 font-sans font-medium text-ink">{row.label}</td>
                      <td className="px-3.5 py-2.5 text-right text-ink-secondary">
                        {row.profile.commissionRate}% + {row.profile.transactionRate}%
                        {row.profile.orderProcessingFee ? ` + ${formatVnd(row.profile.orderProcessingFee)}` : ""}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold text-ink">{formatVnd(rowEv.listPrice)}</td>
                      <td className="px-3.5 py-2.5 text-right text-warning">{formatVnd(row.result.breakEvenPrice)}</td>
                      <td className={cn("px-3.5 py-2.5 text-right font-semibold", rowEv.expectedProfitPerOrder >= 0 ? "text-success" : "text-danger")}>
                        {formatVnd(rowEv.expectedProfitPerOrder)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right text-ink-secondary">{rowEv.expectedMargin.toFixed(1)}%</td>
                      <td className="px-3.5 py-2.5 text-right text-ink">
                        {rowEv.breakEvenRoas === null ? "—" : `${rowEv.breakEvenRoas.toFixed(2)}x`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <footer className="flex items-start gap-2.5 rounded-2xl border border-hairline/40 bg-panel/60 px-4 py-3 text-[12px] text-ink-secondary">
        <Info size={14} className="mt-0.5 shrink-0 text-warning" />
        <div className="min-w-0">
          <div className="font-medium text-ink">Nguồn dữ liệu & Căn cứ tính toán</div>
          <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
            {profile.sourceName} · {profile.note} Dữ liệu biểu phí chính thức phiên bản{" "}
            <span className="font-mono text-ink">{FEE_DATA_VERSION}</span> (hiệu lực từ{" "}
            <span className="font-mono text-ink">{profile.effectiveFrom}</span>).
          </p>
        </div>
      </footer>
    </div>
  );
}

function HeroStat({ label, value, tone }: { label: string; value: string; tone: "ink" | "success" | "warning" | "danger" }) {
  const toneCls =
    tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : tone === "danger" ? "text-danger" : "text-ink";
  return (
    <div className="min-w-0">
      <div className="truncate text-[11px] uppercase tracking-wide text-ink-tertiary">{label}</div>
      <div className={cn("mt-1 font-mono text-[15px] font-semibold tabular-nums", toneCls)}>{value}</div>
    </div>
  );
}

function KpiCard({ label, value, hint, tone }: { label: string; value: string; hint: string; tone: "ink" | "success" | "warning" | "danger" }) {
  const toneCls =
    tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : tone === "danger" ? "text-danger" : "text-ink";
  return (
    <div className="rounded-2xl border border-hairline/50 bg-card p-3.5">
      <div className="text-[11px] font-medium uppercase tracking-wide text-ink-tertiary">{label}</div>
      <div className={cn("mt-1.5 font-mono text-[19px] font-bold tabular-nums", toneCls)}>{value}</div>
      <div className="mt-0.5 truncate text-[11px] text-ink-secondary">{hint}</div>
    </div>
  );
}

function MiniBox({ label, value, sub, tone }: { label: string; value: string; sub: string; tone: "ink" | "success" | "warning" | "danger" }) {
  const toneCls =
    tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : tone === "danger" ? "text-danger" : "text-ink";
  return (
    <div className="rounded-xl border border-hairline/40 bg-panel/60 p-3">
      <div className="text-[11px] text-ink-secondary">{label}</div>
      <div className={cn("mt-1 font-mono text-[15px] font-bold tabular-nums", toneCls)}>{value}</div>
      <div className="mt-0.5 font-mono text-[11px] text-ink-tertiary">{sub}</div>
    </div>
  );
}
