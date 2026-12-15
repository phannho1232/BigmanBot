import * as THREE from "three";

import type { OfficeFloorBounds, OfficeZone } from "@/lib/virtual-office";
import { boostOfficeColor, createWindowSkyTexture, type OfficePalette } from "@/lib/virtual-office-theme";

export function buildPottedPlant(
  x: number,
  z: number,
  palette: OfficePalette,
  scale = 1,
  useCeramicPot = false,
): THREE.Group {
  const plant = new THREE.Group();
  plant.position.set(x, 0, z);
  plant.scale.setScalar(scale);

  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.29, 0.22, 0.44, 12),
    new THREE.MeshStandardMaterial({
      color: useCeramicPot ? palette.plantPotAlt : palette.plantPot,
      roughness: useCeramicPot ? 0.32 : 0.65,
    }),
  );
  pot.position.y = 0.22;
  pot.castShadow = true;
  pot.receiveShadow = true;
  plant.add(pot);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.31, 0.055, 12),
    new THREE.MeshStandardMaterial({
      color: useCeramicPot ? palette.wallTrimTop : 0xfef3c7,
      roughness: 0.45,
    }),
  );
  rim.position.y = 0.42;
  plant.add(rim);

  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.26, 0.05, 10),
    new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 }),
  );
  soil.position.y = 0.43;
  plant.add(soil);

  const foliageDarkMat = new THREE.MeshStandardMaterial({
    color: palette.foliageDark,
    emissive: new THREE.Color(palette.foliageDark),
    emissiveIntensity: 0.08,
    roughness: 0.5,
  });
  const foliageLightMat = new THREE.MeshStandardMaterial({
    color: palette.foliageLight,
    emissive: new THREE.Color(palette.foliageLight),
    emissiveIntensity: 0.08,
    roughness: 0.46,
  });
  const clusters: Array<[number, number, number, number, boolean]> = [
    [0, 0.72, 0, 0.31, false],
    [-0.18, 0.88, 0.11, 0.25, true],
    [0.19, 0.92, -0.09, 0.25, false],
    [-0.08, 1.07, -0.1, 0.21, true],
    [0.07, 1.14, 0.06, 0.22, true],
  ];
  for (const [cx, cy, cz, radius, light] of clusters) {
    const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(radius, 0), light ? foliageLightMat : foliageDarkMat);
    leaf.position.set(cx, cy, cz);
    leaf.castShadow = true;
    plant.add(leaf);
  }
  return plant;
}

export function buildCoffeeBar(x: number, z: number, palette: OfficePalette): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(2.25, 0.82, 0.72),
    new THREE.MeshStandardMaterial({ color: palette.coffeeCabinet, roughness: 0.5 }),
  );
  cabinet.position.y = 0.41;
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  group.add(cabinet);

  const counterTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.34, 0.075, 0.78),
    new THREE.MeshStandardMaterial({ color: palette.coffeeCounter, roughness: 0.28 }),
  );
  counterTop.position.y = 0.858;
  counterTop.castShadow = true;
  group.add(counterTop);

  const espresso = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.44, 0.38),
    new THREE.MeshStandardMaterial({ color: palette.coffeeMachine, metalness: 0.3, roughness: 0.3 }),
  );
  espresso.position.set(-0.54, 1.11, -0.04);
  espresso.castShadow = true;
  group.add(espresso);

  const espressoStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.09, 0.4),
    new THREE.MeshStandardMaterial({ color: palette.coffeeAccent, roughness: 0.3 }),
  );
  espressoStripe.position.set(-0.54, 1.27, -0.04);
  group.add(espressoStripe);

  const mugColors = [0xfacc15, 0x38bdf8, 0x34d399, 0xf472b6];
  mugColors.forEach((hex, idx) => {
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.05, 0.13, 10),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.3 }),
    );
    mug.position.set(0.08 + idx * 0.2, 0.96, 0.06);
    mug.castShadow = true;
    group.add(mug);
  });

  const waterCoolerBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.86, 0.44),
    new THREE.MeshStandardMaterial({ color: palette.coffeeCounter, roughness: 0.32 }),
  );
  waterCoolerBase.position.set(1.54, 0.43, 0);
  waterCoolerBase.castShadow = true;
  group.add(waterCoolerBase);

  const waterJug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175, 0.175, 0.48, 12),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78, roughness: 0.12 }),
  );
  waterJug.position.set(1.54, 1.1, 0);
  group.add(waterJug);

  return group;
}

