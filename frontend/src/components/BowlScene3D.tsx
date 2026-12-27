import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { NoodleBase, Topping } from '../types/menu';

interface BowlScene3DProps {
  selectedNoodle?: NoodleBase;
  selectedToppings: Topping[];
  spicyLevel: number;
}

interface AnimatedToppingEntry {
  id: string;
  group: THREE.Group;
  targetPos: THREE.Vector3;
  startTime: number;
  delay: number;
}

function getVariantPalette(slug?: string) {
  switch (slug) {
    case 'mie-jebew-mentai':
      return {
        bowlColor: 0xf5f5f4,
        rimColor: 0x1d4ed8,
        noodleColor: 0xf7d060,
        sauceColor: 0xffb5a7,
        accentColor: 0xff6b4a,
        isMentai: true,
        isKwetiau: false,
      };
    case 'mie-bangladesh':
      return {
        bowlColor: 0xf5f5f4,
        rimColor: 0x991b1b,
        noodleColor: 0xf3b33d,
        sauceColor: 0xb93822,
        accentColor: 0xf59e0b,
        isMentai: false,
        isKwetiau: false,
      };
    case 'mie-kwetiau-chicken-chilioil':
    default:
      return {
        bowlColor: 0xf5f5f4,
        rimColor: 0x1e3a8a,
        noodleColor: 0xfef3c7,
        sauceColor: 0xc81e1e,
        accentColor: 0xef4444,
        isMentai: false,
        isKwetiau: true,
      };
  }
}

function createProceduralToppingMesh(slug: string, index: number): THREE.Group {
  const group = new THREE.Group();

  if (slug.includes('ayam') || slug.includes('chicken')) {
    const bodyGeo = new THREE.CapsuleGeometry(0.16, 0.28, 10, 16);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.55,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.rotation.set(0.35, index * 0.5, 0.85);

    const boneGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.2, 10);
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.4,
    });
    const bone = new THREE.Mesh(boneGeo, boneMat);
    bone.position.set(-0.22, -0.06, 0);
    bone.rotation.z = 0.85;

    group.add(body, bone);
  } else if (slug.includes('pangsit')) {
    const geo = new THREE.ConeGeometry(0.22, 0.28, 4);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.42,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.set(0.2, index * 0.6, 0.22);
    group.add(mesh);
  } else if (slug.includes('telur')) {
    const whiteGeo = new THREE.CylinderGeometry(0.28, 0.31, 0.05, 28);
    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xfafaf9,
      roughness: 0.22,
    });
    const whiteMesh = new THREE.Mesh(whiteGeo, whiteMat);

    const yolkGeo = new THREE.SphereGeometry(0.125, 22, 18);
    const yolkMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.14,
    });
    const yolkMesh = new THREE.Mesh(yolkGeo, yolkMat);
    yolkMesh.position.y = 0.045;

    group.add(whiteMesh, yolkMesh);
  } else if (slug.includes('bakso')) {
    const geo = new THREE.SphereGeometry(0.17, 22, 18);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xa14912,
      roughness: 0.32,
    });
    group.add(new THREE.Mesh(geo, mat));
  } else if (slug.includes('ceker')) {
    const geo = new THREE.CapsuleGeometry(0.095, 0.2, 8, 14);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x881337,
      roughness: 0.28,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.set(0.45 + index * 0.25, 0.35, 0.72);
    group.add(mesh);
  } else {
    const geo = new THREE.DodecahedronGeometry(0.17, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.32,
    });
    group.add(new THREE.Mesh(geo, mat));
  }

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return group;
}

