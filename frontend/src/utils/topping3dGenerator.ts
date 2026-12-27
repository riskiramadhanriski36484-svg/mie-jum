import * as THREE from 'three';

const cache = new Map<string, string>();
let sharedRenderer: THREE.WebGLRenderer | null = null;

function getSharedRenderer(): THREE.WebGLRenderer | null {
  if (typeof window === 'undefined') return null;
  if (sharedRenderer) return sharedRenderer;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(256, 256, false);
    renderer.setPixelRatio(1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);
    sharedRenderer = renderer;
    return renderer;
  } catch {
    return null;
  }
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Generates organic procedural food color + bump textures so 3D meshes
 * look like real seasoned food rather than smooth plastic shapes.
 */
function createFoodTexturePair(
  baseHex: string,
  fleckColors: string[],
  speckCount = 420,
  seed = 1,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let s = seed + 137;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < speckCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 1.2 + rand() * 5.2;
    const ry = 1.0 + rand() * 4.2;
    const rot = rand() * Math.PI;
    const col = fleckColors[Math.floor(rand() * fleckColors.length)];

    cCtx.save();
    cCtx.translate(x, y);
    cCtx.rotate(rot);
    cCtx.globalAlpha = 0.25 + rand() * 0.5;
    cCtx.fillStyle = col;
    cCtx.beginPath();
    cCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.restore();

    const bumpLum = Math.round(70 + rand() * 145);
    bCtx.save();
    bCtx.translate(x, y);
    bCtx.rotate(rot);
    bCtx.globalAlpha = 0.45;
    bCtx.fillStyle = `rgb(${bumpLum},${bumpLum},${bumpLum})`;
    bCtx.beginPath();
    bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.restore();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  return { map, bumpMap };
}

function buildCheeseMesh(group: THREE.Group) {
  const { map, bumpMap } = createFoodTexturePair(
    '#facc15',
    ['#fef08a', '#f59e0b', '#d97706', '#92400e'],
    340,
    11,
  );
  const cheeseMat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap,
    bumpScale: 0.035,
    roughness: 0.28,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
  });
  const torchMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    roughness: 0.55,
  });

  const poolGeo = new THREE.SphereGeometry(0.64, 28, 20);
  poolGeo.scale(1.18, 0.22, 0.96);
  group.add(new THREE.Mesh(poolGeo, cheeseMat));

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.2;
    const pts = [
      new THREE.Vector3(Math.cos(angle) * 0.14, 0.07, Math.sin(angle) * 0.14),
      new THREE.Vector3(
        Math.cos(angle + 0.4) * 0.42,
        0.14,
        Math.sin(angle + 0.4) * 0.42,
      ),
      new THREE.Vector3(
        Math.cos(angle + 0.75) * 0.68,
        0.02,
        Math.sin(angle + 0.75) * 0.68,
      ),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 18, 0.085, 10, false);
    group.add(new THREE.Mesh(tube, cheeseMat));
  }

  const spotOffsets = [
    [-0.22, 0.14, 0.12],
    [0.24, 0.13, -0.15],
    [0.05, 0.15, 0.24],
    [-0.08, 0.14, -0.22],
  ];
  for (const [x, y, z] of spotOffsets) {
    const sGeo = new THREE.SphereGeometry(0.095, 12, 10);
    sGeo.scale(1.25, 0.24, 0.95);
    const s = new THREE.Mesh(sGeo, torchMat);
    s.position.set(x, y, z);
    group.add(s);
  }
}

function buildMeatballMesh(group: THREE.Group) {
  // Textured realistic beef meatball surface (grain + pepper + broth sheen)
  const { map: outerMap, bumpMap: outerBump } = createFoodTexturePair(
    '#6e4f3a',
    ['#573b29', '#8a6850', '#442b1c', '#291a11', '#9c785f'],
    560,
    29,
  );
  const { map: innerMap, bumpMap: innerBump } = createFoodTexturePair(
    '#9a7a64',
    ['#7f604b', '#b3957f', '#604535', '#3d281c'],
    400,
    43,
  );

  const outerMat = new THREE.MeshPhysicalMaterial({
    map: outerMap,
    bumpMap: outerBump,
    bumpScale: 0.055,
    roughness: 0.46,
    clearcoat: 0.35,
    clearcoatRoughness: 0.32,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    map: innerMap,
    bumpMap: innerBump,
    bumpScale: 0.045,
    roughness: 0.58,
  });

  // 3 bakso urat mekar (each made of 4 slightly parted textured quarters + inner core, no boxy strip!)
  const positions = [
    [-0.36, 0.02, 0.18, 0.3],
    [0.35, 0.04, 0.2, -0.4],
    [0.0, 0.08, -0.35, 0.8],
  ];
  for (const [x, y, z, rotY] of positions) {
    const bakso = new THREE.Group();
    // Base lower hemisphere
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 22, 16, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58),
      outerMat,
    );
    base.scale.set(1.04, 0.86, 1.0);
    bakso.add(base);

    // 4 slightly flared top petals (bakso mekar) revealing grainy meat interior
    for (let q = 0; q < 4; q++) {
      const a = (q / 4) * Math.PI * 2;
      const petal = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 16, 12),
        q % 2 === 0 ? outerMat : innerMat,
      );
      petal.scale.set(0.92, 0.82, 0.92);
      petal.position.set(Math.cos(a) * 0.11, 0.11, Math.sin(a) * 0.11);
      bakso.add(petal);
    }

    // Center meaty crevice
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 10),
      innerMat,
    );
    core.position.y = 0.08;
    bakso.add(core);

    bakso.position.set(x, y, z);
    bakso.rotation.y = rotY;
    group.add(bakso);
  }
}

