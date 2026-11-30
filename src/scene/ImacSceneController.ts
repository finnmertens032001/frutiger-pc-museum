import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { imacAudio } from '../audio/imacAudio';
import { PantherEngine } from '../panther/pantherEngine';
import { renderPantherScreen } from '../panther/pantherRenderer';
import { IMAC_COLORS, ImacColorId } from '../panther/pantherTypes';
import { updateLavaLampCanvas } from './imacMaterials';
import { buildEntireImacScene, ImacSceneRefs } from './imacProps';

export type ImacCameraPreset = 'desk' | 'crt' | 'ports' | 'rear';

interface CameraPose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}

const CAMERA_POSES: Record<ImacCameraPreset, CameraPose> = {
  desk: {
    pos: new THREE.Vector3(0.02, 0.54, 0.86),
    target: new THREE.Vector3(-0.02, 0.21, -0.14),
    fov: 48,
  },
  crt: {
    pos: new THREE.Vector3(-0.02, 0.265, 0.305),
    target: new THREE.Vector3(-0.02, 0.242, -0.06),
    fov: 44,
  },
  ports: {
    pos: new THREE.Vector3(0.68, 0.34, 0.30),
    target: new THREE.Vector3(0.04, 0.17, -0.18),
    fov: 46,
  },
  rear: {
    pos: new THREE.Vector3(-0.56, 0.56, -0.78),
    target: new THREE.Vector3(-0.02, 0.21, -0.16),
    fov: 46,
  },
};

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _curLookAt = new THREE.Vector3();

export class ImacSceneController {
  private container: HTMLElement;
  private engine: PantherEngine;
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
  private refs: ImacSceneRefs;
  private curResW: number;
  private curResH: number;
  private resBlackUntil = 0;

  private frameId = 0;
  private disposed = false;
  private lastTickMs = performance.now();
  private startMs = performance.now();
  private preset: ImacCameraPreset = 'desk';
  private degaussLevel = 0;
  private powerBlend = 1;
  private warmupBlend = 1;

  private portDoorOpen = false;
  private portDoorAngle = 0;
  private targetHandX = 0;
  private targetHandZ = 0;
  private curHandX = 0;
  private curHandZ = 0;
  private clickAnim = 0;
  private fingerAnim = [0, 0, 0, 0];
  private capsLockOn = false;
  private hudAcc = 0;
  private currentColorId: ImacColorId;

  constructor(container: HTMLElement, engine: PantherEngine, onStateSync: () => void) {
    this.container = container;
    this.engine = engine;
    this.onStateSync = onStateSync;
    this.currentColorId = engine.prefs.imacColor;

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
    this.scene.background = new THREE.Color(0x232630);
    this.scene.fog = new THREE.FogExp2(0x232630, 0.16);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xd4e4f7, 0x4b3524, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff4e0, 1.35);
    this.keyLight.position.set(-1.1, 1.6, 1.3);
    this.scene.add(this.keyLight);

    this.windowLight = new THREE.DirectionalLight(0xe0f2fe, 0.9);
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
    this.screenTexture.minFilter = THREE.LinearFilter;
    this.screenTexture.magFilter = THREE.LinearFilter;
    this.screenTexture.generateMipmaps = false;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.refs = buildEntireImacScene(this.scene, this.screenTexture, maxAniso, this.isSoftwareGl);
    for (const p of this.refs.firstPersonParts ?? []) p.visible = false;
    this.applyImacColor(this.engine.prefs.imacColor);

    this.dayMode = this.engine.roomDayMode;
    this.dayBlend = this.dayMode ? 1 : 0;

    renderPantherScreen(this.osCtx, this.engine);
    this.screenTexture.needsUpdate = true;

