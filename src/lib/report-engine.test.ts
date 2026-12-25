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
  it("resolves neutral department mentions and platform rules for TikTok Shop and Shopee", () => {
    const tt = detectReportBotContext({ name: "Báo Cáo · TikTok Shop" });
    expect(tt.platform).toBe("tiktok");
    expect(mentionForDept(tt, "ads")).toBe("Bộ phận Quảng Cáo TikTok");
    expect(mentionForDept(tt, "koc")).toBe("Bộ phận Book KOC TikTok");
    expect(mentionForDept(tt, "warehouse")).toBe("Bộ phận Kho Vận TikTok");
    expect(mentionForDept(tt, "cskh")).toBe("Bộ phận CSKH TikTok");

    const sp = detectReportBotContext({ name: "Báo Cáo · Shopee" });
    expect(sp.platform).toBe("shopee");
    expect(mentionForDept(sp, "ads")).toBe("Bộ phận Quảng Cáo Shopee");
    expect(mentionForDept(sp, "warehouse")).toBe("Bộ phận Kho Vận Shopee");
  });

  it("defaults to clean CHƯA CÓ DỮ LIỆU state without fake demo revenue and detects red anomalies accurately", () => {
    const meta = { name: "Báo Cáo · Shopee" };
    const ctx = detectReportBotContext(meta);
    const defaultState = createDefaultReportStudioState(meta);
    expect(computeReportFinancialSummary(defaultState.metrics).hasFinancialData).toBe(false);
    expect(defaultState.skuMovers).toEqual([]);
    expect(defaultState.actions).toEqual([]);

    const empty = createEmptyNoDataReportState(meta);
    const emptyFin = computeReportFinancialSummary(empty.metrics);
    expect(emptyFin.hasFinancialData).toBe(false);
    expect(emptyFin.netGmv).toBeNull();
    expect(evaluateReportAnomalies(empty, ctx).overallTone).toBe("no_data");
    expect(formatZalo60sReport(empty, ctx)).toContain("CHƯA CÓ DỮ LIỆU");

    const state = createDefaultReportStudioState(meta);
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
