// Chạy đoạn mã này qua agent_browser_eval với { world: "page" } để hứng JSON API gốc của sàn & trích xuất bảng không tốn token snapshot.
(() => {
  const NOISE_RE = /(?:sentry|beacon|mon\.tiktok|mcs\.|analytics|log_event|heartbeat|im_ping|stat\.|collect|\.png|\.jpg|\.svg|\.woff)/i;
  const ARRAY_KEYS = [
    "list", "items", "products", "product_list", "model_list", "sku_list",
    "orders", "order_list", "package_list", "return_list",
    "campaigns", "campaign_list", "ads_list", "keywords", "keyword_list", "promotions",
    "conversations", "chats", "messages", "reviews", "comment_list", "ratings",
    "creators", "creator_list", "kocs", "sample_applications", "rows", "records", "results"
  ];

  function compactScalar(v) {
    if (v === null || v === undefined || typeof v === "number" || typeof v === "boolean") return v;
    if (typeof v === "string") return v.length > 180 ? v.slice(0, 177) + "..." : v;
    return undefined;
  }

  function compactObject(obj, depth = 0) {
    if (!obj || typeof obj !== "object") return compactScalar(obj);
    if (Array.isArray(obj)) {
      if (depth >= 2) return `[Array(${obj.length})]`;
      return obj.slice(0, 15).map((x) => compactObject(x, depth + 1));
    }
    const out = {};
    let count = 0;
    for (const [k, v] of Object.entries(obj)) {
      if (count >= 26) break;
      if (/^(?:description|rich_text|html|images|image_list|thumb_list|avatar_larger|video_play_addr|extra_info|log_pb)$/i.test(k)) continue;
      if (v === null || typeof v !== "object") {
        const sv = compactScalar(v);
        if (sv !== undefined && sv !== "") {
          out[k] = sv;
          count++;
        }
      } else if (depth < 2) {
        out[k] = compactObject(v, depth + 1);
        count++;
      }
    }
    return out;
  }

  function extractPayload(json, maxItems = 120) {
    if (!json || typeof json !== "object") return null;
    const roots = [json, json.data, json.result, json.payload, json.data?.data].filter((x) => x && typeof x === "object");
    for (const r of roots) {
      if (Array.isArray(r) && r.length > 0) {
        return { total: r.length, rows: r.slice(0, maxItems).map((x) => compactObject(x, 0)) };
      }
      for (const k of ARRAY_KEYS) {
        if (Array.isArray(r[k]) && r[k].length > 0) {
          return {
            key: k,
            total: r.total ?? r.total_count ?? r.count ?? r[k].length,
            hasMore: Boolean(r.has_more ?? r.next_cursor ?? r.page_info?.has_more),
            nextCursor: r.next_cursor ?? r.cursor ?? null,
            rows: r[k].slice(0, maxItems).map((x) => compactObject(x, 0)),
          };
        }
      }
    }
    return { summary: compactObject(json.data || json, 0) };
  }

  function trimToMaxBytes(payload, maxChars = 54000) {
    let str = JSON.stringify(payload);
    if (str.length <= maxChars) return payload;
    if (Array.isArray(payload.captures)) {
      for (const cap of payload.captures) {
        if (Array.isArray(cap.extracted?.rows) && cap.extracted.rows.length > 30) {
          cap.extracted.rows = cap.extracted.rows.slice(0, 30);
          cap.extracted.truncated = true;
        }
      }
      str = JSON.stringify(payload);
      if (str.length <= maxChars) return payload;
    }
    return { truncatedRaw: str.slice(0, maxChars - 100) + "..." };
  }

  if (!window.__BMB_TAP__) {
    const tap = { entries: [], installedAt: Date.now() };
    const record = (url, data) => {
      try {
        const u = String(url || "");
        if (!u || NOISE_RE.test(u)) return;
        const extracted = extractPayload(data, 150);
        if (!extracted) return;
        tap.entries.unshift({ url: u.slice(0, 320), ts: Date.now(), extracted });
        if (tap.entries.length > 40) tap.entries.length = 40;
      } catch {}
    };

    const origFetch = window.fetch;
    if (typeof origFetch === "function") {
      window.fetch = async function (...fArgs) {
        const res = await origFetch.apply(this, fArgs);
        try {
          const ct = res.headers?.get?.("content-type") || "";
          const reqUrl = typeof fArgs[0] === "string" ? fArgs[0] : fArgs[0]?.url || res.url;
          if (ct.includes("json") || /\/api\/|graphql|search_items/i.test(reqUrl)) {
            res.clone().json().then((d) => record(reqUrl, d)).catch(() => {});
          }
        } catch {}
        return res;
      };
    }

    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      this.__bmbUrl = url;
      return origOpen.call(this, method, url, ...rest);
    };
    XMLHttpRequest.prototype.send = function (...sArgs) {
      this.addEventListener("load", function () {
        try {
          const u = String(this.__bmbUrl || this.responseURL || "");
          if (!u || NOISE_RE.test(u)) return;
          const ct = this.getResponseHeader?.("content-type") || "";
          if (ct.includes("json") || (typeof this.responseText === "string" && this.responseText.trim().startsWith("{"))) {
            record(u, JSON.parse(this.responseText));
          }
        } catch {}
      });
      return origSend.apply(this, sArgs);
    };

    window.__BMB_TAP__ = tap;
  }

  window.__BMB_DRAIN__ = (keyword = "", clearAfter = false) => {
    const kw = String(keyword || "").toLowerCase();
    const matched = window.__BMB_TAP__.entries.filter((e) =>
      !kw || e.url.toLowerCase().includes(kw) || JSON.stringify(e.extracted?.key || "").toLowerCase().includes(kw)
    );
    if (clearAfter) window.__BMB_TAP__.entries = [];
    return trimToMaxBytes({
      ok: true,
      capturedCount: matched.length,
      totalBuffered: window.__BMB_TAP__.entries.length,
      captures: matched.slice(0, 10),
    });
  };

  window.__BMB_FETCH_JSON__ = async (url, options = {}) => {
    const res = await fetch(url, { credentials: "include", ...options });
    const json = await res.json();
    return trimToMaxBytes({ ok: res.ok, status: res.status, url, extracted: extractPayload(json, 200) });
  };

  window.__BMB_DOM_JSON__ = (maxRows = 120) => {
    const ssrKeys = ["__INITIAL_STATE__", "__NEXT_DATA__", "__MODERN_SSR_DATA__", "__PRELOADED_STATE__"];
    const ssrFound = {};
    for (const k of ssrKeys) {
      if (window[k] && typeof window[k] === "object") {
        ssrFound[k] = extractPayload(window[k], maxRows);
      }
    }
    const tables = [];
    for (const tbl of Array.from(document.querySelectorAll("table")).slice(0, 5)) {
      const headers = Array.from(tbl.querySelectorAll("thead th, thead td")).map((el) => el.innerText.trim().replace(/\s+/g, " "));
      const rows = Array.from(tbl.querySelectorAll("tbody tr")).slice(0, maxRows).map((tr) =>
        Array.from(tr.querySelectorAll("td, th")).map((td) => td.innerText.trim().replace(/\s+/g, " ").slice(0, 160))
      ).filter((r) => r.some(Boolean));
      if (rows.length > 0) tables.push({ headers, rows });
    }
    const cardSelectors = '[data-sqe="item"], [data-e2e*="search-card"], [class*="product-card"], [role="row"]';
    const cards = Array.from(document.querySelectorAll(cardSelectors)).slice(0, maxRows).map((el) => {
      const a = el.querySelector("a[href]");
      return {
        text: (el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 240),
        href: a ? a.href : undefined,
      };
    }).filter((c) => c.text.length > 3);

    return trimToMaxBytes({
      url: location.href,
      title: document.title,
      ssr: Object.keys(ssrFound).length > 0 ? ssrFound : undefined,
      tables,
      cards: tables.length === 0 ? cards : cards.slice(0, 30),
    });
  };

  return {
    hookInstalled: true,
    bufferedEntries: window.__BMB_TAP__.entries.length,
    helpers: ["window.__BMB_DRAIN__(keyword)", "window.__BMB_DOM_JSON__(maxRows)", "window.__BMB_FETCH_JSON__(url)"],
  };
})();
