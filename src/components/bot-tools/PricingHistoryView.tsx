import { Download, FolderOpen, MessageSquare, PackageOpen, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  formatPlatformLabel,
  formatPricingAiPrompt,
  formatVnd,
  pricingHistoryToCsv,
  type PricingHistoryItem,
} from "@/lib/pricing-engine";

function downloadCsv(filename: string, csvText: string) {
  const blob = new Blob([`\uFEFF${csvText}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function PricingHistoryView({
  items,
  onOpen,
  onDelete,
  onClearAll,
  onSendToChat,
}: {
  items: readonly PricingHistoryItem[];
  onOpen: (item: PricingHistoryItem) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onSendToChat: (prompt: string) => void;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-hairline/50 bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline/40 bg-panel/60 px-4 py-3">
        <div className="flex items-center gap-2">
          <PackageOpen size={16} className="text-accent-text" />
          <h3 className="text-[14px] font-semibold text-ink">
            Lịch sử định giá đã lưu ({items.length})
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => downloadCsv("bigmanbot-lich-su-dinh-gia.csv", pricingHistoryToCsv(items))}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover disabled:opacity-40"
          >
            <Download size={13} />
            Tải CSV
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={onClearAll}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-danger/30 bg-danger/10 px-3 text-[12px] font-medium text-danger hover:bg-danger/20 disabled:opacity-40"
          >
            <Trash2 size={13} />
            Xóa tất cả
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="px-4 py-12 text-center text-[13px] text-ink-secondary">
          Chưa có bản tính nào được lưu. Tính giá ở mục Định giá đơn lẻ rồi bấm “Lưu kết quả vào lịch sử”.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-[12px]">
            <thead className="border-b border-hairline/40 bg-panel/40 text-ink-secondary">
              <tr>
                <th className="px-4 py-2.5 font-medium">Sản phẩm</th>
                <th className="px-3 py-2.5 font-medium">Kênh bán</th>
                <th className="px-3 py-2.5 text-right font-medium">Giá vốn</th>
                <th className="px-3 py-2.5 text-right font-medium">Giá niêm yết</th>
                <th className="px-3 py-2.5 text-right font-medium">Lãi kỳ vọng</th>
                <th className="px-3 py-2.5 text-right font-medium">Biên ròng</th>
                <th className="px-4 py-2.5 text-right font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline/30">
              {items.map((item) => {
                const ev = item.result.evaluation;
                return (
                  <tr key={item.id} className="hover:bg-ink/[0.03]">
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-ink">{item.productName || "Sản phẩm"}</div>
                      <div className="text-[11px] text-ink-tertiary">{item.savedAt}</div>
                    </td>
                    <td className="px-3 py-2.5 text-ink-secondary">
                      {formatPlatformLabel(item.input.platform, item.input.shopType)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                      {formatVnd(ev.cogs)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-ink">
                      {formatVnd(ev.listPrice)}
                    </td>
                    <td className={cn("px-3 py-2.5 text-right font-mono font-semibold tabular-nums", ev.expectedProfitPerOrder >= 0 ? "text-success" : "text-danger")}>
                      {formatVnd(ev.expectedProfitPerOrder)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                      {ev.expectedMargin.toFixed(1)}%
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpen(item)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-raised px-2.5 text-[11px] font-medium text-ink hover:bg-raised-hover"
                        >
                          <FolderOpen size={12} />
                          Mở lại
                        </button>
                        <button
                          type="button"
                          onClick={() => onSendToChat(formatPricingAiPrompt(item.productName, item.input, item.mode, item.result))}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-accent/15 px-2.5 text-[11px] font-medium text-accent-text hover:bg-accent/25"
                        >
                          <MessageSquare size={12} />
                          Hỏi AI
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          aria-label={`Xóa ${item.productName}`}
                          className="inline-flex size-7 items-center justify-center rounded-lg text-ink-tertiary hover:bg-ink/[0.06] hover:text-danger"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
