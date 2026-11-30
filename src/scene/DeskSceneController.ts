import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { retroAudio } from '../audio/retroAudio';
import { FloppyDiskId } from '../os/floppies';
import { Win95Engine } from '../os/win95Engine';
import { renderWin95Screen } from '../os/win95Renderer';
import { buildEntireDeskScene, DeskSceneRefs } from './deskProps';

export type CameraPreset = 'desk' | 'crt' | 'overview';

interface CameraPose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}

const CAMERA_POSES: Record<CameraPreset, CameraPose> = {
  desk: {
    pos: new THREE.Vector3(0.03, 0.94, 1.38),
    target: new THREE.Vector3(-0.01, 0.44, -0.04),
    fov: 50,
  },
  crt: {
    pos: new THREE.Vector3(-0.04, 0.56, 0.55),
    target: new THREE.Vector3(-0.04, 0.545, -0.18),
    fov: 45,
  },
  overview: {
    pos: new THREE.Vector3(0.42, 1.04, 1.52),
    target: new THREE.Vector3(0.02, 0.44, -0.04),
    fov: 52,
  },
};

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _curLookAt = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();
const _offsetMat = new THREE.Matrix4();
const _hitArray: THREE.Object3D[] = [];
const _floppyHitArray: THREE.Object3D[] = [];
const _hwHitArray: THREE.Object3D[] = [];

export class DeskSceneController {
  private container: HTMLElement;
  private engine: Win95Engine;
  private onStateSync: () => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private windowLight: THREE.DirectionalLight;
  private lampLight: THREE.PointLight;
  private rimLight: THREE.DirectionalLight;
  private dayMode = true;
  private dayBlend = 1.0;

  private osCanvas: HTMLCanvasElement;
  private osCtx: CanvasRenderingContext2D;
  private screenTexture: THREE.CanvasTexture;
  private refs: DeskSceneRefs;
  private currentResW: number;
  private currentResH: number;
  private resSwitchBlackUntil = 0;

  private frameId = 0;
  private disposed = false;
  private lastTickMs = performance.now();
  private startMs = performance.now();
  private preset: CameraPreset = 'desk';
  private degaussLevel = 0;
  private powerBlend = 1;
  private warmupBlend = 1;

  // Hand & peripheral animation targets
  private targetHandX = 0;
  private targetHandZ = 0;
  private curHandX = 0;
  private curHandZ = 0;
  private leftClickAnim = 0;
  private rightClickAnim = 0;
  private leftFingerAnim = [0, 0, 0, 0];
  private hudSyncAcc = 0;
  private lastTapTime = 0;

  // Keyboard lock LED states
  private numLockOn = true;
  private capsLockOn = false;
  private scrollLockOn = false;