function buildSausageMesh(group: THREE.Group) {
  const { map: skinMap, bumpMap: skinBump } = createFoodTexturePair(
    '#991b1b',
    ['#7f1d1d', '#b91c1c', '#450a0a', '#dc2626'],
    320,
    51,
  );
  const { map: faceMap, bumpMap: faceBump } = createFoodTexturePair(
    '#f87171',
    ['#fca5a5', '#ef4444', '#fecaca', '#b91c1c'],
    320,
    67,
  );

  const skinMat = new THREE.MeshPhysicalMaterial({
    map: skinMap,
    bumpMap: skinBump,
    bumpScale: 0.03,
    roughness: 0.36,
    clearcoat: 0.45,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceMap,
    bumpMap: faceBump,
    bumpScale: 0.025,
    roughness: 0.45,
  });

  const slices = [
    [-0.32, 0.04, 0.18, 0.2],
    [0.12, 0.08, -0.22, -0.35],
    [0.36, 0.02, 0.22, 0.4],
    [-0.1, 0.12, 0.08, -0.15],
  ];
  for (const [x, y, z, tilt] of slices) {
    const slice = new THREE.Group();
    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.12, 22),
      skinMat,
    );
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.126, 22),
      faceMat,
    );
    slice.add(outer, inner);
    slice.position.set(x, y, z);
    slice.rotation.set(0.28 + tilt * 0.4, tilt, tilt * 0.5);
    group.add(slice);
  }
}

function buildShrimpMesh(group: THREE.Group) {
  const { map, bumpMap } = createFoodTexturePair(
    '#fb923c',
    ['#ea580c', '#fed7aa', '#c2410c', '#fff7ed'],
    320,
    73,
  );
  const shrimpMat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap,
    bumpScale: 0.03,
    roughness: 0.26,
    clearcoat: 0.68,
    clearcoatRoughness: 0.2,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xffedd5,
    roughness: 0.35,
  });

  const configs = [
    [-0.24, 0.06, 0.1, 0.4],
    [0.24, 0.08, -0.1, 2.7],
  ];
  for (const [x, y, z, rotY] of configs) {
    const s = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.115, 14, 22, Math.PI * 1.4),
      shrimpMat,
    );
    body.rotation.x = Math.PI / 2;
    s.add(body);
    for (let i = 0; i < 3; i++) {
      const a = 0.4 + i * 0.85;
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.118, 0.018, 8, 14),
        stripeMat,
      );
      band.position.set(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28);
      band.rotation.y = -a;
      s.add(band);
    }
    s.position.set(x, y, z);
    s.rotation.y = rotY;
    group.add(s);
  }
}

function buildMushroomMesh(group: THREE.Group) {
  const { map: capMap, bumpMap: capBump } = createFoodTexturePair(
    '#92400e',
    ['#78350f', '#b45309', '#d97706', '#451a03'],
    340,
    89,
  );
  const capMat = new THREE.MeshPhysicalMaterial({
    map: capMap,
    bumpMap: capBump,
    bumpScale: 0.04,
    roughness: 0.34,
    clearcoat: 0.5,
  });
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.55,
  });

  const spots = [
    [-0.28, 0.06, 0.15, 0.9],
    [0.26, 0.08, 0.18, 1.0],
    [0.0, 0.12, -0.24, 1.1],
  ];
  for (const [x, y, z, scale] of spots) {
    const m = new THREE.Group();
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(
        0.28 * scale,
        22,
        14,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.55,
      ),
      capMat,
    );
    cap.position.y = 0.1;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scale, 0.1 * scale, 0.22, 12),
      stemMat,
    );
    m.add(cap, stem);
    m.position.set(x, y, z);
    m.rotation.set(0.15, x * 2, z * 0.8);
    group.add(m);
  }
}

