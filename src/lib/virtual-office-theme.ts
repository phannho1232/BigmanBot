import * as THREE from "three";

export interface OfficePalette {
  background: number;
  fog: number;
  fogScale: number;
  exposure: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  fillColor: number;
  fillIntensity: number;
  rimColor: number;
  rimIntensity: number;
  floorBase: string;
  floorTileAlt: string;
  floorGrout: string;
  floorTint: number;
  slabEdge: number;
  slabAccent: number;
  wallMain: number;
  wallEmissive: number;
  wallEmissiveIntensity: number;
  wallTrimTop: number;
  wallBaseboard: number;
  windowFrame: number;
  windowSill: number;
  windowSkyTop: string;
  windowSkyMid: string;
  windowSkyBottom: string;
  windowSunGlow: string;
  zoneRugMixTarget: number;
  zoneRugMixAmount: number;
  zoneBorderOpacity: number;
  partitionGlass: number;
  partitionFrame: number;
  chiefWood: number;
  chiefTrim: number;
  memberWood: number;
  deskLeg: number;
  deskPad: number;
  keyboard: number;
  mouse: number;
  monitorBezel: number;
  chairShell: number;
  chairMetal: number;
  visor: number;
  visorRim: number;
  shoe: number;
  earCup: number;
  loungeRug: number;
  loungeRugTrim: number;
  loungeRugInner: number;
  loungeTable: number;
  loungeTableEdge: number;
  loungePedestal: number;
  loungeChairShell: number;
  kpiFrame: number;
  kpiPost: number;
  coffeeCabinet: number;
  coffeeCounter: number;
  coffeeMachine: number;
  coffeeAccent: number;
  plantPot: number;
  plantPotAlt: number;
  foliageDark: number;
  foliageLight: number;
}

export const DAY_OFFICE_PALETTE: OfficePalette = {
  background: 0xd8eeff,
  fog: 0xd8eeff,
  fogScale: 0.08,
  exposure: 1.18,
  hemiSky: 0xffffff,
  hemiGround: 0xfff3d6,
  hemiIntensity: 1.65,
  sunColor: 0xfffdf5,
  sunIntensity: 1.48,
  fillColor: 0xe0f2fe,
  fillIntensity: 0.78,
  rimColor: 0xfffbeb,
  rimIntensity: 0.52,
  floorBase: "#fffefb",
  floorTileAlt: "#f8f4ec",
  floorGrout: "#ebe4d6",
  floorTint: 0xffffff,
  slabEdge: 0xd2e4f8,
  slabAccent: 0x38bdf8,
  wallMain: 0xffffff,
  wallEmissive: 0xfffdf8,
  wallEmissiveIntensity: 0.16,
  wallTrimTop: 0xebb16c,
  wallBaseboard: 0xe2eaf5,
  windowFrame: 0xffffff,
  windowSill: 0xf0c98d,
  windowSkyTop: "#38bdf8",
  windowSkyMid: "#bae6fd",
  windowSkyBottom: "#fef9c3",
  windowSunGlow: "rgba(253, 224, 71, 0.92)",
  zoneRugMixTarget: 0xffffff,
  zoneRugMixAmount: 0.46,
  zoneBorderOpacity: 1,
  partitionGlass: 0xdbf4ff,
  partitionFrame: 0xffffff,
  chiefWood: 0xf4b961,
  chiefTrim: 0xf59e0b,
  memberWood: 0xf5d7a8,
  deskLeg: 0xf8fafc,
  deskPad: 0x475569,
  keyboard: 0xffffff,
  mouse: 0xffffff,
  monitorBezel: 0xffffff,
  chairShell: 0xffffff,
  chairMetal: 0xcbd5e1,
  visor: 0x1e293b,
  visorRim: 0xffffff,
  shoe: 0x3b4d68,
  earCup: 0x64748b,
  loungeRug: 0xfff8dc,
  loungeRugTrim: 0x0ea5e9,
  loungeRugInner: 0xfbbf24,
  loungeTable: 0xffffff,
  loungeTableEdge: 0xf4c47d,
  loungePedestal: 0xcbd5e1,
  loungeChairShell: 0xffffff,
  kpiFrame: 0xffffff,
  kpiPost: 0xcbd5e1,
  coffeeCabinet: 0xf4c78a,
  coffeeCounter: 0xffffff,
  coffeeMachine: 0x334155,
  coffeeAccent: 0xff6b35,
  plantPot: 0xf2855c,
  plantPotAlt: 0xfef08a,
  foliageDark: 0x22c55e,
  foliageLight: 0x86efac,
};

