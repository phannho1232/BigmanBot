import { describe, expect, it } from "vitest";
import {
  computeReportFinancialSummary,
  createDefaultReportStudioState,
  createEmptyNoDataReportState,
  detectReportBotContext,
  evaluateReportAnomalies,
  formatZalo60sReport,
  mentionForDept,
  parseReportMemoryDoc,
  serializeReportMemoryDoc,
} from "./report-engine";

describe("report-engine", () => {
  it("resolves exact sibling bot mentions and platform rules for all 4 shops", () => {
    const kn = detectReportBotContext({ name: "Báo Cáo · TikTok Kangnam" });
    expect(kn.platform).toBe("tiktok");
    expect(mentionForDept(kn, "ads")).toBe("@Quản Lý Quảng Cáo · TikTok Kangnam");
    expect(mentionForDept(kn, "koc")).toBe("@Book KOC · TikTok Kangnam");
    expect(mentionForDept(kn, "warehouse")).toBe("@Kho Vận · TikTok Kangnam");
    expect(mentionForDept(kn, "cskh")).toBe("@CSKH · TikTok Kangnam");

    const sp = detectReportBotContext({ name: "Báo Cáo · Shopee Eundan" });
    expect(sp.platform).toBe("shopee");
    expect(mentionForDept(sp, "ads")).toBe("@Quản Lý Quảng Cáo · Shopee Eundan");
    expect(mentionForDept(sp, "warehouse")).toBe("@Kho Vận · Shopee Eundan");
  });

  it("handles CHƯA CÓ DỮ LIỆU cleanly without faking 0 revenue and detects red anomalies accurately", () => {
    const meta = { name: "Báo Cáo · Shopee Eundan" };
    const ctx = detectReportBotContext(meta);
    const empty = createEmptyNoDataReportState(meta);
    const emptyFin = computeReportFinancialSummary(empty.metrics);
    expect(emptyFin.hasFinancialData).toBe(false);
    expect(emptyFin.netGmv).toBeNull();
    expect(evaluateReportAnomalies(empty, ctx).overallTone).toBe("no_data");
    expect(formatZalo60sReport(empty, ctx)).toContain("CHƯA CÓ DỮ LIỆU");

    const state = createDefaultReportStudioState(meta);
    state.metrics.demo = undefined;
    state.metrics.grossGmv = 10_000_000;
    state.metrics.cancelReturnGmv = 1_000_000;
    state.metrics.avg7dNetGmv = 12_000_000;
    state.metrics.adsSpend = 2_000_000;
    state.health.penaltyPoints = 1;

    const fin = computeReportFinancialSummary(state.metrics);
    expect(fin.netGmv).toBe(9_000_000);
    expect(fin.vs7dPct).toBe(-25);
    expect(fin.tacosPct).toBe(20);

    const anom = evaluateReportAnomalies(state, ctx);
    expect(anom.overallTone).toBe("alert");
    expect(anom.flags.some((f) => f.message.includes("Sao Quả Tạ"))).toBe(true);
    expect(anom.flags.some((f) => f.message.includes("TACOS"))).toBe(true);

    const md = serializeReportMemoryDoc(meta.name, state, meta);
    const roundTrip = parseReportMemoryDoc(md, meta);
    expect(roundTrip?.metrics.grossGmv).toBe(10_000_000);
  });
});
