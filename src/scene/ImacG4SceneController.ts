import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { imacAudio } from '../audio/imacAudio';
import { PumaEngine } from '../puma/pumaEngine';
import { renderPumaScreen } from '../puma/pumaRenderer';
import { PUMA_OPTICAL_DISCS } from '../puma/pumaVfs';
import { createCdLabelTexture } from './imacG4Materials';
import { buildEntireImacG4Scene, ImacG4SceneRefs } from './imacG4Props';

export type ImacG4CameraPreset = 'desk' | 'lcd' | 'side' | 'rear';

interface CameraPose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}

const CAMERA_POSES: Record<ImacG4CameraPreset, CameraPose> = {
  desk: {
    pos: new THREE.Vector3(0.01, 0.44, 0.85),
    target: new THREE.Vector3(-0.02, 0.21, -0.02),
    fov: 48,
  },
  lcd: {
    pos: new THREE.Vector3(-0.02, 0.39, 0.29),
    target: new THREE.Vector3(-0.02, 0.38, -0.06),
    fov: 43,
  },
  side: {
    pos: new THREE.Vector3(0.56, 0.44, 0.34),
    target: new THREE.Vector3(-0.02, 0.25, -0.14),
    fov: 45,
  },
  rear: {
    pos: new THREE.Vector3(-0.24, 0.36, -0.68),
    target: new THREE.Vector3(-0.02, 0.15, -0.16),
    fov: 46,
  },
};

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _curLookAt = new THREE.Vector3();
const _orbitPivot = new THREE.Vector3(-0.02, 0.22, -0.17);
const _lcdCenter = new THREE.Vector3();
const _lcdQuat = new THREE.Quaternion();
const _lcdNormal = new THREE.Vector3();
const _goalPos = new THREE.Vector3();
const _goalTarget = new THREE.Vector3();

export class ImacG4SceneController {
  private container: HTMLElement;
  private engine: PumaEngine;
  private onStateSync: () => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private windowLight: THREE.DirectionalLight;
  private dayMode = true;
  private dayBlend = 1;

  private osCanvas: HTMLCanvasElement;
  private osCtx: CanvasRenderingContext2D;
  private screenTexture: THREE.CanvasTexture;
  private refs: ImacG4SceneRefs;
  private curResW: number;
  private curResH: number;
  private maxAniso: number;

  private frameId = 0;
  private disposed = false;
  private lastTickMs = performance.now();
  private startMs = performance.now();
  private preset: ImacG4CameraPreset = 'desk';
  private powerBlend = 1;
  private warmupBlend = 1;
  private trayBlend = 0;
  private lastDiscId: string | null = null;

  private targetHandX = 0;
  private targetHandZ = 0;
  private curHandX = 0;
  private curHandZ = 0;
  private clickAnim = 0;
  private fingerAnim = [0, 0, 0, 0];
  private capsLockOn = false;
  private hudAcc = 0;