export function buildDiscussionLounge(
  x: number,
  z: number,
  palette: OfficePalette,
  castShadows: boolean,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.userData.meetingTable = true;

  const rug = new THREE.Mesh(
    new THREE.CylinderGeometry(1.98, 1.98, 0.028, 36),
    new THREE.MeshStandardMaterial({
      color: palette.loungeRug,
      roughness: 0.82,
    }),
  );
  rug.position.y = 0.014;
  rug.receiveShadow = true;
  rug.userData.meetingTable = true;
  group.add(rug);

  const rugTrim = new THREE.Mesh(
    new THREE.RingGeometry(1.86, 2.0, 42),
    new THREE.MeshBasicMaterial({
      color: palette.loungeRugTrim,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    }),
  );
  rugTrim.rotation.x = -Math.PI / 2;
  rugTrim.position.y = 0.031;
  rugTrim.userData.meetingTable = true;
  group.add(rugTrim);

  const innerTrim = new THREE.Mesh(
    new THREE.RingGeometry(1.66, 1.73, 40),
    new THREE.MeshBasicMaterial({
      color: palette.loungeRugInner,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  innerTrim.rotation.x = -Math.PI / 2;
  innerTrim.position.y = 0.03;
  innerTrim.userData.meetingTable = true;
  group.add(innerTrim);

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.32, 0.72, 16),
    new THREE.MeshStandardMaterial({ color: palette.loungePedestal, metalness: 0.25, roughness: 0.35 }),
  );
  pedestal.position.y = 0.36;
  pedestal.castShadow = castShadows;
  pedestal.userData.meetingTable = true;
  group.add(pedestal);

  const tabletopRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.88, 0.86, 0.058, 28),
    new THREE.MeshStandardMaterial({ color: palette.loungeTableEdge, roughness: 0.44 }),
  );
  tabletopRim.position.y = 0.725;
  tabletopRim.castShadow = castShadows;
  tabletopRim.receiveShadow = true;
  tabletopRim.userData.meetingTable = true;
  group.add(tabletopRim);

  const tabletop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.83, 0.83, 0.04, 28),
    new THREE.MeshStandardMaterial({ color: palette.loungeTable, roughness: 0.3 }),
  );
  tabletop.position.y = 0.755;
  tabletop.receiveShadow = true;
  tabletop.userData.meetingTable = true;
  group.add(tabletop);

  const holoHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.25, 0.045, 20),
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.7,
      roughness: 0.18,
    }),
  );
  holoHub.position.y = 0.8;
  holoHub.userData.meetingTable = true;
  group.add(holoHub);

  const stoolCushionColors = [0x38bdf8, 0x22c55e, 0xf97316, 0xfacc15, 0xa855f7, 0xf43f5e];
  const stoolLegMat = new THREE.MeshStandardMaterial({ color: palette.chairMetal, roughness: 0.38, metalness: 0.25 });
  const stoolBaseGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.03, 12);
  const stoolPostGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8);
  const stoolSeatGeo = new THREE.CylinderGeometry(0.2, 0.19, 0.078, 14);
  const stoolRadius = 1.26;

  stoolCushionColors.forEach((hex, idx) => {
    const angle = (idx / stoolCushionColors.length) * Math.PI * 2 + Math.PI / 6;
    const stool = new THREE.Group();
    stool.position.set(Math.cos(angle) * stoolRadius, 0, Math.sin(angle) * stoolRadius);
    stool.userData.meetingTable = true;

    const base = new THREE.Mesh(stoolBaseGeo, stoolLegMat);
    base.position.y = 0.02;
    const post = new THREE.Mesh(stoolPostGeo, stoolLegMat);
    post.position.y = 0.2;
    const seat = new THREE.Mesh(
      stoolSeatGeo,
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: new THREE.Color(hex),
        emissiveIntensity: 0.08,
        roughness: 0.45,
      }),
    );
    seat.position.y = 0.41;
    seat.castShadow = castShadows;
    stool.add(base, post, seat);
    group.add(stool);
  });

  return group;
}

