import * as THREE from "three";

import { t } from "@/lib/i18n";
import type { OfficeDesk, OfficeWorkAction } from "@/lib/virtual-office";
import {
  formatCompactNumber,
  formatUsdAmount,
  type OfficeKpiSummary,
} from "@/lib/virtual-office-kpi";
import { getOfficePalette } from "@/lib/virtual-office-theme";

export interface KpiWallRig {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  beaconMat: THREE.MeshBasicMaterial;
}

export function drawProceduralMonitorScreen(
  canvas: HTMLCanvasElement,
  accentHex: string,
  screenState: OfficeDesk["screenState"],
  workAction: OfficeWorkAction,
  tick: number,
  isNight = false,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  if (screenState === "off") {
    ctx.fillStyle = isNight ? "#0f172a" : "#334155";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(226, 232, 240, 0.25)";
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 13, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.fillStyle = isNight ? "#16243d" : "#f8fafc";
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = isNight ? "#243554" : "#e2e8f0";
  ctx.fillRect(0, 0, w, 22);
  const dots = ["#ef4444", "#f59e0b", "#10b981"];
  dots.forEach((color, idx) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(14 + idx * 12, 11, 3.6, 0, Math.PI * 2);
    ctx.fill();
  });

  if (workAction === "waiting") {
    ctx.fillStyle = "#fffbeb";
    ctx.fillRect(0, 22, w, h - 22);
    ctx.fillStyle = "#fef3c7";
    ctx.fillRect(16, 32, w - 32, h - 46);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 3.5;
    ctx.strokeRect(16, 32, w - 32, h - 46);

    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(42, 60, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(40, 52, 4, 9);
    ctx.fillRect(40, 64, 4, 4);

    ctx.fillStyle = "#92400e";
    ctx.fillRect(64, 50, w * 0.44, 10);
    ctx.fillStyle = "#d97706";
    ctx.fillRect(64, 68, w * 0.34, 7);

    ctx.fillStyle = "#10b981";
    ctx.fillRect(30, h - 40, w * 0.36, 16);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(30 + w * 0.42, h - 40, w * 0.24, 16);
    return;
  }

  if (screenState === "starting") {
    const barW = w * 0.6;
    const x0 = (w - barW) / 2;
    const progress = (tick * 0.45) % 1;
    ctx.fillStyle = isNight ? "rgba(148, 163, 184, 0.24)" : "#cbd5e1";
    ctx.fillRect(x0, h / 2 - 5, barW, 11);
    ctx.fillStyle = accentHex;
    ctx.fillRect(x0, h / 2 - 5, barW * (0.25 + 0.75 * progress), 11);
    return;
  }

  if (workAction === "terminal") {
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(8, 28, w - 16, h - 36);
    const scroll = Math.floor(tick * 4);
    for (let row = 0; row < 7; row++) {
      const y = 36 + row * 16;
      ctx.fillStyle = row % 3 === 0 ? "#4ade80" : "#38bdf8";
      ctx.fillRect(18, y, 14, 7);
      const ratio = 0.3 + (((row * 7 + scroll) % 9) * 0.06);
      ctx.fillStyle = row === 6 ? "#fde047" : "#86efac";
      ctx.fillRect(40, y, (w - 62) * ratio, 7);
    }
    return;
  }

  if (workAction === "researching") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(10, 28, w - 20, h - 36);
    ctx.fillStyle = accentHex;
    ctx.fillRect(22, 38, w * 0.48, 12);
    ctx.fillStyle = "#94a3b8";
    for (let row = 0; row < 4; row++) {
      ctx.fillRect(22, 60 + row * 15, w * (row % 2 === 0 ? 0.5 : 0.38), 7);
    }
    ctx.fillStyle = "#bae6fd";
    ctx.fillRect(w - 92, 58, 66, 66);
    ctx.fillStyle = "#0284c7";
    ctx.fillRect(w - 82, 70, 46, 10);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(w - 82, 88, 36, 26);
    return;
  }

  if (workAction === "thinking") {
    ctx.fillStyle = isNight ? "#172540" : "#f5f3ff";
    ctx.fillRect(8, 26, w - 16, h - 34);
    const nodes: Array<[number, number]> = [
      [w * 0.26, h * 0.5],
      [w * 0.54, h * 0.38],
      [w * 0.54, h * 0.72],
      [w * 0.78, h * 0.54],
    ];
    ctx.strokeStyle = isNight ? "rgba(196, 181, 253, 0.65)" : "#a78bfa";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(nodes[0]![0], nodes[0]![1]);
    ctx.lineTo(nodes[1]![0], nodes[1]![1]);
    ctx.lineTo(nodes[3]![0], nodes[3]![1]);
    ctx.moveTo(nodes[0]![0], nodes[0]![1]);
    ctx.lineTo(nodes[2]![0], nodes[2]![1]);
    ctx.lineTo(nodes[3]![0], nodes[3]![1]);
    ctx.stroke();
    nodes.forEach(([nx, ny], idx) => {
      const pulse = 11 + Math.sin(tick * 3.2 + idx) * 2.5;
      ctx.fillStyle = idx === Math.floor(tick * 1.5) % nodes.length ? "#f59e0b" : accentHex;
      ctx.beginPath();
      ctx.arc(nx, ny, pulse, 0, Math.PI * 2);
      ctx.fill();
    });
    return;
  }

  if (workAction === "coding" || workAction === "replying" || workAction === "screen" || screenState === "working") {
    ctx.fillStyle = isNight ? "#12213d" : "#ffffff";
    ctx.fillRect(8, 26, w - 16, h - 34);
    ctx.fillStyle = isNight ? "#1e3357" : "#eef6ff";
    ctx.fillRect(12, 30, 50, h - 42);
    ctx.fillStyle = "#10b981";
    ctx.fillRect(w - 54, 7, 38, 8);

    const widths = [0.62, 0.46, 0.72, 0.4, 0.56, 0.66, 0.5];
    const scroll = Math.floor(tick * 2.8);
    for (let row = 0; row < 6; row++) {
      const y = 38 + row * 17;
      const lineRatio = widths[(row + scroll) % widths.length]!;
      ctx.fillStyle = row % 3 === 0
        ? accentHex
        : row % 2 === 0
          ? "#0ea5e9"
          : (isNight ? "#e2e8f0" : "#64748b");
      ctx.fillRect(70, y, (w - 90) * lineRatio, 8);
    }
    if (Math.floor(tick * 3.8) % 2 === 0) {
      ctx.fillStyle = "#10b981";
      ctx.fillRect(70, 38 + 5 * 17, 11, 9);
    }
    return;
  }

  const gradient = ctx.createLinearGradient(0, 22, w, h);
  if (isNight) {
    gradient.addColorStop(0, "#1d3559");
    gradient.addColorStop(1, "#2c4c7c");
  } else {
    gradient.addColorStop(0, "#e0f2fe");
    gradient.addColorStop(0.55, "#f0f9ff");
    gradient.addColorStop(1, "#fef9c3");
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 22, w, h - 22);

  ctx.fillStyle = accentHex;
  ctx.globalAlpha = isNight ? 0.48 : 0.32;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2 + 4, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2 + 4, 13, 0, Math.PI * 2);
  ctx.fill();

  const dockW = w * 0.48;
  const dockX = (w - dockW) / 2;
  ctx.fillStyle = isNight ? "rgba(255, 255, 255, 0.16)" : "rgba(255, 255, 255, 0.85)";
  ctx.fillRect(dockX, h - 22, dockW, 12);
}

