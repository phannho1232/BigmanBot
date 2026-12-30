import { useCallback, useState, type ReactNode } from "react";
import { BarChart3, Boxes, Calculator, Headset, Megaphone, ShieldAlert, Users } from "lucide-react";
import {
  AdsProWorkspace,
  CskhProWorkspace,
  KocProWorkspace,
  PriceMonitorProWorkspace,
  PricingProWorkspace,
  ReportProWorkspace,
  WarehouseProWorkspace,
} from "@/components/lazy-screens";
import { useBotToolView } from "@/lib/bot-tool-views";
import type { Bot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";

type WorkspaceMode = "tool" | "chat";

const rememberedModeByBot = new Map<string, WorkspaceMode>();

export function BotWorkspaceHost({
  bot,
  children,
}: {
  bot: Bot;
  children: ReactNode;
}) {
  const dispatch = useStoreDispatch();
  const toolView = useBotToolView(bot);
  const [, bump] = useState(0);

  const mode: WorkspaceMode = !toolView
    ? "chat"
    : (rememberedModeByBot.get(bot.id) ?? (toolView.defaultToTool ? "tool" : "chat"));

  const switchMode = useCallback(
    (next: WorkspaceMode) => {
      rememberedModeByBot.set(bot.id, next);
      bump((n) => n + 1);
    },
    [bot.id],
  );

  const handleSendToChat = useCallback(
    (prompt: string) => {
      switchMode("chat");
      dispatch({ type: "send", botId: bot.id, threadId: bot.threadId, text: prompt });
    },
    [bot.id, bot.threadId, dispatch, switchMode],
  );

  if (!toolView) return <>{children}</>;

  if (mode === "tool" && toolView.id === "ecommerce-pricing") {
    return (
      <PricingProWorkspace
        bot={bot}
        onSwitchToChat={() => switchMode("chat")}
        onSendToChat={handleSendToChat}
      />
    );
  }

  if (mode === "tool" && toolView.id === "koc-booking") {
    return (
      <KocProWorkspace
        bot={bot}
        onSwitchToChat={() => switchMode("chat")}
        onSendToChat={handleSendToChat}
      />
    );
  }

  if (mode === "tool" && toolView.id === "warehouse-management") {
    return (
      <WarehouseProWorkspace
        bot={bot}
        onSwitchToChat={() => switchMode("chat")}
        onSendToChat={handleSendToChat}
      />
    );
  }

  if (mode === "tool" && toolView.id === "daily-report") {
    return (
      <ReportProWorkspace
        bot={bot}
        onSwitchToChat={() => switchMode("chat")}
        onSendToChat={handleSendToChat}
      />
    );
  }

  if (mode === "tool" && toolView.id === "customer-care") {
    return (
      <CskhProWorkspace
        bot={bot}
        onSwitchToChat={() => switchMode("chat")}
        onSendToChat={handleSendToChat}
      />
    );
  }

  if (mode === "tool" && toolView.id === "ads-management") {
    return (
      <AdsProWorkspace
        bot={bot}
        onSwitchToChat={() => switchMode("chat")}
        onSendToChat={handleSendToChat}
      />
    );
  }

  if (mode === "tool" && toolView.id === "price-monitoring") {
    return (
      <PriceMonitorProWorkspace
        bot={bot}
        onSwitchToChat={() => switchMode("chat")}
        onSendToChat={handleSendToChat}
      />
    );
  }

  const ReturnIcon =
    toolView.id === "koc-booking"
      ? Users
      : toolView.id === "warehouse-management"
        ? Boxes
        : toolView.id === "daily-report"
          ? BarChart3
          : toolView.id === "customer-care"
            ? Headset
            : toolView.id === "ads-management"
              ? Megaphone
              : toolView.id === "price-monitoring"
                ? ShieldAlert
                : Calculator;
  const returnLabel =
    toolView.id === "koc-booking"
      ? "Bảng kết quả KOC"
      : toolView.id === "warehouse-management"
        ? "Bảng kết quả Kho"
        : toolView.id === "daily-report"
          ? "Bảng báo cáo"
          : toolView.id === "customer-care"
            ? "Bảng kết quả CSKH"
            : toolView.id === "ads-management"
              ? "Bảng kết quả Ads"
              : toolView.id === "price-monitoring"
                ? "Bảng theo dõi giá"
                : "Mở bảng định giá";

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-hairline/40 bg-panel/70 px-4 py-1.5 text-[12px]">
        <span className="inline-flex min-w-0 items-center gap-2 truncate pl-9 text-ink-secondary md:pl-0">
          <ReturnIcon size={13} className="shrink-0 text-ink-tertiary" />
          <span className="truncate">{bot.name}</span>
        </span>
        <button
          type="button"
          data-bot-tool-switch="tool"
          onClick={() => switchMode("tool")}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-hairline/60 bg-raised px-3 text-[12px] font-medium text-ink transition-colors hover:bg-ink/[0.06]"
        >
          <ReturnIcon size={13} />
          {returnLabel}
        </button>
      </div>
      <div className="flex min-h-0 flex-1 overflow-hidden">{children}</div>
    </div>
  );
}