export function buildOfficeWindows(opts: {
  worldGroup: THREE.Group;
  floor: OfficeFloorBounds;
  wallThickness: number;
  kpiBoardWidth: number;
  palette: OfficePalette;
  isNight: boolean;
}) {
  const { worldGroup, floor, wallThickness, kpiBoardWidth, palette, isNight } = opts;
  const windowCount = Math.max(2, Math.floor((floor.width - 3) / 3.4));
  const skyTex = createWindowSkyTexture(palette, isNight);
  const glassMat = skyTex
    ? new THREE.MeshBasicMaterial({ map: skyTex })
    : new THREE.MeshBasicMaterial({ color: isNight ? 0x1e3a8a : 0x7dd3fc });
  const frameMat = new THREE.MeshStandardMaterial({ color: palette.windowFrame, roughness: 0.32 });
  const sillMat = new THREE.MeshStandardMaterial({ color: palette.windowSill, roughness: 0.44 });
  const sunPoolMat = !isNight
    ? new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
    : null;

  const paneGeo = new THREE.PlaneGeometry(2.08, 1.48);
  const frameOuterGeo = new THREE.BoxGeometry(2.24, 1.64, 0.07);
  const mullionVGeo = new THREE.BoxGeometry(0.06, 1.52, 0.09);
  const mullionHGeo = new THREE.BoxGeometry(2.12, 0.06, 0.09);
  const sillGeo = new THREE.BoxGeometry(2.34, 0.075, 0.16);
  const sunPoolGeo = new THREE.PlaneGeometry(2.15, 1.65);

  const wallFrontZ = floor.minZ + wallThickness;

  for (let idx = 0; idx < windowCount; idx++) {
    const wx = floor.centerX + (idx - (windowCount - 1) / 2) * 3.35;
    if (Math.abs(wx - floor.centerX) < kpiBoardWidth * 0.5 + 1.35) continue;

    const win = new THREE.Group();
    win.position.set(wx, 1.68, wallFrontZ + 0.02);

    const frame = new THREE.Mesh(frameOuterGeo, frameMat);
    const pane = new THREE.Mesh(paneGeo, glassMat);
    pane.position.z = 0.04;
    const mullionV = new THREE.Mesh(mullionVGeo, frameMat);
    mullionV.position.z = 0.045;
    const mullionH = new THREE.Mesh(mullionHGeo, frameMat);
    mullionH.position.set(0, -0.14, 0.045);
    const sill = new THREE.Mesh(sillGeo, sillMat);
    sill.position.set(0, -0.84, 0.06);

    win.add(frame, pane, mullionV, mullionH, sill);
    worldGroup.add(win);

    if (sunPoolMat) {
      const pool = new THREE.Mesh(sunPoolGeo, sunPoolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(wx, 0.008, wallFrontZ + 1.1);
      worldGroup.add(pool);
    }
  }
}

export function buildSideWallArt(opts: {
  worldGroup: THREE.Group;
  floor: OfficeFloorBounds;
  wallThickness: number;
  palette: OfficePalette;
}) {
  const { worldGroup, floor, wallThickness, palette } = opts;
  const frameMat = new THREE.MeshStandardMaterial({ color: palette.wallTrimTop, roughness: 0.4 });
  const matteMat = new THREE.MeshStandardMaterial({ color: palette.windowFrame, roughness: 0.55 });
  const swatches = [0x38bdf8, 0x22c55e, 0xf97316, 0xfacc15];
  const wallX = floor.minX + wallThickness + 0.025;
  const count = Math.min(4, Math.max(2, Math.floor((floor.depth - 4) / 3.2)));

  for (let i = 0; i < count; i++) {
    const z = floor.centerZ + (i - (count - 1) / 2) * 2.4;
    const art = new THREE.Group();
    art.position.set(wallX, 1.76, z);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.08, 1.44), frameMat);
    const matte = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.92, 1.28), matteMat);
    const blockHex = swatches[i % swatches.length]!;
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.58, 0.92),
      new THREE.MeshStandardMaterial({
        color: blockHex,
        emissive: new THREE.Color(blockHex),
        emissiveIntensity: 0.1,
        roughness: 0.42,
      }),
    );
    art.add(frame, matte, block);
    worldGroup.add(art);
  }
}