  constructor(container: HTMLElement, engine: PumaEngine, onStateSync: () => void) {
    this.container = container;
    this.engine = engine;
    this.onStateSync = onStateSync;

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
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x252a34);
    this.scene.fog = new THREE.FogExp2(0x252a34, 0.14);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xdce9fa, 0x5c422c, 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff5e6, 1.32);
    this.keyLight.position.set(-1.0, 1.7, 1.35);
    this.scene.add(this.keyLight);

    this.windowLight = new THREE.DirectionalLight(0xe0f2fe, 0.85);
    this.windowLight.position.set(-2.0, 1.2, 0.1);
    this.scene.add(this.windowLight);

    const pose = CAMERA_POSES.desk;
    this.camera = new THREE.PerspectiveCamera(pose.fov, w / h, 0.05, 20);
    this.camera.position.copy(pose.pos);
    _curLookAt.copy(pose.target);
    this.camera.lookAt(_curLookAt);

    this.curResW = engine.screenWidth;
    this.curResH = engine.screenHeight;
    this.osCanvas = document.createElement('canvas');
    this.osCanvas.width = this.curResW;
    this.osCanvas.height = this.curResH;
    this.osCtx = this.osCanvas.getContext('2d')!;

    this.screenTexture = new THREE.CanvasTexture(this.osCanvas);
    this.screenTexture.colorSpace = THREE.SRGBColorSpace;
    this.screenTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.screenTexture.magFilter = THREE.LinearFilter;
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.screenTexture.anisotropy = this.maxAniso;

    this.refs = buildEntireImacG4Scene(this.scene, this.screenTexture, this.maxAniso, this.isSoftwareGl);
    for (const p of this.refs.firstPersonParts ?? []) p.visible = false;

    this.dayMode = this.engine.roomDayMode;
    this.dayBlend = this.dayMode ? 1 : 0;

    renderPumaScreen(this.osCtx, this.engine);
    this.screenTexture.needsUpdate = true;

    this.bindEvents();
    this.startLoop();
  }

  public setCameraPreset(p: ImacG4CameraPreset): void {
    this.preset = p;
  }

  public setDayMode(day: boolean): void {
    this.dayMode = day;
    this.engine.roomDayMode = day;
  }

  public isDayMode(): boolean {
    return this.dayMode;
  }

  private mapPointerToScreen(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);
    const hits = _raycaster.intersectObject(this.refs.lcdHitMesh, false);
    if (hits.length === 0 || !hits[0].uv) return null;
    const u = Math.max(0, Math.min(1, hits[0].uv.x));
    const v = Math.max(0, Math.min(1, hits[0].uv.y));
    return {
      x: Math.round(u * (this.engine.screenWidth - 1)),
      y: Math.round((1 - v) * (this.engine.screenHeight - 1)),
    };
  }

  private onPointerMove = (e: PointerEvent) => {
    const pt = this.mapPointerToScreen(e.clientX, e.clientY);
    if (pt) {
      this.renderer.domElement.style.cursor = 'none';
      this.targetHandX = (pt.x / this.engine.screenWidth - 0.5) * 0.085;
      this.targetHandZ = (pt.y / this.engine.screenHeight - 0.5) * 0.055;
      this.engine.onPointerMove(pt.x, pt.y);
    } else {
      this.renderer.domElement.style.cursor = 'default';
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    imacAudio.unlock();
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);

    const pt = this.mapPointerToScreen(e.clientX, e.clientY);
    if (pt) {
      this.clickAnim = 1;
      this.engine.onPointerDown(pt.x, pt.y, e.button);
      return;
    }

    const hwHits = _raycaster.intersectObjects(this.refs.hardwareHitMeshes, false);
    if (hwHits.length > 0) {
      const tag = hwHits[0].object.userData.hwTag as string;
      if (tag === 'power') {
        if (this.engine.bootPhase === 'off') this.engine.powerOn('normal');
        else this.engine.toggleSleep();
      } else if (tag === 'cd_tray') {
        this.engine.toggleTray();
      }
      this.onStateSync();
    }
  };

  private onPointerUp = () => {
    this.engine.onPointerUp();
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    imacAudio.unlock();
    imacAudio.playKey();
    if (e.getModifierState && e.getModifierState('CapsLock') !== this.capsLockOn) {
      this.capsLockOn = !this.capsLockOn;
    }
    const idx = Math.floor(Math.random() * 4);
    this.fingerAnim[idx] = 1;
    if (this.refs.keyMeshes.length > 0) {
      const k = this.refs.keyMeshes[Math.floor(Math.random() * this.refs.keyMeshes.length)];
      k.position.y = (k.userData.baseY as number) - 0.004;
      setTimeout(() => {
        k.position.y = k.userData.baseY as number;
      }, 95);
    }
    if (this.engine.onKeyDown(e)) {
      e.preventDefault();
      this.onStateSync();
    }
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('resize', this.onResize);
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
      const nowMs = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (nowMs - this.lastTickMs) / 1000));
      this.lastTickMs = nowMs;
      const elapsedSec = (nowMs - this.startMs) / 1000;

      this.engine.tick(dt);

      // Articulated Chrome Neck Live Kinematics (height & tilt + swivel!)
      const tilt = this.engine.prefs.neckTilt; // -1..1
      const swivel = this.engine.prefs.neckSwivel; // -1..1
      this.refs.armLowerPivot.rotation.y = swivel * 0.55;
      this.refs.armUpperPivot.rotation.x = 0.36 + tilt * 0.28;
      this.refs.displayHeadPivot.rotation.x = -0.44 - tilt * 0.16;

      // Resolution change LCD canvas resize
      if (this.curResW !== this.engine.screenWidth || this.curResH !== this.engine.screenHeight) {
        this.curResW = this.engine.screenWidth;
        this.curResH = this.engine.screenHeight;
        this.osCanvas.width = this.curResW;
        this.osCanvas.height = this.curResH;
        const oldTex = this.screenTexture;
        this.screenTexture = new THREE.CanvasTexture(this.osCanvas);
        this.screenTexture.colorSpace = THREE.SRGBColorSpace;
        this.screenTexture.minFilter = THREE.LinearMipmapLinearFilter;
        this.screenTexture.magFilter = THREE.LinearFilter;
        this.screenTexture.anisotropy = this.maxAniso;
        this.refs.lcdMat.uniforms.tScreen.value = this.screenTexture;
        oldTex.dispose();
        this.engine.dirty = true;
      }

      if (this.engine.dirty) {
        renderPumaScreen(this.osCtx, this.engine);
        this.screenTexture.needsUpdate = true;
        this.engine.dirty = false;
      }

      // Smooth polar-XZ camera transition (keeps Rear / Ports orbiting around exterior!)
      const pose = CAMERA_POSES[this.preset];
      if (this.preset === 'lcd') {
        this.refs.lcdHitMesh.getWorldPosition(_lcdCenter);
        this.refs.lcdHitMesh.getWorldQuaternion(_lcdQuat);
        _lcdNormal.set(0, 0, 1).applyQuaternion(_lcdQuat).normalize();
        _goalTarget.copy(_lcdCenter);
        _goalPos.copy(_lcdCenter).addScaledVector(_lcdNormal, 0.345);
      } else {
        _goalTarget.copy(pose.target);
        _goalPos.copy(pose.pos);
      }

      const camK = Math.min(1, dt * 6);
      const curDx = this.camera.position.x - _orbitPivot.x;
      const curDz = this.camera.position.z - _orbitPivot.z;
      const tarDx = _goalPos.x - _orbitPivot.x;
      const tarDz = _goalPos.z - _orbitPivot.z;
      const curR = Math.hypot(curDx, curDz);
      const tarR = Math.hypot(tarDx, tarDz);
      if (curR > 0.05 && tarR > 0.05 && this.preset !== 'lcd') {
        const curA = Math.atan2(curDz, curDx);
        const tarA = Math.atan2(tarDz, tarDx);
        let dA = tarA - curA;
        while (dA > Math.PI) dA -= Math.PI * 2;
        while (dA < -Math.PI) dA += Math.PI * 2;
        const nextA = curA + dA * camK;
        const nextR = curR + (tarR - curR) * camK;
        this.camera.position.x = _orbitPivot.x + Math.cos(nextA) * nextR;
        this.camera.position.z = _orbitPivot.z + Math.sin(nextA) * nextR;
        this.camera.position.y += (_goalPos.y - this.camera.position.y) * camK;
      } else {
        this.camera.position.lerp(_goalPos, camK);
      }

      _curLookAt.lerp(_goalTarget, camK);
      this.camera.lookAt(_curLookAt);
      if (Math.abs(this.camera.fov - pose.fov) > 0.05) {
        this.camera.fov += (pose.fov - this.camera.fov) * camK;
        this.camera.updateProjectionMatrix();
      }

      // Day/Night blend
      const dayTarget = this.dayMode ? 1 : 0;
      this.dayBlend += (dayTarget - this.dayBlend) * Math.min(1, dt * 4);
      this.hemiLight.intensity = 0.38 + this.dayBlend * 0.62;
      this.keyLight.intensity = 0.42 + this.dayBlend * 0.95;
      this.windowLight.intensity = this.dayBlend * 0.85;
      this.refs.windowGlassMat.emissiveIntensity = 0.1 + this.dayBlend * 0.45;
      this.scene.background = new THREE.Color(this.dayBlend > 0.5 ? 0x252a34 : 0x0b0e15);

      // LCD Shader uniforms + sleep pulsing white pinhole LED
      const powered = this.engine.bootPhase !== 'off' && this.engine.bootPhase !== 'sleep';
      this.powerBlend += ((powered ? 1 : 0) - this.powerBlend) * Math.min(1, dt * 8);
      this.warmupBlend += ((powered ? 1 : 0) - this.warmupBlend) * Math.min(1, dt * 6);

      const u = this.refs.lcdMat.uniforms;
      u.uTime.value = elapsedSec;
      u.uPower.value = this.powerBlend;
      u.uWarmup.value = this.warmupBlend;
      u.uBrightness.value = this.engine.prefs.lcdBrightness;
      u.uContrast.value = this.engine.prefs.lcdContrast;
      u.uDayAmount.value = this.dayBlend;

      if (this.engine.bootPhase === 'sleep') {
        const pulse = 0.12 + 0.88 * (0.5 + 0.5 * Math.sin(elapsedSec * 1.9));
        this.refs.sleepLedMat.emissiveIntensity = pulse;
      } else if (this.engine.bootPhase === 'off') {
        this.refs.sleepLedMat.emissiveIntensity = 0;
      } else {
        this.refs.sleepLedMat.emissiveIntensity = 0.65;
      }

      // Motorized SuperDrive Tray + Disc Artwork
      const trayGoal = this.engine.trayOpen ? 1 : 0;
      this.trayBlend += (trayGoal - this.trayBlend) * Math.min(1, dt * 7);
      this.refs.traySlideGroup.position.z = 0.075 + this.trayBlend * 0.095;
      if (this.lastDiscId !== this.engine.opticalDisc) {
        this.lastDiscId = this.engine.opticalDisc;
        if (this.engine.opticalDisc) {
          const spec = PUMA_OPTICAL_DISCS.find((d) => d.id === this.engine.opticalDisc);
          if (spec) {
            const old = this.refs.cdDiscMat.map;
            this.refs.cdDiscMat.map = createCdLabelTexture(spec.volumeName, spec.labelColor, this.maxAniso);
            this.refs.cdDiscMat.needsUpdate = true;
            old?.dispose();
          }
        }
      }
      this.refs.cdDiscMesh.visible = this.engine.opticalDisc !== null && this.trayBlend > 0.12;
      if (this.refs.cdDiscMesh.visible) {
        this.refs.cdDiscMesh.rotation.y += dt * 1.6;
      }

      // Caps Lock LED & Mouse / Hands animation
      this.refs.capsLedMat.emissive.setHex(this.capsLockOn ? 0x22c55e : 0x000000);
      this.refs.capsLedMat.emissiveIntensity = this.capsLockOn ? 1.0 : 0;

      this.curHandX += (this.targetHandX - this.curHandX) * Math.min(1, dt * 14);
      this.curHandZ += (this.targetHandZ - this.curHandZ) * Math.min(1, dt * 14);
      this.refs.mouseGroup.position.set(0.28 + this.curHandX, 0.012, 0.24 + this.curHandZ);
      this.refs.rightHandGroup.position.set(0.28 + this.curHandX, 0.035, 0.28 + this.curHandZ);

      this.clickAnim = Math.max(0, this.clickAnim - dt * 8);
      this.refs.rightClickFinger.rotation.x = -this.clickAnim * 0.25;
      for (let i = 0; i < 4; i++) {
        this.fingerAnim[i] = Math.max(0, this.fingerAnim[i] - dt * 7);
        this.refs.leftFingers[i].rotation.x = -this.fingerAnim[i] * 0.35;
      }

      this.refs.screenGlowLight.intensity = powered ? 0.28 + (1 - this.dayBlend) * 0.24 : 0;

      this.hudAcc += dt;
      if (this.hudAcc >= 0.25) {
        this.hudAcc = 0;
        this.onStateSync();
      }

      this.renderer.render(this.scene, this.camera);
      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    tick();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('resize', this.onResize);
    this.screenTexture.dispose();
    this.renderer.dispose();
    dom.remove();
  }
}