function buildNoriMesh(group: THREE.Group) {
  const { map, bumpMap } = createFoodTexturePair(
    '#14532d',
    ['#052e16', '#166534', '#064e3b'],
    280,
    97,
  );
  const noriMat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.03,
    roughness: 0.68,
    metalness: 0.05,
  });
  for (let i = 0; i < 9; i++) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.022, 0.082),
      noriMat,
    );
    const a = (i / 9) * Math.PI + (i % 2) * 0.3;
    strip.position.set(
      Math.cos(a) * 0.12,
      0.04 + (i % 3) * 0.03,
      Math.sin(a) * 0.12,
    );
    strip.rotation.set((i % 2) * 0.1, a, 0.06);
    group.add(strip);
  }
}

function buildChiliMesh(group: THREE.Group) {
  const redMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    roughness: 0.22,
    clearcoat: 0.8,
  });
  const seedMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    roughness: 0.4,
  });

  const rings = [
    [-0.3, 0.04, 0.2, 0.25],
    [0.25, 0.08, -0.22, -0.3],
    [0.02, 0.1, 0.12, 0.15],
    [0.34, 0.03, 0.24, -0.2],
  ];
  for (const [x, y, z, rot] of rings) {
    const r = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.055, 10, 18),
      redMat,
    );
    ring.rotation.x = Math.PI / 2;
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.03, 12),
      seedMat,
    );
    r.add(ring, core);
    r.position.set(x, y, z);
    r.rotation.set(rot, rot * 2, 0);
    group.add(r);
  }
}

function buildLimeMesh(group: THREE.Group) {
  const rindMat = new THREE.MeshPhysicalMaterial({
    color: 0x15803d,
    roughness: 0.35,
    clearcoat: 0.4,
  });
  const { map: pulpMap, bumpMap: pulpBump } = createFoodTexturePair(
    '#84cc16',
    ['#bef264', '#65a30d', '#a3e635'],
    220,
    109,
  );
  const pulpMat = new THREE.MeshPhysicalMaterial({
    map: pulpMap,
    bumpMap: pulpBump,
    bumpScale: 0.03,
    roughness: 0.22,
    clearcoat: 0.72,
  });
  const pithMat = new THREE.MeshStandardMaterial({
    color: 0xf7fee7,
    roughness: 0.5,
  });

  const outer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.52, 0.24, 28),
    rindMat,
  );
  const pith = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.5, 0.246, 28),
    pithMat,
  );
  const pulp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 0.252, 28),
    pulpMat,
  );
  group.add(outer, pith, pulp);
  group.rotation.x = 0.22;
}

function buildDumplingMesh(group: THREE.Group) {
  const { map: doughMap, bumpMap: doughBump } = createFoodTexturePair(
    '#f5e6c8',
    ['#e7d3ad', '#fff8eb', '#d6bc8b'],
    260,
    121,
  );
  const doughMat = new THREE.MeshPhysicalMaterial({
    map: doughMap,
    bumpMap: doughBump,
    bumpScale: 0.035,
    roughness: 0.36,
    clearcoat: 0.42,
  });
  const chiliGlazeMat = new THREE.MeshPhysicalMaterial({
    color: 0xb91c1c,
    roughness: 0.18,
    clearcoat: 0.8,
  });

  const positions = [
    [-0.3, 0.03, 0.16],
    [0.28, 0.05, 0.16],
    [0.0, 0.09, -0.28],
  ];
  for (const [x, y, z] of positions) {
    const d = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 22, 16),
      doughMat,
    );
    body.scale.set(1.12, 0.78, 1.0);
    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.18, 8),
      doughMat,
    );
    crown.position.y = 0.22;
    const glaze = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 10),
      chiliGlazeMat,
    );
    glaze.scale.set(1.3, 0.25, 1.1);
    glaze.position.set(0.06, 0.21, 0.06);
    d.add(body, crown, glaze);
    d.position.set(x, y, z);
    group.add(d);
  }
}