  constructor(container: HTMLElement, engine: Win95Engine, onStateSync: () => void) {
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
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x282d38);
    this.scene.fog = new THREE.FogExp2(0x282d38, 0.16);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xc2d8f2, 0x4b3524, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d8, 1.35);
    this.keyLight.position.set(-1.3, 1.9, 1.2);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 0.3;
    this.keyLight.shadow.camera.far = 5.0;
    this.keyLight.shadow.camera.left = -1.6;
    this.keyLight.shadow.camera.right = 1.6;
    this.keyLight.shadow.camera.top = 1.6;
    this.keyLight.shadow.camera.bottom = -1.6;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    // Warm sunlight streaming from left window blinds (strong in Day, off in Night)
    this.windowLight = new THREE.DirectionalLight(0xffe6ba, 0.85);
    this.windowLight.position.set(-2.2, 1.5, 0.2);
    this.scene.add(this.windowLight);

    // Warm desk lamp local pool on upper left
    this.lampLight = new THREE.PointLight(0xffcb7d, 1.35, 3.4, 1.5);
    this.lampLight.position.set(-0.72, 0.62, -0.15);
    this.scene.add(this.lampLight);

    this.rimLight = new THREE.DirectionalLight(0x88b4e6, 0.42);
    this.rimLight.position.set(1.6, 1.2, -1.2);
    this.scene.add(this.rimLight);

    const pose = CAMERA_POSES.desk;
    this.camera = new THREE.PerspectiveCamera(pose.fov, w / h, 0.05, 25);
    this.camera.position.copy(pose.pos);
    _curLookAt.copy(pose.target);
    this.camera.lookAt(_curLookAt);

    this.currentResW = this.engine.screenWidth;
    this.currentResH = this.engine.screenHeight;
    this.osCanvas = document.createElement('canvas');
    this.osCanvas.width = this.currentResW;
    this.osCanvas.height = this.currentResH;
    this.osCtx = this.osCanvas.getContext('2d')!;

    this.screenTexture = this.createScreenTexture(this.osCanvas);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    this.refs = buildEntireDeskScene(this.scene, this.screenTexture, maxAniso, this.isSoftwareGl);
    for (const p of this.refs.firstPersonParts ?? []) p.visible = false;
    _hitArray.length = 0;
    _hitArray.push(this.refs.crtHitMesh);
    _floppyHitArray.length = 0;
    _floppyHitArray.push(this.refs.fddEjectHitMesh, ...this.refs.floppyMeshes.map((f) => f.group));
    _hwHitArray.length = 0;
    _hwHitArray.push(...this.refs.hardwareHitMeshes);

    const isPowered = this.engine.bootPhase !== 'off';
    this.powerBlend = isPowered ? 1 : 0;
    this.warmupBlend = isPowered ? 1 : 0;
    this.dayMode = this.engine.roomDayMode;
    this.dayBlend = this.dayMode ? 1 : 0;

    renderWin95Screen(this.osCtx, this.engine);
    this.screenTexture.needsUpdate = true;
    this.engine.dirty = false;

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private createScreenTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return tex;
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.preset = preset;
  }

  public getCameraPreset(): CameraPreset {
    return this.preset;
  }

  public setDayMode(day: boolean): void {
    this.dayMode = day;
    this.engine.roomDayMode = day;
    retroAudio.setOutdoorAmbient(retroAudio.isOutdoorEnabled(), day);
  }

  public isDayMode(): boolean {
    return this.dayMode;
  }

  public triggerDegauss(): void {
    this.degaussLevel = 1.0;
    retroAudio.playCrtDegauss();
  }

  public triggerResolutionFlicker(): void {
    this.resSwitchBlackUntil = performance.now() + 260;
  }

  private raycastCrt(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.targetHandX = Math.max(-1, Math.min(1, _ndc.x));
    this.targetHandZ = Math.max(-1, Math.min(1, -_ndc.y));

    _raycaster.setFromCamera(_ndc, this.camera);
    const hits = _raycaster.intersectObjects(_hitArray, false);
    if (hits.length === 0 || !hits[0].uv) return null;

    const uv = hits[0].uv;
    return {
      x: uv.x * this.engine.screenWidth,
      y: (1 - uv.y) * this.engine.screenHeight,
    };
  }

  private raycastFloppy(): { type: 'eject' } | { type: 'disk'; id: FloppyDiskId } | null {
    _raycaster.setFromCamera(_ndc, this.camera);
    const hits = _raycaster.intersectObjects(_floppyHitArray, true);
    if (hits.length === 0) return null;
    const obj = hits[0].object;
    if (obj.userData.floppyEject) return { type: 'eject' };
    const id = obj.userData.floppyId as FloppyDiskId | undefined;
    if (id) return { type: 'disk', id };
    return null;
  }

  private raycastHardware(): 'power' | 'turbo' | 'reset' | 'degauss' | null {
    _raycaster.setFromCamera(_ndc, this.camera);
    const hits = _raycaster.intersectObjects(_hwHitArray, false);
    if (hits.length === 0) return null;
    return (hits[0].object.userData.hardwareAction as 'power' | 'turbo' | 'reset' | 'degauss') ?? null;
  }

  private handlePointerMove = (e: PointerEvent) => {
    const pt = this.raycastCrt(e.clientX, e.clientY);
    if (pt) {
      if (this.renderer.domElement.style.cursor !== 'none') {
        this.renderer.domElement.style.cursor = 'none';
      }
      this.engine.onPointerMove(pt.x, pt.y);
      this.targetHandX = (pt.x / this.engine.screenWidth) * 2 - 1;
      this.targetHandZ = (pt.y / this.engine.screenHeight) * 2 - 1;
    } else {
      const fHit = this.raycastFloppy();
      const hwHit = !fHit ? this.raycastHardware() : null;
      const desired = fHit || hwHit ? 'pointer' : 'default';
      if (this.renderer.domElement.style.cursor !== desired) {
        this.renderer.domElement.style.cursor = desired;
      }
    }
  };

  private handlePointerLeave = () => {
    this.renderer.domElement.style.cursor = 'default';
  };

  private handlePointerDown = (e: PointerEvent) => {
    retroAudio.unlock();
    const button = e.button === 2 ? 2 : 0;

    const pt = this.raycastCrt(e.clientX, e.clientY);
    if (pt) {
      if (button === 2) this.rightClickAnim = 1;
      else this.leftClickAnim = 1;
      retroAudio.playMouseClick(true);

      const now = performance.now();
      const isDbl = button === 0 && now - this.lastTapTime < 340;
      this.lastTapTime = now;
      this.engine.onPointerDown(pt.x, pt.y, button);
      if (isDbl) {
        this.engine.onDoubleClick(pt.x, pt.y);
      }
      this.onStateSync();
      return;
    }

    if (button === 0) {
      const hwHit = this.raycastHardware();
      if (hwHit) {
        if (hwHit === 'power') this.engine.powerToggle();
        else if (hwHit === 'turbo') this.engine.toggleTurbo();
        else if (hwHit === 'reset') this.engine.reboot();
        else if (hwHit === 'degauss') this.triggerDegauss();
        this.onStateSync();
        return;
      }

      const fHit = this.raycastFloppy();
      if (fHit) {
        if (fHit.type === 'eject' || fHit.id === this.engine.floppy.insertedDiskId) {
          this.engine.ejectFloppyDisk();
        } else {
          this.engine.insertFloppyDisk(fHit.id);
        }
        this.onStateSync();
      }
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    const button = e.button === 2 ? 2 : 0;
    retroAudio.playMouseClick(false);
    const pt = this.raycastCrt(e.clientX, e.clientY);
    if (pt) {
      this.engine.onPointerUp(pt.x, pt.y, button);
    } else {
      this.engine.onPointerUp(this.engine.cursorX, this.engine.cursorY, button);
    }
    this.onStateSync();
  };

  private handleWheel = (e: WheelEvent) => {
    const pt = this.raycastCrt(e.clientX, e.clientY);
    if (pt) {
      e.preventDefault();
      this.engine.onWheel(e.deltaY);
    }
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      return;
    }
    retroAudio.unlock();

    // Update keyboard lock LEDs
    if (typeof e.getModifierState === 'function') {
      this.numLockOn = e.getModifierState('NumLock');
      this.capsLockOn = e.getModifierState('CapsLock');
      this.scrollLockOn = e.getModifierState('ScrollLock');
    }
    if (e.code === 'NumLock') this.numLockOn = !this.numLockOn;
    if (e.code === 'CapsLock') this.capsLockOn = !this.capsLockOn;
    if (e.code === 'ScrollLock') this.scrollLockOn = !this.scrollLockOn;

    const heavy = e.key === ' ' || e.key === 'Enter' || e.key === 'Backspace';
    retroAudio.playKeyClick(heavy);

    const codeHash = e.code.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const fingerIdx = codeHash % 4;
    this.leftFingerAnim[fingerIdx] = 1.0;
    const keyIdx =
      e.key === ' '
        ? 45
        : Math.min(this.refs.keyPressOffsets.length - 1, 13 + (codeHash % Math.max(1, this.refs.keyPressOffsets.length - 15)));
    if (keyIdx >= 0 && keyIdx < this.refs.keyPressOffsets.length) {
      this.refs.keyPressOffsets[keyIdx] = 1.0;
    }

    const handled = this.engine.onKeyDown(e);
    if (handled) {
      e.preventDefault();
      this.onStateSync();
    }
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('wheel', this.handleWheel, { passive: false });
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('resize', this.handleResize);
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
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
      const dt = Math.min(0.1, Math.max(0.001, (now - this.lastTickMs) / 1000));
      this.lastTickMs = now;
      const elapsed = (now - this.startMs) / 1000;

      // Handle live resolution switching (640x480 / 800x600 / 1024x768)
      if (
        this.engine.screenWidth !== this.currentResW ||
        this.engine.screenHeight !== this.currentResH
      ) {
        this.currentResW = this.engine.screenWidth;
        this.currentResH = this.engine.screenHeight;
        this.osCanvas.width = this.currentResW;
        this.osCanvas.height = this.currentResH;
        const oldTex = this.screenTexture;
        this.screenTexture = this.createScreenTexture(this.osCanvas);
        this.refs.crtShaderMat.uniforms.tScreen.value = this.screenTexture;
        oldTex.dispose();
        this.triggerResolutionFlicker();
        this.engine.dirty = true;
      }

      // 1. Advance Win95 OS timers & render CanvasTexture
      this.engine.tick(dt);
      if (this.engine.dirty) {
        renderWin95Screen(this.osCtx, this.engine);
        this.screenTexture.needsUpdate = true;
        this.engine.dirty = false;
      }

      // 2. Smoothly damp Camera POV preset
      const pose = CAMERA_POSES[this.preset];
      const dampLambda = 6.5;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, pose.pos.x, dampLambda, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, pose.pos.y, dampLambda, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, pose.pos.z, dampLambda, dt);
      _curLookAt.x = THREE.MathUtils.damp(_curLookAt.x, pose.target.x, dampLambda, dt);
      _curLookAt.y = THREE.MathUtils.damp(_curLookAt.y, pose.target.y, dampLambda, dt);
      _curLookAt.z = THREE.MathUtils.damp(_curLookAt.z, pose.target.z, dampLambda, dt);
      this.camera.lookAt(_curLookAt);
      if (Math.abs(this.camera.fov - pose.fov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, pose.fov, dampLambda, dt);
        this.camera.updateProjectionMatrix();
      }

      // 3. Smoothly track 3D Mouse & Right Hand
      this.curHandX = THREE.MathUtils.damp(this.curHandX, this.targetHandX, 14, dt);
      this.curHandZ = THREE.MathUtils.damp(this.curHandZ, this.targetHandZ, 14, dt);
      const mouseWorldX = 0.54 + this.curHandX * 0.095;
      const mouseWorldZ = 0.36 + this.curHandZ * 0.075;
      this.refs.mouseGroup.position.x = mouseWorldX;
      this.refs.mouseGroup.position.z = mouseWorldZ;
      this.refs.rightArmGroup.position.x = mouseWorldX;
      this.refs.rightArmGroup.position.z = mouseWorldZ;

      this.leftClickAnim = THREE.MathUtils.damp(this.leftClickAnim, 0, 18, dt);
      this.rightClickAnim = THREE.MathUtils.damp(this.rightClickAnim, 0, 18, dt);
      this.refs.mouseLeftBtn.position.y = 0.036 - this.leftClickAnim * 0.004;
      this.refs.mouseRightBtn.position.y = 0.036 - this.rightClickAnim * 0.004;
      this.refs.rightIndexFinger.rotation.x = this.leftClickAnim * 0.16;
      this.refs.rightMiddleFinger.rotation.x = this.rightClickAnim * 0.16;

      // 4. Left Hand typing fingers & mechanical keycaps
      for (let i = 0; i < 4; i++) {
        this.leftFingerAnim[i] = THREE.MathUtils.damp(this.leftFingerAnim[i], 0, 16, dt);
        this.refs.leftFingers[i].rotation.x = this.leftFingerAnim[i] * 0.28;
        this.refs.leftFingers[i].position.y = 0.018 - this.leftFingerAnim[i] * 0.006;
      }

      let keysDirty = false;
      for (let i = 0; i < this.refs.keyPressOffsets.length; i++) {
        if (this.refs.keyPressOffsets[i] > 0.005) {
          this.refs.keyPressOffsets[i] = THREE.MathUtils.damp(this.refs.keyPressOffsets[i], 0, 18, dt);
          _offsetMat.makeTranslation(0, -this.refs.keyPressOffsets[i] * 0.007, 0);
          _tmpMat.multiplyMatrices(_offsetMat, this.refs.keycapBaseMatrices[i]);
          this.refs.keycapsInstanced.setMatrixAt(i, _tmpMat);
          keysDirty = true;
        }
      }
      if (keysDirty) {
        this.refs.keycapsInstanced.instanceMatrix.needsUpdate = true;
      }

      // Keyboard lock LEDs
      (this.refs.numLed.material as THREE.MeshStandardMaterial).emissiveIntensity = this.numLockOn ? 1.5 : 0.0;
      (this.refs.capsLed.material as THREE.MeshStandardMaterial).emissiveIntensity = this.capsLockOn ? 1.5 : 0.0;
      (this.refs.scrollLed.material as THREE.MeshStandardMaterial).emissiveIntensity = this.scrollLockOn ? 1.5 : 0.0;

      // 5. Day / Night Room Lighting transition
      this.dayBlend = THREE.MathUtils.damp(this.dayBlend, this.dayMode ? 1 : 0, 4.5, dt);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.24, 0.88, this.dayBlend);
      this.keyLight.intensity = THREE.MathUtils.lerp(0.22, 1.35, this.dayBlend);
      this.windowLight.intensity = THREE.MathUtils.lerp(0.05, 0.85, this.dayBlend);
      this.lampLight.intensity = THREE.MathUtils.lerp(1.95, 1.05, this.dayBlend);
      this.rimLight.intensity = THREE.MathUtils.lerp(0.18, 0.44, this.dayBlend);
      this.refs.windowGlassMat.color.setRGB(
        THREE.MathUtils.lerp(0.14, 1.0, this.dayBlend),
        THREE.MathUtils.lerp(0.18, 1.0, this.dayBlend),
        THREE.MathUtils.lerp(0.28, 1.0, this.dayBlend)
      );
      this.refs.lampBulbMat.color.setRGB(
        1.0,
        THREE.MathUtils.lerp(0.84, 0.92, this.dayBlend),
        THREE.MathUtils.lerp(0.55, 0.72, this.dayBlend)
      );

      // 6. CRT Shader uniforms, warm-up/power-off collapse, & 486 front panel LEDs
      const isPowered = this.engine.bootPhase !== 'off';
      const inResFlicker = now < this.resSwitchBlackUntil;
      const effectivePower = isPowered && !inResFlicker ? 1 : 0;

      this.powerBlend = THREE.MathUtils.damp(this.powerBlend, isPowered ? 1 : 0, 8, dt);
      this.warmupBlend = THREE.MathUtils.damp(this.warmupBlend, isPowered ? 1 : 0, isPowered ? 2.4 : 7.5, dt);
      this.degaussLevel = THREE.MathUtils.damp(this.degaussLevel, 0, 3.4, dt);

      const u = this.refs.crtShaderMat.uniforms;
      u.uTime.value = elapsed;
      u.uScanlines.value = this.engine.settings.scanlines;
      u.uFlicker.value = this.engine.settings.flicker;
      u.uDegauss.value = this.degaussLevel;
      u.uPower.value = inResFlicker ? 0.0 : this.powerBlend;
      u.uWarmup.value = this.warmupBlend;
      u.uBrightness.value = this.engine.settings.crtBrightness;
      u.uContrast.value = this.engine.settings.crtContrast;
      u.uHPos.value = this.engine.settings.crtHPos;
      u.uVPos.value = this.engine.settings.crtVPos;
      u.uResY.value = this.currentResH;
      u.uDayAmount.value = this.dayBlend;

      this.refs.crtScreenLight.intensity = isPowered ? THREE.MathUtils.lerp(1.05, 0.65, this.dayBlend) * this.warmupBlend : 0.0;
      (this.refs.crtPowerLed.material as THREE.MeshStandardMaterial).emissiveIntensity = isPowered ? 1.6 : 0.0;
      (this.refs.towerPowerLed.material as THREE.MeshStandardMaterial).emissiveIntensity = isPowered ? 1.5 : 0.0;
      (this.refs.turboLed.material as THREE.MeshStandardMaterial).emissiveIntensity =
        isPowered && this.engine.turboEnabled ? 1.5 : 0.0;
      this.refs.setMhzDigits(this.engine.turboEnabled ? '40' : '25', isPowered);

      const hddBlink = isPowered && now < this.engine.hddActivityUntil ? (Math.sin(elapsed * 45) > 0 ? 2.4 : 0.4) : 0;
      (this.refs.hddLed.material as THREE.MeshStandardMaterial).emissiveIntensity = hddBlink;
      const fddBlink = isPowered && now < this.engine.floppyActivityUntil ? 2.0 : 0;
      (this.refs.floppyLed.material as THREE.MeshStandardMaterial).emissiveIntensity = fddBlink;

      // 7. Animate vertical 3.5" floppy disks inserting/ejecting smoothly
      const isReadingFloppy = this.engine.floppy.loadingUntil > now;
      for (const f of this.refs.floppyMeshes) {
        const isInserted = this.engine.floppy.insertedDiskId === f.id;
        const tPos = isInserted
          ? isReadingFloppy
            ? this.refs.fddReadingPos
            : this.refs.fddSeatedPos
          : f.restPos;
        const tQuat = isInserted ? this.refs.fddSeatedQuat : f.restQuat;
        f.group.position.x = THREE.MathUtils.damp(f.group.position.x, tPos.x, 9, dt);
        f.group.position.y = THREE.MathUtils.damp(f.group.position.y, tPos.y, 9, dt);
        f.group.position.z = THREE.MathUtils.damp(f.group.position.z, tPos.z, 9, dt);
        f.group.quaternion.slerp(tQuat, Math.min(1, dt * 10));
      }

      // Throttled React HUD sync
      this.hudSyncAcc += dt;
      if (this.hudSyncAcc >= 0.14) {
        this.hudSyncAcc = 0;
        this.onStateSync();
      }

      void effectivePower;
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
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('resize', this.handleResize);

    this.screenTexture.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