function disposeGroupChildren(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
  }
}

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function BowlScene3D({
  selectedNoodle,
  selectedToppings,
  spicyLevel,
}: BowlScene3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const baseGroupRef = useRef<THREE.Group | null>(null);
  const toppingsGroupRef = useRef<THREE.Group | null>(null);
  const animatedToppingsRef = useRef<AnimatedToppingEntry[]>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf5f0e8);

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 2.55, 4.1);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.minDistance = 2.1;
    controls.maxDistance = 8.0;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.target.set(0, 0.45, 0);

    // Pencahayaan terang bersih ala food studio
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.95);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
    keyLight.position.set(3.2, 6.5, 3.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xfde68a, 0.65);
    fillLight.position.set(-3.5, 3.5, -2.5);
    scene.add(fillLight);

    // Alas meja terang hangat
    const tableGeo = new THREE.CylinderGeometry(3.2, 3.35, 0.18, 56);
    const tableMat = new THREE.MeshStandardMaterial({
      color: 0xe7dfd3,
      roughness: 0.78,
      metalness: 0.03,
    });
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.position.y = -0.35;
    tableMesh.receiveShadow = true;
    scene.add(tableMesh);

    const baseGroup = new THREE.Group();
    const toppingsGroup = new THREE.Group();
    baseGroupRef.current = baseGroup;
    toppingsGroupRef.current = toppingsGroup;
    scene.add(baseGroup, toppingsGroup);

    const dropDuration = 0.55;
    let frameId = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const now = performance.now() / 1000;

      // Animasi masuk topping satu per satu ke posisi akhirnya
      for (const entry of animatedToppingsRef.current) {
        const elapsed = now - entry.startTime - entry.delay;
        if (elapsed <= 0) {
          entry.group.visible = false;
          continue;
        }
        entry.group.visible = true;
        const rawT = Math.min(1, elapsed / dropDuration);
        const eased = easeOutBack(rawT);
        const startY = entry.targetPos.y + 1.35;

        entry.group.position.set(
          entry.targetPos.x,
          startY + (entry.targetPos.y - startY) * eased,
          entry.targetPos.z,
        );
        const scale = 0.5 + 0.5 * Math.min(1, eased);
        entry.group.scale.setScalar(scale);
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // Render mangkuk + mie dasar (hanya berubah saat varian atau level pedas berubah)
  useEffect(() => {
    const baseGroup = baseGroupRef.current;
    if (!baseGroup) return;

    disposeGroupChildren(baseGroup);

    const palette = getVariantPalette(selectedNoodle?.slug);
    const spiceRatio = Math.min(1, Math.max(0, spicyLevel / 5));

    // Mangkuk keramik putih dengan garis pinggir khas
    const bowlPoints = [
      new THREE.Vector2(0.01, -0.25),
      new THREE.Vector2(0.76, -0.25),
      new THREE.Vector2(1.26, 0.25),
      new THREE.Vector2(1.44, 0.86),
      new THREE.Vector2(1.34, 0.89),
      new THREE.Vector2(1.13, 0.28),
      new THREE.Vector2(0.01, 0.14),
    ];
    const bowlGeo = new THREE.LatheGeometry(bowlPoints, 48);
    const bowlMat = new THREE.MeshStandardMaterial({
      color: palette.bowlColor,
      roughness: 0.28,
      metalness: 0.05,
    });
    const bowlMesh = new THREE.Mesh(bowlGeo, bowlMat);
    bowlMesh.castShadow = true;
    bowlMesh.receiveShadow = true;
    baseGroup.add(bowlMesh);

    const rimGeo = new THREE.TorusGeometry(1.38, 0.022, 12, 48);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({
      color: palette.rimColor,
      roughness: 0.35,
    });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.y = 0.87;
    baseGroup.add(rimMesh);

    // Saus / kuah
    const baseSauce = new THREE.Color(palette.sauceColor);
    const spicyRed = new THREE.Color(0xdc2626);
    const blendedSauce = baseSauce.clone().lerp(spicyRed, spiceRatio * 0.65);

    const sauceGeo = new THREE.CylinderGeometry(1.12, 1.0, 0.16, 40);
    const sauceMat = new THREE.MeshStandardMaterial({
      color: blendedSauce,
      roughness: 0.2,
      metalness: 0.04,
    });
    const sauceMesh = new THREE.Mesh(sauceGeo, sauceMat);
    sauceMesh.position.y = 0.42;
    sauceMesh.receiveShadow = true;
    baseGroup.add(sauceMesh);

    // Helai mie / kwetiau berlekuk
    const noodleMat = new THREE.MeshStandardMaterial({
      color: palette.noodleColor,
      roughness: 0.3,
    });
    const strandCount = 18;
    const tubeRadius = palette.isKwetiau ? 0.045 : 0.032;

    for (let s = 0; s < strandCount; s++) {
      const baseAngle = (s / strandCount) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let p = 0; p < 7; p++) {
        const t = p / 6;
        const r =
          0.12 +
          Math.sin(t * Math.PI * 1.4 + s * 0.9) * 0.38 +
          (s % 3) * 0.13;
        const a = baseAngle + (t - 0.5) * 1.45;
        const y =
          0.49 +
          Math.sin(t * Math.PI * 2 + s * 0.65) * 0.075 +
          (p === 3 ? 0.08 : 0);
        pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, tubeRadius, 8, false);
      const strand = new THREE.Mesh(tubeGeo, noodleMat);
      strand.castShadow = true;
      strand.receiveShadow = true;
      baseGroup.add(strand);
    }

    if (palette.isMentai) {
      const mentaiMat = new THREE.MeshStandardMaterial({
        color: 0xffcdb2,
        roughness: 0.25,
      });
      const torchMat = new THREE.MeshStandardMaterial({
        color: 0x9a3412,
        roughness: 0.45,
      });
      for (let m = 0; m < 6; m++) {
        const angle = (m / 6) * Math.PI * 2;
        const blobGeo = new THREE.SphereGeometry(0.16, 16, 12);
        blobGeo.scale(1.2, 0.42, 1.0);
        const blob = new THREE.Mesh(blobGeo, m % 2 === 0 ? mentaiMat : torchMat);
        blob.position.set(Math.cos(angle) * 0.42, 0.62, Math.sin(angle) * 0.42);
        baseGroup.add(blob);
      }
    }

    // Cabai & daun bawang sesuai level pedas
    const chiliCount = spicyLevel * 5;
    const chiliGeo = new THREE.SphereGeometry(0.036, 8, 8);
    const chiliMat = new THREE.MeshStandardMaterial({
      color: palette.accentColor,
      emissive: 0x7f1d1d,
      emissiveIntensity: spiceRatio * 0.4,
    });
    for (let c = 0; c < chiliCount; c++) {
      const a = (c / Math.max(1, chiliCount)) * Math.PI * 2 + c * 0.3;
      const r = 0.2 + ((c * 19) % 10) * 0.068;
      const chili = new THREE.Mesh(chiliGeo, chiliMat);
      chili.position.set(Math.cos(a) * r, 0.56, Math.sin(a) * r);
      baseGroup.add(chili);
    }
  }, [selectedNoodle, spicyLevel]);

  // Susun topping satu per satu saat daftar topping terpilih berubah
  useEffect(() => {
    const toppingsGroup = toppingsGroupRef.current;
    if (!toppingsGroup) return;

    disposeGroupChildren(toppingsGroup);
    animatedToppingsRef.current = [];

    const now = performance.now() / 1000;
    const loader = new GLTFLoader();

    selectedToppings.forEach((topping, idx) => {
      const targetPos = new THREE.Vector3(
        topping.posX || Math.cos(idx * 1.45) * 0.48,
        (topping.posY || 0.16) + 0.56,
        topping.posZ || Math.sin(idx * 1.45) * 0.48,
      );

      const meshGroup = createProceduralToppingMesh(topping.slug, idx);
      meshGroup.position.set(targetPos.x, targetPos.y + 1.35, targetPos.z);
      meshGroup.visible = false;
      toppingsGroup.add(meshGroup);

      const entry: AnimatedToppingEntry = {
        id: topping.id,
        group: meshGroup,
        targetPos,
        startTime: now,
        delay: idx * 0.16,
      };
      animatedToppingsRef.current.push(entry);

      if (topping.model3dUrl && topping.model3dUrl.endsWith('.glb')) {
        loader.load(
          topping.model3dUrl,
          (gltf) => {
            const currentIdx = toppingsGroup.children.indexOf(meshGroup);
            if (currentIdx === -1) return;

            toppingsGroup.remove(meshGroup);
            const customModel = gltf.scene;
            customModel.position.copy(meshGroup.position);
            customModel.scale.copy(meshGroup.scale);
            customModel.visible = meshGroup.visible;
            customModel.traverse((child) => {
              if ((child as THREE.Mesh).isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
              }
            });
            toppingsGroup.add(customModel);
            entry.group = customModel;
          },
          undefined,
          () => {
            // Gunakan fallback prosedural jika file .glb belum tersedia
          },
        );
      }
    });
  }, [selectedToppings]);

  return (
    <div
      ref={containerRef}
      className="w-full h-[380px] md:h-[460px] rounded-2xl overflow-hidden border border-stone-300/80 bg-[#f5f0e8]"
      title="Drag untuk memutar mangkuk 3D, scroll untuk zoom"
    />
  );
}