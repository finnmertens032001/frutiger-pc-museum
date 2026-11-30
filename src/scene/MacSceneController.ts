import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { macAudio } from '../audio/macAudio';
import { MAC_HEIGHT, MAC_WIDTH, MacEngine } from '../mac/macEngine';
import { renderMacScreen } from '../mac/macRenderer';
import { MacFloppyId } from '../mac/macTypes';
import { buildEntireMacScene, MacSceneRefs } from './macProps';

export type MacCameraPreset = 'desk' | 'crt' | 'side' | 'rear';

interface CameraPose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}

const MAC_CAMERA_POSES: Record<MacCameraPreset, CameraPose> = {
  desk: {
    pos: new THREE.Vector3(0.01, 0.74, 1.18),
    target: new THREE.Vector3(-0.01, 0.30, -0.02),
    fov: 48,
  },
  crt: {
    pos: new THREE.Vector3(-0.02, 0.508, 0.406),
    target: new THREE.Vector3(-0.02, 0.480, 0.002),
    fov: 40,
  },
  side: {
    pos: new THREE.Vector3(0.76, 0.50, 0.86),
    target: new THREE.Vector3(0.03, 0.29, -0.05),
    fov: 45,
  },
  rear: {
    pos: new THREE.Vector3(-0.34, 0.82, -1.24),
    target: new THREE.Vector3(-0.02, 0.29, -0.24),
    fov: 46,
  },
};

// Scratch math objects (zero allocations inside tick)
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _curLookAt = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();
const _offsetMat = new THREE.Matrix4();
const _crtHits: THREE.Object3D[] = [];
const _propHits: THREE.Object3D[] = [];

export class MacSceneController {
  private container: HTMLElement;
  private engine: MacEngine;
  private onStateSync: () => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;

  private osCanvas: HTMLCanvasElement;
  private osCtx: CanvasRenderingContext2D;
  private screenTexture: THREE.CanvasTexture;
  private refs: MacSceneRefs;

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private preset: MacCameraPreset = 'desk';
  private powerBlend = 1;

  private targetHandX = 0;
  private targetHandZ = 0;
  private curHandX = 0;
  private curHandZ = 0;
  private clickAnim = 0;
  private leftFingerAnim = [0, 0, 0, 0];
  private hudSyncAcc = 0;
  private lastTapTime = 0;
  private degaussAnim = 0;

  constructor(container: HTMLElement, engine: MacEngine, onStateSync: () => void) {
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
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x16181e);
    this.scene.fog = new THREE.FogExp2(0x16181e, 0.22);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.scene.add(new THREE.HemisphereLight(0xa4bad6, 0x3b2a1d, 0.72));

    const keyLight = new THREE.DirectionalLight(0xffe7c4, 1.4);
    keyLight.position.set(-1.3, 1.85, 1.15);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 0.3;
    keyLight.shadow.camera.far = 5.0;
    keyLight.shadow.camera.left = -1.5;
    keyLight.shadow.camera.right = 1.5;
    keyLight.shadow.camera.top = 1.5;
    keyLight.shadow.camera.bottom = -1.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const lampLight = new THREE.PointLight(0xffcf87, 1.25, 3.2, 1.6);
    lampLight.position.set(-0.68, 0.54, -0.15);
    this.scene.add(lampLight);

    const rimLight = new THREE.DirectionalLight(0x88b4e6, 0.5);
    rimLight.position.set(1.6, 1.2, -1.2);
    this.scene.add(rimLight);

    const rearFillLight = new THREE.DirectionalLight(0xfff1dc, 0.65);
    rearFillLight.position.set(-0.9, 1.3, -1.6);
    this.scene.add(rearFillLight);

    const pose = MAC_CAMERA_POSES.desk;
    this.camera = new THREE.PerspectiveCamera(pose.fov, w / h, 0.05, 25);
    this.camera.position.copy(pose.pos);
    _curLookAt.copy(pose.target);
    this.camera.lookAt(_curLookAt);

