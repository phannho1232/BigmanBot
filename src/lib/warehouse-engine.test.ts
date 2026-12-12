import { describe, expect, it } from "vitest";
import {
  computeLotInventoryMetrics,
  createDefaultWarehouseStudioState,
  detectWarehouseBotContext,
  enforceReturnQuarantine,
  evaluateFefoLot,
  parseWarehouseMemoryDoc,
  serializeWarehouseMemoryDoc,
  suggestFefoBatchForLots,
} from "./warehouse-engine";

describe("warehouse-engine", () => {
  it("applies distinct FEFO red-stop thresholds (< 3m Cosmetics vs < 4m TPBVSK) and peer warehouse wiring", () => {
    const kn = detectWarehouseBotContext({ name: "Kho Vận · TikTok Kangnam" });
    expect(kn.platform).toBe("tiktok");
    expect(kn.industry).toBe("cosmetics");
    expect(kn.redStopMonths).toBe(3);
    expect(kn.cskhBotMention).toBe("@CSKH · TikTok Kangnam");
    expect(kn.peerWarehouseBotMention).toBeNull();

    const ttEd = detectWarehouseBotContext({ name: "Kho Vận · TikTok Eundan" });
    expect(ttEd.industry).toBe("tpbvsk");
    expect(ttEd.redStopMonths).toBe(4);
    expect(ttEd.peerWarehouseBotMention).toBe("@Kho Vận · Shopee Eundan");

    const spEd = detectWarehouseBotContext({ name: "Kho Vận · Shopee Eundan" });
    expect(spEd.platform).toBe("shopee");
    expect(spEd.industry).toBe("tpbvsk");
    expect(spEd.redStopMonths).toBe(4);
    expect(spEd.peerWarehouseBotMention).toBe("@Kho Vận · TikTok Eundan");

    const baseNow = Date.UTC(2026, 11, 12);
    const expIn3HalfMonths = "2027-03-28";
    expect(evaluateFefoLot(expIn3HalfMonths, kn, baseNow).tier).toBe("orange");
    expect(evaluateFefoLot(expIn3HalfMonths, ttEd, baseNow).tier).toBe("red");
    expect(evaluateFefoLot(expIn3HalfMonths, ttEd, baseNow).canSell).toBe(false);
  });

  it("picks earliest valid FEFO batch, computes DOI/ROP, and hard-locks unsafe returns to quarantine", () => {
    const meta = { name: "Kho Vận · Shopee Eundan" };
    const ctx = detectWarehouseBotContext(meta);
    const baseNow = Date.UTC(2026, 11, 12);
    const state = createDefaultWarehouseStudioState(meta, baseNow);

    state.lots = [
      {
        id: "l-expired",
        skuCode: "ED-01",
        skuName: "Vitamin C Eundan",
        spec: "Hộp 120v",
        batchNo: "LOT-RED",
        expiryDate: "2027-02-01",
        posStock: 20,
        channelStock: 10,
        reservedOrders: 0,
        dailySalesAvg: 2,
        leadTimeDays: 4,
        note: "",
      },
      {
        id: "l-later",
        skuCode: "ED-01",
        skuName: "Vitamin C Eundan",
        spec: "Hộp 120v",
        batchNo: "LOT-2028",
        expiryDate: "2028-06-01",
        posStock: 40,
        channelStock: 20,
        reservedOrders: 2,
        dailySalesAvg: 3,
        leadTimeDays: 4,
        note: "",
      },
      {
        id: "l-first-valid",
        skuCode: "ED-01",
        skuName: "Vitamin C Eundan",
        spec: "Hộp 120v",
        batchNo: "LOT-2027-OK",
        expiryDate: "2027-08-01",
        posStock: 30,
        channelStock: 15,
        reservedOrders: 3,
        dailySalesAvg: 3,
        leadTimeDays: 4,
        note: "",
      },
    ];

    expect(suggestFefoBatchForLots(state.lots, ctx, "Vitamin C", baseNow)).toBe("LOT-2027-OK");

    const redFefo = evaluateFefoLot(state.lots[0].expiryDate, ctx, baseNow);
    expect(computeLotInventoryMetrics(state.lots[0], redFefo).sellableStock).toBe(0);

    const unsafeReturn = enforceReturnQuarantine({
      id: "r1",
      orderCode: "SP123",
      returnTracking: "SPX123",
      skuAndBatch: "Vitamin C · LOT-2027-OK",
      reason: "allergy_p0",
      sealIntact: true,
      decision: "restock_pending_qc",
      unboxVideoRef: "VID1",
      claimDeadlineNote: "24h",
    });
    expect(unsafeReturn.decision).toBe("quarantine_locked");

    state.returns = [{ ...unsafeReturn, decision: "restock_pending_qc" }];
    state.rules.customWarehouseNote = "Ưu tiên quay rõ mã lô đáy hộp.";
    const md = serializeWarehouseMemoryDoc(meta.name, state, meta, baseNow);
    const parsed = parseWarehouseMemoryDoc(md, meta);
    expect(parsed?.returns[0]?.decision).toBe("quarantine_locked");
    expect(parsed?.rules.packingSopLocked).toContain("QUY CHUẨN ĐÓNG GÓI & BẢO QUẢN TPBVSK");
    expect(parsed?.rules.packingSopLocked).toContain("Ưu tiên quay rõ mã lô đáy hộp.");
  });
});
