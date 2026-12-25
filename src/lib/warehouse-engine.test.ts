import { describe, expect, it } from "vitest";
import {
  computeLotInventoryMetrics,
  createDefaultWarehouseStudioState,
  detectWarehouseBotContext,
  enforceReturnQuarantine,
  evaluateFefoLot,
  lotEffectiveStock,
  parseWarehouseMemoryDoc,
  serializeWarehouseMemoryDoc,
  suggestFefoBatchForLots,
} from "./warehouse-engine";

describe("warehouse-engine", () => {
  it("defaults to general multi-industry mode so undated SKUs stay sellable, while preserving cosmetics/TPBVSK FEFO rules", () => {
    const generalShopee = detectWarehouseBotContext({
      name: "Bộ Phận Kho Vận Shopee",
      title: "Quản Lý Tồn Kho Thời Trang & Đơn Hàng Shopee",
    });
    expect(generalShopee.platform).toBe("shopee");
    expect(generalShopee.industry).toBe("general");
    expect(generalShopee.cskhBotMention).toBe("Bộ phận CSKH Shopee");

    const undatedLot = {
      id: "garment-1",
      skuCode: "VAY-A35-L",
      skuName: "Đầm hai dây phối ren Size L",
      spec: "Hồng Pastel · Size L",
      batchNo: "TTS-SYNC",
      expiryDate: "",
      posStock: 25,
      channelStock: 25,
      reservedOrders: 2,
      dailySalesAvg: 3,
      leadTimeDays: 5,
      note: "",
    };
    const generalEval = evaluateFefoLot(undatedLot.expiryDate, generalShopee);
    expect(generalEval.tier).toBe("green");
    expect(generalEval.canSell).toBe(true);
    expect(computeLotInventoryMetrics(undatedLot, generalEval).sellableStock).toBe(23);
    expect(lotEffectiveStock({ posStock: 0, channelStock: 48 })).toBe(48);
    expect(lotEffectiveStock({ posStock: 12, channelStock: 48 })).toBe(12);

    const fashionReturn = enforceReturnQuarantine(
      {
        id: "ret-1",
        orderCode: "SP991",
        returnTracking: "SPX991",
        skuAndBatch: "Đầm hai dây Size L",
        reason: "broken_seal",
        sealIntact: false,
        decision: "restock_pending_qc",
        unboxVideoRef: "VID-01",
        claimDeadlineNote: "24h",
      },
      "general",
    );
    expect(fashionReturn.decision).toBe("restock_pending_qc");

    const cosmeticsCtx = detectWarehouseBotContext({
      name: "Kho Vận · TikTok Mỹ Phẩm",
      soul: "Kiểm soát lô mỹ phẩm skincare",
    });
    expect(cosmeticsCtx.platform).toBe("tiktok");
    expect(cosmeticsCtx.industry).toBe("cosmetics");
    expect(cosmeticsCtx.redStopMonths).toBe(3);
    expect(evaluateFefoLot("", cosmeticsCtx).canSell).toBe(false);

    const tpbvskCtx = detectWarehouseBotContext({
      name: "Kho Vận · Shopee TPBVSK",
      soul: "Quản lý kho TPBVSK đồng bộ POS chung 2 sàn",
    });
    expect(tpbvskCtx.platform).toBe("shopee");
    expect(tpbvskCtx.industry).toBe("tpbvsk");
    expect(tpbvskCtx.redStopMonths).toBe(4);
    expect(tpbvskCtx.peerWarehouseBotMention).toBe("Bộ phận Kho Vận TikTok");

    const baseNow = Date.UTC(2026, 11, 12);
    const expIn3HalfMonths = "2027-03-28";
    expect(evaluateFefoLot(expIn3HalfMonths, cosmeticsCtx, baseNow).tier).toBe("orange");
    expect(evaluateFefoLot(expIn3HalfMonths, tpbvskCtx, baseNow).tier).toBe("red");
    expect(evaluateFefoLot(expIn3HalfMonths, tpbvskCtx, baseNow).canSell).toBe(false);
  });

  it("starts with empty clean state, picks earliest valid FEFO batch, and hard-locks unsafe health returns to quarantine", () => {
    const meta = { name: "Kho Vận · Shopee TPBVSK", soul: "Kho vận TPBVSK" };
    const ctx = detectWarehouseBotContext(meta);
    const baseNow = Date.UTC(2026, 11, 12);
    const state = createDefaultWarehouseStudioState(meta);
    expect(state.lots).toEqual([]);
    expect(state.orders).toEqual([]);
    expect(state.returns).toEqual([]);

    state.lots = [
      {
        id: "l-expired",
        skuCode: "VIT-01",
        skuName: "Viên uống Vitamin C 1000mg",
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
        skuCode: "VIT-01",
        skuName: "Viên uống Vitamin C 1000mg",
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
        skuCode: "VIT-01",
        skuName: "Viên uống Vitamin C 1000mg",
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

    const unsafeReturn = enforceReturnQuarantine(
      {
        id: "r1",
        orderCode: "SP123",
        returnTracking: "SPX123",
        skuAndBatch: "Vitamin C · LOT-2027-OK",
        reason: "allergy_p0",
        sealIntact: true,
        decision: "restock_pending_qc",
        unboxVideoRef: "VID1",
        claimDeadlineNote: "24h",
      },
      ctx.industry,
    );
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
