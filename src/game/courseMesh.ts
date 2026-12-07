import * as THREE from 'three';
import { sfx } from './audio';
import type { MapDefinition, PlatformBlock } from './types';

interface CheckpointFlagVisual {
  checkpointNumber: number;
  flagPivot: THREE.Group;
  beaconMesh: THREE.Mesh;
  flagMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  worldPos: THREE.Vector3;
  popTimer: number;
  activated: boolean;
}

interface BouncePadVisual {
  blockId: number;
  cushionGroup: THREE.Group;
  springTimer: number;
}

interface SpeedPadVisual {
  blockId: number;
  strips: THREE.Mesh[];
  triggerTimer: number;
}

export interface CoinRuntimeState {
  index: number;
  x: number;
  baseY: number;
  z: number;
  collected: boolean;
}

export interface RuntimeBlockState {
  spec: PlatformBlock;
  group: THREE.Group;
  currentX: number;
  currentZ: number;
  deltaX: number;
  deltaZ: number;
  solid: boolean;
  disappearPhase: 'idle' | 'counting' | 'gone';
  disappearTimer: number;
  fadeMaterials: THREE.MeshStandardMaterial[];
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  rotSpeed: number;
}

export interface CourseSceneHandles {
  courseGroup: THREE.Group;
  runtimeBlocks: RuntimeBlockState[];
  shadowTargets: THREE.Object3D[];
  coins: CoinRuntimeState[];
  collectCoin: (index: number) => void;
  resetCoins: () => void;
  triggerCheckpointVisual: (checkpointNumber: number) => void;
  resetCheckpointVisuals: () => void;
  triggerBouncePadVisual: (blockId: number) => void;
  triggerSpeedPadVisual: (blockId: number) => void;
  triggerDisappearingBlock: (blockId: number) => void;
  resetTransientBlocks: () => void;
  spawnParticleBurst: (x: number, y: number, z: number, colorHex: number, count?: number) => void;
  updateSimulation: (dt: number, elapsed: number, completed: boolean) => void;
  dispose: () => void;
}

const PARTICLE_POOL_SIZE = 72;
const DISAPPEAR_RESPAWN_DELAY = 2.2;
const _dummy = new THREE.Object3D();
const _tempColor = new THREE.Color();