    // Sharp 512x342 1-bit B&W Macintosh Plus CanvasTexture (mipmapped for moire-free Desk POV + Nearest mag close-up)
    this.osCanvas = document.createElement('canvas');
    this.osCanvas.width = MAC_WIDTH;
    this.osCanvas.height = MAC_HEIGHT;
    this.osCtx = this.osCanvas.getContext('2d')!;

    this.screenTexture = new THREE.CanvasTexture(this.osCanvas);
    this.screenTexture.colorSpace = THREE.SRGBColorSpace;
    this.screenTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.screenTexture.magFilter = THREE.NearestFilter;
    this.screenTexture.generateMipmaps = true;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.screenTexture.anisotropy = maxAniso;

    this.refs = buildEntireMacScene(this.scene, this.screenTexture, maxAniso, this.isSoftwareGl);
    for (const p of this.refs.firstPersonParts ?? []) p.visible = false;
    _crtHits.length = 0;
    _crtHits.push(this.refs.crtHitMesh);
    _propHits.length = 0;
    _propHits.push(
      this.refs.fddEjectHitMesh,
      this.refs.brightnessHitMesh,
      this.refs.powerHitMesh,
      ...this.refs.floppyMeshes.map((f) => f.group)
    );

    renderMacScreen(this.osCtx, this.engine);
    this.screenTexture.needsUpdate = true;
    this.engine.dirty = false;

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  public setCameraPreset(preset: MacCameraPreset): void {
    this.preset = preset;
  }

  public getCameraPreset(): MacCameraPreset {
    return this.preset;
  }

  public triggerDegauss(): void {
    this.degaussAnim = 1.0;
  }

  private raycastCrt(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.targetHandX = Math.max(-1, Math.min(1, _ndc.x));
    this.targetHandZ = Math.max(-1, Math.min(1, -_ndc.y));

    _raycaster.setFromCamera(_ndc, this.camera);
    const hits = _raycaster.intersectObjects(_crtHits, false);
    if (hits.length === 0 || !hits[0].uv) return null;

    const uv = hits[0].uv;
    return {
      x: uv.x * MAC_WIDTH,
      y: (1 - uv.y) * MAC_HEIGHT,
    };
  }

  private raycastInteractiveProp():
    | { type: 'eject' }
    | { type: 'brightness' }
    | { type: 'power' }
    | { type: 'disk'; id: MacFloppyId }
    | null {
    _raycaster.setFromCamera(_ndc, this.camera);
    const hits = _raycaster.intersectObjects(_propHits, true);
    if (hits.length === 0) return null;
    const obj = hits[0].object;
    if (obj.userData.macFloppyEject) return { type: 'eject' };
    if (obj.userData.macBrightness) return { type: 'brightness' };
    if (obj.userData.macPowerSwitch) return { type: 'power' };
    const id = obj.userData.macFloppyId as MacFloppyId | undefined;
    if (id) return { type: 'disk', id };
    return null;
  }

  private handlePointerMove = (e: PointerEvent) => {
    const pt = this.raycastCrt(e.clientX, e.clientY);
    if (pt) {
      if (this.renderer.domElement.style.cursor !== 'none') {
        this.renderer.domElement.style.cursor = 'none';
      }
      this.engine.onPointerMove(pt.x, pt.y);
      this.targetHandX = (pt.x / MAC_WIDTH) * 2 - 1;
      this.targetHandZ = (pt.y / MAC_HEIGHT) * 2 - 1;
    } else {
      const pHit = this.raycastInteractiveProp();
      const desired = pHit ? 'pointer' : 'default';
      if (this.renderer.domElement.style.cursor !== desired) {
        this.renderer.domElement.style.cursor = desired;
      }
    }
  };

  private handlePointerLeave = () => {
    this.renderer.domElement.style.cursor = 'default';
  };

