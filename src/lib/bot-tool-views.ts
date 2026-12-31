import { useEffect, useState } from "react";
import { api, type Bot } from "@/state/store";

export type BotToolViewId =
  | "ecommerce-pricing"
  | "koc-booking"
  | "warehouse-management"
  | "daily-report"
  | "customer-care"
  | "ads-management"
  | "price-monitoring";

export type BotToolCandidate = Pick<Bot, "soul" | "title"> & { name?: string };

export interface BotToolViewDefinition {
  id: BotToolViewId;
  skillName: string;
  defaultToTool: boolean;
  matchesBot(bot: BotToolCandidate): boolean;
}

export const BOT_TOOL_VIEWS: readonly BotToolViewDefinition[] = [
  {
    id: "ecommerce-pricing",
    skillName: "ecommerce-pricing",
    defaultToTool: true,
    matchesBot(bot) {
      const soul = bot.soul ?? "";
      return soul.includes("ecommerce-pricing") || soul.includes("pricing-calc.mjs");
    },
  },
  {
    id: "koc-booking",
    skillName: "koc-studio-sync",
    defaultToTool: false,
    matchesBot(bot) {
      const soul = bot.soul ?? "";
      return soul.includes("koc-studio-sync") || soul.includes("koc-studio.mjs");
    },
  },
  {
    id: "warehouse-management",
    skillName: "warehouse-studio-sync",
    defaultToTool: false,
    matchesBot(bot) {
      const soul = bot.soul ?? "";
      return soul.includes("warehouse-studio-sync") || soul.includes("warehouse-studio.mjs");
    },
  },
  {
    id: "daily-report",
    skillName: "report-studio-sync",
    defaultToTool: false,
    matchesBot(bot) {
      const soul = bot.soul ?? "";
      return soul.includes("report-studio-sync") || soul.includes("report-studio.mjs");
    },
  },
  {
    id: "customer-care",
    skillName: "cskh-studio-sync",
    defaultToTool: false,
    matchesBot(bot) {
      const soul = bot.soul ?? "";
      return soul.includes("cskh-studio-sync") || soul.includes("cskh-studio.mjs");
    },
  },
  {
    id: "ads-management",
    skillName: "ads-studio-sync",
    defaultToTool: false,
    matchesBot(bot) {
      const soul = bot.soul ?? "";
      return soul.includes("ads-studio-sync") || soul.includes("ads-studio.mjs");
    },
  },
  {
    id: "price-monitoring",
    skillName: "price-monitor-studio-sync",
    defaultToTool: false,
    matchesBot(bot) {
      const soul = bot.soul ?? "";
      return soul.includes("price-monitor-studio-sync") || soul.includes("price-monitor-studio.mjs");
    },
  },
];

export function instantBotToolView(bot: BotToolCandidate | null | undefined): BotToolViewDefinition | null {
  if (!bot) return null;
  return BOT_TOOL_VIEWS.find((view) => view.matchesBot(bot)) ?? null;
}

const skillToolCache = new Map<string, BotToolViewId | null>();

export function clearBotToolViewCache(): void {
  skillToolCache.clear();
}

export function useBotToolView(bot: (BotToolCandidate & Pick<Bot, "id">) | null | undefined): BotToolViewDefinition | null {
  const instant = instantBotToolView(bot);
  const [, bump] = useState(0);

  useEffect(() => {
    if (!bot || instant || skillToolCache.has(bot.id)) return;
    let cancelled = false;
    void api<{ skills?: Array<{ name?: string; enabled?: boolean }> }>(`/api/bots/${encodeURIComponent(bot.id)}/skills`, { background: true })
      .then((data) => {
        if (cancelled) return;
        const enabledNames = new Set(
          (data.skills ?? []).filter((skill) => skill.enabled && typeof skill.name === "string").map((skill) => skill.name!),
        );
        const match = BOT_TOOL_VIEWS.find((view) => enabledNames.has(view.skillName)) ?? null;
        skillToolCache.set(bot.id, match?.id ?? null);
        bump((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [bot, instant]);

  if (instant) return instant;
  const cachedId = bot ? (skillToolCache.get(bot.id) ?? null) : null;
  if (!cachedId) return null;
  return BOT_TOOL_VIEWS.find((view) => view.id === cachedId) ?? null;
}
