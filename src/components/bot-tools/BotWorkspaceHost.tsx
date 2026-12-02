import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Calculator } from "lucide-react";
import { PricingProWorkspace } from "@/components/lazy-screens";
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

  const [mode, setMode] = useState<WorkspaceMode>(() => {
    if (!toolView) return "chat";
    return rememberedModeByBot.get(bot.id) ?? (toolView.defaultToTool ? "tool" : "chat");
  });

  useEffect(() => {
    if (!toolView) {
      setMode("chat");
      return;
    }
    setMode(rememberedModeByBot.get(bot.id) ?? (toolView.defaultToTool ? "tool" : "chat"));
  }, [bot.id, toolView]);

  const switchMode = useCallback(
    (next: WorkspaceMode) => {
      rememberedModeByBot.set(bot.id, next);
      setMode(next);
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

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-hairline/40 bg-panel/80 px-4 py-1.5 text-[12px]">
        <span className="inline-flex min-w-0 items-center gap-2 truncate text-ink-secondary pl-9 md:pl-0">
          <Calculator size={14} className="shrink-0 text-success" />
          <span className="truncate">Đang ở chế độ Chat AI · {bot.name}</span>
        </span>
        <button
          type="button"
          data-bot-tool-switch="tool"
          onClick={() => switchMode("tool")}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-success px-3 text-[12px] font-semibold text-success-ink hover:opacity-90"
        >
          <Calculator size={13} />
          Mở Bảng định giá
        </button>
      </div>
      <div className="flex min-h-0 flex-1 overflow-hidden">{children}</div>
    </div>
  );
}