export const NIGHT_OFFICE_PALETTE: OfficePalette = {
  background: 0x182844,
  fog: 0x182844,
  fogScale: 0.16,
  exposure: 1.12,
  hemiSky: 0xdbeafe,
  hemiGround: 0x3b4f70,
  hemiIntensity: 1.22,
  sunColor: 0xe0e7ff,
  sunIntensity: 1.32,
  fillColor: 0x38bdf8,
  fillIntensity: 0.65,
  rimColor: 0xfef08a,
  rimIntensity: 0.36,
  floorBase: "#273a57",
  floorTileAlt: "#223450",
  floorGrout: "#395075",
  floorTint: 0xffffff,
  slabEdge: 0x16253e,
  slabAccent: 0x38bdf8,
  wallMain: 0x243654,
  wallEmissive: 0x1e3050,
  wallEmissiveIntensity: 0.14,
  wallTrimTop: 0xb0804f,
  wallBaseboard: 0x33496b,
  windowFrame: 0x64748b,
  windowSill: 0x94a3b8,
  windowSkyTop: "#1d4ed8",
  windowSkyMid: "#2563eb",
  windowSkyBottom: "#60a5fa",
  windowSunGlow: "rgba(254, 243, 199, 0.5)",
  zoneRugMixTarget: 0x1e293b,
  zoneRugMixAmount: 0.44,
  zoneBorderOpacity: 0.96,
  partitionGlass: 0x7dd3fc,
  partitionFrame: 0x64748b,
  chiefWood: 0xc99156,
  chiefTrim: 0xfbbf24,
  memberWood: 0xae8b68,
  deskLeg: 0x64748b,
  deskPad: 0x1e293b,
  keyboard: 0xf1f5f9,
  mouse: 0xf1f5f9,
  monitorBezel: 0x475569,
  chairShell: 0x475c7a,
  chairMetal: 0x94a3b8,
  visor: 0x0f172a,
  visorRim: 0xcbd5e1,
  shoe: 0x1e293b,
  earCup: 0x475569,
  loungeRug: 0x2c4263,
  loungeRugTrim: 0x38bdf8,
  loungeRugInner: 0xfbbf24,
  loungeTable: 0x455c7d,
  loungeTableEdge: 0xb58d64,
  loungePedestal: 0x64748b,
  loungeChairShell: 0x566f94,
  kpiFrame: 0x475569,
  kpiPost: 0x64748b,
  coffeeCabinet: 0x6e5a49,
  coffeeCounter: 0xf1f5f9,
  coffeeMachine: 0x1e293b,
  coffeeAccent: 0xff6b35,
  plantPot: 0xe57c55,
  plantPotAlt: 0xcbd5e1,
  foliageDark: 0x16a34a,
  foliageLight: 0x4ade80,
};

export function getOfficePalette(isNight: boolean): OfficePalette {
  return isNight ? NIGHT_OFFICE_PALETTE : DAY_OFFICE_PALETTE;
}

export function boostOfficeColor(hex: string, isNight: boolean): THREE.Color {
  const color = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  if (hsl.s > 0.12) {
    color.setHSL(
      hsl.h,
      Math.min(0.96, hsl.s + (isNight ? 0.1 : 0.16)),
      Math.min(0.64, hsl.l + (isNight ? 0.04 : 0.05)),
    );
  }
  return color;
}

export function createStudioFloorTexture(
  palette: OfficePalette,
  floorWidth: number,
  floorDepth: number,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = palette.floorBase;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = palette.floorTileAlt;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);

  ctx.strokeStyle = palette.floorGrout;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 126, 126);
  ctx.strokeRect(129, 1, 126, 126);
  ctx.strokeRect(1, 129, 126, 126);
  ctx.strokeRect(129, 129, 126, 126);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(Math.max(4, Math.round(floorWidth / 2.6)), Math.max(4, Math.round(floorDepth / 2.6)));
  texture.anisotropy = 4;
  return texture;
}

export function createWindowSkyTexture(palette: OfficePalette, isNight: boolean): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 112;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, 112);
  grad.addColorStop(0, palette.windowSkyTop);
  grad.addColorStop(0.62, palette.windowSkyMid);
  grad.addColorStop(1, palette.windowSkyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 160, 112);

  if (isNight) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    const stars: Array<[number, number, number]> = [
      [26, 20, 1.8],
      [56, 32, 1.4],
      [96, 18, 2.0],
      [126, 38, 1.5],
      [40, 56, 1.3],
      [82, 48, 1.6],
    ];
    for (const [sx, sy, sr] of stars) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#fef3c7";
    ctx.beginPath();
    ctx.arc(122, 24, 9, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const glow = ctx.createRadialGradient(124, 24, 6, 124, 24, 58);
    glow.addColorStop(0, palette.windowSunGlow);
    glow.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 160, 112);

    ctx.fillStyle = "#fde047";
    ctx.beginPath();
    ctx.arc(124, 24, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.arc(34, 38, 13, 0, Math.PI * 2);
    ctx.arc(50, 34, 17, 0, Math.PI * 2);
    ctx.arc(68, 40, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.beginPath();
    ctx.arc(98, 68, 10, 0, Math.PI * 2);
    ctx.arc(112, 65, 13, 0, Math.PI * 2);
    ctx.arc(126, 70, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
