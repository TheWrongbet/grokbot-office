import * as THREE from "./vendor/three.module.js";
import { groupRoster, idleOpacity, isSafeChatLink, roomKind } from "./office.js";

const STATUS_COLOR = {
  working: "#3ddc84",
  waiting_user: "#f5b942",
  error: "#ff5d5d",
  idle: "#a7a29a",
  done: "#6eb0ff",
  unknown: "#a7a29a",
};

const CELL_W = 15.2;
const CELL_D = 12.2;
const FACE_S = 2.5;
const FACE_Y = 1.55;
const RUG_COLOR = {
  research: 0x2f6a5a,
  trading: 0x1a4a72,
  writing: 0x5a4570,
  manager: 0x6a4030,
  mail: 0x4a463c,
  desk: 0x7a5a3c,
  project: 0x3e5a40,
  kitchen: 0x6a4834,
  coffee: 0x7a3c34,
  workshop: 0x2c3a48,
  claims: 0x5a4a3c,
  property: 0x355060,
  clinic: 0x3a5a62,
  lounge: 0x7a2430,
};

export function createScene(canvas, labelRoot) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = !window.matchMedia("(max-width: 800px)").matches;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const pixelCap = window.matchMedia("(max-width: 800px)").matches ? 1.15 : 1.5;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelCap));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 220);
  const world = new THREE.Group();
  scene.add(world);

  const hemi = new THREE.HemisphereLight(0x8eb4d8, 0x3a2a1c, 0.45);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0xfff1dd, 0.18);
  scene.add(ambient);
  const fill = new THREE.DirectionalLight(0xfff1dc, 0.9);
  fill.position.set(8, 12, 18);
  scene.add(fill);
  const sun = new THREE.DirectionalLight(0xffe2b0, 0.7);
  sun.position.set(12, 22, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 70;
  sun.shadow.camera.left = -28;
  sun.shadow.camera.right = 28;
  sun.shadow.camera.top = 28;
  sun.shadow.camera.bottom = -28;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);

  const geos = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 18),
    sphere: new THREE.SphereGeometry(0.5, 18, 14),
    plane: new THREE.PlaneGeometry(1, 1),
    circle: new THREE.CircleGeometry(1, 28),
  };
  const woodMap = woodTexture();
  const mats = {
    floor: new THREE.MeshStandardMaterial({ map: woodMap, color: 0x8a6848, roughness: 0.86, metalness: 0.02 }),
    wall: new THREE.MeshStandardMaterial({ color: 0x17151d, roughness: 0.92 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x2a241c, roughness: 0.7 }),
    wood: new THREE.MeshStandardMaterial({ color: 0xc79662, roughness: 0.62, metalness: 0.04 }),
    woodDark: new THREE.MeshStandardMaterial({ color: 0x7a5336, roughness: 0.7 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.4, metalness: 0.55 }),
    chair: new THREE.MeshStandardMaterial({ color: 0x243044, roughness: 0.7 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x2f7a49, roughness: 0.8 }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x1d5a36, roughness: 0.8 }),
    pot: new THREE.MeshStandardMaterial({ color: 0xa15a3a, roughness: 0.6 }),
    sofa: new THREE.MeshStandardMaterial({ color: 0x243044, roughness: 0.75 }),
    cushion: new THREE.MeshStandardMaterial({ color: 0x31445f, roughness: 0.7 }),
    rug: new THREE.MeshStandardMaterial({ color: 0x8d2f32, roughness: 0.9 }),
    rugBlue: new THREE.MeshStandardMaterial({ color: 0x1d3a55, roughness: 0.9 }),
    rugWarm: new THREE.MeshStandardMaterial({ color: 0x6a4632, roughness: 0.9 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xe7e0d4, roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({
      color: 0xb7d4ea,
      transparent: true,
      opacity: 0.18,
      roughness: 0.05,
      metalness: 0.15,
      depthWrite: false,
    }),
    bulb: new THREE.MeshStandardMaterial({ color: 0xffe1b0, emissive: 0xffc27a, emissiveIntensity: 2.2 }),
    pool: new THREE.MeshBasicMaterial({ color: 0xffb15a, transparent: true, opacity: 0.16, depthWrite: false }),
    shadow: new THREE.MeshBasicMaterial({
      map: radialTexture(),
      transparent: true,
      depthWrite: false,
      color: 0x000000,
    }),
    screen: new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      color: 0x071820,
      emissive: 0x1a6f8a,
      emissiveIntensity: 0.9,
      roughness: 0.35,
      map: chartTexture("#7ee0ff"),
    }),
    screenGreen: new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      color: 0x07140c,
      emissive: 0x1f8a4c,
      emissiveIntensity: 0.85,
      roughness: 0.35,
      map: chartTexture("#8dffb0"),
    }),
    bookA: new THREE.MeshStandardMaterial({ color: 0xc45c46, roughness: 0.7 }),
    bookB: new THREE.MeshStandardMaterial({ color: 0x3d6b8c, roughness: 0.7 }),
    bookC: new THREE.MeshStandardMaterial({ color: 0xd4a017, roughness: 0.7 }),
    bookD: new THREE.MeshStandardMaterial({ color: 0x6f8f62, roughness: 0.7 }),
    bookE: new THREE.MeshStandardMaterial({ color: 0x7a5c8a, roughness: 0.7 }),
  };
  const nightCity = cityTexture();
  const daySky = daySkyTexture();
  const cityMat = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    map: nightCity,
    emissiveMap: nightCity,
    emissive: 0xffffff,
    emissiveIntensity: 0.85,
    roughness: 1,
  });

  let mode = "night";
  let tour = false;
  let radius = 34;
  let theta = 0.62;
  let phi = 0.86;
  const target = new THREE.Vector3(0, 1.1, 0);
  const displayTarget = target.clone();
  let displayRadius = radius;
  let hover = "";
  let state = null;
  let zones = [];
  let tokens = [];
  let pickables = [];
  let dragging = false;
  let moved = false;
  let lastX = 0;
  let lastY = 0;
  const clock = new THREE.Clock();
  const loader = new THREE.TextureLoader();
  const tmp = new THREE.Vector3();
  let focusName = "";

  function applyMode(next) {
    mode = next === "day" ? "day" : "night";
    const day = mode === "day";
    scene.background = new THREE.Color(day ? 0x8ec4ef : 0x05070d);
    scene.fog = new THREE.Fog(day ? 0xd7ebf8 : 0x070910, day ? 90 : 40, day ? 180 : 110);
    renderer.toneMappingExposure = day ? 1.14 : 0.78;
    hemi.color.set(day ? 0xcfe9ff : 0x1a2744);
    hemi.groundColor.set(day ? 0xf0d7b0 : 0x1a140e);
    hemi.intensity = day ? 1.05 : 0.34;
    ambient.color.set(day ? 0xfff4e4 : 0x8ea0be);
    ambient.intensity = day ? 0.62 : 0.2;
    sun.color.set(day ? 0xfff7ea : 0x9eb4d8);
    sun.intensity = day ? 2.55 : 0.22;
    sun.position.set(day ? -22 : 4, day ? 32 : 18, day ? 10 : -12);
    fill.intensity = day ? 0.35 : 0.28;
    fill.color.set(day ? 0xfff6ea : 0xffc98a);
    mats.floor.color.set(day ? 0xf2d2a4 : 0x5c4332);
    mats.wall.color.set(day ? 0xf4efe6 : 0x12141c);
    mats.glass.opacity = day ? 0.12 : 0.2;
    mats.glass.color.set(day ? 0xe7f6ff : 0x102033);
    cityMat.map = day ? daySky : nightCity;
    cityMat.emissiveMap = cityMat.map;
    cityMat.emissiveIntensity = day ? 0.35 : 1.55;
    cityMat.needsUpdate = true;
    mats.bulb.emissiveIntensity = day ? 0.25 : 4.5;
    mats.pool.opacity = day ? 0.05 : 0.38;
    mats.screen.emissiveIntensity = day ? 0.28 : 1.65;
    mats.screenGreen.emissiveIntensity = day ? 0.22 : 1.7;
  }

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function placeCamera() {
    const y = displayRadius * Math.cos(phi);
    const planar = displayRadius * Math.sin(phi);
    camera.position.set(
      displayTarget.x + planar * Math.sin(theta),
      displayTarget.y + y,
      displayTarget.z + planar * Math.cos(theta),
    );
    camera.lookAt(displayTarget);
  }

  function add(parent, geo, mat, x, y, z, w, h, d, cast = true) {
    const item = new THREE.Mesh(geos[geo], mats[mat] || mat);
    item.position.set(x, y, z);
    item.scale.set(w, h, d);
    item.castShadow = cast && w * h * d > 0.35;
    item.receiveShadow = geo !== "circle";
    parent.add(item);
    return item;
  }

  function puddle(parent, x, z, sx, sz) {
    const disc = add(parent, "circle", "shadow", x, 0.02, z, sx, sz, 1, false);
    disc.rotation.x = -Math.PI / 2;
    disc.receiveShadow = false;
  }

  function plant(parent, x, z, scale = 1) {
    puddle(parent, x, z, 0.42 * scale, 0.42 * scale);
    add(parent, "cyl", "pot", x, 0.18 * scale, z, 0.32 * scale, 0.36 * scale, 0.32 * scale);
    add(parent, "sphere", "leafDark", x, 0.62 * scale, z, 0.46 * scale, 0.42 * scale, 0.46 * scale);
    add(parent, "sphere", "leaf", x - 0.16 * scale, 0.78 * scale, z + 0.05, 0.34 * scale, 0.32 * scale, 0.34 * scale);
    add(parent, "sphere", "leaf", x + 0.14 * scale, 0.86 * scale, z - 0.06, 0.3 * scale, 0.28 * scale, 0.3 * scale);
  }

  function pendant(parent, x, z) {
    add(parent, "cyl", "metal", x, 3.35, z, 0.03, 0.7, 0.03, false);
    add(parent, "cyl", "woodDark", x, 3.15, z, 0.55, 0.16, 0.55, false);
    add(parent, "sphere", "bulb", x, 2.9, z, 0.34, 0.28, 0.34, false);
    const pool = add(parent, "circle", "pool", x, 0.04, z, 2.6, 2.6, 1, false);
    pool.rotation.x = -Math.PI / 2;
    pool.receiveShadow = false;
  }

  function monitor(parent, x, y, z, wide, green) {
    add(parent, "box", "metal", x, y, z, wide, wide * 0.58, 0.06);
    const screen = add(parent, "plane", green ? "screenGreen" : "screen", x, y, z + 0.04, wide * 0.86, wide * 0.46, 1, false);
    screen.castShadow = false;
    add(parent, "box", "metal", x, y - wide * 0.42, z, 0.06, 0.22, 0.06);
  }

  function shelf(parent, x, z) {
    add(parent, "box", "woodDark", x, 1.15, z, 1.8, 2.3, 0.38);
    const books = ["bookA", "bookB", "bookC", "bookD", "bookE", "bookA", "bookB"];
    books.forEach((mat, i) => {
      const row = i < 4 ? 1.7 : 0.85;
      const col = (i % 4) - 1.5;
      add(parent, "box", mat, x + col * 0.28, row, z + 0.02, 0.18, 0.46, 0.28);
    });
  }

  function furnish(parent, kind) {
    if (kind === "research") {
      shelf(parent, -2.3, -2.5);
      shelf(parent, -0.3, -2.5);
      add(parent, "box", "wood", 1.8, 0.78, -1.1, 2.2, 0.1, 1.05);
      monitor(parent, 1.8, 1.25, -1.45, 0.9, false);
      plant(parent, 3.1, -2.2, 1.1);
    } else if (kind === "trading") {
      add(parent, "box", "rugBlue", 0, 0.025, 0.2, 6.2, 0.03, 4.6, false);
      add(parent, "box", "metal", 0, 1.55, -2.7, 3.4, 1.5, 0.08);
      const board = add(parent, "plane", "screenGreen", 0, 1.58, -2.64, 3.1, 1.25, 1, false);
      board.castShadow = false;
      add(parent, "box", "wood", 0, 0.78, -0.9, 4.4, 0.1, 1.15);
      monitor(parent, -1.1, 1.22, -1.25, 0.85, true);
      monitor(parent, 1.1, 1.22, -1.25, 0.85, true);
    } else if (kind === "coffee" || kind === "kitchen") {
      add(parent, "box", "woodDark", 0, 0.55, -1.6, 4.6, 1.05, 0.9);
      add(parent, "box", "wood", 0, 1.1, -1.55, 4.7, 0.08, 1);
      add(parent, "cyl", "paper", -1.4, 1.28, -1.5, 0.22, 0.22, 0.22, false);
      add(parent, "cyl", "paper", -0.9, 1.26, -1.35, 0.18, 0.16, 0.18, false);
      add(parent, "cyl", "pot", 0.2, 1.32, -1.55, 0.28, 0.28, 0.28, false);
      add(parent, "sphere", "bookC", 1.3, 1.28, -1.45, 0.28, 0.16, 0.28, false);
      if (kind === "kitchen") add(parent, "box", "metal", 1.8, 1.55, -2.3, 0.9, 1.3, 0.55);
      plant(parent, 2.6, 0.4, 0.9);
    } else if (kind === "lounge") {
      add(parent, "box", "rug", 0, 0.025, 0.15, 5.4, 0.03, 3.4, false);
      add(parent, "box", "sofa", -0.2, 0.48, -1.15, 3.1, 0.42, 0.9);
      add(parent, "box", "sofa", -1.55, 0.7, -1.15, 0.28, 0.7, 0.9);
      add(parent, "box", "sofa", 1.15, 0.7, -1.15, 0.28, 0.7, 0.9);
      add(parent, "box", "cushion", -0.7, 0.74, -1.15, 0.7, 0.16, 0.7, false);
      add(parent, "box", "cushion", 0.2, 0.74, -1.15, 0.7, 0.16, 0.7, false);
      add(parent, "cyl", "wood", 1.6, 0.38, 0.7, 0.7, 0.1, 0.7, false);
      plant(parent, -2.4, 1.1, 1.15);
    } else if (kind === "mail") {
      add(parent, "box", "wood", -0.4, 1.15, -2.2, 2.6, 2.1, 0.4);
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 3; col += 1) {
          add(parent, "box", "paper", -1.1 + col * 0.7, 0.6 + row * 0.55, -2.05, 0.5, 0.36, 0.08, false);
        }
      }
      add(parent, "box", "woodDark", 1.8, 0.78, -0.8, 1.6, 0.1, 1);
    } else if (kind === "workshop") {
      add(parent, "box", "metal", -1.8, 1.15, -2.3, 1.3, 2.2, 0.7);
      for (let i = 0; i < 5; i += 1) {
        const lamp = add(parent, "box", i % 2 ? "screenGreen" : "bulb", -1.8, 0.5 + i * 0.32, -1.92, 0.9, 0.08, 0.04, false);
        lamp.castShadow = false;
      }
      add(parent, "box", "woodDark", 1.1, 0.78, -0.8, 2.8, 0.12, 1.2);
    } else if (kind === "manager") {
      add(parent, "box", "rugWarm", 0, 0.025, 0, 5.2, 0.03, 3.8, false);
      add(parent, "box", "woodDark", 0, 0.8, -1.4, 3.3, 0.12, 1.35);
      monitor(parent, -0.5, 1.32, -1.85, 1.1, false);
      add(parent, "box", "paper", 0.9, 0.9, -1.2, 0.5, 0.04, 0.7, false);
      add(parent, "box", "chair", 0, 0.48, 0.15, 0.7, 0.12, 0.7);
      plant(parent, 2.4, -2, 1.2);
    } else if (kind === "clinic") {
      add(parent, "box", "paper", -0.2, 0.45, -1, 2.4, 0.4, 1.1);
      add(parent, "box", "cushion", -0.7, 0.7, -1.15, 0.7, 0.12, 0.45, false);
      add(parent, "box", "metal", 1.8, 0.7, -1.6, 0.7, 1.3, 0.45);
      plant(parent, -2.2, 0.6, 0.85);
    } else if (kind === "writing") {
      add(parent, "box", "wood", 0, 0.78, -1.3, 2.3, 0.1, 1.05);
      monitor(parent, 0, 1.22, -1.65, 0.8, false);
      add(parent, "box", "paper", 0.85, 0.88, -1.15, 0.35, 0.03, 0.5, false);
      plant(parent, 2, -1.6, 0.8);
    } else if (kind === "claims" || kind === "property" || kind === "project") {
      add(parent, "box", "wood", 0, 0.78, -1.2, kind === "project" ? 4.2 : 2.8, 0.1, 1.15);
      monitor(parent, -0.7, 1.22, -1.55, 0.85, false);
      if (kind !== "claims") monitor(parent, 0.9, 1.22, -1.55, 0.85, false);
      add(parent, "box", "woodDark", 2.3, 0.7, -2.1, 0.8, 1.3, 0.45);
    } else {
      add(parent, "box", "wood", 0, 0.78, -1.25, 4.8, 0.1, 1.2);
      add(parent, "box", "woodDark", -2.2, 0.38, -1.7, 0.1, 0.76, 0.1);
      add(parent, "box", "woodDark", 2.2, 0.38, -1.7, 0.1, 0.76, 0.1);
      add(parent, "box", "woodDark", -2.2, 0.38, -0.8, 0.1, 0.76, 0.1);
      add(parent, "box", "woodDark", 2.2, 0.38, -0.8, 0.1, 0.76, 0.1);
      monitor(parent, -1.5, 1.25, -1.65, 0.95, false);
      monitor(parent, 0.2, 1.25, -1.65, 0.95, false);
      monitor(parent, 1.7, 1.25, -1.65, 0.8, true);
      add(parent, "box", "chair", -1.5, 0.46, 0.05, 0.5, 0.1, 0.5, false);
      add(parent, "box", "chair", 0.4, 0.46, 0.05, 0.5, 0.1, 0.5, false);
    }
    pendant(parent, 0.2, 0.2);
    if (kind === "desk" || kind === "project") pendant(parent, -2.2, 0.4);
  }

  function shell(bounds) {
    const { minX, maxX, minZ, maxZ } = bounds;
    const width = maxX - minX;
    const depth = maxZ - minZ;
    const floor = add(world, "box", "floor", (minX + maxX) / 2, -0.08, (minZ + maxZ) / 2, width + 1.4, 0.16, depth + 1.4);
    floor.receiveShadow = true;
    woodMap.repeat.set(width / 4, depth / 4);
    const wallH = 3.7;
    const midX = (minX + maxX) / 2;
    add(world, "box", "wall", minX - 0.18, wallH / 2, (minZ + maxZ) / 2, 0.28, wallH, depth + 0.5);
    add(world, "box", "wall", midX, 0.42, minZ - 0.12, width + 0.5, 0.84, 0.28);
    add(world, "box", "wall", midX, 3.42, minZ - 0.12, width + 0.5, 0.56, 0.28);
    const panes = Math.max(4, Math.round(width / 3.4));
    const span = width / panes;
    for (let i = 0; i <= panes; i += 1) {
      const x = minX + span * i;
      add(world, "box", "trim", x, 2.05, minZ + 0.02, 0.16, 2.15, 0.22);
    }
    for (let i = 0; i < panes; i += 1) {
      const x = minX + span * (i + 0.5);
      const glass = add(world, "box", "glass", x, 2.05, minZ + 0.06, span - 0.22, 1.95, 0.04, false);
      glass.castShadow = false;
    }
    const city = add(world, "plane", "wall", midX, 2.15, minZ - 1.15, width + 10, 4.6, 1, false);
    city.material = cityMat;
    city.castShadow = false;
    const rightPanes = Math.max(3, Math.round(depth / 4.2));
    const rspan = depth / rightPanes;
    add(world, "box", "wall", maxX + 0.12, 0.42, (minZ + maxZ) / 2, 0.24, 0.84, depth);
    add(world, "box", "wall", maxX + 0.12, 3.42, (minZ + maxZ) / 2, 0.24, 0.56, depth);
    for (let i = 0; i <= rightPanes; i += 1) {
      add(world, "box", "trim", maxX + 0.02, 2.05, minZ + rspan * i, 0.2, 2.15, 0.14);
    }
    for (let i = 0; i < rightPanes; i += 1) {
      const glass = add(world, "box", "glass", maxX + 0.08, 2.05, minZ + rspan * (i + 0.5), 0.04, 1.9, rspan - 0.2, false);
      glass.castShadow = false;
    }
    const citySide = add(world, "plane", "wall", maxX + 1.8, 2.15, (minZ + maxZ) / 2, depth + 8, 4.6, 1, false);
    citySide.material = cityMat;
    citySide.rotation.y = -Math.PI / 2;
    citySide.castShadow = false;
    plant(world, minX + 1.1, maxZ - 1.2, 1.3);
    plant(world, maxX - 1.2, minZ + 1.3, 1.15);
  }

  function botSlots(count) {
    const cols = Math.min(count, 5);
    const spacing = Math.min(2.9, (CELL_W - 1.8) / Math.max(1, cols));
    const slots = [];
    for (let i = 0; i < count; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const rowCount = Math.min(cols, count - row * cols);
      slots.push({
        x: (col - (rowCount - 1) / 2) * spacing,
        z: 0.7 + row * 3.05,
      });
    }
    return slots;
  }

  function markRoom(zone, room, kind) {
    const rugMat = new THREE.MeshStandardMaterial({
      color: RUG_COLOR[kind] || 0x5c4636,
      roughness: 0.94,
    });
    rugMat.userData.unique = true;
    const rug = new THREE.Mesh(geos.box, rugMat);
    rug.scale.set(CELL_W - 0.7, 0.045, CELL_D - 0.7);
    rug.position.y = 0.035;
    rug.receiveShadow = true;
    zone.add(rug);
    const plaque = document.createElement("canvas");
    plaque.width = 512;
    plaque.height = 128;
    const context = plaque.getContext("2d");
    context.clearRect(0, 0, 512, 128);
    context.fillStyle = "rgba(10, 12, 18, 0.78)";
    context.fillRect(24, 28, 464, 72);
    context.fillStyle = "#f6f2ea";
    context.font = "600 40px ui-sans-serif, system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(Array.from(String(room)).slice(0, 28).join(""), 256, 66);
    const texture = new THREE.CanvasTexture(plaque);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.userData.unique = true;
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
    material.userData.unique = true;
    const label = new THREE.Mesh(geos.plane, material);
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, 0.07, -CELL_D * 0.36);
    label.scale.set(3.6, 0.9, 1);
    zone.add(label);
  }

  function partitions(cols, rows, originX, originZ) {
    const height = 1.15;
    for (let col = 1; col < cols; col += 1) {
      const x = originX + (col - 0.5) * CELL_W;
      for (let row = 0; row < rows; row += 1) {
        const z = originZ + row * CELL_D;
        add(world, "box", "trim", x, height / 2, z - 1.15, 0.1, height, CELL_D * 0.34);
        add(world, "box", "trim", x, height / 2, z + 1.15, 0.1, height, CELL_D * 0.34);
        const glass = add(world, "box", "glass", x, height * 0.72, z - 1.15, 0.04, height * 0.4, CELL_D * 0.3, false);
        glass.castShadow = false;
        const glassB = add(world, "box", "glass", x, height * 0.72, z + 1.15, 0.04, height * 0.4, CELL_D * 0.3, false);
        glassB.castShadow = false;
      }
    }
    for (let row = 1; row < rows; row += 1) {
      const z = originZ + (row - 0.5) * CELL_D;
      for (let col = 0; col < cols; col += 1) {
        const x = originX + col * CELL_W;
        add(world, "box", "trim", x - 1.35, height / 2, z, CELL_W * 0.32, height, 0.1);
        add(world, "box", "trim", x + 1.35, height / 2, z, CELL_W * 0.32, height, 0.1);
        const glass = add(world, "box", "glass", x - 1.35, height * 0.72, z, CELL_W * 0.28, height * 0.4, 0.04, false);
        glass.castShadow = false;
        const glassB = add(world, "box", "glass", x + 1.35, height * 0.72, z, CELL_W * 0.28, height * 0.4, 0.04, false);
        glassB.castShadow = false;
      }
    }
  }

  function frameOf(shape) {
    if (shape === "hexagon") return "hex";
    if (shape === "rounded_square" || shape === "pill") return "squircle";
    if (shape === "triangle" || shape === "star4") return "diamond";
    return "circle";
  }

  function traceFrame(g, frame, radius) {
    const cx = 128;
    const cy = 128;
    g.beginPath();
    if (frame === "hex") {
      for (let i = 0; i < 6; i += 1) {
        const angle = (Math.PI / 180) * (60 * i - 30);
        const x = cx + radius * Math.cos(angle);
        const y = cy + radius * Math.sin(angle);
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
    } else if (frame === "squircle") {
      g.roundRect(cx - radius, cy - radius, radius * 2, radius * 2, radius * 0.38);
    } else if (frame === "diamond") {
      g.moveTo(cx, cy - radius);
      g.lineTo(cx + radius, cy);
      g.lineTo(cx, cy + radius);
      g.lineTo(cx - radius, cy);
      g.closePath();
    } else {
      g.arc(cx, cy, radius, 0, Math.PI * 2);
    }
  }

  function paintToken(source, color, frame, letters) {
    const canvasFace = document.createElement("canvas");
    canvasFace.width = 256;
    canvasFace.height = 256;
    const g = canvasFace.getContext("2d");
    g.clearRect(0, 0, 256, 256);
    traceFrame(g, frame, 118);
    g.fillStyle = color;
    g.fill();
    g.save();
    traceFrame(g, frame, 104);
    g.clip();
    if (source) g.drawImage(source, 24, 24, 208, 208);
    else {
      g.fillStyle = color;
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = "#1a140f";
      g.font = "700 84px ui-sans-serif, system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(letters || "?", 128, 134);
    }
    g.restore();
    const texture = new THREE.CanvasTexture(canvasFace);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.userData.unique = true;
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      alphaTest: 0.2,
      side: THREE.DoubleSide,
    });
    material.userData.unique = true;
    return material;
  }

  function initials(name) {
    const parts = String(name).split(/\s+/).filter(Boolean);
    const raw = parts.length > 1 ? `${parts[0][0]}${parts[parts.length - 1][0]}` : String(name).slice(0, 2);
    const clean = Array.from(raw).filter((ch) => /[\p{L}\p{N}]/u.test(ch)).join("");
    return (clean || "?").toUpperCase();
  }

  function makeToken(parent, name, look, link, slot) {
    const color = look?.color || "#9aa0a6";
    const frame = "circle";
    const group = new THREE.Group();
    group.position.set(slot.x, 0, slot.z);
    const disc = add(group, "circle", "shadow", 0, 0.03, 0, 0.7, 0.7, 1, false);
    disc.rotation.x = -Math.PI / 2;
    const standMat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.08 });
    standMat.userData.unique = true;
    const stand = new THREE.Mesh(geos.cyl, standMat);
    stand.scale.set(0.34, 0.42, 0.34);
    stand.position.y = 0.22;
    stand.castShadow = true;
    group.add(stand);
    const face = new THREE.Mesh(geos.plane, paintToken(null, color, frame, initials(name)));
    face.position.y = FACE_Y;
    face.scale.set(FACE_S, FACE_S, 1);
    face.castShadow = false;
    group.add(face);
    const ringMat = new THREE.MeshBasicMaterial({ color: STATUS_COLOR.unknown, side: THREE.DoubleSide });
    ringMat.userData.unique = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.47, 0.58, 48), ringMat);
    ring.geometry.userData.unique = true;
    ring.position.y = FACE_Y;
    ring.scale.set(FACE_S, FACE_S, 1);
    group.add(ring);
    const safeLink = isSafeChatLink(link) ? link : "";
    for (const part of [stand, face, ring]) {
      part.userData.botName = name;
      part.userData.link = safeLink;
      pickables.push(part);
    }
    parent.add(group);
    const label = document.createElement(safeLink ? "a" : "div");
    label.className = "token-label";
    if (safeLink) {
      label.href = safeLink;
      label.rel = "noopener";
    }
    const nameEl = document.createElement("strong");
    const stepEl = document.createElement("span");
    nameEl.textContent = name;
    label.append(nameEl, stepEl);
    label.hidden = true;
    labelRoot.append(label);
    const token = { name, room: "", group, face, ring, ringMat, standMat, label, nameEl, stepEl, phase: name.length, working: false, step: "" };
    tokens.push(token);
      if (look?.avatar) {
      loader.load(look.avatar, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        const previous = face.material;
        face.material = paintToken(texture.image, color, frame, initials(name));
        previous.map?.dispose();
        previous.dispose();
        texture.dispose();
      });
    }
    return token;
  }

  function disposeWorld() {
    world.traverse((obj) => {
      if (obj.geometry?.userData?.unique) obj.geometry.dispose();
      const material = obj.material;
      if (material?.userData?.unique) {
        material.map?.dispose();
        material.dispose();
      }
    });
    world.clear();
    labelRoot.replaceChildren();
    tokens = [];
    pickables = [];
    zones = [];
  }

  function rebuild(next) {
    disposeWorld();
    const groups = groupRoster(next);
    const count = Math.max(1, groups.length);
    const cols = Math.min(4, count);
    const rows = Math.ceil(count / cols);
    const originX = -((cols - 1) * CELL_W) / 2;
    const originZ = -((rows - 1) * CELL_D) / 2;
    groups.forEach(([room, names], index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = originX + col * CELL_W;
      const z = originZ + row * CELL_D;
      const zone = new THREE.Group();
      zone.position.set(x, 0, z);
      const kind = roomKind(room);
      markRoom(zone, room, kind);
      furnish(zone, kind);
      const slots = botSlots(names.length);
      for (let i = 0; i < names.length; i += 1) {
        const name = names[i];
        const token = makeToken(zone, name, next.looks[name], next.chat[name], slots[i]);
        token.room = room;
      }
      world.add(zone);
      zones.push({ room, x, z });
    });
    partitions(cols, rows, originX, originZ);
    const minX = originX - CELL_W / 2 - 1.4;
    const maxX = originX + (cols - 1) * CELL_W + CELL_W / 2 + 1.4;
    const minZ = originZ - CELL_D / 2 - 1.8;
    const maxZ = originZ + (rows - 1) * CELL_D + CELL_D / 2 + 1.5;
    shell({ minX, maxX, minZ, maxZ });
    target.set(0, 1.05, 0);
    radius = Math.max(widthSpan(minX, maxX, minZ, maxZ) * 0.9, 26);
    displayRadius = radius;
    displayTarget.copy(target);
    sun.shadow.camera.left = minX - 4;
    sun.shadow.camera.right = maxX + 4;
    sun.shadow.camera.top = maxZ + 4;
    sun.shadow.camera.bottom = minZ - 4;
    sun.shadow.camera.updateProjectionMatrix();
  }

  function widthSpan(minX, maxX, minZ, maxZ) {
    return Math.max(maxX - minX, maxZ - minZ) * 0.92;
  }

  function patch(next, now) {
    for (const token of tokens) {
      const entry = next.status[token.name];
      const status = entry?.status || "unknown";
      const color = STATUS_COLOR[status] || STATUS_COLOR.unknown;
      token.ringMat.color.set(color);
      const fade = entry ? idleOpacity(status, entry.time, now) : 1;
      token.group.traverse((obj) => {
        if (obj.material && obj.material.userData?.unique && obj.material.opacity !== undefined) {
          obj.material.transparent = fade < 0.98;
          obj.material.opacity = fade;
        }
      });
      token.working = status === "working";
      token.step = entry?.step || "";
      token.nameEl.textContent = token.name;
      token.stepEl.textContent = token.step;
      token.label.classList.toggle("is-work", token.working);
    }
  }

  function sync(next, options = {}) {
    state = next;
    if (options.selected) focusName = options.selected;
    if (options.structural || !zones.length) rebuild(next);
    if (options.focus) focus(options.focus, true);
    patch(next, Date.now());
  }

  function focus(room, instant) {
    const zone = zones.find((item) => item.room === room);
    if (!zone) return;
    focusName = room;
    target.set(zone.x, 1.1, zone.z);
    radius = 22;
    if (instant) {
      displayTarget.copy(target);
      displayRadius = radius;
    }
  }

  function animate() {
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    if (tour) theta += dt * 0.12;
    displayTarget.lerp(target, 0.08);
    displayRadius += (radius - displayRadius) * 0.08;
    placeCamera();
    for (const token of tokens) {
      const bob = Math.sin(t * 1.8 + token.phase) * 0.05;
      token.face.position.y = FACE_Y + bob;
      token.ring.position.y = FACE_Y + bob;
      token.face.lookAt(camera.position);
      token.ring.lookAt(camera.position);
    }
    renderer.render(scene, camera);
    layoutLabels();
  }

  function layoutLabels() {
    world.updateMatrixWorld(true);
    const width = window.innerWidth;
    const height = window.innerHeight;
    const pending = [];
    for (const token of tokens) {
      token.face.getWorldPosition(tmp);
      tmp.y -= FACE_S * 0.5;
      tmp.project(camera);
      if (tmp.z > 1) {
        token.label.hidden = true;
        continue;
      }
      const showStep = hover === token.name || (focusName && token.room === focusName);
      pending.push({
        token,
        showStep,
        x: (tmp.x * 0.5 + 0.5) * width,
        y: (-tmp.y * 0.5 + 0.5) * height,
        priority: (hover === token.name ? 100 : 0) + (token.room === focusName ? 40 : 0) + (token.working ? 12 : 0),
      });
    }
    for (const item of pending) {
      const el = item.token.label;
      el.hidden = false;
      el.classList.toggle("show-step", item.showStep && !!item.token.step);
      el.style.transform = `translate(${item.x}px, ${item.y}px) translate(-50%, 0)`;
    }
    const measured = pending.map((item) => {
      const rect = item.token.label.getBoundingClientRect();
      return { ...item, box: { x: rect.left, y: rect.top, w: rect.width, h: rect.height } };
    });
    measured.sort((a, b) => b.priority - a.priority);
    const placed = [];
    for (const item of measured) {
      let box = item.box;
      let fits = box.w > 0 && !placed.some((other) => overlaps(other, box));
      if (!fits) {
        const nudged = { x: box.x, y: box.y + box.h + 4, w: box.w, h: box.h };
        if (!placed.some((other) => overlaps(other, nudged))) {
          box = nudged;
          fits = true;
          item.token.label.style.transform = `translate(${item.x}px, ${item.y + box.h + 4}px) translate(-50%, 0)`;
        }
      }
      if (!fits) {
        item.token.label.hidden = true;
        continue;
      }
      placed.push(box);
      item.token.label.hidden = false;
    }
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pickables, false);
    return hits[0]?.object?.userData || null;
  }

  canvas.addEventListener("pointerdown", (event) => {
    dragging = true;
    moved = false;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (dragging) {
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      if (Math.hypot(dx, dy) > 3) {
        moved = true;
        tour = false;
      }
      theta -= dx * 0.005;
      phi = Math.min(1.25, Math.max(0.55, phi + dy * 0.0035));
      lastX = event.clientX;
      lastY = event.clientY;
      return;
    }
    const data = pick(event);
    const name = data?.botName || "";
    if (name !== hover) {
      hover = name;
      canvas.style.cursor = data?.link ? "pointer" : "grab";
      if (state) patch(state, Date.now());
    }
  });
  canvas.addEventListener("pointerup", (event) => {
    dragging = false;
    if (!moved) {
      const data = pick(event);
      if (data?.link && isSafeChatLink(data.link)) window.location.assign(data.link);
    }
  });
  canvas.addEventListener("pointerleave", () => {
    hover = "";
    if (state) patch(state, Date.now());
  });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    radius = Math.min(78, Math.max(12, radius * (1 + Math.sign(event.deltaY) * 0.08)));
  }, { passive: false });

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) renderer.setAnimationLoop(null);
    else renderer.setAnimationLoop(animate);
  });

  applyMode("night");
  resize();
  renderer.setAnimationLoop(animate);

  return {
    sync,
    focus,
    setMode: applyMode,
    setTour(on) { tour = !!on; },
    resize,
  };
}

function woodTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.fillStyle = "#c79662";
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 7) {
    g.strokeStyle = y % 28 === 0 ? "rgba(80,42,18,0.28)" : "rgba(90,48,20,0.12)";
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(70, y + 4, 150, y - 3, 256, y + 1);
    g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function radialTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  const gradient = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  gradient.addColorStop(0, "rgba(0,0,0,0.55)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gradient;
  g.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}

function chartTexture(stroke) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 144;
  const g = canvas.getContext("2d");
  g.fillStyle = "#07141c";
  g.fillRect(0, 0, 256, 144);
  g.strokeStyle = "rgba(255,255,255,0.08)";
  g.lineWidth = 1;
  for (let y = 20; y < 144; y += 24) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y);
    g.stroke();
  }
  g.strokeStyle = stroke;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(8, 100);
  for (let x = 8; x <= 248; x += 18) {
    const y = 78 + Math.sin(x * 0.07) * 28 + Math.cos(x * 0.03) * 10;
    g.lineTo(x, y);
  }
  g.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function daySkyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const g = canvas.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, "#8ec8f2");
  sky.addColorStop(0.55, "#d7eeff");
  sky.addColorStop(1, "#f4efe4");
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 512);
  g.fillStyle = "rgba(255,255,255,0.85)";
  for (let i = 0; i < 8; i += 1) {
    const x = 40 + i * 130;
    const y = 50 + (i % 3) * 36;
    g.beginPath();
    g.ellipse(x, y, 70, 22, 0, 0, Math.PI * 2);
    g.ellipse(x + 40, y + 6, 48, 18, 0, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 28; i += 1) {
    const bw = 36 + (i * 19) % 50;
    const bh = 40 + (i * 29) % 90;
    const x = (i * 53) % 1000;
    g.fillStyle = i % 2 === 0 ? "#d5dde6" : "#c5d0dc";
    g.fillRect(x, 512 - bh, bw, bh);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function cityTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const g = canvas.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, "#10182c");
  sky.addColorStop(1, "#070910");
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 46; i += 1) {
    const bw = 28 + ((i * 37) % 70);
    const bh = 90 + ((i * 53) % 260);
    const x = (i * 47) % 1000;
    g.fillStyle = i % 3 === 0 ? "#121826" : "#0d121c";
    g.fillRect(x, 512 - bh, bw, bh);
    for (let wy = 512 - bh + 10; wy < 500; wy += 16) {
      for (let wx = x + 6; wx < x + bw - 8; wx += 11) {
        if (((wx * 13 + wy * 7 + i) % 5) === 0) continue;
        g.fillStyle = ((wx + wy + i) % 9) === 0 ? "#f0c36a" : "#9ec9ea";
        g.globalAlpha = 0.85;
        g.fillRect(wx, wy, 4, 7);
        g.globalAlpha = 1;
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