function buildGenericGourmetMesh(group: THREE.Group, key: string) {
  const palettes = [
    ['#d97706', ['#f59e0b', '#b45309', '#fde68a']],
    ['#9a3412', ['#c2410c', '#7c2d12', '#fb923c']],
    ['#65a30d', ['#84cc16', '#4d7c0f', '#bef264']],
    ['#eab308', ['#fde047', '#ca8a04', '#fef9c3']],
    ['#b91c1c', ['#ef4444', '#7f1d1d', '#fca5a5']],
  ] as const;
  const hash = hashString(key);
  const [base, flecks] = palettes[hash % palettes.length];
  const { map, bumpMap } = createFoodTexturePair(
    base,
    [...flecks],
    360,
    hash,
  );

  const mainMat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap,
    bumpScale: 0.045,
    roughness: 0.34,
    clearcoat: 0.5,
    clearcoatRoughness: 0.25,
  });

  const count = 6;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (hash % 5) * 0.2;
    const r = i === 0 ? 0 : 0.34;
    const geo = new THREE.DodecahedronGeometry(i === 0 ? 0.28 : 0.22, 1);
    geo.scale(1.1, 0.72, 0.96);
    const piece = new THREE.Mesh(geo, mainMat);
    piece.position.set(Math.cos(a) * r, i === 0 ? 0.12 : 0.04, Math.sin(a) * r);
    piece.rotation.set(i * 0.4, a, i * 0.2);
    group.add(piece);
  }
}

function buildTopping3DGroup(key: string): THREE.Group {
  const group = new THREE.Group();

  if (key.includes('keju') || key.includes('cheese') || key.includes('mozza')) {
    buildCheeseMesh(group);
  } else if (
    key.includes('bakso') ||
    key.includes('baso') ||
    key.includes('meatball')
  ) {
    buildMeatballMesh(group);
  } else if (key.includes('sosis') || key.includes('sausage')) {
    buildSausageMesh(group);
  } else if (
    key.includes('udang') ||
    key.includes('shrimp') ||
    key.includes('ebi')
  ) {
    buildShrimpMesh(group);
  } else if (
    key.includes('jamur') ||
    key.includes('enoki') ||
    key.includes('mushroom')
  ) {
    buildMushroomMesh(group);
  } else if (key.includes('nori') || key.includes('rumput')) {
    buildNoriMesh(group);
  } else if (
    key.includes('cabai') ||
    key.includes('cabe') ||
    key.includes('chili') ||
    key.includes('rawit')
  ) {
    buildChiliMesh(group);
  } else if (
    key.includes('jeruk') ||
    key.includes('limau') ||
    key.includes('nipis') ||
    key.includes('lime') ||
    key.includes('lemon')
  ) {
    buildLimeMesh(group);
  } else if (
    key.includes('dumpling') ||
    key.includes('dimsum') ||
    key.includes('siomay') ||
    key.includes('gyoza')
  ) {
    buildDumplingMesh(group);
  } else {
    buildGenericGourmetMesh(group, key);
  }

  return group;
}

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.bumpMap?.dispose();
        m.dispose();
      }
    }
  });
}

function render2DFallback(key: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const hash = hashString(key);
  const hues = [35, 18, 46, 95, 10];
  const hue = hues[hash % hues.length];

  const blobs = [
    [128, 128, 56],
    [92, 114, 38],
    [164, 118, 38],
    [114, 162, 36],
    [152, 158, 34],
  ];
  for (const [cx, cy, r] of blobs) {
    const grad = ctx.createRadialGradient(
      cx - r * 0.3,
      cy - r * 0.3,
      r * 0.1,
      cx,
      cy,
      r,
    );
    grad.addColorStop(0, `hsl(${hue}, 88%, 72%)`);
    grad.addColorStop(0.55, `hsl(${hue}, 82%, 48%)`);
    grad.addColorStop(1, `hsl(${hue}, 78%, 26%)`);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
  }
  return canvas.toDataURL('image/png');
}

export function getProcedural3DToppingImage(
  name = '',
  slug = '',
): string | null {
  const key = `${slug} ${name}`.trim().toLowerCase();
  if (!key) return null;

  const cached = cache.get(key);
  if (cached) return cached;

  const renderer = getSharedRenderer();
  if (!renderer) {
    const fallback = render2DFallback(key);
    if (fallback) cache.set(key, fallback);
    return fallback || null;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  camera.position.set(0, 1.82, 0.88);
  camera.lookAt(0, 0.04, 0);

  const ambient = new THREE.AmbientLight(0xffffff, 1.15);
  const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
  keyLight.position.set(1.8, 3.4, 2.0);
  const fillLight = new THREE.DirectionalLight(0xfde68a, 0.9);
  fillLight.position.set(-2.0, 2.0, -1.2);
  const rimLight = new THREE.DirectionalLight(0xffedd5, 0.8);
  rimLight.position.set(0.4, 1.5, -2.5);
  scene.add(ambient, keyLight, fillLight, rimLight);

  const group = buildTopping3DGroup(key);
  scene.add(group);

  renderer.render(scene, camera);
  const dataUrl = renderer.domElement.toDataURL('image/png');
  disposeGroup(group);

  cache.set(key, dataUrl);
  return dataUrl;
}