export function buildDepartmentZone(opts: {
  zone: OfficeZone;
  palette: OfficePalette;
  isNight: boolean;
  worldGroup: THREE.Group;
  zoneRugs: THREE.Object3D[];
}) {
  const { zone, palette, isNight, worldGroup, zoneRugs } = opts;
  const zoneColor = boostOfficeColor(zone.accentHex, isNight);

  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(zone.width, 0.034, zone.depth),
    new THREE.MeshStandardMaterial({
      color: zoneColor.clone().lerp(new THREE.Color(palette.zoneRugMixTarget), palette.zoneRugMixAmount),
      emissive: zoneColor.clone().lerp(new THREE.Color(palette.zoneRugMixTarget), 0.72),
      emissiveIntensity: isNight ? 0.12 : 0.1,
      roughness: 0.78,
    }),
  );
  rug.position.set(zone.x, 0.017, zone.z);
  rug.receiveShadow = true;
  rug.userData.zoneKey = zone.key;
  rug.userData.zoneName = zone.name;
  worldGroup.add(rug);
  zoneRugs.push(rug);

  const trimMat = new THREE.MeshBasicMaterial({
    color: zoneColor,
    transparent: true,
    opacity: palette.zoneBorderOpacity,
  });
  const frontBar = new THREE.Mesh(new THREE.BoxGeometry(zone.width + 0.06, 0.048, 0.16), trimMat);
  frontBar.position.set(zone.x, 0.025, zone.z + zone.depth / 2 - 0.05);
  worldGroup.add(frontBar);

  const edgeOpacity = isNight ? 0.78 : 0.74;
  const edgeMat = new THREE.MeshBasicMaterial({
    color: zoneColor,
    transparent: true,
    opacity: edgeOpacity,
  });
  const backBar = new THREE.Mesh(new THREE.BoxGeometry(zone.width, 0.04, 0.08), edgeMat);
  backBar.position.set(zone.x, 0.023, zone.z - zone.depth / 2 + 0.04);
  worldGroup.add(backBar);

  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, zone.depth), edgeMat);
  leftBar.position.set(zone.x - zone.width / 2 + 0.04, 0.023, zone.z);
  worldGroup.add(leftBar);

  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, zone.depth), edgeMat);
  rightBar.position.set(zone.x + zone.width / 2 - 0.04, 0.023, zone.z);
  worldGroup.add(rightBar);

  const dividerWidth = Math.max(1.2, zone.width - 0.5);
  const dividerZ = zone.z - zone.depth / 2 + 0.08;
  const glassDivider = new THREE.Mesh(
    new THREE.BoxGeometry(dividerWidth, 0.92, 0.045),
    new THREE.MeshStandardMaterial({
      color: palette.partitionGlass,
      transparent: true,
      opacity: isNight ? 0.24 : 0.36,
      roughness: 0.15,
      metalness: 0.05,
    }),
  );
  glassDivider.position.set(zone.x, 0.48, dividerZ);
  worldGroup.add(glassDivider);

  const topRail = new THREE.Mesh(
    new THREE.BoxGeometry(dividerWidth + 0.08, 0.075, 0.085),
    new THREE.MeshStandardMaterial({
      color: zoneColor,
      emissive: zoneColor,
      emissiveIntensity: 0.18,
      roughness: 0.3,
    }),
  );
  topRail.position.set(zone.x, 0.96, dividerZ);
  worldGroup.add(topRail);

  const postMat = new THREE.MeshStandardMaterial({ color: palette.partitionFrame, roughness: 0.35 });
  const postGeo = new THREE.BoxGeometry(0.07, 0.98, 0.08);
  for (const side of [-1, 1] as const) {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(zone.x + side * (dividerWidth / 2), 0.49, dividerZ);
    worldGroup.add(post);
  }
}
