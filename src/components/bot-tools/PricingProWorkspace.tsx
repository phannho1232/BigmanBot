import { useEffect, useMemo, useState } from "react";
import { Calculator, History, MessageSquare, Settings, Table2 } from "lucide-react";
import { BotAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import { useStore, type Bot } from "@/state/store";
import {
  calculatePricing,
  createDefaultPricingInput,
  detectCategoryMatch,
  getDefaultCategoryId,
  readPricingHistory,
  writePricingHistory,
  type Platform,
  type PricingHistoryItem,
  type PricingInput,
  type PricingTarget,
  type ShopType,
} from "@/lib/pricing-engine";
import { PricingInputForm } from "./PricingInputForm";
import { PricingResultsPanel } from "./PricingResultsPanel";
import { PricingBulkView } from "./PricingBulkView";
import { PricingHistoryView } from "./PricingHistoryView";

type WorkspaceTab = "single" | "bulk" | "history";

const PLATFORM_CARDS: ReadonlyArray<{
  id: Platform;
  title: string;
  badge: string;
  subtitle: string;
}> = [
  { id: "shopee", title: "Shopee", badge: "Sàn TMĐT", subtitle: "Phí sàn tự động theo 1.656 ngành cấp 3" },
  { id: "tiktok", title: "TikTok Shop", badge: "Video & Live", subtitle: "Phí sàn theo 2.040 ngành + 3.000đ/đơn" },
  { id: "external", title: "Đơn tự chốt (Đa kênh)", badge: "Facebook, Web, Zalo", subtitle: "Tùy chỉnh phí cổng & COD (không phí sàn)" },
];

export function PricingProWorkspace({
  bot,
  onSwitchToChat,
  onSendToChat,
}: {
  bot: Bot;
  onSwitchToChat: () => void;
  onSendToChat: (prompt: string) => void;
}) {
  const { dispatch } = useStore();
  const [view, setView] = useState<WorkspaceTab>("single");
  const [productName, setProductName] = useState("Áo polo nam thể thao");
  const [mode, setMode] = useState<"target" | "audit">("target");
  const [auditPrice, setAuditPrice] = useState(250_000);
  const [input, setInput] = useState<PricingInput>(() => createDefaultPricingInput("shopee", "marketplace"));
  const [target, setTarget] = useState<PricingTarget>({ mode: "margin", value: 20, roundingStep: 1_000 });
  const [history, setHistory] = useState<PricingHistoryItem[]>(() => readPricingHistory(bot.id));
  const [toast, setToast] = useState("");

  useEffect(() => {
    setHistory(readPricingHistory(bot.id));
  }, [bot.id]);

  const result = useMemo(
    () => calculatePricing(input, mode, auditPrice, target),
    [input, mode, auditPrice, target],
  );

  const patchInput = (patch: Partial<PricingInput>) => {
    setInput((current) => ({ ...current, ...patch }));
  };

  const handlePlatformChange = (platform: Platform) => {
    setInput((current) => {
      const shopType: ShopType = platform === "external" ? "marketplace" : current.shopType;
      const detected = platform === "external"
        ? null
        : detectCategoryMatch(productName, platform, shopType);
      return {
        ...current,
        platform,
        shopType,
        categoryId: platform === "external"
          ? "external-direct"
          : (detected?.category.id ?? getDefaultCategoryId(platform, shopType)),
        enabledProgramIds: [],
        commissionOverride: null,
        transactionOverride: null,
        fixedFeeOverride: null,
      };
    });
  };

  const handleShopTypeChange = (shopType: ShopType) => {
    setInput((current) => {
      const detected = detectCategoryMatch(productName, current.platform, shopType);
      return {
        ...current,
        shopType,
        categoryId: detected?.category.id ?? getDefaultCategoryId(current.platform, shopType),
        enabledProgramIds: [],
      };
    });
  };

  const persistHistory = (next: PricingHistoryItem[]) => {
    setHistory(next);
    writePricingHistory(bot.id, next);
  };

  const handleSaveSnapshot = () => {
    const item: PricingHistoryItem = {
      id: globalThis.crypto?.randomUUID?.() ?? `calc-${Date.now()}`,
      savedAt: new Date().toLocaleString("vi-VN"),
      productName: productName.trim() || "Sản phẩm",
      mode,
      auditPrice,
      target: { ...target },
      input: { ...input, enabledProgramIds: [...input.enabledProgramIds] },
      result,
    };
    persistHistory([item, ...history]);
    setToast(`Đã lưu “${item.productName}” vào lịch sử.`);
    window.setTimeout(() => setToast(""), 2400);
  };

  const handleReset = () => {
    setProductName("Áo polo nam thể thao");
    setMode("target");
    setAuditPrice(250_000);
    setInput(createDefaultPricingInput(input.platform, input.shopType));
    setTarget({ mode: "margin", value: 20, roundingStep: 1_000 });
  };

  const handleOpenHistory = (item: PricingHistoryItem) => {
    setProductName(item.productName);
    setMode(item.mode);
    setAuditPrice(item.auditPrice);
    setTarget(item.target);
    setInput(item.input);
    setView("single");
  };

  return (
    <main className="flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-app" data-bot-tool="ecommerce-pricing">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-hairline/40 bg-panel/70 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3 pl-9 md:pl-0">
          <BotAvatar bot={bot} size={34} animated={false} label={bot.name} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[15px] font-semibold text-ink">
                Tính Giá Bán & Tối Ưu Lợi Nhuận
              </h1>
              <span className="hidden rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success sm:inline">
                {bot.name}
              </span>
            </div>
            <p className="truncate text-[12px] text-ink-secondary">
              Hạch toán toàn diện phí sàn 3.696 ngành, thuế VN, voucher, Affiliate và rủi ro hoàn hàng.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-full border border-hairline/40 bg-inset p-0.5" role="tablist" aria-label="Chế độ bảng tính">
            <button
              type="button"
              role="tab"
              aria-selected={view === "single"}
              onClick={() => setView("single")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors",
                view === "single" ? "bg-success text-success-ink font-semibold" : "text-ink-secondary hover:text-ink",
              )}
            >
              <Calculator size={13} />
              Định giá đơn lẻ
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "bulk"}
              onClick={() => setView("bulk")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors",
                view === "bulk" ? "bg-success text-success-ink font-semibold" : "text-ink-secondary hover:text-ink",
              )}
            >
              <Table2 size={13} />
              Định giá hàng loạt
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "history"}
              onClick={() => setView("history")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors",
                view === "history" ? "bg-success text-success-ink font-semibold" : "text-ink-secondary hover:text-ink",
              )}
            >
              <History size={13} />
              Lịch sử ({history.length})
            </button>
          </div>

          <button
            type="button"
            data-bot-tool-switch="chat"
            onClick={onSwitchToChat}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
          >
            <MessageSquare size={14} />
            Chế độ Chat AI
          </button>

          <button
            type="button"
            onClick={() => dispatch({ type: "toggleSettings", open: true })}
            title="Cài đặt bot"
            aria-label="Cài đặt bot"
            className="inline-flex size-8 items-center justify-center rounded-full border border-hairline/40 bg-raised text-ink-secondary hover:bg-raised-hover hover:text-ink"
          >
            <Settings size={14} />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-4">
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3" role="group" aria-label="Chọn kênh bán">
            {PLATFORM_CARDS.map((card) => {
              const active = input.platform === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handlePlatformChange(card.id)}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                    active
                      ? "border-success/70 bg-success/10 text-ink"
                      : "border-hairline/50 bg-card text-ink-secondary hover:bg-raised/60 hover:text-ink",
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-ink">{card.title}</div>
                    <div className="mt-0.5 truncate text-[11px] text-ink-secondary">{card.subtitle}</div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        active ? "bg-success text-success-ink" : "bg-raised text-ink-secondary",
                      )}
                    >
                      {card.badge}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {toast && (
            <div role="status" className="rounded-xl border border-success/30 bg-success/10 px-3.5 py-2 text-[12px] text-success">
              {toast}
            </div>
          )}

          {view === "single" && (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(360px,430px)_1fr]">
              <PricingInputForm
                productName={productName}
                onProductNameChange={setProductName}
                mode={mode}
                onModeChange={setMode}
                auditPrice={auditPrice}
                onAuditPriceChange={setAuditPrice}
                input={input}
                onChangeInput={patchInput}
                onChangeShopType={handleShopTypeChange}
                target={target}
                onChangeTarget={(patch) => setTarget((current) => ({ ...current, ...patch }))}
                onSaveSnapshot={handleSaveSnapshot}
                onReset={handleReset}
              />
              <PricingResultsPanel
                productName={productName}
                mode={mode}
                auditPrice={auditPrice}
                input={input}
                target={target}
                result={result}
                onSendToChat={onSendToChat}
              />
            </div>
          )}

          {view === "bulk" && (
            <PricingBulkView
              baseInput={input}
              target={target}
              onSaveMany={(items) => persistHistory([...items, ...history])}
              onSendToChat={onSendToChat}
            />
          )}

          {view === "history" && (
            <PricingHistoryView
              items={history}
              onOpen={handleOpenHistory}
              onDelete={(id) => persistHistory(history.filter((entry) => entry.id !== id))}
              onClearAll={() => persistHistory([])}
              onSendToChat={onSendToChat}
            />
          )}
        </div>
      </div>
    </main>
  );
}
