import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { sfx } from './audio';
import { getSkinById, getTrailById } from './cosmetics';
import { buildCourseMeshes, type CourseSceneHandles, type RuntimeBlockState } from './courseMesh';
import { MAPS, PHYSICS } from './maps';
import { createPlayerRig, type PlayerRig } from './playerMesh';
import {
  addCoinsToWallet,
  loadProgression,
  recordMapCompletion,
} from './progression';
import type {
  GameHudSnapshot,
  InputState,
  JumpTrailSpec,
  MapDefinition,
  MapId,
  MedalTier,
  PlatformBlock,
} from './types';

// Module-level reusable math helpers (zero per-frame GC allocations)
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _trailDummy = new THREE.Object3D();
const _trailColor = new THREE.Color();
const _shadowRayOrigin = new THREE.Vector3();
const _shadowRayDir = new THREE.Vector3(0, -1, 0);
const _shadowHits: THREE.Intersection[] = [];

const TRAIL_POOL_SIZE = 44;

interface TrailParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
}

export interface ParkourEngineOptions {
  container: HTMLElement;
  initialMapId?: MapId;
  onHudUpdate: (snapshot: GameHudSnapshot) => void;
  onContextLost?: (lost: boolean) => void;
}

export class ParkourEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: GameHudSnapshot) => void;
  private onContextLost?: (lost: boolean) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTexture: THREE.Texture;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private bgColor = new THREE.Color();
  private isSoftwareGl: boolean;

  private playerRig: PlayerRig;
  private courseHandles: CourseSceneHandles;
  private blobShadow: THREE.Mesh;
  private blobShadowGeo: THREE.CircleGeometry;
  private blobShadowMat: THREE.MeshBasicMaterial;
  private shadowRaycaster = new THREE.Raycaster();

  // Pooled Jump Trail InstancedMesh
  private trailGeo: THREE.BoxGeometry;
  private trailMat: THREE.MeshBasicMaterial;
  private trailMesh: THREE.InstancedMesh;
  private trailSlots: TrailParticleSlot[] = [];
  private trailCursor = 0;
  private trailSpawnTimer = 0;
  private activeTrail: JumpTrailSpec;

  // Map & Lobby state
  private currentMap: MapDefinition;
  private lobbyActive = true;
  private lobbyOrbitAngle = 0.5;

  // Physics & player state
  private pos = new THREE.Vector3(0, 0, 0);
  private vel = new THREE.Vector3(0, 0, 0);
  private playerYaw = 0;
  private grounded = false;
  private groundedBlockState: RuntimeBlockState | null = null;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private squashY = 1;
  private squashVel = 0;
  private bounceCooldown = 0;
  private speedBoostTimer = 0;
  private speedBoostMultiplier = 1;

  // Course progression & rewards
  private checkpointNumber = 1;
  private activeCheckpointBlock: PlatformBlock;
  private falls = 0;
  private runStarted = false;
  private elapsedSeconds = 0;
  private totalCoins = 0;
  private runCoinsCollected = 0;
  private completed = false;
  private completionTime: number | null = null;
  private awardedMedal: MedalTier | null = null;
  private bonusCoinsAwarded = 0;
  private isNewBest = false;
  private bestTime: number | null = null;
  private checkpointBanner: string | null = null;
  private bannerTimeoutId: number | null = null;

  // Camera orbit state
  private camYaw = 0;
  private camPitch = 0.38;
  private targetCamYaw = 0;
  private targetCamPitch = 0.38;
  private camDistance = 9.4;
  private camCurrentPos = new THREE.Vector3(0, 4.5, 9.4);
  private camCurrentLook = new THREE.Vector3(0, 1.2, 0);

  // Input state
  private keys: Record<string, boolean> = {};
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private externalJumpQueued = false;
  private inputState: InputState = {
    moveX: 0,
    moveY: 0,
    jumpJustPressed: false,
    jumpHeld: false,
  };

  private isMouseDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Loop & lifecycle
  private lastFrameTimeMs = 0;
  private simElapsed = 0;
  private isTabHidden = typeof document !== 'undefined' ? document.hidden : false;
  private rafId = 0;
  private timeoutId = 0;
  private resizeObserver: ResizeObserver | null = null;
  private orientationTimeoutId: number | null = null;
  private orientationRafId = 0;
  private disposed = false;
  private lastHudPush = 0;

  constructor(options: ParkourEngineOptions) {
    this.container = options.container;
    this.onHudUpdate = options.onHudUpdate;
    this.onContextLost = options.onContextLost;

    const prog = loadProgression();
    const initialId: MapId = options.initialMapId ?? 'sky-islands';
    this.currentMap = MAPS[initialId];
    this.activeCheckpointBlock = this.currentMap.blocks[0];
    this.totalCoins = prog.coins;
    this.bestTime = prog.records[initialId].bestTime;
    this.activeTrail = getTrailById(prog.equippedTrail);

    this.isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.applyPixelRatio();
    this.renderer.shadowMap.enabled = false;
    this.renderer.domElement.className = 'no-callout';
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      Math.max(1, this.container.clientHeight || window.innerHeight),
    );
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.bgColor.setHex(this.currentMap.theme.skyColor);
    this.scene.background = this.bgColor;
    this.fog = new THREE.FogExp2(
      this.currentMap.theme.fogColor,
      this.currentMap.theme.fogDensity,
    );
    this.scene.fog = this.fog;

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmremGenerator.dispose();

    const aspect =
      (this.container.clientWidth || window.innerWidth) /
      Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 240);

    this.hemiLight = new THREE.HemisphereLight(
      this.currentMap.theme.hemiSkyColor,
      this.currentMap.theme.hemiGroundColor,
      this.currentMap.theme.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(
      this.currentMap.theme.sunColor,
      this.currentMap.theme.sunIntensity,
    );
    this.sunLight.position.set(20, 38, 22);
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(
      this.currentMap.theme.rimColor,
      this.currentMap.theme.rimIntensity,
    );
    this.rimLight.position.set(-18, 14, -26);
    this.scene.add(this.rimLight);

    this.courseHandles = buildCourseMeshes(this.currentMap);
    this.scene.add(this.courseHandles.courseGroup);

    this.playerRig = createPlayerRig(prog.equippedSkin);
    this.scene.add(this.playerRig.root);

    // Pooled Jump Trail InstancedMesh
    this.trailGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    this.trailMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.trailMesh = new THREE.InstancedMesh(this.trailGeo, this.trailMat, TRAIL_POOL_SIZE);
    this.trailMesh.frustumCulled = false;
    this.trailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < TRAIL_POOL_SIZE; i++) {
      this.trailSlots.push({ active: false, x: 0, y: -999, z: 0, age: 0, life: 0.36 });
      _trailDummy.position.set(0, -999, 0);
      _trailDummy.scale.setScalar(0);
      _trailDummy.updateMatrix();
      this.trailMesh.setMatrixAt(i, _trailDummy.matrix);
      _trailColor.setHex(0xffffff);
      this.trailMesh.setColorAt(i, _trailColor);
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;
    if (this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.trailMesh);

    this.blobShadowGeo = new THREE.CircleGeometry(0.48, 24);
    this.blobShadowGeo.rotateX(-Math.PI / 2);
    this.blobShadowMat = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.blobShadow = new THREE.Mesh(this.blobShadowGeo, this.blobShadowMat);
    this.blobShadow.renderOrder = 2;
    this.blobShadow.position.set(0, 0.018, 0);
    this.scene.add(this.blobShadow);

    this.resetRun(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.pushHudSnapshot(true);
    this.lastFrameTimeMs = performance.now();
    this.renderer.render(this.scene, this.camera);
    if (!this.isTabHidden) {
      this.scheduleNextFrame();
    }
  }

  private applyPixelRatio() {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const isMobile =
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
      window.matchMedia('(pointer: coarse)').matches ||
      (navigator.maxTouchPoints > 0 && window.innerWidth <= 1024);
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2),
    );
  }

  public applyCosmetics(skinId: string, trailId: string) {
    this.playerRig.applySkin(getSkinById(skinId));
    this.activeTrail = getTrailById(trailId);
    this.totalCoins = loadProgression().coins;
    this.pushHudSnapshot(true);
  }

  public syncProgression() {
    const prog = loadProgression();
    this.playerRig.applySkin(getSkinById(prog.equippedSkin));
    this.activeTrail = getTrailById(prog.equippedTrail);
    this.totalCoins = prog.coins;
    this.bestTime = prog.records[this.currentMap.id].bestTime;
    this.pushHudSnapshot(true);
  }

  public setLobbyActive(active: boolean) {
    this.lobbyActive = active;
    if (!active) {
      this.camYaw = 0;
      this.camPitch = 0.38;
      this.targetCamYaw = 0;
      this.targetCamPitch = 0.38;
      this.updateCamera(1, true);
    }
  }

  public loadMap(mapId: MapId, startImmediately = true) {
    sfx.unlock();
    const prog = loadProgression();
    this.totalCoins = prog.coins;

    if (this.currentMap.id !== mapId) {
      this.currentMap = MAPS[mapId];
      this.bestTime = prog.records[mapId].bestTime;

      this.scene.remove(this.courseHandles.courseGroup);
      this.courseHandles.dispose();
      this.renderer.renderLists.dispose();

      const theme = this.currentMap.theme;
      this.bgColor.setHex(theme.skyColor);
      this.fog.color.setHex(theme.fogColor);
      this.fog.density = theme.fogDensity;

      this.hemiLight.color.setHex(theme.hemiSkyColor);
      this.hemiLight.groundColor.setHex(theme.hemiGroundColor);
      this.hemiLight.intensity = theme.hemiIntensity;

      this.sunLight.color.setHex(theme.sunColor);
      this.sunLight.intensity = theme.sunIntensity;

      this.rimLight.color.setHex(theme.rimColor);
      this.rimLight.intensity = theme.rimIntensity;

      this.courseHandles = buildCourseMeshes(this.currentMap);
      this.scene.add(this.courseHandles.courseGroup);

      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }
    }

    this.lobbyActive = !startImmediately;
    this.resetRun(true);
  }

  public setVirtualJoystick(x: number, y: number) {
    this.virtualMoveX = x;
    this.virtualMoveY = y;
  }

  public triggerJump() {
    if (this.lobbyActive) return;
    sfx.unlock();
    this.externalJumpQueued = true;
  }

  public respawnAtCheckpoint() {
    if (this.lobbyActive || this.completed) return;
    sfx.unlock();
    sfx.playRespawn();
    this.resetRun(false);
  }

  public rotateCameraByDelta(deltaX: number, deltaY: number) {
    if (this.lobbyActive) return;
    const sensitivity = 0.0062;
    this.targetCamYaw -= deltaX * sensitivity;
    this.targetCamPitch = THREE.MathUtils.clamp(
      this.targetCamPitch + deltaY * sensitivity,
      0.08,
      1.18,
    );
  }

  public resetRun(fullReset = true) {
    const prog = loadProgression();
    this.totalCoins = prog.coins;
    this.bestTime = prog.records[this.currentMap.id].bestTime;

    if (fullReset) {
      this.checkpointNumber = 1;
      this.activeCheckpointBlock = this.currentMap.blocks[0];
      this.falls = 0;
      this.elapsedSeconds = 0;
      this.runStarted = false;
      this.runCoinsCollected = 0;
      this.completed = false;
      this.completionTime = null;
      this.awardedMedal = null;
      this.bonusCoinsAwarded = 0;
      this.isNewBest = false;
      this.camYaw = 0;
      this.camPitch = 0.38;
      this.targetCamYaw = 0;
      this.targetCamPitch = 0.38;
      this.setBanner(null);
      this.courseHandles.resetCheckpointVisuals();
      this.courseHandles.resetCoins();
      this.courseHandles.updateSimulation(0, this.simElapsed, false);
    }

    this.courseHandles.resetTransientBlocks();
    this.clearJumpTrail();

    const spawnBlock = this.activeCheckpointBlock;
    this.pos.set(spawnBlock.x, spawnBlock.topY, spawnBlock.z);
    this.vel.set(0, 0, 0);
    this.playerYaw = 0;
    this.grounded = true;
    this.groundedBlockState = null;
    this.coyoteTimer = PHYSICS.coyoteTimeMs / 1000;
    this.jumpBufferTimer = 0;
    this.bounceCooldown = 0;
    this.speedBoostTimer = 0;
    this.speedBoostMultiplier = 1;
    this.squashY = 1.18;
    this.squashVel = 0;

    if (!fullReset) {
      this.courseHandles.spawnParticleBurst(
        spawnBlock.x,
        spawnBlock.topY + 0.6,
        spawnBlock.z,
        0x38bdf8,
        12,
      );
    }

    this.playerRig.root.position.copy(this.pos);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.updateCamera(1, true);
    this.pushHudSnapshot(true);
  }

  private clearJumpTrail() {
    for (let i = 0; i < TRAIL_POOL_SIZE; i++) {
      this.trailSlots[i].active = false;
      _trailDummy.position.set(0, -999, 0);
      _trailDummy.scale.setScalar(0);
      _trailDummy.updateMatrix();
      this.trailMesh.setMatrixAt(i, _trailDummy.matrix);
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;
  }

  private updateJumpTrail(dt: number) {
    const trailEnabled = this.activeTrail.id !== 'none';

    if (trailEnabled && !this.grounded && !this.lobbyActive) {
      this.trailSpawnTimer += dt;
      if (this.trailSpawnTimer >= 0.032) {
        this.trailSpawnTimer = Math.min(this.trailSpawnTimer - 0.032, 0.032);
        const idx = this.trailCursor;
        this.trailCursor = (this.trailCursor + 1) % TRAIL_POOL_SIZE;
        const slot = this.trailSlots[idx];
        slot.active = true;
        slot.x = this.pos.x + (Math.random() - 0.5) * 0.22;
        slot.y = this.pos.y + 0.22 + (Math.random() - 0.5) * 0.14;
        slot.z = this.pos.z + (Math.random() - 0.5) * 0.22;
        slot.age = 0;
        slot.life = 0.36;

        _trailColor.setHex(
          idx % 2 === 0 ? this.activeTrail.primaryColor : this.activeTrail.secondaryColor,
        );
        this.trailMesh.setColorAt(idx, _trailColor);
        if (this.trailMesh.instanceColor) {
          this.trailMesh.instanceColor.needsUpdate = true;
        }
      }
    } else {
      this.trailSpawnTimer = 0.032; // emit instantly on jump takeoff
    }

    let anyUpdated = false;
    for (let i = 0; i < TRAIL_POOL_SIZE; i++) {
      const slot = this.trailSlots[i];
      if (!slot.active) continue;
      anyUpdated = true;
      slot.age += dt;
      if (slot.age >= slot.life) {
        slot.active = false;
        _trailDummy.position.set(0, -999, 0);
        _trailDummy.scale.setScalar(0);
        _trailDummy.updateMatrix();
        this.trailMesh.setMatrixAt(i, _trailDummy.matrix);
        continue;
      }
      const t = 1 - slot.age / slot.life;
      _trailDummy.position.set(slot.x, slot.y, slot.z);
      _trailDummy.rotation.set(slot.age * 4, slot.age * 3, 0);
      _trailDummy.scale.setScalar(t);
      _trailDummy.updateMatrix();
      this.trailMesh.setMatrixAt(i, _trailDummy.matrix);
    }

    if (anyUpdated) {
      this.trailMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private setBanner(text: string | null) {
    this.checkpointBanner = text;
    if (this.bannerTimeoutId !== null) {
      window.clearTimeout(this.bannerTimeoutId);
      this.bannerTimeoutId = null;
    }
    if (text) {
      this.bannerTimeoutId = window.setTimeout(() => {
        this.checkpointBanner = null;
        this.pushHudSnapshot(true);
      }, 2000);
    }
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.handleResize();
      });
      this.resizeObserver.observe(this.container);
    }

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    canvas.addEventListener('wheel', this.handleWheel, { passive: true });
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    canvas.addEventListener('gesturestart', this.handleGesturePrevent, { passive: false });
    canvas.addEventListener('gesturechange', this.handleGesturePrevent, { passive: false });
    canvas.addEventListener('touchmove', this.handleGesturePrevent, { passive: false });
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private unbindEvents() {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    canvas.removeEventListener('wheel', this.handleWheel);
    canvas.removeEventListener('contextmenu', this.handleContextMenu);
    canvas.removeEventListener('gesturestart', this.handleGesturePrevent);
    canvas.removeEventListener('gesturechange', this.handleGesturePrevent);
    canvas.removeEventListener('touchmove', this.handleGesturePrevent);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleGesturePrevent = (e: Event) => {
    e.preventDefault();
  };

  private cancelScheduledFrames() {
    if (this.rafId !== 0) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.timeoutId !== 0) {
      window.clearTimeout(this.timeoutId);
      this.timeoutId = 0;
    }
  }

  private handleOrientationChange = () => {
    if (this.disposed) return;
    this.handleResize();
    if (this.orientationRafId !== 0) {
      cancelAnimationFrame(this.orientationRafId);
    }
    this.orientationRafId = requestAnimationFrame(() => {
      this.orientationRafId = 0;
      this.handleResize();
    });
    if (this.orientationTimeoutId !== null) {
      window.clearTimeout(this.orientationTimeoutId);
    }
    this.orientationTimeoutId = window.setTimeout(() => {
      this.orientationTimeoutId = null;
      this.handleResize();
    }, 120);
  };

  private handleVisibilityChange = () => {
    if (this.disposed) return;
    const hidden = document.hidden;
    this.isTabHidden = hidden;

    if (hidden) {
      this.cancelScheduledFrames();
      this.keys = {};
      this.isMouseDragging = false;
      this.externalJumpQueued = false;
    } else {
      this.lastFrameTimeMs = performance.now();
      if (this.rafId === 0 && this.timeoutId === 0) {
        this.scheduleNextFrame();
      }
    }
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextLost?.(true);
  };

  private handleContextRestored = () => {
    this.onContextLost?.(false);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(
      1,
      Math.round(rect.width || this.container.clientWidth || window.innerWidth),
    );
    const height = Math.max(
      1,
      Math.round(rect.height || this.container.clientHeight || window.innerHeight),
    );
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.applyPixelRatio();
    this.renderer.setSize(width, height, true);
    if (!this.isTabHidden) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.lobbyActive) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }
    sfx.unlock();
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (e.code === 'KeyR' && !e.repeat) {
      this.respawnAtCheckpoint();
      return;
    }
    this.keys[e.code] = true;
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private handleWindowBlur = () => {
    this.keys = {};
    this.isMouseDragging = false;
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (this.lobbyActive) return;
    sfx.unlock();
    if (e.button === 0 || e.button === 2) {
      this.isMouseDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (!this.isMouseDragging || this.lobbyActive) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.rotateCameraByDelta(dx, dy);
  };

  private handleMouseUp = () => {
    this.isMouseDragging = false;
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.lobbyActive) return;
    this.camDistance = THREE.MathUtils.clamp(
      this.camDistance + e.deltaY * 0.005,
      5.5,
      16.0,
    );
  };

  private readInputs() {
    if (this.lobbyActive) {
      this.inputState.moveX = 0;
      this.inputState.moveY = 0;
      this.inputState.jumpJustPressed = false;
      this.inputState.jumpHeld = false;
      this.externalJumpQueued = false;
      return;
    }

    let kx = 0;
    let ky = 0;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) kx -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) kx += 1;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) ky += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) ky -= 1;

    let moveX = kx + this.virtualMoveX;
    let moveY = ky + this.virtualMoveY;
    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
      moveX /= mag;
      moveY /= mag;
    }

    const spaceHeld = Boolean(this.keys['Space']);
    const spaceJustPressed = spaceHeld && !this.inputState.jumpHeld;
    const jumpJustPressed = spaceJustPressed || this.externalJumpQueued;
    this.externalJumpQueued = false;

    this.inputState.moveX = moveX;
    this.inputState.moveY = moveY;
    this.inputState.jumpHeld = spaceHeld;
    this.inputState.jumpJustPressed = jumpJustPressed;
  }

  private stepPhysics(dt: number) {
    if (this.bounceCooldown > 0) {
      this.bounceCooldown = Math.max(0, this.bounceCooldown - dt);
    }

    if (this.speedBoostTimer > 0) {
      this.speedBoostTimer = Math.max(0, this.speedBoostTimer - dt);
      if (this.speedBoostTimer === 0) {
        this.speedBoostMultiplier = 1;
      }
    }

    if (this.grounded && this.groundedBlockState && this.groundedBlockState.solid) {
      this.pos.x += this.groundedBlockState.deltaX;
      this.pos.z += this.groundedBlockState.deltaZ;
    }

    if (this.grounded) {
      this.coyoteTimer = PHYSICS.coyoteTimeMs / 1000;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.inputState.jumpJustPressed) {
      this.jumpBufferTimer = PHYSICS.jumpBufferMs / 1000;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    const inputMag = Math.hypot(this.inputState.moveX, this.inputState.moveY);
    if (inputMag > 0.05 && !this.runStarted && !this.completed && !this.lobbyActive) {
      this.runStarted = true;
    }

    if (!this.lobbyActive) {
      let camKeyTurn = 0;
      if (this.keys['KeyQ']) camKeyTurn += 1;
      if (this.keys['KeyE']) camKeyTurn -= 1;
      if (camKeyTurn !== 0) {
        this.targetCamYaw += camKeyTurn * 2.35 * dt;
      }
    }

    _camForward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
    _camRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();

    _moveDir
      .set(0, 0, 0)
      .addScaledVector(_camForward, this.inputState.moveY)
      .addScaledVector(_camRight, this.inputState.moveX);

    const activeTopSpeed = PHYSICS.moveSpeed * this.speedBoostMultiplier;
    const moveLen = _moveDir.length();
    if (moveLen > 0.001) {
      _moveDir.divideScalar(moveLen);
      const speedTarget = activeTopSpeed * Math.min(1, inputMag);
      const accel = this.grounded ? PHYSICS.groundAccel : PHYSICS.airAccel;
      this.vel.x = THREE.MathUtils.damp(this.vel.x, _moveDir.x * speedTarget, accel * 0.25, dt);
      this.vel.z = THREE.MathUtils.damp(this.vel.z, _moveDir.z * speedTarget, accel * 0.25, dt);

      const targetYaw = Math.atan2(-_moveDir.x, -_moveDir.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * (1 - Math.exp(-16 * dt));
    } else {
      const decel = this.grounded ? PHYSICS.groundDecel : 4;
      this.vel.x = THREE.MathUtils.damp(this.vel.x, 0, decel * 0.3, dt);
      this.vel.z = THREE.MathUtils.damp(this.vel.z, 0, decel * 0.3, dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.vel.y = PHYSICS.jumpVelocity;
      this.grounded = false;
      this.groundedBlockState = null;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.squashY = 1.24;
      if (!this.runStarted && !this.completed && !this.lobbyActive) {
        this.runStarted = true;
      }
      sfx.playJump();
    }

    const prevVelY = this.vel.y;
    this.vel.y = Math.max(-34, this.vel.y + PHYSICS.gravity * dt);
    const avgVelY = (prevVelY + this.vel.y) * 0.5;

    const prevY = this.pos.y;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += avgVelY * dt;

    const hw = PHYSICS.playerHalfWidth;
    let landedBlockState: RuntimeBlockState | null = null;
    const wasGrounded = this.grounded;
    this.grounded = false;
    this.groundedBlockState = null;

    const blocks = this.courseHandles.runtimeBlocks;
    for (let i = 0; i < blocks.length; i++) {
      const rb = blocks[i];
      if (!rb.solid) continue;

      const b = rb.spec;
      const halfW = b.width * 0.5 + hw;
      const halfD = b.depth * 0.5 + hw;
      const minX = rb.currentX - halfW;
      const maxX = rb.currentX + halfW;
      const minZ = rb.currentZ - halfD;
      const maxZ = rb.currentZ + halfD;

      const insideXZ =
        this.pos.x >= minX &&
        this.pos.x <= maxX &&
        this.pos.z >= minZ &&
        this.pos.z <= maxZ;

      if (!insideXZ) continue;

      const blockTop = b.topY;
      const blockBottom = b.topY - b.height;

      if (this.vel.y <= 0 && prevY >= blockTop - 0.18 && this.pos.y <= blockTop + 0.06) {
        if (!landedBlockState || blockTop > landedBlockState.spec.topY) {
          landedBlockState = rb;
        }
        continue;
      }

      const playerTop = this.pos.y + PHYSICS.playerHeight;
      const prevTop = prevY + PHYSICS.playerHeight;
      if (this.vel.y > 0 && prevTop <= blockBottom + 0.1 && playerTop >= blockBottom) {
        this.pos.y = blockBottom - PHYSICS.playerHeight;
        this.vel.y = 0;
        continue;
      }

      if (this.pos.y < blockTop - 0.12 && playerTop > blockBottom + 0.05) {
        const penLeft = this.pos.x - minX;
        const penRight = maxX - this.pos.x;
        const penBack = this.pos.z - minZ;
        const penFront = maxZ - this.pos.z;
        const minPen = Math.min(penLeft, penRight, penBack, penFront);

        if (minPen === penLeft) {
          this.pos.x = minX;
          if (this.vel.x > 0) this.vel.x = 0;
        } else if (minPen === penRight) {
          this.pos.x = maxX;
          if (this.vel.x < 0) this.vel.x = 0;
        } else if (minPen === penBack) {
          this.pos.z = minZ;
          if (this.vel.z > 0) this.vel.z = 0;
        } else {
          this.pos.z = maxZ;
          if (this.vel.z < 0) this.vel.z = 0;
        }
      }
    }

    if (landedBlockState) {
      const b = landedBlockState.spec;
      const impactSpeed = -this.vel.y;
      this.pos.y = b.topY;
      this.vel.y = 0;
      this.grounded = true;
      this.groundedBlockState = landedBlockState;
      this.coyoteTimer = PHYSICS.coyoteTimeMs / 1000;

      this.handleBlockArrival(b);

      if (b.disappearAfter !== undefined) {
        this.courseHandles.triggerDisappearingBlock(b.id);
      }

      if (b.speedPad) {
        const sp = b.speedPad;
        const padX = landedBlockState.currentX + sp.offsetX;
        const padZ = landedBlockState.currentZ + sp.offsetZ;
        const hitSpeedPad =
          Math.abs(this.pos.x - padX) <= sp.halfWidth + hw * 0.8 &&
          Math.abs(this.pos.z - padZ) <= sp.halfDepth + hw * 0.8;

        if (hitSpeedPad) {
          const wasBoosted = this.speedBoostTimer > 0.3;
          this.speedBoostTimer = sp.durationSeconds;
          this.speedBoostMultiplier = sp.speedMultiplier;
          this.courseHandles.triggerSpeedPadVisual(b.id);
          if (!wasBoosted) {
            this.courseHandles.spawnParticleBurst(padX, b.topY + 0.3, padZ, 0xf43f5e, 14);
            sfx.playSpeedBoost();
          }
        }
      }

      if (b.bouncePad && this.bounceCooldown <= 0) {
        const bp = b.bouncePad;
        const padX = landedBlockState.currentX + bp.offsetX;
        const padZ = landedBlockState.currentZ + bp.offsetZ;
        const hitPad =
          Math.abs(this.pos.x - padX) <= bp.halfSize + hw * 0.85 &&
          Math.abs(this.pos.z - padZ) <= bp.halfSize + hw * 0.85;

        if (hitPad) {
          this.vel.y = bp.launchVelocity;
          this.grounded = false;
          this.groundedBlockState = null;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.bounceCooldown = 0.18;
          this.squashY = 1.32;
          this.courseHandles.triggerBouncePadVisual(b.id);
          this.courseHandles.spawnParticleBurst(padX, b.topY + 0.35, padZ, 0x06b6d4, 16);
          sfx.playBounce();
        }
      }

      if (this.grounded) {
        if (!wasGrounded && impactSpeed > 3.5) {
          this.squashY = Math.max(0.76, 1 - impactSpeed * 0.015);
          sfx.playLand();
        }

        if (this.jumpBufferTimer > 0) {
          this.vel.y = PHYSICS.jumpVelocity;
          this.grounded = false;
          this.groundedBlockState = null;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.squashY = 1.24;
          sfx.playJump();
        }
      }
    }

    // Floating Coin Pickups
    if (!this.lobbyActive) {
      const px = this.pos.x;
      const py = this.pos.y + 0.82;
      const pz = this.pos.z;
      const coins = this.courseHandles.coins;
      for (let i = 0; i < coins.length; i++) {
        const c = coins[i];
        if (c.collected) continue;
        const dx = px - c.x;
        const dy = py - c.baseY;
        const dz = pz - c.z;
        if (dx * dx + dy * dy + dz * dz <= 1.45 * 1.45) {
          this.courseHandles.collectCoin(i);
          this.runCoinsCollected += 1;
          const updated = addCoinsToWallet(1);
          this.totalCoins = updated.coins;
          sfx.playCoin();
          this.pushHudSnapshot(true);
        }
      }
    }

    const springSteps = dt > 0.025 ? 2 : 1;
    const springDt = dt / springSteps;
    for (let s = 0; s < springSteps; s++) {
      const springForce = (1 - this.squashY) * 180 - this.squashVel * 18;
      this.squashVel += springForce * springDt;
      this.squashY = THREE.MathUtils.clamp(this.squashY + this.squashVel * springDt, 0.72, 1.34);
    }

    // Zero-Wait Instant Respawn
    const fallThresholdY = this.activeCheckpointBlock.topY - PHYSICS.fallDropOffset;
    if (this.pos.y < fallThresholdY) {
      this.falls += 1;
      sfx.playRespawn();
      this.resetRun(false);
    }

    if (this.runStarted && !this.completed && !this.lobbyActive) {
      this.elapsedSeconds += dt;
    }

    this.playerRig.root.position.copy(this.pos);
    this.playerRig.root.rotation.y = this.playerYaw;
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.playerRig.updateAnimation({
      dt,
      speedRatio: Math.min(1.35, horizSpeed / PHYSICS.moveSpeed),
      grounded: this.grounded,
      verticalVel: this.vel.y,
      squashY: this.squashY,
    });

    this.updateJumpTrail(dt);
    this.updateBlobShadow();
  }

  private handleBlockArrival(block: PlatformBlock) {
    if (block.checkpointNumber !== undefined && block.checkpointNumber > this.checkpointNumber) {
      this.checkpointNumber = block.checkpointNumber;
      this.activeCheckpointBlock = block;
      this.courseHandles.triggerCheckpointVisual(block.checkpointNumber);

      if (block.kind === 'finish') {
        if (!this.completed) {
          this.completed = true;
          this.completionTime = this.elapsedSeconds;

          const result = recordMapCompletion(
            this.currentMap.id,
            this.completionTime,
            this.currentMap.medals,
            this.currentMap.completionBonusCoins,
          );
          this.totalCoins = result.progression.coins;
          this.bestTime = result.progression.records[this.currentMap.id].bestTime;
          this.awardedMedal = result.medal;
          this.bonusCoinsAwarded = this.currentMap.completionBonusCoins;
          this.isNewBest = result.isNewBest;

          this.courseHandles.spawnParticleBurst(block.x, block.topY + 1.6, block.z, 0xfacc15, 28);
          this.setBanner(`${this.currentMap.title} Complete!`);
          sfx.playVictory();
          this.pushHudSnapshot(true);
        }
      } else {
        this.setBanner(
          `Checkpoint ${block.checkpointNumber}/${this.currentMap.totalCheckpoints} Reached!`,
        );
        sfx.playCheckpoint();
        this.pushHudSnapshot(true);
      }
    }
  }

  private updateBlobShadow() {
    _shadowRayOrigin.set(this.pos.x, this.pos.y + 0.45, this.pos.z);
    this.shadowRaycaster.set(_shadowRayOrigin, _shadowRayDir);
    this.shadowRaycaster.near = 0;
    this.shadowRaycaster.far = 26;
    _shadowHits.length = 0;
    this.shadowRaycaster.intersectObjects(this.courseHandles.shadowTargets, false, _shadowHits);

    let hitY: number | null = null;
    for (let i = 0; i < _shadowHits.length; i++) {
      const hit = _shadowHits[i];
      const rb = hit.object.userData.runtimeBlock as RuntimeBlockState | undefined;
      if (rb && !rb.solid) continue;
      if (hit.point.y <= this.pos.y + 0.35) {
        hitY = hit.point.y;
        break;
      }
    }
    _shadowHits.length = 0;

    if (hitY === null) {
      this.blobShadow.visible = false;
      return;
    }

    const heightAbove = Math.max(0, this.pos.y - hitY);
    const t = THREE.MathUtils.clamp(heightAbove / 8.0, 0, 1);
    this.blobShadow.visible = true;
    this.blobShadow.position.set(this.pos.x, hitY + 0.018, this.pos.z);
    this.blobShadow.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.52, t));
    this.blobShadowMat.opacity = THREE.MathUtils.lerp(0.34, 0.08, t);
  }

  private updateCamera(dt: number, snap = false) {
    const targetFov = this.speedBoostTimer > 0 ? 67 : 60;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
      this.camera.updateProjectionMatrix();
    }

    if (this.lobbyActive && !snap) {
      this.lobbyOrbitAngle += dt * 0.22;
      _camTarget.set(this.pos.x, this.pos.y + 1.4, this.pos.z - 4);
      _desiredCamPos.set(
        this.pos.x + Math.sin(this.lobbyOrbitAngle) * 13.5,
        this.pos.y + 6.2,
        this.pos.z - 2 + Math.cos(this.lobbyOrbitAngle) * 13.5,
      );
      this.camCurrentPos.lerp(_desiredCamPos, 1 - Math.exp(-4 * dt));
      this.camCurrentLook.lerp(_camTarget, 1 - Math.exp(-4 * dt));
      this.camera.position.copy(this.camCurrentPos);
      this.camera.lookAt(this.camCurrentLook);
      return;
    }

    if (snap) {
      this.camYaw = this.targetCamYaw;
      this.camPitch = this.targetCamPitch;
    } else {
      this.camYaw = THREE.MathUtils.damp(this.camYaw, this.targetCamYaw, 40, dt);
      this.camPitch = THREE.MathUtils.damp(this.camPitch, this.targetCamPitch, 40, dt);
    }

    _camTarget.set(this.pos.x, this.pos.y + 1.25, this.pos.z);

    const cosPitch = Math.cos(this.camPitch);
    const sinPitch = Math.sin(this.camPitch);
    _desiredCamPos.set(
      _camTarget.x + Math.sin(this.camYaw) * cosPitch * this.camDistance,
      _camTarget.y + sinPitch * this.camDistance,
      _camTarget.z + Math.cos(this.camYaw) * cosPitch * this.camDistance,
    );

    if (snap) {
      this.camCurrentPos.copy(_desiredCamPos);
      this.camCurrentLook.copy(_camTarget);
    } else {
      const followAlpha = 1 - Math.exp(-15 * dt);
      const lookAlpha = 1 - Math.exp(-18 * dt);
      this.camCurrentPos.lerp(_desiredCamPos, followAlpha);
      this.camCurrentLook.lerp(_camTarget, lookAlpha);
    }

    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);
  }

  private pushHudSnapshot(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 80) return;
    this.lastHudPush = now;

    this.onHudUpdate({
      mapId: this.currentMap.id,
      mapName: this.currentMap.displayName,
      difficulty: this.currentMap.difficulty,
      checkpointNumber: this.checkpointNumber,
      totalCheckpoints: this.currentMap.totalCheckpoints,
      elapsedSeconds: this.elapsedSeconds,
      falls: this.falls,
      speedBoostActive: this.speedBoostTimer > 0,
      totalCoins: this.totalCoins,
      runCoinsCollected: this.runCoinsCollected,
      runTotalCoins: this.currentMap.coins.length,
      completed: this.completed,
      completionTime: this.completionTime,
      awardedMedal: this.awardedMedal,
      bonusCoinsAwarded: this.bonusCoinsAwarded,
      isNewBest: this.isNewBest,
      bestTime: this.bestTime,
      goldSeconds: this.currentMap.medals.goldSeconds,
      silverSeconds: this.currentMap.medals.silverSeconds,
      checkpointBanner: this.checkpointBanner,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (!sync) {
      this.timeoutId = window.setTimeout(() => {
        this.timeoutId = 0;
        cb();
      }, 80);
      return;
    }
    const poll = () => {
      if (this.disposed || this.isTabHidden) {
        gl.deleteSync(sync);
        this.timeoutId = 0;
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.timeoutId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.timeoutId = window.setTimeout(() => {
          this.timeoutId = 0;
          cb();
        }, 80);
      }
    };
    this.timeoutId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame() {
    if (this.disposed || this.isTabHidden) {
      this.cancelScheduledFrames();
      return;
    }
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (nowMs?: number) => {
    this.rafId = 0;
    if (this.disposed || this.isTabHidden) {
      return;
    }

    const now = typeof nowMs === 'number' ? nowMs : performance.now();
    const rawDelta =
      this.lastFrameTimeMs > 0 ? Math.max(0, (now - this.lastFrameTimeMs) / 1000) : 1 / 60;
    this.lastFrameTimeMs = now;
    const dt = Math.min(rawDelta, 0.05);
    this.simElapsed += dt;

    this.courseHandles.updateSimulation(dt, this.simElapsed, this.completed);
    this.readInputs();
    this.stepPhysics(dt);
    this.updateCamera(dt, false);

    this.renderer.render(this.scene, this.camera);
    this.pushHudSnapshot(false);

    this.scheduleNextFrame();
  };

  public dispose() {
    this.disposed = true;
    this.cancelScheduledFrames();
    if (this.orientationRafId !== 0) {
      cancelAnimationFrame(this.orientationRafId);
      this.orientationRafId = 0;
    }
    if (this.bannerTimeoutId !== null) {
      window.clearTimeout(this.bannerTimeoutId);
      this.bannerTimeoutId = null;
    }
    if (this.orientationTimeoutId !== null) {
      window.clearTimeout(this.orientationTimeoutId);
      this.orientationTimeoutId = null;
    }
    this.unbindEvents();

    this.playerRig.dispose();
    this.courseHandles.dispose();
    this.trailMesh.dispose();
    this.trailGeo.dispose();
    this.trailMat.dispose();
    this.blobShadowGeo.dispose();
    this.blobShadowMat.dispose();
    this.hemiLight.dispose();
    this.sunLight.dispose();
    this.rimLight.dispose();
    this.envTexture.dispose();
    this.scene.environment = null;
    this.scene.background = null;
    this.scene.clear();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
