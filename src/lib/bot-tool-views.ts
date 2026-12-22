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

const KOC_BOT_NAME_RE = /(?:^|[\s·—–\-_/([|])(book\s*koc|booking\s*koc|tìm\s*koc|mời\s*koc|quản\s*trị\s*koc|koc\s*pro|koc\s*studio)(?:$|[\s·—–\-_/)\]|,:])/i;
const WAREHOUSE_BOT_NAME_RE = /(?:^|[\s·—–\-_/([|])(kho\s*vận|quản\s*trị\s*kho|tồn\s*kho\s*fefo|warehouse\s*pro|warehouse\s*studio)(?:$|[\s·—–\-_/)\]|,:])/i;
const REPORT_BOT_NAME_RE = /(?:^|[\s·—–\-_/([|])(báo\s*cáo(?:\s*chỉ\s*số(?:\s*hàng\s*ngày)?)?|report\s*pro|report\s*studio)(?:$|[\s·—–\-_/)\]|,:])/i;
const REPORT_BOT_EXCLUDE_RE = /(zalo|trợ\s*lý\s*báo\s*cáo|cảnh\s*báo\s*khẩn|tổng\s*vận\s*hành)/i;
const CSKH_BOT_NAME_RE = /(?:^|[\s·—–\-_/([|])(cskh|chăm\s*sóc\s*khách\s*hàng|cskh\s*pro|cskh\s*studio)(?:$|[\s·—–\-_/)\]|,:])/i;
const CSKH_BOT_EXCLUDE_RE = /(zalo|tổng\s*vận\s*hành|fanpage|báo\s*cáo)/i;
const ADS_BOT_NAME_RE = /(?:^|[\s·—–\-_/([|])(quản\s*lý\s*quảng\s*cáo|bộ\s*phận\s*quảng\s*cáo|quảng\s*cáo\s*&\s*đăng\s*kênh|ads\s*pro|ads\s*studio)(?:$|[\s·—–\-_/)\]|,:])/i;
const ADS_BOT_EXCLUDE_RE = /(zalo|trợ\s*lý\s*báo\s*cáo|tổng\s*vận\s*hành|fanpage|đăng\s*bài|khuyến\s*mãi|sản\s*xuất\s*video|xào\s*video|book\s*koc|kho\s*vận|cskh)/i;
const PRICE_MONITOR_BOT_NAME_RE = /(?:^|[\s·—–\-_/([|])(giám\s*sát\s*phá\s*giá|check\s*phá\s*giá|chống\s*phá\s*giá|phá\s*giá\s*sàn|price\s*monitor|map\s*monitor)(?:$|[\s·—–\-_/)\]|,:])/i;
const PRICE_MONITOR_BOT_EXCLUDE_RE = /(zalo|trợ\s*lý\s*báo\s*cáo|tổng\s*vận\s*hành|định\s*giá)/i;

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
    defaultToTool: true,
    matchesBot(bot) {
      const heading = `${bot.name ?? ""} ${bot.title ?? ""}`;
      return KOC_BOT_NAME_RE.test(heading);
    },
  },
  {
    id: "warehouse-management",
    skillName: "warehouse-studio-sync",
    defaultToTool: true,
    matchesBot(bot) {
      const heading = `${bot.name ?? ""} ${bot.title ?? ""}`;
      return WAREHOUSE_BOT_NAME_RE.test(heading);
    },
  },
  {
    id: "daily-report",
    skillName: "report-studio-sync",
    defaultToTool: true,
    matchesBot(bot) {
      const heading = `${bot.name ?? ""} ${bot.title ?? ""}`;
      return !REPORT_BOT_EXCLUDE_RE.test(heading) && REPORT_BOT_NAME_RE.test(heading);
    },
  },
  {
    id: "customer-care",
    skillName: "cskh-studio-sync",
    defaultToTool: true,
    matchesBot(bot) {
      const heading = `${bot.name ?? ""} ${bot.title ?? ""}`;
      return !CSKH_BOT_EXCLUDE_RE.test(heading) && CSKH_BOT_NAME_RE.test(heading);
    },
  },
  {
    id: "ads-management",
    skillName: "ads-studio-sync",
    defaultToTool: true,
    matchesBot(bot) {
      const heading = `${bot.name ?? ""} ${bot.title ?? ""}`;
      return !ADS_BOT_EXCLUDE_RE.test(heading) && ADS_BOT_NAME_RE.test(heading);
    },
  },
  {
    id: "price-monitoring",
    skillName: "price-monitor-studio-sync",
    defaultToTool: true,
    matchesBot(bot) {
      const heading = `${bot.name ?? ""} ${bot.title ?? ""}`;
      return !PRICE_MONITOR_BOT_EXCLUDE_RE.test(heading) && PRICE_MONITOR_BOT_NAME_RE.test(heading);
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
