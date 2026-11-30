import { useMemo, useState } from "react";
import { Download, MessageSquare, Plus, Save, Trash2 } from "lucide-react";
import { Select } from "@/components/Select";
import { cn } from "@/lib/cn";
import {
  calculatePricing,
  detectCategoryMatch,
  formatPlatformLabel,
  formatVnd,
  getDefaultCategoryId,
  getOfficialCategory,
  pricingHistoryToCsv,
  type PricingHistoryItem,
  type PricingInput,
  type PricingTarget,
} from "@/lib/pricing-engine";

interface BulkSkuRow {
  id: string;
  name: string;
  categoryId: string;
  quantity: number;
  costPerUnit: number;
  packagingCost: number;
  currentPrice: number;
}

const numFmt = new Intl.NumberFormat("vi-VN");
const parseMoney = (raw: string) => Number(raw.replace(/[^0-9]/g, "")) || 0;
const makeId = () => globalThis.crypto?.randomUUID?.() ?? `sku-${Date.now()}-${Math.random()}`;

const cellInputCls =
  "h-8 w-full min-w-0 rounded-lg border border-hairline/40 bg-inset px-2 text-[12px] text-ink outline-none focus:border-accent";

function downloadCsv(filename: string, csvText: string) {
  const blob = new Blob([`\uFEFF${csvText}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function PricingBulkView({
  baseInput,
  target,
  onSaveMany,
  onSendToChat,
}: {
  baseInput: PricingInput;
  target: PricingTarget;
  onSaveMany: (items: PricingHistoryItem[]) => void;
  onSendToChat: (prompt: string) => void;
}) {
  const [rows, setRows] = useState<BulkSkuRow[]>(() => [
    {
      id: makeId(),
      name: "Áo polo nam thể thao",
      categoryId: baseInput.categoryId,
      quantity: 1,
      costPerUnit: 100_000,
      packagingCost: 5_000,
      currentPrice: 249_000,
    },
    {
      id: makeId(),
      name: "Quần short kaki nam",
      categoryId: detectCategoryMatch("Quần short kaki nam", baseInput.platform, baseInput.shopType)?.category.id ??
        getDefaultCategoryId(baseInput.platform, baseInput.shopType),
      quantity: 1,
      costPerUnit: 85_000,
      packagingCost: 5_000,
      currentPrice: 199_000,
    },
  ]);
  const [savedNotice, setSavedNotice] = useState("");

  const addRow = () => {
    setRows((current) => [
      ...current,
      {
        id: makeId(),
        name: "",
        categoryId: getDefaultCategoryId(baseInput.platform, baseInput.shopType),
        quantity: 1,
        costPerUnit: 0,
        packagingCost: baseInput.packagingCost,
        currentPrice: 0,
      },
    ]);
  };

  const updateRow = (id: string, patch: Partial<BulkSkuRow>) => {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    setSavedNotice("");
  };

  const removeRow = (id: string) => {
    setRows((current) => (current.length > 1 ? current.filter((row) => row.id !== id) : current));
  };

  const evaluated = useMemo(
    () =>
      rows.map((row) => {
        const category = getOfficialCategory(row.categoryId);
        const validCategoryId = baseInput.platform === "external"
          ? "external-direct"
          : category && category.platform === baseInput.platform
            ? category.id
            : getDefaultCategoryId(baseInput.platform, baseInput.shopType);
        const rowInput: PricingInput = {
          ...baseInput,
          categoryId: validCategoryId,
          quantity: Math.max(1, row.quantity),
          costPerUnit: row.costPerUnit,
          packagingCost: row.packagingCost,
        };
        const targetRes = row.costPerUnit > 0 ? calculatePricing(rowInput, "target", 0, target) : null;
        const currentRes = row.costPerUnit > 0 && row.currentPrice > 0
          ? calculatePricing(rowInput, "audit", row.currentPrice, target)
          : null;
        return { row, rowInput, targetRes, currentRes };
      }),
    [rows, baseInput, target],
  );

  const buildSnapshots = (): PricingHistoryItem[] => {
    const now = new Date().toLocaleString("vi-VN");
    return evaluated
      .filter((entry) => entry.row.name.trim() && entry.targetRes)
      .map((entry) => ({
        id: makeId(),
        savedAt: now,
        productName: entry.row.name.trim(),
        mode: "target" as const,
        auditPrice: entry.row.currentPrice,
        target,
        input: entry.rowInput,
        result: entry.targetRes!,
      }));
  };

  const handleSaveAll = () => {
    const snapshots = buildSnapshots();
    if (!snapshots.length) return;
    onSaveMany(snapshots);
    setSavedNotice(`Đã lưu ${snapshots.length} SKU vào Lịch sử.`);
  };

  const handleExportCsv = () => {
    const snapshots = buildSnapshots();
    if (!snapshots.length) return;
    downloadCsv("bigmanbot-dinh-gia-hang-loat.csv", pricingHistoryToCsv(snapshots));
  };

  const handleSendTableToAi = () => {
    const snapshots = buildSnapshots();
    if (!snapshots.length) return;
    const lines = snapshots.map((item, idx) => {
      const ev = item.result.evaluation;
      return `${idx + 1}. ${item.productName} | Vốn ${formatVnd(ev.cogs)} | Giá đề xuất ${formatVnd(item.result.targetPrice)} | Hòa vốn ${formatVnd(item.result.breakEvenPrice)} | Lãi kỳ vọng ${formatVnd(ev.expectedProfitPerOrder)} (${ev.expectedMargin.toFixed(1)}%)`;
    });
    onSendToChat(
      `Bảng định giá hàng loạt (${formatPlatformLabel(baseInput.platform, baseInput.shopType)}, mục tiêu ${target.mode === "margin" ? `${target.value}%` : formatVnd(target.value)}):\n${lines.join("\n")}\n\nHãy lưu danh sách SKU này vào memory/pricing-profile.md và phân tích mã nào đang mỏng biên hoặc cần điều chỉnh giá bán ngay.`,
    );
  };

  return (
    <section className="space-y-3 rounded-2xl border border-hairline/50 bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-ink">
            Định giá hàng loạt nhiều SKU ({formatPlatformLabel(baseInput.platform, baseInput.shopType)})
          </h3>
          <p className="text-[12px] text-ink-secondary">
            Tự động nhận diện ngành theo tên sản phẩm và dùng chung cấu hình Ads ({baseInput.marketingMode === "percent" ? `${baseInput.marketingValue}%` : formatVnd(baseInput.marketingValue)}), Affiliate ({baseInput.affiliateRate}%), Thuế & Hoàn hàng từ bảng chính.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={addRow}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
          >
            <Plus size={13} />
            Thêm SKU
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
          >
            <Download size={13} />
            Xuất CSV
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-success px-3 text-[12px] font-semibold text-success-ink hover:opacity-90"
          >
            <Save size={13} />
            Lưu tất cả
          </button>
          <button
            type="button"
            onClick={handleSendTableToAi}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3 text-[12px] font-medium text-accent-ink hover:opacity-90"
          >
            <MessageSquare size={13} />
            Gửi AI lưu hồ sơ
          </button>
        </div>
      </div>

      {savedNotice && (
        <div role="status" className="rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-[12px] text-success">
          {savedNotice}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-hairline/40">
        <table className="w-full min-w-[820px] text-left text-[12px]">
          <thead className="border-b border-hairline/40 bg-panel/70 text-ink-secondary">
            <tr>
              <th className="px-3 py-2 font-medium">Tên sản phẩm / SKU</th>
              <th className="w-24 px-2 py-2 text-right font-medium">SL</th>
              <th className="w-32 px-2 py-2 text-right font-medium">Giá vốn (đ)</th>
              <th className="w-28 px-2 py-2 text-right font-medium">Đóng gói (đ)</th>
              <th className="w-32 px-2 py-2 text-right font-medium">Giá đang bán (đ)</th>
              <th className="px-3 py-2 text-right font-medium">Giá đề xuất</th>
              <th className="px-3 py-2 text-right font-medium">Giá hòa vốn</th>
              <th className="px-3 py-2 text-right font-medium">Biên giá hiện tại</th>
              <th className="w-10 px-2 py-2" aria-label="Xóa dòng" />
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline/30">
            {evaluated.map(({ row, targetRes, currentRes }) => {
              const cat = getOfficialCategory(row.categoryId);
              const curMargin = currentRes?.evaluation.expectedMargin ?? null;
              const curProfit = currentRes?.evaluation.expectedProfitPerOrder ?? null;
              return (
                <tr key={row.id} className="align-top">
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      dir="auto"
                      aria-label="Tên sản phẩm"
                      value={row.name}
                      placeholder="Nhập tên SKU..."
                      onChange={(event) => {
                        const name = event.target.value;
                        const detected = detectCategoryMatch(name, baseInput.platform, baseInput.shopType);
                        updateRow(row.id, {
                          name,
                          ...(detected ? { categoryId: detected.category.id } : {}),
                        });
                      }}
                      className={cellInputCls}
                    />
                    {baseInput.platform !== "external" && cat && (
                      <div className="mt-1 truncate text-[11px] text-ink-tertiary">
                        {cat.level3} ({baseInput.shopType === "mall" ? cat.mallRate : cat.marketplaceRate}%)
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-2">
                    <Select
                      size="sm"
                      className="w-full"
                      aria-label="Số lượng"
                      value={String(row.quantity)}
                      onChange={(event) => updateRow(row.id, { quantity: Number(event.target.value) })}
                    >
                      {[1, 2, 3, 4, 5, 10].map((n) => (
                        <option key={n} value={String(n)}>{n}</option>
                      ))}
                    </Select>
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Giá vốn"
                      value={row.costPerUnit ? numFmt.format(row.costPerUnit) : ""}
                      placeholder="0"
                      onChange={(event) => updateRow(row.id, { costPerUnit: parseMoney(event.target.value) })}
                      className={cn(cellInputCls, "text-right font-mono tabular-nums")}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Đóng gói"
                      value={row.packagingCost ? numFmt.format(row.packagingCost) : ""}
                      placeholder="0"
                      onChange={(event) => updateRow(row.id, { packagingCost: parseMoney(event.target.value) })}
                      className={cn(cellInputCls, "text-right font-mono tabular-nums")}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Giá đang bán"
                      value={row.currentPrice ? numFmt.format(row.currentPrice) : ""}
                      placeholder="Tùy chọn"
                      onChange={(event) => updateRow(row.id, { currentPrice: parseMoney(event.target.value) })}
                      className={cn(cellInputCls, "text-right font-mono tabular-nums")}
                    />
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-semibold text-success tabular-nums">
                    {targetRes ? formatVnd(targetRes.targetPrice) : "—"}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-warning tabular-nums">
                    {targetRes ? formatVnd(targetRes.breakEvenPrice) : "—"}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {curMargin !== null && curProfit !== null ? (
                      <span className={cn("font-semibold", curProfit < 0 ? "text-danger" : curMargin < 10 ? "text-warning" : "text-success")}>
                        {curMargin.toFixed(1)}% ({formatVnd(curProfit)})
                      </span>
                    ) : (
                      <span className="text-ink-tertiary">—</span>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => removeRow(row.id)}
                      aria-label="Xóa dòng SKU"
                      disabled={rows.length <= 1}
                      className="inline-flex size-8 items-center justify-center rounded-lg text-ink-tertiary hover:bg-ink/[0.06] hover:text-danger disabled:opacity-30"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