export function buildCourseMeshes(map: MapDefinition): CourseSceneHandles {
  const courseGroup = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Shared materials for Sky Islands
  const grassTopMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.65, metalness: 0.02 }),
  );
  const grassInlayMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.7, metalness: 0.02 }),
  );
  const dirtBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85, metalness: 0.02 }),
  );
  const dirtKeelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c2d12, roughness: 0.9, metalness: 0.02 }),
  );
  const woodDeckMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.62, metalness: 0.04 }),
  );
  const woodBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72, metalness: 0.04 }),
  );
  const woodBeamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82, metalness: 0.04 }),
  );

  // Candy Rush shared wafer base
  const waferKeelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.72, metalness: 0.02 }),
  );

  // Neon Tower shared dark obsidian base
  const neonKeelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.35 }),
  );

  // Pad & Flag shared materials
  const padBaseMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.25 }),
  );
  const padSpringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.48,
      roughness: 0.28,
      metalness: 0.15,
    }),
  );
  const padCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.2,
    }),
  );
  const speedPadBaseMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b0764, roughness: 0.4, metalness: 0.25 }),
  );
  const speedStripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.75,
      roughness: 0.22,
      metalness: 0.2,
    }),
  );
  const flagPoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.25 }),
  );
  const flagPedestalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.1 }),
  );

  const runtimeBlocks: RuntimeBlockState[] = [];
  const shadowTargets: THREE.Object3D[] = [];
  const checkpointFlags: CheckpointFlagVisual[] = [];
  const bouncePads: BouncePadVisual[] = [];
  const speedPads: SpeedPadVisual[] = [];
  let finishStar: THREE.Mesh | null = null;

  const pedestalGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.14, 0.56));
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 2.35, 8));
  const pennantGeo = trackGeo(new THREE.BoxGeometry(0.82, 0.46, 0.07));
  const beaconGeo = trackGeo(new THREE.OctahedronGeometry(0.18, 0));

  map.blocks.forEach((block: PlatformBlock) => {
    const group = new THREE.Group();
    group.position.set(block.x, block.topY, block.z);
    const fadeMaterials: THREE.MeshStandardMaterial[] = [];
    const blockShadowSurfaces: THREE.Object3D[] = [];
    const isDisappearing = block.disappearAfter !== undefined;

    if (block.materialKind === 'grass') {
      const turfH = 0.28;
      const turfGeo = trackGeo(new THREE.BoxGeometry(block.width, turfH, block.depth));
      const turfMesh = new THREE.Mesh(turfGeo, grassTopMat);
      turfMesh.position.y = -turfH * 0.5;
      group.add(turfMesh);

      const inlayGeo = trackGeo(new THREE.BoxGeometry(block.width * 0.84, 0.03, block.depth * 0.84));
      const inlayMesh = new THREE.Mesh(inlayGeo, grassInlayMat);
      inlayMesh.position.y = 0.004;
      group.add(inlayMesh);
      blockShadowSurfaces.push(turfMesh, inlayMesh);

      const soilH = Math.max(0.5, block.height - turfH - 0.3);
      const soilGeo = trackGeo(new THREE.BoxGeometry(block.width * 0.92, soilH, block.depth * 0.92));
      const soilMesh = new THREE.Mesh(soilGeo, dirtBodyMat);
      soilMesh.position.y = -turfH - soilH * 0.5;
      group.add(soilMesh);

      const keelGeo = trackGeo(new THREE.BoxGeometry(block.width * 0.65, 0.32, block.depth * 0.65));
      const keelMesh = new THREE.Mesh(keelGeo, dirtKeelMat);
      keelMesh.position.y = -turfH - soilH - 0.16;
      group.add(keelMesh);
    } else if (block.materialKind === 'wood') {
      const deckH = 0.22;
      const deckGeo = trackGeo(new THREE.BoxGeometry(block.width, deckH, block.depth));
      const deckMesh = new THREE.Mesh(deckGeo, woodDeckMat);
      deckMesh.position.y = -deckH * 0.5;
      group.add(deckMesh);

      const stripGeo = trackGeo(new THREE.BoxGeometry(block.width * 0.88, 0.025, block.depth * 0.88));
      const stripMesh = new THREE.Mesh(stripGeo, woodBodyMat);
      stripMesh.position.y = 0.004;
      group.add(stripMesh);
      blockShadowSurfaces.push(deckMesh, stripMesh);

      const bodyH = Math.max(0.4, block.height - deckH - 0.2);
      const bodyGeo = trackGeo(new THREE.BoxGeometry(block.width * 0.92, bodyH, block.depth * 0.92));
      const bodyMesh = new THREE.Mesh(bodyGeo, woodBodyMat);
      bodyMesh.position.y = -deckH - bodyH * 0.5;
      group.add(bodyMesh);

      const beamGeo = trackGeo(new THREE.BoxGeometry(block.width * 0.72, 0.24, block.depth * 0.72));
      const beamMesh = new THREE.Mesh(beamGeo, woodBeamMat);
      beamMesh.position.y = -deckH - bodyH - 0.12;
      group.add(beamMesh);
    } else if (block.materialKind === 'candy') {
      const frostingColor = block.trimColor ?? 0xffffff;
      const candyColor = block.accentColor ?? 0xf472b6;

      const frostingMat = trackMat(
        new THREE.MeshStandardMaterial({ color: frostingColor, roughness: 0.42, metalness: 0.03 }),
      );
      const candyMat = trackMat(
        new THREE.MeshStandardMaterial({ color: candyColor, roughness: 0.48, metalness: 0.05 }),
      );

      const topH = 0.24;
      const topGeo = trackGeo(new THREE.BoxGeometry(block.width, topH, block.depth));
      const topMesh = new THREE.Mesh(topGeo, frostingMat);
      topMesh.position.y = -topH * 0.5;
      group.add(topMesh);

      const inlayGeo = trackGeo(new THREE.BoxGeometry(block.width * 0.82, 0.03, block.depth * 0.82));
      const inlayMesh = new THREE.Mesh(inlayGeo, candyMat);
      inlayMesh.position.y = 0.004;
      group.add(inlayMesh);
      blockShadowSurfaces.push(topMesh, inlayMesh);

      const bodyH = Math.max(0.45, block.height - topH - 0.24);
      const bodyGeo = trackGeo(new THREE.BoxGeometry(block.width * 0.94, bodyH, block.depth * 0.94));
      const bodyMesh = new THREE.Mesh(bodyGeo, candyMat);
      bodyMesh.position.y = -topH - bodyH * 0.5;
      group.add(bodyMesh);

      const keelGeo = trackGeo(new THREE.BoxGeometry(block.width * 0.72, 0.24, block.depth * 0.72));
      const keelMesh = new THREE.Mesh(keelGeo, waferKeelMat);
      keelMesh.position.y = -topH - bodyH - 0.12;
      group.add(keelMesh);
    } else {
      const neonColor = block.accentColor ?? 0x06b6d4;
      const rimColor = block.trimColor ?? 0x67e8f9;

      const neonRimMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: rimColor,
          emissive: neonColor,
          emissiveIntensity: 0.85,
          roughness: 0.24,
          metalness: 0.25,
          transparent: isDisappearing,
          opacity: 1,
        }),
      );
      neonRimMat.userData.baseColor = rimColor;
      neonRimMat.userData.baseEmissive = neonColor;
      neonRimMat.userData.baseEmissiveIntensity = 0.85;

      const darkCoreMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x111827,
          emissive: neonColor,
          emissiveIntensity: 0.12,
          roughness: 0.45,
          metalness: 0.4,
          transparent: isDisappearing,
          opacity: 1,
        }),
      );
      darkCoreMat.userData.baseColor = 0x111827;
      darkCoreMat.userData.baseEmissive = neonColor;
      darkCoreMat.userData.baseEmissiveIntensity = 0.12;

      if (isDisappearing) {
        fadeMaterials.push(neonRimMat, darkCoreMat);
      }

      const rimH = 0.18;
      const rimGeo = trackGeo(new THREE.BoxGeometry(block.width, rimH, block.depth));
      const rimMesh = new THREE.Mesh(rimGeo, neonRimMat);
      rimMesh.position.y = -rimH * 0.5;
      group.add(rimMesh);

      const deckGeo = trackGeo(new THREE.BoxGeometry(block.width * 0.8, 0.03, block.depth * 0.8));
      const deckMesh = new THREE.Mesh(deckGeo, darkCoreMat);
      deckMesh.position.y = 0.005;
      group.add(deckMesh);
      blockShadowSurfaces.push(rimMesh, deckMesh);

      const bodyH = Math.max(0.4, block.height - rimH - 0.18);
      const bodyGeo = trackGeo(new THREE.BoxGeometry(block.width * 0.92, bodyH, block.depth * 0.92));
      const bodyMesh = new THREE.Mesh(bodyGeo, darkCoreMat);
      bodyMesh.position.y = -rimH - bodyH * 0.5;
      group.add(bodyMesh);

      if (!isDisappearing) {
        const keelGeo = trackGeo(new THREE.BoxGeometry(block.width * 0.68, 0.2, block.depth * 0.68));
        const keelMesh = new THREE.Mesh(keelGeo, neonKeelMat);
        keelMesh.position.y = -rimH - bodyH - 0.1;
        group.add(keelMesh);
      }
    }

    if (block.moving) {
      const trimGeo = trackGeo(new THREE.BoxGeometry(block.width * 1.04, 0.1, block.depth * 0.32));
      const trimMesh = new THREE.Mesh(trimGeo, padCoreMat);
      trimMesh.position.y = -0.32;
      group.add(trimMesh);
    }

    if (block.bouncePad) {
      const bp = block.bouncePad;
      const padGroup = new THREE.Group();
      padGroup.position.set(bp.offsetX, 0, bp.offsetZ);

      const rimGeo = trackGeo(new THREE.BoxGeometry(bp.halfSize * 2, 0.12, bp.halfSize * 2));
      const rimMesh = new THREE.Mesh(rimGeo, padBaseMat);
      rimMesh.position.y = 0.06;
      padGroup.add(rimMesh);

      const cushionGroup = new THREE.Group();
      cushionGroup.position.y = 0.12;
      padGroup.add(cushionGroup);

      const cushionGeo = trackGeo(
        new THREE.BoxGeometry(bp.halfSize * 1.72, 0.16, bp.halfSize * 1.72),
      );
      const cushionMesh = new THREE.Mesh(cushionGeo, padSpringMat);
      cushionMesh.position.y = 0.08;
      cushionGroup.add(cushionMesh);

      const coreGeo = trackGeo(
        new THREE.BoxGeometry(bp.halfSize * 0.95, 0.06, bp.halfSize * 0.95),
      );
      const coreMesh = new THREE.Mesh(coreGeo, padCoreMat);
      coreMesh.position.y = 0.17;
      cushionGroup.add(coreMesh);

      group.add(padGroup);
      blockShadowSurfaces.push(rimMesh, cushionMesh, coreMesh);
      bouncePads.push({ blockId: block.id, cushionGroup, springTimer: 0 });
    }

    if (block.speedPad) {
      const sp = block.speedPad;
      const padGroup = new THREE.Group();
      padGroup.position.set(sp.offsetX, 0, sp.offsetZ);

      const baseGeo = trackGeo(
        new THREE.BoxGeometry(sp.halfWidth * 2, 0.07, sp.halfDepth * 2),
      );
      const baseMesh = new THREE.Mesh(baseGeo, speedPadBaseMat);
      baseMesh.position.y = 0.035;
      padGroup.add(baseMesh);

      const strips: THREE.Mesh[] = [];
      const stripGeo = trackGeo(new THREE.BoxGeometry(sp.halfWidth * 1.5, 0.04, 0.28));
      for (let s = 0; s < 3; s++) {
        const stripMesh = new THREE.Mesh(stripGeo, speedStripMat);
        stripMesh.position.set(0, 0.08, (s - 1) * (sp.halfDepth * 0.56));
        padGroup.add(stripMesh);
        strips.push(stripMesh);
      }

      group.add(padGroup);
      blockShadowSurfaces.push(baseMesh, ...strips);
      speedPads.push({ blockId: block.id, strips, triggerTimer: 0 });
    }

    if (block.checkpointNumber !== undefined) {
      const cpNum = block.checkpointNumber;
      const isInitial = cpNum === 1;
      const flagX = block.width * 0.34;
      const flagZ = -block.depth * 0.32;

      const cpGroup = new THREE.Group();
      cpGroup.position.set(flagX, 0, flagZ);

      const pedMesh = new THREE.Mesh(pedestalGeo, flagPedestalMat);
      pedMesh.position.y = 0.07;
      cpGroup.add(pedMesh);

      const poleMesh = new THREE.Mesh(poleGeo, flagPoleMat);
      poleMesh.position.y = 1.24;
      cpGroup.add(poleMesh);

      const flagMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: isInitial ? 0x22c55e : 0xf59e0b,
          emissive: isInitial ? 0x16a34a : 0xd97706,
          emissiveIntensity: isInitial ? 0.85 : 0.55,
          roughness: 0.35,
          metalness: 0.1,
        }),
      );
      const beaconMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: isInitial ? 0x4ade80 : 0xfbbf24,
          emissive: isInitial ? 0x22c55e : 0xf59e0b,
          emissiveIntensity: isInitial ? 0.95 : 0.65,
          roughness: 0.25,
          metalness: 0.15,
        }),
      );

      const flagPivot = new THREE.Group();
      flagPivot.position.set(0, 2.02, 0);
      const flagMesh = new THREE.Mesh(pennantGeo, flagMat);
      flagMesh.position.set(0.41, 0, 0);
      flagPivot.add(flagMesh);
      cpGroup.add(flagPivot);

      const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
      beaconMesh.position.set(0, 2.52, 0);
      cpGroup.add(beaconMesh);

      group.add(cpGroup);

      checkpointFlags.push({
        checkpointNumber: cpNum,
        flagPivot,
        beaconMesh,
        flagMat,
        beaconMat,
        worldPos: new THREE.Vector3(block.x + flagX, block.topY + 1.8, block.z + flagZ),
        popTimer: 0,
        activated: isInitial,
      });
    }

    if (block.kind === 'finish') {
      const pillarMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.15 }),
      );
      const archGoldMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.3,
          roughness: 0.28,
          metalness: 0.35,
        }),
      );

      const pillarGeo = trackGeo(new THREE.BoxGeometry(0.46, 3.3, 0.46));
      const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
      leftPillar.position.set(-2.1, 1.65, -1.7);
      group.add(leftPillar);

      const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
      rightPillar.position.set(2.1, 1.65, -1.7);
      group.add(rightPillar);

      const beamGeo = trackGeo(new THREE.BoxGeometry(4.9, 0.52, 0.55));
      const beam = new THREE.Mesh(beamGeo, archGoldMat);
      beam.position.set(0, 3.45, -1.7);
      group.add(beam);

      const starGeo = trackGeo(new THREE.OctahedronGeometry(0.72, 0));
      const starMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xeab308,
          emissiveIntensity: 0.55,
          roughness: 0.18,
          metalness: 0.45,
          flatShading: true,
        }),
      );
      finishStar = new THREE.Mesh(starGeo, starMat);
      finishStar.position.set(0, 1.9, 0);
      group.add(finishStar);
    }

    courseGroup.add(group);
    const rbState: RuntimeBlockState = {
      spec: block,
      group,
      currentX: block.x,
      currentZ: block.z,
      deltaX: 0,
      deltaZ: 0,
      solid: true,
      disappearPhase: 'idle',
      disappearTimer: 0,
      fadeMaterials,
    };
    for (let s = 0; s < blockShadowSurfaces.length; s++) {
      blockShadowSurfaces[s].userData.runtimeBlock = rbState;
      shadowTargets.push(blockShadowSurfaces[s]);
    }
    runtimeBlocks.push(rbState);
  });

  courseGroup.updateMatrixWorld(true);

  // Floating Spinning Coins (1 single InstancedMesh draw call!)
  const coinCount = map.coins.length;
  const coinGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.11, 10));
  coinGeo.rotateX(Math.PI / 2);
  const coinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.65,
    }),
  );
  const coinsMesh = new THREE.InstancedMesh(coinGeo, coinMat, Math.max(1, coinCount));
  coinsMesh.frustumCulled = false;

  const coins: CoinRuntimeState[] = map.coins.map((c, idx) => ({
    index: idx,
    x: c.x,
    baseY: c.y,
    z: c.z,
    collected: false,
  }));

  for (let i = 0; i < coins.length; i++) {
    const c = coins[i];
    _dummy.position.set(c.x, c.baseY, c.z);
    _dummy.rotation.set(0, i * 0.5, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    coinsMesh.setMatrixAt(i, _dummy.matrix);
  }
  coinsMesh.instanceMatrix.needsUpdate = true;
  if (coinCount > 0) {
    courseGroup.add(coinsMesh);
  }

  // Pooled InstancedMesh Particle System
  const particleGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.18, 0.18));
  const particleMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_POOL_SIZE);
  particleMesh.frustumCulled = false;
  particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const particles: ParticleSlot[] = [];
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    particles.push({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      life: 0.5,
      rotSpeed: 0,
    });
    _dummy.position.set(0, -999, 0);
    _dummy.scale.setScalar(0);
    _dummy.updateMatrix();
    particleMesh.setMatrixAt(i, _dummy.matrix);
    _tempColor.setHex(0x4ade80);
    particleMesh.setColorAt(i, _tempColor);
  }
  particleMesh.instanceMatrix.needsUpdate = true;
  if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
  courseGroup.add(particleMesh);

  let particleCursor = 0;

  const spawnParticleBurst = (
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count = 18,
  ) => {
    for (let i = 0; i < count; i++) {
      const idx = particleCursor;
      particleCursor = (particleCursor + 1) % PARTICLE_POOL_SIZE;
      const slot = particles[idx];

      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const horizSpeed = 2.2 + Math.random() * 3.8;
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.35;
      slot.y = y + (Math.random() - 0.5) * 0.35;
      slot.z = z + (Math.random() - 0.5) * 0.35;
      slot.vx = Math.cos(angle) * horizSpeed;
      slot.vy = 3.8 + Math.random() * 4.5;
      slot.vz = Math.sin(angle) * horizSpeed;
      slot.age = 0;
      slot.life = 0.45 + Math.random() * 0.25;
      slot.rotSpeed = (Math.random() - 0.5) * 12;

      _tempColor.setHex(i % 3 === 0 ? 0xfef08a : colorHex);
      particleMesh.setColorAt(idx, _tempColor);
    }
    if (particleMesh.instanceColor) {
      particleMesh.instanceColor.needsUpdate = true;
    }
  };

  const collectCoin = (index: number) => {
    const c = coins[index];
    if (!c || c.collected) return;
    c.collected = true;
    _dummy.position.set(c.x, -999, c.z);
    _dummy.scale.setScalar(0);
    _dummy.updateMatrix();
    coinsMesh.setMatrixAt(index, _dummy.matrix);
    coinsMesh.instanceMatrix.needsUpdate = true;
    spawnParticleBurst(c.x, c.baseY, c.z, 0xfacc15, 12);
  };

  const resetCoins = () => {
    for (let i = 0; i < coins.length; i++) {
      coins[i].collected = false;
    }
  };

  // Instanced Clouds / Cyber Drift Blocks
  const cloudCount = 36;
  const cloudGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const cloudMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: map.theme.cloudColor,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const cloudsMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
  cloudsMesh.frustumCulled = false;

  const cloudBaseData: {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    speed: number;
  }[] = [];

  for (let i = 0; i < cloudCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const x = side * (16 + ((i * 19) % 42));
    const y = (map.id === 'neon-tower' ? 2 : -2) + ((i * 7) % 28);
    const z = 12 - i * 4.2;
    const sx = 5.0 + (i % 4) * 1.9;
    const sy = 1.1 + (i % 3) * 0.55;
    const sz = 3.4 + (i % 3) * 1.4;
    const speed = 0.22 + (i % 5) * 0.07;

    cloudBaseData.push({ x, y, z, sx, sy, sz, speed });
    _dummy.position.set(x, y, z);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(sx, sy, sz);
    _dummy.updateMatrix();
    cloudsMesh.setMatrixAt(i, _dummy.matrix);
  }
  cloudsMesh.instanceMatrix.needsUpdate = true;
  cloudsMesh.computeBoundingSphere();
  courseGroup.add(cloudsMesh);

  // Distant Scenery Pillars / Islands
  const bgCount = 16;
  const bgTopGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const bgTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: map.theme.sceneryTopColor,
      emissive: map.theme.isDark ? map.theme.sceneryTopColor : 0x000000,
      emissiveIntensity: map.theme.isDark ? 0.4 : 0,
      roughness: 0.75,
      metalness: 0.1,
    }),
  );
  const bgBaseGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const bgBaseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: map.theme.sceneryBaseColor,
      roughness: 0.85,
      metalness: 0.1,
    }),
  );

  const bgTops = new THREE.InstancedMesh(bgTopGeo, bgTopMat, bgCount);
  const bgBases = new THREE.InstancedMesh(bgBaseGeo, bgBaseMat, bgCount);

  for (let i = 0; i < bgCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const px = side * (32 + (i % 3) * 16);
    const pz = -4 - i * 8.5;
    const py = map.id === 'neon-tower' ? 4 + (i % 5) * 5.5 : -7 + (i % 5) * 4.2;
    const w = map.id === 'neon-tower' ? 3.5 + (i % 3) * 1.8 : 6 + (i % 3) * 3;
    const d = map.id === 'neon-tower' ? 3.5 + (i % 2) * 1.8 : 6 + (i % 2) * 3;
    const h = map.id === 'neon-tower' ? 16 + (i % 4) * 8 : 4.4;

    _dummy.position.set(px, py, pz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(w, 0.75, d);
    _dummy.updateMatrix();
    bgTops.setMatrixAt(i, _dummy.matrix);

    _dummy.position.set(px, py - h * 0.5 - 0.35, pz);
    _dummy.scale.set(w * 0.84, h, d * 0.84);
    _dummy.updateMatrix();
    bgBases.setMatrixAt(i, _dummy.matrix);
  }
  bgTops.instanceMatrix.needsUpdate = true;
  bgBases.instanceMatrix.needsUpdate = true;
  bgTops.computeBoundingSphere();
  bgBases.computeBoundingSphere();
  courseGroup.add(bgTops);
  courseGroup.add(bgBases);

  const setFlagVisualState = (flag: CheckpointFlagVisual, active: boolean) => {
    flag.activated = active;
    if (active) {
      flag.flagMat.color.setHex(0x22c55e);
      flag.flagMat.emissive.setHex(0x16a34a);
      flag.flagMat.emissiveIntensity = 0.88;
      flag.beaconMat.color.setHex(0x4ade80);
      flag.beaconMat.emissive.setHex(0x22c55e);
      flag.beaconMat.emissiveIntensity = 0.95;
    } else {
      flag.flagMat.color.setHex(0xf59e0b);
      flag.flagMat.emissive.setHex(0xd97706);
      flag.flagMat.emissiveIntensity = 0.55;
      flag.beaconMat.color.setHex(0xfbbf24);
      flag.beaconMat.emissive.setHex(0xf59e0b);
      flag.beaconMat.emissiveIntensity = 0.65;
    }
  };

  const triggerCheckpointVisual = (checkpointNumber: number) => {
    for (let i = 0; i < checkpointFlags.length; i++) {
      const f = checkpointFlags[i];
      if (f.checkpointNumber <= checkpointNumber && !f.activated) {
        setFlagVisualState(f, true);
        if (f.checkpointNumber === checkpointNumber) {
          f.popTimer = 0.38;
          spawnParticleBurst(f.worldPos.x, f.worldPos.y, f.worldPos.z, 0x22c55e, 20);
        }
      }
    }
  };

  const resetCheckpointVisuals = () => {
    for (let i = 0; i < checkpointFlags.length; i++) {
      const f = checkpointFlags[i];
      f.popTimer = 0;
      setFlagVisualState(f, f.checkpointNumber === 1);
    }
  };

  const triggerBouncePadVisual = (blockId: number) => {
    for (let i = 0; i < bouncePads.length; i++) {
      if (bouncePads[i].blockId === blockId) {
        bouncePads[i].springTimer = 0.32;
        break;
      }
    }
  };

  const triggerSpeedPadVisual = (blockId: number) => {
    for (let i = 0; i < speedPads.length; i++) {
      if (speedPads[i].blockId === blockId) {
        speedPads[i].triggerTimer = 0.45;
        break;
      }
    }
  };

  const restoreBlockAppearance = (rb: RuntimeBlockState) => {
    rb.solid = true;
    rb.disappearPhase = 'idle';
    rb.disappearTimer = 0;
    rb.group.visible = true;
    rb.group.position.set(rb.currentX, rb.spec.topY, rb.currentZ);
    for (let m = 0; m < rb.fadeMaterials.length; m++) {
      const mat = rb.fadeMaterials[m];
      mat.opacity = 1;
      mat.color.setHex(mat.userData.baseColor as number);
      mat.emissive.setHex(mat.userData.baseEmissive as number);
      mat.emissiveIntensity = mat.userData.baseEmissiveIntensity as number;
    }
  };

  const triggerDisappearingBlock = (blockId: number) => {
    for (let i = 0; i < runtimeBlocks.length; i++) {
      const rb = runtimeBlocks[i];
      if (
        rb.spec.id === blockId &&
        rb.spec.disappearAfter !== undefined &&
        rb.disappearPhase === 'idle'
      ) {
        rb.disappearPhase = 'counting';
        rb.disappearTimer = rb.spec.disappearAfter;
        break;
      }
    }
  };

  const resetTransientBlocks = () => {
    for (let i = 0; i < runtimeBlocks.length; i++) {
      const rb = runtimeBlocks[i];
      if (rb.spec.disappearAfter !== undefined) {
        restoreBlockAppearance(rb);
      }
    }
  };

  const updateSimulation = (dt: number, elapsed: number, completed: boolean) => {
    // 1. Update Moving & Disappearing Platforms
    for (let i = 0; i < runtimeBlocks.length; i++) {
      const rb = runtimeBlocks[i];
      const prevX = rb.currentX;
      const prevZ = rb.currentZ;

      if (rb.spec.moving) {
        const mv = rb.spec.moving;
        const offset = Math.sin(elapsed * mv.speed + (mv.phase ?? 0)) * mv.range;
        rb.currentX = rb.spec.x + (mv.axis === 'x' ? offset : 0);
        rb.currentZ = rb.spec.z + (mv.axis === 'z' ? offset : 0);
        rb.deltaX = rb.currentX - prevX;
        rb.deltaZ = rb.currentZ - prevZ;
        rb.group.position.set(rb.currentX, rb.spec.topY, rb.currentZ);
        rb.group.updateMatrixWorld(true);
      } else {
        rb.deltaX = 0;
        rb.deltaZ = 0;
      }

      if (rb.spec.disappearAfter !== undefined) {
        if (rb.disappearPhase === 'counting') {
          rb.disappearTimer -= dt;
          const total = rb.spec.disappearAfter;
          const progress = THREE.MathUtils.clamp(1 - rb.disappearTimer / total, 0, 1);

          const flicker = 0.5 + 0.5 * Math.sin(progress * 38);
          const fade = rb.disappearTimer < 0.4 ? Math.max(0.15, rb.disappearTimer / 0.4) : 1;

          for (let m = 0; m < rb.fadeMaterials.length; m++) {
            const mat = rb.fadeMaterials[m];
            mat.opacity = fade;
            if (m === 0) {
              mat.emissive.setHex(
                flicker > 0.5 ? 0xef4444 : (mat.userData.baseEmissive as number),
              );
              mat.emissiveIntensity = 0.9 + flicker * 0.8;
            }
          }

          const jitter = progress * 0.04;
          rb.group.position.set(
            rb.currentX + Math.sin(elapsed * 58 + i * 1.7) * jitter,
            rb.spec.topY,
            rb.currentZ + Math.cos(elapsed * 52 + i * 2.3) * jitter,
          );

          if (rb.disappearTimer <= 0) {
            rb.disappearPhase = 'gone';
            rb.disappearTimer = DISAPPEAR_RESPAWN_DELAY;
            rb.solid = false;
            rb.group.visible = false;
            spawnParticleBurst(rb.currentX, rb.spec.topY, rb.currentZ, 0xef4444, 14);
            sfx.playPlatformVanish();
          }
        } else if (rb.disappearPhase === 'gone') {
          rb.disappearTimer -= dt;
          if (rb.disappearTimer <= 0) {
            restoreBlockAppearance(rb);
          }
        }
      }
    }

    // 2. Spin & bob uncollected floating coins
    if (coins.length > 0) {
      let anyCoinVisible = false;
      for (let i = 0; i < coins.length; i++) {
        const c = coins[i];
        if (c.collected) continue;
        anyCoinVisible = true;
        _dummy.position.set(c.x, c.baseY + Math.sin(elapsed * 3.2 + i * 0.7) * 0.16, c.z);
        _dummy.rotation.set(0, elapsed * 2.8 + i * 0.5, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        coinsMesh.setMatrixAt(i, _dummy.matrix);
      }
      if (anyCoinVisible) {
        coinsMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // 3. Checkpoint flags
    for (let i = 0; i < checkpointFlags.length; i++) {
      const f = checkpointFlags[i];
      f.flagPivot.rotation.y = Math.sin(elapsed * 4.0 + f.checkpointNumber) * 0.22;
      f.beaconMesh.rotation.y = elapsed * (f.activated ? 2.6 : 1.3);

      if (f.popTimer > 0) {
        f.popTimer = Math.max(0, f.popTimer - dt);
        const s = 1 + Math.sin((f.popTimer / 0.38) * Math.PI) * 0.35;
        f.beaconMesh.scale.setScalar(s);
      } else {
        f.beaconMesh.scale.setScalar(1);
      }
    }

    // 4. Bounce pads
    for (let i = 0; i < bouncePads.length; i++) {
      const bp = bouncePads[i];
      if (bp.springTimer > 0) {
        bp.springTimer = Math.max(0, bp.springTimer - dt);
        const phase = 1 - bp.springTimer / 0.32;
        const bounce = 1 + Math.sin(phase * Math.PI * 2) * 0.45 * (1 - phase);
        bp.cushionGroup.scale.set(1, Math.max(0.45, bounce), 1);
      } else {
        bp.cushionGroup.scale.set(1, 1 + Math.sin(elapsed * 3.5 + i) * 0.05, 1);
      }
    }

    // 5. Speed boost pad chevrons
    for (let i = 0; i < speedPads.length; i++) {
      const sp = speedPads[i];
      if (sp.triggerTimer > 0) {
        sp.triggerTimer = Math.max(0, sp.triggerTimer - dt);
      }
      const waveOffset = elapsed * (sp.triggerTimer > 0 ? 12 : 5);
      for (let s = 0; s < sp.strips.length; s++) {
        const pulse = 1 + Math.sin(waveOffset - s * 1.1) * 0.12;
        sp.strips[s].scale.set(pulse, 1, pulse);
      }
    }

    // 6. Finish star
    if (finishStar) {
      finishStar.rotation.y = elapsed * (completed ? 3.5 : 1.7);
      finishStar.rotation.z = Math.sin(elapsed * 1.4) * 0.18;
      finishStar.position.y = 1.9 + Math.sin(elapsed * 2.4) * 0.22;
    }

    // 7. Pooled particles
    let anyParticleUpdated = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = particles[i];
      if (!p.active) continue;
      anyParticleUpdated = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const t = 1 - p.age / p.life;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.age * p.rotSpeed, p.age * p.rotSpeed * 0.7, 0);
      _dummy.scale.setScalar(t);
      _dummy.updateMatrix();
      particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anyParticleUpdated) {
      particleMesh.instanceMatrix.needsUpdate = true;
    }

    // 8. Cloud drift
    for (let i = 0; i < cloudBaseData.length; i++) {
      const c = cloudBaseData[i];
      _dummy.position.set(
        c.x + Math.sin(elapsed * c.speed + i) * 1.2,
        c.y + Math.cos(elapsed * c.speed * 0.7 + i) * 0.35,
        c.z,
      );
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(c.sx, c.sy, c.sz);
      _dummy.updateMatrix();
      cloudsMesh.setMatrixAt(i, _dummy.matrix);
    }
    cloudsMesh.instanceMatrix.needsUpdate = true;
  };

  const dispose = () => {
    coinsMesh.dispose();
    particleMesh.dispose();
    cloudsMesh.dispose();
    bgTops.dispose();
    bgBases.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    geometries.length = 0;
    materials.length = 0;
    runtimeBlocks.length = 0;
    shadowTargets.length = 0;
    checkpointFlags.length = 0;
    bouncePads.length = 0;
    speedPads.length = 0;
    coins.length = 0;
    courseGroup.clear();
  };

  return {
    courseGroup,
    runtimeBlocks,
    shadowTargets,
    coins,
    collectCoin,
    resetCoins,
    triggerCheckpointVisual,
    resetCheckpointVisuals,
    triggerBouncePadVisual,
    triggerSpeedPadVisual,
    triggerDisappearingBlock,
    resetTransientBlocks,
    spawnParticleBurst,
    updateSimulation,
    dispose,
  };
}
