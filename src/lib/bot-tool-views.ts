import { useEffect, useState } from "react";
import { api, type Bot } from "@/state/store";

export type BotToolViewId = "ecommerce-pricing";

export interface BotToolViewDefinition {
  id: BotToolViewId;
  skillName: string;
  defaultToTool: boolean;
  matchesBot(bot: Pick<Bot, "soul" | "title">): boolean;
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
];

export function instantBotToolView(bot: Pick<Bot, "soul" | "title"> | null | undefined): BotToolViewDefinition | null {
  if (!bot) return null;
  return BOT_TOOL_VIEWS.find((view) => view.matchesBot(bot)) ?? null;
}

const skillToolCache = new Map<string, BotToolViewId | null>();

export function clearBotToolViewCache(): void {
  skillToolCache.clear();
}

export function useBotToolView(bot: Pick<Bot, "id" | "soul" | "title"> | null | undefined): BotToolViewDefinition | null {
  const instant = instantBotToolView(bot);
  const [resolvedId, setResolvedId] = useState<BotToolViewId | null>(() => {
    if (instant) return instant.id;
    if (bot && skillToolCache.has(bot.id)) return skillToolCache.get(bot.id) ?? null;
    return null;
  });

  useEffect(() => {
    if (!bot) {
      setResolvedId(null);
      return;
    }
    if (instant) {
      setResolvedId(instant.id);
      return;
    }
    if (skillToolCache.has(bot.id)) {
      setResolvedId(skillToolCache.get(bot.id) ?? null);
      return;
    }
    let cancelled = false;
    void api<{ skills?: Array<{ name?: string; enabled?: boolean }> }>(`/api/bots/${encodeURIComponent(bot.id)}/skills`, { background: true })
      .then((data) => {
        if (cancelled) return;
        const enabledNames = new Set(
          (data.skills ?? []).filter((skill) => skill.enabled && typeof skill.name === "string").map((skill) => skill.name!),
        );
        const match = BOT_TOOL_VIEWS.find((view) => enabledNames.has(view.skillName)) ?? null;
        skillToolCache.set(bot.id, match?.id ?? null);
        setResolvedId(match?.id ?? null);
      })
      .catch(() => {
        if (!cancelled) setResolvedId(null);
      });
    return () => {
      cancelled = true;
    };
  }, [bot?.id, instant]);

  if (instant) return instant;
  if (!resolvedId) return null;
  return BOT_TOOL_VIEWS.find((view) => view.id === resolvedId) ?? null;
}
