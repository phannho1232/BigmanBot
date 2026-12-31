import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

import type { CdpSession, Params } from "./connection.ts";
import { compactJsonForTool, NetworkJsonCapture, pageJsonExtractorExpression, parseJsonBody } from "./network-json.ts";

function fakeSession(bodies: Record<string, { body: string; base64Encoded?: boolean }>) {
  const listeners = new Map<string, Array<(params: Params) => void>>();
  const session = {
    id: "sess-1",
    detached: false,
    on(event: string, fn: (params: Params) => void) {
      const list = listeners.get(event) ?? [];
      list.push(fn);
      listeners.set(event, list);
      return () => {
        const current = listeners.get(event);
        if (current) listeners.set(event, current.filter((item) => item !== fn));
      };
    },
    async send(method: string, params: Params = {}) {
      if (method === "Network.getResponseBody") {
        const hit = bodies[String(params.requestId ?? "")];
        if (!hit) throw new Error("No body");
        return hit;
      }
      return {};
    },
  } as unknown as CdpSession;
  const emit = (event: string, params: Params) => {
    for (const fn of listeners.get(event) ?? []) fn(params);
  };
  return { session, emit };
}

describe("parseJsonBody", () => {
  it("keeps every row in NDJSON", () => {
    const rows = Array.from({ length: 230 }, (_, id) => ({ id }));
    expect(parseJsonBody(rows.map(row => JSON.stringify(row)).join("\n"))).toEqual(rows);
  });

  it("strips Google and Facebook XSSI prefixes and parses NDJSON responses", () => {
    expect(parseJsonBody(`)]}'\n{"videos":[1,2]}`)).toEqual({ videos: [1, 2] });
    expect(parseJsonBody(`for (;;);{"data":{"edges":[]}}`)).toEqual({ data: { edges: [] } });
    expect(parseJsonBody(`while(1);{"ok":true}`)).toEqual({ ok: true });
    expect(parseJsonBody(`{"a":1}\n{"b":2}\n`)).toEqual([{ a: 1 }, { b: 2 }]);
    expect(parseJsonBody("<html>not json</html>")).toBeNull();
  });
});

describe("compactJsonForTool", () => {
  it("honors array limits even for short responses", () => {
    expect(compactJsonForTool({ items: [1, 2, 3, 4] }, { limit: 2 })).toMatchObject({
      data: { items: [1, 2] }, truncated: true,
    });
  });

  it("resolves dot paths and enforces UTF-8 byte limits on Vietnamese text without throwing", () => {
    const products = Array.from({ length: 120 }, (_, i) => ({
      sku: `SP-${i + 1}`,
      name: `Tinh chất dưỡng sáng phục hồi da chuyên sâu phiên bản đặc biệt số ${i + 1}`,
      price: 299_000 + i * 1_000,
      trackingParams: "should-be-dropped",
    }));
    const full = { code: 0, data: { products } };
    const slice = compactJsonForTool(full, { path: "data.products", maxBytes: 4_000, limit: 50 });
    expect(slice.truncated).toBe(true);
    expect(Buffer.byteLength(JSON.stringify(slice.data), "utf8")).toBeLessThanOrEqual(4_000);
    expect(JSON.stringify(slice.data)).not.toContain("trackingParams");
  });
});

describe("NetworkJsonCapture", () => {
  it("waits for an in-flight body and ignores a response after clear", async () => {
    const { session, emit } = fakeSession({ a: { body: '{"items":[1]}' } });
    const capture = new NetworkJsonCapture();
    capture.watch(session);
    const respond = () => {
      emit("Network.responseReceived", { requestId: "a", response: { url: "https://test.invalid/data", status: 200, mimeType: "application/json" } });
      emit("Network.loadingFinished", { requestId: "a", encodedDataLength: 13 });
    };
    respond();
    expect((await capture.read({ id: "j1" }))?.parsed).toEqual({ items: [1] });
    respond();
    const pending = capture.read({ id: "j2" });
    capture.clear();
    expect(await pending).toBeNull();
    expect(capture.list()).toEqual([]);
  });

  it("captures API JSON responses passively, strips query tokens, skips analytics noise, and reads by id or filter", async () => {
    const productBody = JSON.stringify({
      code: 0,
      data: {
        products: [
          { id: 1, name: "Serum Vitamin C", stock: 42 },
          { id: 2, name: "Kem Chống Nắng", stock: 18 },
        ],
      },
    });
    const { session, emit } = fakeSession({
      r1: { body: productBody },
      r2: { body: JSON.stringify({ ok: true }) },
    });
    const capture = new NetworkJsonCapture();
    capture.watch(session);

    emit("Network.requestWillBeSent", { requestId: "r1", type: "Fetch", request: { url: "https://shop.example/api/v2/products?token=secret123", method: "GET" } });
    emit("Network.responseReceived", { requestId: "r1", type: "Fetch", response: { url: "https://shop.example/api/v2/products?token=secret123", status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } } });
    emit("Network.loadingFinished", { requestId: "r1", encodedDataLength: Buffer.byteLength(productBody) });

    emit("Network.requestWillBeSent", { requestId: "r2", type: "Fetch", request: { url: "https://sentry.example/api/log_event", method: "POST" } });
    emit("Network.responseReceived", { requestId: "r2", type: "Fetch", response: { url: "https://sentry.example/api/log_event", status: 200, headers: { "content-type": "application/json" } } });
    emit("Network.loadingFinished", { requestId: "r2", encodedDataLength: 16 });

    emit("Network.responseReceived", { requestId: "r3", type: "Other", response: { url: "data:application/json;base64,e30=", status: 200, mimeType: "application/json" } });
    emit("Network.loadingFinished", { requestId: "r3", encodedDataLength: 2 });

    await new Promise((resolve) => setTimeout(resolve, 20));

    const listed = capture.list();
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      id: "j1",
      method: "GET",
      status: 200,
      url: "https://shop.example/api/v2/products",
      arrayHint: "data.products[2]",
    });
    expect(listed[0]!.url).not.toContain("secret123");

    const byId = await capture.read({ id: "j1" });
    expect(byId?.parsed).toEqual(JSON.parse(productBody));

    const byFilter = await capture.read({ filter: "products" });
    expect(byFilter?.id).toBe("j1");

    capture.clear();
    expect(capture.list()).toEqual([]);
  });
});

describe("pageJsonExtractorExpression", () => {
  it("saves full nested data and warns when a preview is shortened", () => {
    const data = { rows: Array.from({ length: 60 }, (_, id) => ({ id, text: "abc".repeat(500) })) };
    const context = {
      location: { href: "https://example.invalid" }, document: { title: "Test", querySelectorAll: () => [] },
      window: { __INITIAL_STATE__: data }, TextEncoder,
    };
    const extract = (save: boolean) => runInNewContext(pageJsonExtractorExpression({
      path: "ssr.__INITIAL_STATE__", save, limit: 2,
    }), context);
    expect(extract(false).truncated).toBe(true);
    expect(extract(true)).toMatchObject({ truncated: false, data });
    data.rows[0]!.text = "x".repeat(2_100_000);
    expect(() => extract(true)).toThrow(/2 MiB/);
  });

  it("builds a self-contained expression with bounded limit and safe path", () => {
    const expr = pageJsonExtractorExpression({ path: "youtubeVideos", limit: 25 });
    expect(expr).toContain("const LIMIT = 25;");
    expect(expr).toContain('const DOT_PATH = "youtubeVideos";');
    expect(expr).toContain("ytInitialData");
    expect(expr).toContain("application/ld+json");
  });
});