  private handlePointerDown = (e: PointerEvent) => {
    macAudio.unlock();
    if (e.button !== 0) return;

    const pt = this.raycastCrt(e.clientX, e.clientY);
    if (pt) {
      this.clickAnim = 1;
      macAudio.playMouseClick(true);

      const now = performance.now();
      const dblWindow = this.engine.settings.doubleClickSpeed === 1 ? 480 : this.engine.settings.doubleClickSpeed === 3 ? 250 : 350;
      const isDbl = now - this.lastTapTime < dblWindow;
      this.lastTapTime = now;
      this.engine.onPointerDown(pt.x, pt.y);
      if (isDbl) {
        this.engine.onDoubleClick(pt.x, pt.y);
      }
      this.onStateSync();
      return;
    }

    const pHit = this.raycastInteractiveProp();
    if (!pHit) return;
    if (pHit.type === 'eject' || (pHit.type === 'disk' && pHit.id === this.engine.floppy.insertedDiskId)) {
      this.engine.ejectFloppyDisk();
    } else if (pHit.type === 'disk') {
      this.engine.insertFloppyDisk(pHit.id);
    } else if (pHit.type === 'brightness') {
      const nextBr = this.engine.settings.brightness >= 1.25 ? 0.65 : this.engine.settings.brightness + 0.15;
      this.engine.adjustBrightnessContrast(nextBr, this.engine.settings.contrast);
      macAudio.playKeyClick(false);
    } else if (pHit.type === 'power') {
      this.engine.powerSwitchToggle();
      macAudio.playKeyClick(true);
    }
    this.onStateSync();
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.button !== 0) return;
    macAudio.playMouseClick(false);
    const pt = this.raycastCrt(e.clientX, e.clientY);
    if (pt) {
      this.engine.onPointerUp(pt.x, pt.y);
    } else {
      this.engine.onPointerUp(this.engine.cursorX, this.engine.cursorY);
    }
    this.onStateSync();
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      return;
    }
    macAudio.unlock();
    const heavy = e.key === ' ' || e.key === 'Enter' || e.key === 'Backspace';
    macAudio.playKeyClick(heavy);

    const codeHash = e.code.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    this.leftFingerAnim[codeHash % 4] = 1.0;
    const keyIdx =
      e.key === ' '
        ? this.refs.keyPressOffsets.length - 23
        : codeHash % Math.max(1, this.refs.keyPressOffsets.length);
    if (keyIdx >= 0 && keyIdx < this.refs.keyPressOffsets.length) {
      this.refs.keyPressOffsets[keyIdx] = 1.0;
    }

    const handled = this.engine.onKeyDown(e);
    if (handled) {
      e.preventDefault();
      this.onStateSync();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.engine.onKeyUp(e);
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
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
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
      const dt = Math.min(0.1, this.clock.getDelta());
      const elapsed = this.clock.elapsedTime;

      this.engine.tick(dt);
      if (this.engine.dirty) {
        renderMacScreen(this.osCtx, this.engine);
        this.screenTexture.needsUpdate = true;
        this.engine.dirty = false;
      }

      // Smooth Camera POV Preset (cylindrical polar XZ around chassis center so rear transitions orbit outside the case)
      const pose = MAC_CAMERA_POSES[this.preset];
      const dampLambda = 8.5;
      const pivotX = -0.02;
      const pivotZ = -0.22;
      const curDx = this.camera.position.x - pivotX;
      const curDz = this.camera.position.z - pivotZ;
      const tgtDx = pose.pos.x - pivotX;
      const tgtDz = pose.pos.z - pivotZ;
      const curR = Math.hypot(curDx, curDz);
      const tgtR = Math.hypot(tgtDx, tgtDz);
      const curAng = Math.atan2(curDx, curDz);
      const tgtAng = Math.atan2(tgtDx, tgtDz);
      const dAng = Math.atan2(Math.sin(tgtAng - curAng), Math.cos(tgtAng - curAng));
      const blend = 1 - Math.exp(-dampLambda * dt);
      const nextAng = curAng + dAng * blend;
      const nextR = THREE.MathUtils.damp(curR, tgtR, dampLambda, dt);
      this.camera.position.x = pivotX + Math.sin(nextAng) * nextR;
      this.camera.position.z = pivotZ + Math.cos(nextAng) * nextR;
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, pose.pos.y, dampLambda, dt);
      _curLookAt.x = THREE.MathUtils.damp(_curLookAt.x, pose.target.x, dampLambda, dt);
      _curLookAt.y = THREE.MathUtils.damp(_curLookAt.y, pose.target.y, dampLambda, dt);
      _curLookAt.z = THREE.MathUtils.damp(_curLookAt.z, pose.target.z, dampLambda, dt);
      this.camera.lookAt(_curLookAt);
      if (Math.abs(this.camera.fov - pose.fov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, pose.fov, dampLambda, dt);
        this.camera.updateProjectionMatrix();
      }

      // Track 3D M0100 Mouse & Right Hand
      this.curHandX = THREE.MathUtils.damp(this.curHandX, this.targetHandX, 14, dt);
      this.curHandZ = THREE.MathUtils.damp(this.curHandZ, this.targetHandZ, 14, dt);
      const mouseWorldX = 0.51 + this.curHandX * 0.085;
      const mouseWorldZ = 0.34 + this.curHandZ * 0.07;
      this.refs.mouseGroup.position.x = mouseWorldX;
      this.refs.mouseGroup.position.z = mouseWorldZ;
      this.refs.rightArmGroup.position.x = mouseWorldX;
      this.refs.rightArmGroup.position.z = mouseWorldZ;

      this.clickAnim = THREE.MathUtils.damp(this.clickAnim, 0, 18, dt);
      this.refs.mouseBtn.position.y = 0.036 - this.clickAnim * 0.004;
      this.refs.rightIndexFinger.rotation.x = this.clickAnim * 0.16;

      // Left Hand typing fingers & M0110A keycaps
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

      // CRT Shader uniforms, brightness knob, rear power switch & 800K floppy LED
      const isPowered = this.engine.bootPhase !== 'off';
      this.powerBlend = THREE.MathUtils.damp(this.powerBlend, isPowered ? 1 : 0, 8, dt);
      this.degaussAnim = THREE.MathUtils.damp(this.degaussAnim, 0, 2.8, dt);

      const u = this.refs.crtShaderMat.uniforms;
      u.uTime.value = elapsed;
      u.uBrightness.value = this.engine.settings.brightness;
      u.uContrast.value = this.engine.settings.contrast;
      u.uScanlines.value = this.engine.settings.scanlines;
      u.uCurvature.value = this.engine.settings.curvature;
      u.uGlow.value = this.engine.settings.phosphorGlow;
      u.uSharpness.value = this.engine.settings.sharpness;
      u.uTint.value =
        this.engine.settings.phosphorTint === 'warm'
          ? 1.0
          : this.engine.settings.phosphorTint === 'cool'
            ? 2.0
            : 0.0;
      u.uDegauss.value = this.degaussAnim;
      u.uPower.value = this.powerBlend;

      this.refs.crtScreenLight.intensity = isPowered ? 0.5 * this.engine.settings.brightness : 0;
      this.refs.brightnessKnob.rotation.y = (this.engine.settings.brightness - 1.0) * 3.5;
      this.refs.powerRocker.rotation.x = isPowered ? 0.24 : -0.24;

      const now = performance.now();
      const fddBlink = isPowered && now < this.engine.diskActivityUntil ? 2.0 : 0;
      (this.refs.floppyLed.material as THREE.MeshStandardMaterial).emissiveIntensity = fddBlink;

      // Animate 800K floppy disks inserting & ejecting cleanly
      const isReading = this.engine.floppy.busyUntil > now;
      for (const f of this.refs.floppyMeshes) {
        const isInserted = this.engine.floppy.insertedDiskId === f.id;
        const tPos = isInserted
          ? isReading
            ? this.refs.fddReadingPos
            : this.refs.fddSeatedPos
          : f.restPos;
        const tQuat = isInserted ? this.refs.fddSeatedQuat : f.restQuat;
        f.group.position.x = THREE.MathUtils.damp(f.group.position.x, tPos.x, 9, dt);
        f.group.position.y = THREE.MathUtils.damp(f.group.position.y, tPos.y, 9, dt);
        f.group.position.z = THREE.MathUtils.damp(f.group.position.z, tPos.z, 9, dt);
        f.group.quaternion.slerp(tQuat, Math.min(1, dt * 10));
      }

      this.hudSyncAcc += dt;
      if (this.hudSyncAcc >= 0.14) {
        this.hudSyncAcc = 0;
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
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);

    this.screenTexture.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
