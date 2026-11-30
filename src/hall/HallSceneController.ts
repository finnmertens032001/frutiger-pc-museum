import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { hallAudio } from '../audio/hallAudio';
import { buildHallArchitecture, HallArchitectureRefs } from './hallArchitecture';
import { buildHallDecor, HallDecorRefs } from './hallDecor';
import {
  createInitialPlayerState,
  GUIDED_TOUR_WAYPOINTS,
  PlayerBodyState,
  stepPlayerPhysics,
} from './hallPhysics';
import { buildAllHallStations, findStationById, HallStationHandle } from './hallStations';
import {
  HallHudState,
  QualityLevel,
  StationId,
  TimeOfDayPreset,
} from './hallTypes';

const _raycaster = new THREE.Raycaster();
const _ndcZero = new THREE.Vector2(0, 0);
const _ndcPtr = new THREE.Vector2();
const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _walkPos = new THREE.Vector3();
const _walkTarget = new THREE.Vector3();
const _leanPos = new THREE.Vector3();
const _leanTarget = new THREE.Vector3();
const _fitPos = new THREE.Vector3();
const _fitTarget = new THREE.Vector3();
const _lookDir = new THREE.Vector3();

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class HallSceneController {
  private container: HTMLElement;
  private onHudUpdate: (hud: HallHudState) => void;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private arch: HallArchitectureRefs;
  private decor: HallDecorRefs;
  private stations: HallStationHandle[];
  private interactColliders: THREE.Object3D[];
  private playerBodyGroup: THREE.Group;

  private player: PlayerBodyState = createInitialPlayerState();
  private keys = new Set<string>();
  private jumpJustPressed = false;
  private crouchToggle = false;
  private draggingLook = false;
  private dragMoved = false;
  private downX = 0;
  private downY = 0;
  private lastDragX = 0;
  private lastDragY = 0;

  private phase: 'title' | 'playing' | 'paused' = 'title';
  private pointerLocked = false;
  private hoveredStation: HallStationHandle | null = null;
  private activeStation: HallStationHandle | null = null;
  private leaningOutFrom: HallStationHandle | null = null;
  private leanT = 0; // 0 = walking, 1 = leaned in
  private zoomLevel = 0; // 0 = Desk POV, 1 = Screen-centered max zoom
  private guidedTour = false;
  private tourIdx = 0;
  private tourStayTimer = 0;

  private quality: QualityLevel = 'medium';
  private bloomEnabled = true;
  private timeOfDay: TimeOfDayPreset = 'noon';
  private volume = 72;
  private muted = false;
  private sensitivity = 1.0;
  private showHelp = false;
  private showFps = false;
  private fpsAvg = 60;

  private disposed = false;
  private frameId = 0;
  private lastMs = performance.now();
  private startMs = performance.now();
  private hudAcc = 0;
  private camFov = 68;

  constructor(
    container: HTMLElement,
    autostart: boolean,
    onHudUpdate: (hud: HallHudState) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.phase = autostart ? 'playing' : 'title';

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      preserveDrawingBuffer: this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.05, 320);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.quality = this.isSoftwareGl ? 'low' : 'high';
    this.arch = buildHallArchitecture(this.scene, maxAniso, this.isSoftwareGl, this.quality);
    this.decor = buildHallDecor(this.scene, maxAniso, this.isSoftwareGl);
    this.stations = buildAllHallStations(this.scene, maxAniso, this.isSoftwareGl, () => this.emitHud());
    this.interactColliders = this.stations.map((s) => s.interactCollider);

    // Subtle visitor body silhouette below eye height for floor/window reflections
    this.playerBodyGroup = new THREE.Group();
    const jacketMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      roughness: 0.35,
      clearcoat: 0.7,
    });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.48, 6, 12), jacketMat);
    torso.position.y = 1.02;
    const legs = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.12, 0.74, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    legs.position.y = 0.38;
    this.playerBodyGroup.add(torso, legs);
    this.scene.add(this.playerBodyGroup);

    if (!this.isSoftwareGl) {
      const rt = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        samples: 4,
      });
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.025, 0.12, 1.55);
      this.bloomPass.enabled = this.quality === 'high' && this.bloomEnabled;
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }

    this.syncDocumentState();
    this.bindEvents();
    this.emitHud();
    this.stepFrame(0.016);
    this.startLoop();
  }

  private syncDocumentState(): void {
    document.body.dataset.state = this.phase;
    document.body.dataset.station = this.activeStation?.meta.id ?? '';
    document.body.dataset.leanReady = this.activeStation && this.leanT >= 0.99 ? '1' : '0';
  }

  public startFromTitle(): void {
    hallAudio.unlock();
    this.phase = 'playing';
    this.syncDocumentState();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'title') return;
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.keys.clear();
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } else {
      this.phase = 'playing';
    }
    this.syncDocumentState();
    this.emitHud();
  }

  public setQuality(q: QualityLevel): void {
    this.quality = q;
    this.arch.setTimeOfDay(this.timeOfDay, q);
    if (!this.isSoftwareGl) {
      const pr = q === 'low' ? 1 : q === 'medium' ? Math.min(window.devicePixelRatio, 1.5) : Math.min(window.devicePixelRatio, 2);
      this.renderer.setPixelRatio(pr);
      this.renderer.shadowMap.enabled = q !== 'low';
      if (this.bloomPass) {
        this.bloomPass.enabled = q === 'high' && this.bloomEnabled;
      }
    }
    this.emitHud();
    this.renderCurrentFrame();
  }

  public toggleBloom(): void {
    this.bloomEnabled = !this.bloomEnabled;
    if (this.bloomPass) {
      this.bloomPass.enabled = this.quality === 'high' && this.bloomEnabled;
    }
    this.emitHud();
    this.renderCurrentFrame();
  }

  public setTimeOfDay(tod: TimeOfDayPreset): void {
    this.timeOfDay = tod;
    this.arch.setTimeOfDay(tod, this.quality);
    hallAudio.setTimeOfDay(tod);
    this.emitHud();
    this.renderCurrentFrame();
  }

  public setVolume(pct: number): void {
    this.volume = pct;
    hallAudio.setMasterVolume(pct);
    this.emitHud();
  }

  public toggleMute(): void {
    this.muted = !this.muted;
    hallAudio.setMuted(this.muted);
    this.emitHud();
  }

  public setSensitivity(val: number): void {
    this.sensitivity = val;
    this.emitHud();
  }

  public toggleHelp(): void {
    this.showHelp = !this.showHelp;
    this.emitHud();
  }

  public toggleFps(): void {
    this.showFps = !this.showFps;
    this.emitHud();
  }

  public toggleGuidedTour(): void {
    this.guidedTour = !this.guidedTour;
    if (this.guidedTour) {
      if (this.activeStation) this.leanOut();
      this.tourIdx = 0;
      this.tourStayTimer = 0;
      this.phase = 'playing';
      this.syncDocumentState();
    }
    this.emitHud();
  }

  public setZoomLevel(val: number): void {
    if (!this.activeStation) return;
    this.zoomLevel = Math.max(0, Math.min(1, val));
    this.emitHud();
  }

  public toggleFitScreen(): void {
    if (!this.activeStation) return;
    this.zoomLevel = this.zoomLevel >= 0.85 ? 0 : 1;
    this.emitHud();
  }

  public resetActiveStation(): void {
    this.activeStation?.resetMachine();
  }

  public stationPanelAction(id: string): void {
    this.activeStation?.onPanelAction?.(id);
    this.emitHud();
  }

  public leanInTo(stationId: StationId): void {
    const target = findStationById(this.stations, stationId);
    if (!target) return;
    hallAudio.unlock();
    hallAudio.playLeanSwoosh(true);
    hallAudio.syncActiveStationAudio(target.meta.id);

    this.guidedTour = false;
    this.activeStation = target;
    this.leaningOutFrom = null;
    this.zoomLevel = 0;
    this.keys.clear();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.syncDocumentState();
    this.emitHud();
  }

  public leanOut(): void {
    if (!this.activeStation) return;
    hallAudio.playLeanSwoosh(false);
    hallAudio.syncActiveStationAudio(null);
    this.leaningOutFrom = this.activeStation;
    this.activeStation = null;
    this.zoomLevel = 0;
    this.renderer.domElement.style.cursor = 'default';
    this.syncDocumentState();
    this.emitHud();
  }

  private emitHud(): void {
    this.onHudUpdate({
      phase: this.phase,
      pointerLocked: this.pointerLocked,
      hoveredStation: this.hoveredStation?.meta ?? null,
      activeStation: this.activeStation?.meta ?? null,
      fitScreen: this.zoomLevel >= 0.85,
      zoomLevel: this.zoomLevel,
      guidedTour: this.guidedTour,
      showHelp: this.showHelp,
      showFps: this.showFps,
      fps: Math.round(this.fpsAvg),
      quality: this.quality,
      bloomEnabled: this.bloomEnabled,
      timeOfDay: this.timeOfDay,
      volume: this.volume,
      muted: this.muted,
      sensitivity: this.sensitivity,
      crouching: this.player.crouching,
      stationBootPhase: this.activeStation?.getBootPhase() ?? '',
      stationHint: this.activeStation?.getHintText() ?? '',
      stationPanel: this.activeStation?.getPanel?.() ?? [],
    });
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.phase === 'title') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.startFromTitle();
      }
      return;
    }

    // When leaned into a computer: Esc or Tab leans back out, otherwise route keys directly to OS
    if (this.activeStation) {
      // Esc leans out unless the machine is showing something that Esc closes (a menu, SETUP)
      const escToMachine = e.key === 'Escape' && (this.activeStation.wantsEscape?.() ?? false);
      if ((e.key === 'Escape' && !escToMachine) || e.key === 'Tab') {
        e.preventDefault();
        this.leanOut();
        return;
      }
      if (this.activeStation.onKeyDown(e)) {
        e.preventDefault();
      }
      return;
    }

    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      this.togglePause();
      return;
    }
    if (e.key === 'h' || e.key === 'H') {
      this.toggleHelp();
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      this.toggleMute();
      return;
    }
    if (e.key === 'g' || e.key === 'G') {
      this.toggleGuidedTour();
      return;
    }

    if (this.phase !== 'playing') return;

    if (e.code === 'KeyE' && this.hoveredStation) {
      e.preventDefault();
      this.leanInTo(this.hoveredStation.meta.id);
      return;
    }

    if (e.code === 'KeyC') {
      this.crouchToggle = !this.crouchToggle;
    }
    if (e.code === 'Space' && !this.keys.has('Space')) {
      this.jumpJustPressed = true;
    }

    if (
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft'].includes(
        e.code
      )
    ) {
      this.guidedTour = false;
      this.keys.add(e.code);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (this.activeStation) {
      this.activeStation.onKeyUp(e);
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    hallAudio.unlock();
    if (this.phase !== 'playing') return;

    if (this.activeStation) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      _ndcPtr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _ndcPtr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndcPtr, this.camera);
      this.activeStation.onPointerDown(_raycaster, e.button);
      return;
    }

    // Clicking while looking closely at a station leans in; dragging looks smoothly; click-without-drag locks pointer
    if (e.button === 0 && !this.pointerLocked) {
      if (this.hoveredStation) {
        this.leanInTo(this.hoveredStation.meta.id);
        return;
      }
      this.draggingLook = true;
      this.dragMoved = false;
      this.downX = e.clientX;
      this.downY = e.clientY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;

    if (this.activeStation) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      _ndcPtr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _ndcPtr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndcPtr, this.camera);
      const hitKind = this.activeStation.onPointerMove(_raycaster);
      this.renderer.domElement.style.cursor =
        hitKind === 'screen' ? 'none' : hitKind === 'hardware' ? 'pointer' : 'default';
      return;
    }

    if (this.pointerLocked) {
      if (Math.abs(e.movementX) < 350 && Math.abs(e.movementY) < 350) {
        const sens = 0.0021 * this.sensitivity;
        this.player.yaw -= e.movementX * sens;
        this.player.pitch = Math.max(-1.25, Math.min(1.25, this.player.pitch - e.movementY * sens));
        this.guidedTour = false;
      }
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 4) {
        this.dragMoved = true;
      }
      const sens = 0.004 * this.sensitivity;
      this.player.yaw -= dx * sens;
      this.player.pitch = Math.max(-1.25, Math.min(1.25, this.player.pitch - dy * sens));
      this.guidedTour = false;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const wasClickNoDrag = this.draggingLook && !this.dragMoved && e.button === 0;
    this.draggingLook = false;
    if (wasClickNoDrag && this.phase === 'playing' && !this.activeStation && !this.pointerLocked) {
      this.renderer.domElement.requestPointerLock?.();
    }
    if (this.activeStation) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      _ndcPtr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _ndcPtr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndcPtr, this.camera);
      this.activeStation.onPointerUp(_raycaster, e.button);
    }
  };

  private onContextMenu = (e: MouseEvent) => e.preventDefault();

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onWindowBlur = () => {
    this.keys.clear();
    this.draggingLook = false;
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.renderCurrentFrame();
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.onResize);
  }

  private stepFrame(rawDt: number): void {
    const now = performance.now();
    const wallDt = Math.min(0.45, Math.max(0.001, rawDt));
    const elapsed = (now - this.startMs) / 1000;
    const instFps = 1 / Math.max(0.001, rawDt);
    this.fpsAvg = this.fpsAvg * 0.9 + instFps * 0.1;

    this.arch.update(elapsed, wallDt);
    this.decor.update(
      elapsed,
      wallDt,
      this.quality,
      this.activeStation?.meta.id ?? null,
      this.player.x,
      this.player.y,
      this.player.z,
      Math.hypot(this.player.vx, this.player.vz)
    );

    // Update Lean-In blend (~0.62s wall-clock smooth ease on both GPU and SwiftShader)
    const leanGoal = this.activeStation ? 1 : 0;
    const leanStep = wallDt / 0.62;
    const prevReady = document.body.dataset.leanReady;
    if (this.leanT < leanGoal) this.leanT = Math.min(1, this.leanT + leanStep);
    else if (this.leanT > leanGoal) {
      this.leanT = Math.max(0, this.leanT - leanStep);
      if (this.leanT === 0) this.leaningOutFrom = null;
    }
    const nextReady = this.activeStation && this.leanT >= 0.99 ? '1' : '0';
    if (prevReady !== nextReady) {
      document.body.dataset.leanReady = nextReady;
    }

    // Tick all computer stations (user hands disabled in POVs)
    const simDt = Math.min(0.1, wallDt);
    for (const st of this.stations) {
      const isCurrent = this.activeStation === st;
      st.tick(simDt, elapsed, isCurrent, false);
    }

    if (this.phase === 'title') {
      // Live cinematic camera glide through The Retro Computer Hall
      const a = elapsed * 0.16;
      _camPos.set(Math.sin(a) * 2.3, 2.35 + Math.sin(a * 0.7) * 0.25, 11.4 - (Math.cos(a) * 0.5 + 0.5) * 8.0);
      _camTarget.set(-0.6 * Math.sin(a * 0.5), 1.35, -5.8);
      this.camera.position.copy(_camPos);
      this.camera.lookAt(_camTarget);
      this.playerBodyGroup.visible = false;
    } else {
      // Playing or Paused
      if (this.phase === 'playing' && !this.activeStation) {
        if (this.guidedTour) {
          const wp = GUIDED_TOUR_WAYPOINTS[this.tourIdx];
          const dx = wp.x - this.player.x;
          const dz = wp.z - this.player.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.15) {
            this.player.x += (dx / dist) * Math.min(dist, wallDt * 2.8);
            this.player.z += (dz / dist) * Math.min(dist, wallDt * 2.8);
          } else {
            this.tourStayTimer += wallDt;
            if (this.tourStayTimer > 3.2) {
              this.tourStayTimer = 0;
              this.tourIdx = (this.tourIdx + 1) % GUIDED_TOUR_WAYPOINTS.length;
            }
          }
          const desiredYaw = Math.atan2(-(wp.lookX - this.player.x), -(wp.lookZ - this.player.z));
          let diff = desiredYaw - this.player.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.player.yaw += diff * (1 - Math.exp(-3.2 * wallDt));
          const horizDist = Math.max(0.5, Math.hypot(wp.lookX - this.player.x, wp.lookZ - this.player.z));
          const desiredPitch = Math.atan2(wp.lookY - (this.player.y + this.player.eyeOffset), horizDist);
          this.player.pitch += (desiredPitch - this.player.pitch) * (1 - Math.exp(-3.2 * wallDt));
        } else {
          const fwd =
            (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
            (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
          const str =
            (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
            (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
          const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
          const crouch = this.crouchToggle || this.keys.has('ControlLeft');
          let rem = wallDt;
          let jumpPending = this.jumpJustPressed;
          this.jumpJustPressed = false;
          while (rem > 0.0001) {
            const subDt = Math.min(0.05, rem);
            rem -= subDt;
            const res = stepPlayerPhysics(
              this.player,
              { forward: fwd, strafe: str, sprint, crouch, jumpJustPressed: jumpPending },
              subDt
            );
            jumpPending = false;
            if (res.stepped) hallAudio.playFootstep(res.surface);
            if (res.landed) hallAudio.playFootstep(res.surface);
          }
        }
      }

      // Update player torso/legs world position for floor/window reflections
      this.playerBodyGroup.visible = true;
      this.playerBodyGroup.position.set(this.player.x, this.player.y, this.player.z);
      this.playerBodyGroup.rotation.y = this.player.yaw;

      // Compute walking camera pose
      const bobAmp = this.player.grounded ? Math.min(1, Math.hypot(this.player.vx, this.player.vz) / 4.5) * 0.032 : 0;
      const bobY = Math.sin(this.player.walkPhase) * bobAmp;
      _walkPos.set(this.player.x, this.player.y + this.player.eyeOffset + bobY, this.player.z);
      _lookDir.set(
        -Math.sin(this.player.yaw) * Math.cos(this.player.pitch),
        Math.sin(this.player.pitch),
        -Math.cos(this.player.yaw) * Math.cos(this.player.pitch)
      );
      _walkTarget.copy(_walkPos).add(_lookDir);

      // Compute Lean-In camera pose & continuous screen-centered zoom blend
      const poseStation = this.activeStation ?? this.leaningOutFrom;
      let goalFov = 68;
      if (poseStation && this.leanT > 0.001) {
        const deskFov = poseStation.getLeanPose(false, _leanPos, _leanTarget);
        let targetLeanFov = deskFov;
        if (this.zoomLevel > 0.001) {
          const fitFov = poseStation.getLeanPose(true, _fitPos, _fitTarget);
          const zBlend = easeInOutCubic(this.zoomLevel);
          _leanPos.lerp(_fitPos, zBlend);
          _leanTarget.lerp(_fitTarget, zBlend);
          targetLeanFov = THREE.MathUtils.lerp(deskFov, fitFov, zBlend);
        }
        const b = easeInOutCubic(this.leanT);
        goalFov = THREE.MathUtils.lerp(68, targetLeanFov, b);
        _camPos.lerpVectors(_walkPos, _leanPos, b);
        _camTarget.lerpVectors(_walkTarget, _leanTarget, b);
      } else {
        _camPos.copy(_walkPos);
        _camTarget.copy(_walkTarget);
      }

      if (Math.abs(this.camFov - goalFov) > 0.05) {
        this.camFov += (goalFov - this.camFov) * (1 - Math.exp(-10 * wallDt));
        this.camera.fov = this.camFov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.copy(_camPos);
      this.camera.lookAt(_camTarget);

      // Crosshair look-at station detection when walking
      if (!this.activeStation && this.phase === 'playing') {
        _raycaster.setFromCamera(_ndcZero, this.camera);
        _raycaster.far = 3.6;
        const hits = _raycaster.intersectObjects(this.interactColliders, false);
        let nextHover: HallStationHandle | null = null;
        if (hits.length > 0) {
          const id = hits[0].object.userData.stationId as StationId;
          nextHover = findStationById(this.stations, id);
        }
        if (nextHover !== this.hoveredStation) {
          this.hoveredStation = nextHover;
          this.emitHud();
        }
        _raycaster.far = Infinity;
      } else if (this.hoveredStation !== null) {
        this.hoveredStation = null;
        this.emitHud();
      }

      hallAudio.updateListenerSpatial(
        this.player.x,
        this.player.z,
        this.player.yaw,
        this.activeStation?.meta.id ?? null
      );
    }

    this.hudAcc += wallDt;
    if (this.showFps && this.hudAcc >= 0.4) {
      this.hudAcc = 0;
      this.emitHud();
    }

    this.renderCurrentFrame();
  }

  private renderCurrentFrame(): void {
    if (this.composer && !this.isSoftwareGl && this.quality === 'high') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync
          ? gl.clientWaitSync(sync, gl.SYNC_FLUSH_COMMANDS_BIT, 0)
          : gl.ALREADY_SIGNALED;
        if (status === gl.TIMEOUT_EXPIRED) {
          this.frameId = window.setTimeout(poll, 16);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastMs) / 1000;
      this.lastMs = now;
      this.stepFrame(rawDt);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.onResize);
    for (const s of this.stations) s.dispose();
    hallAudio.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