export function drawImageCover(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.fillStyle = "#0b0f17";
  ctx.fillRect(0, 0, cw, ch);
  const iw = image.naturalWidth || image.width;
  const ih = image.naturalHeight || image.height;
  if (!iw || !ih) return;
  const scale = Math.min(cw / iw, ch / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(image, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function drawKpiWallBoard(
  canvas: HTMLCanvasElement,
  kpi: OfficeKpiSummary,
  isNight = false,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  if (isNight) {
    bg.addColorStop(0, "#112240");
    bg.addColorStop(0.55, "#193058");
    bg.addColorStop(1, "#142747");
  } else {
    bg.addColorStop(0, "#ffffff");
    bg.addColorStop(0.55, "#f0f9ff");
    bg.addColorStop(1, "#fefce8");
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = isNight ? "rgba(56, 189, 248, 0.34)" : "#93c5fd";
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  const statusHex = kpi.health === "critical" ? "#ef4444" : kpi.health === "attention" ? "#f59e0b" : "#10b981";
  const statusText = kpi.health === "critical"
    ? t("office3d.kpi.status.critical", { count: kpi.alertCount })
    : kpi.health === "attention"
      ? t("office3d.kpi.status.attention", { count: kpi.alertCount })
      : t("office3d.kpi.status.healthy");

  ctx.fillStyle = statusHex;
  ctx.beginPath();
  ctx.arc(40, 44, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = "700 28px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = isNight ? "#f8fafc" : "#0f172a";
  ctx.textBaseline = "middle";
  ctx.fillText(t("office3d.kpi.wallTitle"), 64, 44);

  ctx.font = "700 18px system-ui, -apple-system, sans-serif";
  const badgeW = Math.min(340, ctx.measureText(statusText).width + 40);
  drawRoundedRect(ctx, w - badgeW - 28, 24, badgeW, 40, 20);
  ctx.fillStyle = kpi.health === "critical"
    ? (isNight ? "rgba(239, 68, 68, 0.25)" : "#fee2e2")
    : kpi.health === "attention"
      ? (isNight ? "rgba(245, 158, 11, 0.25)" : "#fef3c7")
      : (isNight ? "rgba(16, 185, 129, 0.24)" : "#d1fae5");
  ctx.fill();
  ctx.strokeStyle = statusHex;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = isNight
    ? statusHex
    : kpi.health === "critical"
      ? "#b91c1c"
      : kpi.health === "attention"
        ? "#b45309"
        : "#047857";
  ctx.fillText(statusText, w - badgeW - 10, 44);

  const cards = [
    {
      label: t("office3d.kpi.workforce"),
      value: `${kpi.utilizationPct}%`,
      sub: t("office3d.kpi.workforceSub", { active: kpi.activeBots, total: kpi.totalBots, ready: kpi.readyBots }),
      accent: "#10b981",
      barRatio: kpi.utilizationPct / 100,
    },
    {
      label: t("office3d.kpi.throughput"),
      value: t("office3d.kpi.throughputValue", { turns: formatCompactNumber(kpi.totalTurns) }),
      sub: t("office3d.kpi.throughputSub", { done: kpi.completedThreads, open: kpi.openThreads }),
      accent: "#2563eb",
      barRatio: kpi.completedThreads + kpi.openThreads > 0
        ? kpi.completedThreads / (kpi.completedThreads + kpi.openThreads)
        : 0,
    },
    {
      label: t("office3d.kpi.routines"),
      value: kpi.routineSuccessPct !== null
        ? `${kpi.routineSuccessPct}%`
        : kpi.enabledRoutines > 0
          ? `${kpi.enabledRoutines}`
          : "—",
      sub: kpi.totalRoutines > 0
        ? t("office3d.kpi.routinesSub", {
          enabled: kpi.enabledRoutines,
          ok: kpi.weekRunsOk,
          total: kpi.weekRunsTotal,
        })
        : t("office3d.kpi.routinesNone"),
      accent: kpi.problemRoutineRuns > 0 ? "#ef4444" : "#8b5cf6",
      barRatio: kpi.routineSuccessPct !== null ? kpi.routineSuccessPct / 100 : (kpi.enabledRoutines > 0 ? 0.5 : 0),
    },
    {
      label: t("office3d.kpi.tokens"),
      value: formatCompactNumber(kpi.totalTokens),
      sub: t("office3d.kpi.tokensSub", {
        cache: kpi.cacheHitPct,
        cost: kpi.hasReportedCost ? formatUsdAmount(kpi.totalCostUsd) : t("office3d.kpi.costUnreported"),
      }),
      accent: kpi.budgetUsedPct !== null && kpi.budgetUsedPct >= kpi.budgetWarnPct ? "#f59e0b" : "#0ea5e9",
      barRatio: kpi.budgetUsedPct !== null ? Math.min(1, kpi.budgetUsedPct / 100) : kpi.cacheHitPct / 100,
    },
  ];

  const padX = 28;
  const gap = 18;
  const cardW = (w - padX * 2 - gap * 3) / 4;
  const cardY = 82;
  const cardH = 178;

  cards.forEach((card, idx) => {
    const cx = padX + idx * (cardW + gap);
    drawRoundedRect(ctx, cx, cardY, cardW, cardH, 16);
    ctx.fillStyle = isNight ? "rgba(30, 50, 86, 0.92)" : "#ffffff";
    ctx.fill();
    ctx.strokeStyle = isNight ? "rgba(148, 163, 184, 0.34)" : "#bfdbfe";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    drawRoundedRect(ctx, cx + 16, cardY + 14, cardW - 32, 8, 4);
    ctx.fillStyle = card.accent;
    ctx.fill();

    ctx.font = "700 18px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = isNight ? "#cbd5e1" : "#334155";
    ctx.fillText(card.label, cx + 16, cardY + 46, cardW - 32);

    ctx.font = "800 46px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = isNight ? "#ffffff" : "#0f172a";
    ctx.fillText(card.value, cx + 16, cardY + 96, cardW - 32);

    ctx.font = "600 15px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = isNight ? "#cbd5e1" : "#334155";
    ctx.fillText(card.sub, cx + 16, cardY + 134, cardW - 32);

    drawRoundedRect(ctx, cx + 16, cardY + 153, cardW - 32, 9, 4.5);
    ctx.fillStyle = isNight ? "rgba(71, 85, 105, 0.85)" : "#e2e8f0";
    ctx.fill();
    const fillW = Math.max(0, Math.min(1, card.barRatio)) * (cardW - 32);
    if (fillW > 2) {
      drawRoundedRect(ctx, cx + 16, cardY + 153, fillW, 9, 4.5);
      ctx.fillStyle = card.accent;
      ctx.fill();
    }
  });

  const deptY = 280;
  const deptH = h - deptY - 24;
  drawRoundedRect(ctx, padX, deptY, w - padX * 2, deptH, 16);
  ctx.fillStyle = isNight ? "rgba(25, 42, 72, 0.88)" : "#ffffff";
  ctx.fill();
  ctx.strokeStyle = isNight ? "rgba(148, 163, 184, 0.24)" : "#dbe4f0";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = "700 17px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = isNight ? "#f1f5f9" : "#1e293b";
  ctx.fillText(t("office3d.kpi.departmentsTitle"), padX + 18, deptY + 26);

  const visibleDepts = kpi.departments.slice(0, 4);
  if (visibleDepts.length > 0) {
    const colGap = 18;
    const colW = (w - padX * 2 - 36 - colGap * Math.max(0, visibleDepts.length - 1)) / visibleDepts.length;
    const maxTokens = Math.max(1, ...visibleDepts.map((d) => d.totalTokens));

    visibleDepts.forEach((dept, idx) => {
      const dx = padX + 18 + idx * (colW + colGap);
      const dy = deptY + 52;
      ctx.fillStyle = dept.accentHex;
      ctx.beginPath();
      ctx.arc(dx + 7, dy + 2, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = "700 17px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = isNight ? "#ffffff" : "#0f172a";
      ctx.fillText(dept.name, dx + 22, dy + 2, colW - 26);

      ctx.font = "600 14px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = isNight ? "#cbd5e1" : "#475569";
      ctx.fillText(
        t("office3d.kpi.deptStats", {
          active: dept.activeBots,
          total: dept.totalBots,
          turns: dept.turns,
          tokens: formatCompactNumber(dept.totalTokens),
        }),
        dx,
        dy + 28,
        colW,
      );

      drawRoundedRect(ctx, dx, dy + 48, colW, 11, 5.5);
      ctx.fillStyle = isNight ? "rgba(71, 85, 105, 0.85)" : "#e2e8f0";
      ctx.fill();
      const ratio = dept.totalTokens > 0
        ? Math.max(0.14, dept.totalTokens / maxTokens)
        : dept.activityPct / 100;
      const barW = Math.max(0, Math.min(1, ratio)) * colW;
      if (barW > 2) {
        drawRoundedRect(ctx, dx, dy + 48, barW, 11, 5.5);
        ctx.fillStyle = dept.accentHex;
        ctx.fill();
      }
    });
  }
}

export function buildKpiWallGroup(
  centerX: number,
  frontZ: number,
  boardWidth: number,
  kpi: OfficeKpiSummary,
  isNight = false,
): { group: THREE.Group; rig: KpiWallRig } {
  const palette = getOfficePalette(isNight);
  const group = new THREE.Group();
  group.position.set(centerX, 0, frontZ);
  group.userData.kpiWall = true;

  const boardHeight = 2.08;
  const centerY = 1.68;

  const stanchionMat = new THREE.MeshStandardMaterial({
    color: palette.kpiPost,
    roughness: 0.4,
    metalness: 0.35,
  });
  for (const sx of [-boardWidth * 0.36, boardWidth * 0.36]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, centerY + boardHeight * 0.42, 0.11), stanchionMat);
    post.position.set(sx, (centerY + boardHeight * 0.42) / 2, -0.04);
    post.castShadow = true;
    group.add(post);
  }

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(boardWidth + 0.2, boardHeight + 0.2, 0.1),
    new THREE.MeshStandardMaterial({ color: palette.kpiFrame, roughness: 0.34, metalness: 0.22 }),
  );
  frame.position.set(0, centerY, 0.02);
  frame.castShadow = true;
  frame.receiveShadow = true;
  frame.userData.kpiWall = true;
  group.add(frame);

  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 432;
  drawKpiWallBoard(canvas, kpi, isNight);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(boardWidth, boardHeight),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  screen.position.set(0, centerY, 0.076);
  screen.userData.kpiWall = true;
  group.add(screen);

  const beaconMat = new THREE.MeshBasicMaterial({
    color: kpi.health === "critical" ? 0xef4444 : kpi.health === "attention" ? 0xf59e0b : 0x10b981,
  });
  const beacon = new THREE.Mesh(
    new THREE.BoxGeometry(boardWidth * 0.76, 0.065, 0.07),
    beaconMat,
  );
  beacon.position.set(0, centerY + boardHeight / 2 + 0.1, 0.045);
  group.add(beacon);

  return {
    group,
    rig: { canvas, texture, beaconMat },
  };
}