    this.bindEvents();
    this.startLoop();
  }

  public applyImacColor(colorId: ImacColorId): void {
    const spec = IMAC_COLORS.find((c) => c.id === colorId) ?? IMAC_COLORS[0];
    this.refs.shellMat.color.setHex(spec.shellHex);
    this.refs.shellMat.opacity = colorId === 'snow' ? 0.65 : 0.74;
    for (const m of this.refs.appleLogoMats) {
      m.color.setHex(colorId === 'snow' ? 0xcbd5e1 : spec.shellHex);
    }
    this.refs.screenGlowLight.color.set(spec.glowHex);
    this.currentColorId = colorId;
  }

  public setCameraPreset(p: ImacCameraPreset): void {
    this.preset = p;
  }

  public setDayMode(day: boolean): void {
    this.dayMode = day;
    this.engine.roomDayMode = day;
  }

  public isDayMode(): boolean {
    return this.dayMode;
  }

  public triggerDegauss(): void {
    this.degaussLevel = 1;
    imacAudio.playCrtDegauss();
  }

  private mapPointerToScreen(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);
    const hits = _raycaster.intersectObject(this.refs.crtHitMesh, false);
    if (hits.length === 0 || !hits[0].uv) return null;
    const uvScale = (this.refs.crtMat.uniforms.uUvScale?.value as number) || 1.025;
    const cx = (hits[0].uv.x * 2 - 1) * uvScale;
    const cy = (hits[0].uv.y * 2 - 1) * uvScale;
    const r2 = cx * cx + cy * cy;
    const u = Math.max(0, Math.min(1, cx * (1 + 0.026 * r2) * 0.5 + 0.5));
    const v = Math.max(0, Math.min(1, cy * (1 + 0.026 * r2) * 0.5 + 0.5));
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
      } else if (tag === 'cd_slot') {
        if (this.engine.opticalDisc) this.engine.ejectOpticalDisc();
        else this.engine.insertOpticalDisc('panther_cd');
      } else if (tag === 'port_door') {
        this.portDoorOpen = !this.portDoorOpen;
      } else if (tag === 'brightness') {
        this.engine.prefs.crtBrightness = this.engine.prefs.crtBrightness > 1.2 ? 0.85 : this.engine.prefs.crtBrightness + 0.12;
        this.engine.savePrefs();
      } else if (tag === 'contrast') {
        this.engine.prefs.crtContrast = this.engine.prefs.crtContrast > 1.2 ? 0.9 : this.engine.prefs.crtContrast + 0.1;
        this.engine.savePrefs();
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

      if (this.currentColorId !== this.engine.prefs.imacColor) {
        this.applyImacColor(this.engine.prefs.imacColor);
      }

      // Resolution change CRT flicker & resize
      if (this.curResW !== this.engine.screenWidth || this.curResH !== this.engine.screenHeight) {
        this.curResW = this.engine.screenWidth;
        this.curResH = this.engine.screenHeight;
        this.osCanvas.width = this.curResW;
        this.osCanvas.height = this.curResH;
        const oldTex = this.screenTexture;
        this.screenTexture = new THREE.CanvasTexture(this.osCanvas);
        this.screenTexture.colorSpace = THREE.SRGBColorSpace;
        this.screenTexture.minFilter = THREE.LinearFilter;
        this.screenTexture.magFilter = THREE.LinearFilter;
        this.screenTexture.generateMipmaps = false;
        this.refs.crtMat.uniforms.tScreen.value = this.screenTexture;
        oldTex.dispose();
        this.resBlackUntil = performance.now() + 180;
        this.engine.dirty = true;
      }

      // Render OS canvas when dirty or animating
      if (this.engine.dirty) {
        renderPantherScreen(this.osCtx, this.engine);
        this.screenTexture.needsUpdate = true;
        this.engine.dirty = false;
      }

      // Smooth camera preset interpolation
      const pose = CAMERA_POSES[this.preset];
      this.camera.position.lerp(pose.pos, Math.min(1, dt * 6));
      _curLookAt.lerp(pose.target, Math.min(1, dt * 6));
      this.camera.lookAt(_curLookAt);
      if (Math.abs(this.camera.fov - pose.fov) > 0.05) {
        this.camera.fov += (pose.fov - this.camera.fov) * Math.min(1, dt * 6);
        this.camera.updateProjectionMatrix();
      }

      // Day/Night blend
      const dayTarget = this.dayMode ? 1 : 0;
      this.dayBlend += (dayTarget - this.dayBlend) * Math.min(1, dt * 4);
      this.hemiLight.intensity = 0.35 + this.dayBlend * 0.6;
      this.keyLight.intensity = 0.4 + this.dayBlend * 1.05;
      this.windowLight.intensity = this.dayBlend * 0.95;
      this.refs.windowGlassMat.emissiveIntensity = 0.1 + this.dayBlend * 0.45;
      this.scene.background = new THREE.Color(this.dayBlend > 0.5 ? 0x262b36 : 0x0b0d14);

      // CRT Shader uniforms + power warmup + sleep pulsing LED
      const powered = this.engine.bootPhase !== 'off' && this.engine.bootPhase !== 'sleep';
      this.powerBlend += ((powered ? 1 : 0) - this.powerBlend) * Math.min(1, dt * 7);
      this.warmupBlend += ((powered && performance.now() > this.resBlackUntil ? 1 : 0) - this.warmupBlend) * Math.min(1, dt * 6);
      this.degaussLevel = Math.max(0, this.degaussLevel - dt * 0.7);

      const u = this.refs.crtMat.uniforms;
      u.uTime.value = elapsedSec;
      u.uPower.value = this.powerBlend;
      u.uWarmup.value = this.warmupBlend;
      u.uDegauss.value = this.degaussLevel;
      u.uBrightness.value = this.engine.prefs.crtBrightness;
      u.uContrast.value = this.engine.prefs.crtContrast;
      u.uScanlines.value = this.engine.prefs.scanlines;
      u.uResY.value = this.engine.screenHeight;
      u.uDayAmount.value = this.dayBlend;

      // Sleep LED (glowing pulsing amber during sleep, solid green when awake, off when off)
      if (this.engine.bootPhase === 'sleep') {
        const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(elapsedSec * 2.2));
        this.refs.powerLedMat.color.setHex(0xf59e0b);
        this.refs.powerLedMat.emissive.setHex(0xf59e0b);
        this.refs.powerLedMat.emissiveIntensity = pulse;
      } else if (this.engine.bootPhase === 'off') {
        this.refs.powerLedMat.emissiveIntensity = 0;
      } else {
        this.refs.powerLedMat.color.setHex(0x22c55e);
        this.refs.powerLedMat.emissive.setHex(0x22c55e);
        this.refs.powerLedMat.emissiveIntensity = 0.9;
      }

      // Slot-loading CD/DVD disc animation
      const loading = performance.now() < this.engine.opticalLoadingUntil;
      if (loading) {
        this.refs.cdDiscGroup.visible = true;
        const p = Math.max(0, (this.engine.opticalLoadingUntil - performance.now()) / 1300);
        this.refs.cdDiscGroup.position.z = 0.012 + p * 0.07;
        this.refs.opticalLedMat.emissive.setHex(0xf59e0b);
        this.refs.opticalLedMat.emissiveIntensity = 1.0;
      } else {
        this.refs.cdDiscGroup.visible = false;
        this.refs.opticalLedMat.emissiveIntensity = 0;
      }

      // Port door smooth hinge & Caps Lock LED
      const doorTarget = this.portDoorOpen ? -1.15 : 0;
      this.portDoorAngle += (doorTarget - this.portDoorAngle) * Math.min(1, dt * 8);
      this.refs.portDoorPivot.rotation.y = this.portDoorAngle;
      this.refs.capsLedMat.emissive.setHex(this.capsLockOn ? 0x22c55e : 0x000000);
      this.refs.capsLedMat.emissiveIntensity = this.capsLockOn ? 1.0 : 0;

      // Mouse & hands movement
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

      // Lava lamp animation & pinkish-ruby screen bounce
      updateLavaLampCanvas(this.refs.lavaCtx, this.refs.lavaTex, elapsedSec);
      this.refs.screenGlowLight.intensity = powered ? 0.36 + (1 - this.dayBlend) * 0.25 : 0;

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
