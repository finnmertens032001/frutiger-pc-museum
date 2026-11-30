import * as THREE from 'three';
import { hallAudio } from '../audio/hallAudio';
import { imacAudio } from '../audio/imacAudio';
import { macAudio } from '../audio/macAudio';
import { retroAudio } from '../audio/retroAudio';
import { DOS_HEIGHT, DOS_WIDTH, DosEngine } from '../dos/dosEngine';
import { buildDosStationProps, DosSceneRefs } from '../dos/dosProps';
import { renderDosScreen } from '../dos/dosRenderer';
import { MAC_HEIGHT, MAC_WIDTH, MacEngine } from '../mac/macEngine';
import { renderMacScreen } from '../mac/macRenderer';
import { MacFloppyId } from '../mac/macTypes';
import { FloppyDiskId } from '../os/floppies';
import { Win95Engine } from '../os/win95Engine';
import { renderWin95Screen } from '../os/win95Renderer';
import { PantherEngine } from '../panther/pantherEngine';
import { renderPantherScreen } from '../panther/pantherRenderer';
import { IMAC_COLORS } from '../panther/pantherTypes';
import { PumaEngine } from '../puma/pumaEngine';
import { renderPumaScreen } from '../puma/pumaRenderer';
import { buildEntireDeskScene, DeskSceneRefs } from '../scene/deskProps';
import { buildEntireImacG4Scene, ImacG4SceneRefs } from '../scene/imacG4Props';
import { buildEntireImacScene, ImacSceneRefs } from '../scene/imacProps';
import { buildEntireMacScene, MacSceneRefs } from '../scene/macProps';
import { playWin31Sound } from '../audio/win31Audio';
import { Win31Engine } from '../win31/win31Engine';
import { buildWin31StationProps, Win31SceneRefs } from '../win31/win31Props';
import { renderWin31Screen } from '../win31/win31Renderer';
import { Win31FloppyId } from '../win31/win31Types';
import { FLOPPY_SPECS } from '../win31/win31Vfs';
import { HALL_STATIONS, StationId, StationMeta, StationPanelItem } from './hallTypes';

export interface HallStationHandle {
  meta: StationMeta;
  root: THREE.Group;
  interactCollider: THREE.Mesh;
  screenHitMesh: THREE.Mesh;
  firstPersonParts: THREE.Object3D[];
  hardwareHitObjects: THREE.Object3D[];
  getScreenWorldCenter: (out: THREE.Vector3) => void;
  getLeanPose: (fitScreen: boolean, outPos: THREE.Vector3, outTarget: THREE.Vector3) => number;
  getBootPhase: () => string;
  getHintText: () => string;
  tick: (dt: number, elapsedSec: number, isActive: boolean, handsVisible: boolean) => void;
  onPointerMove: (raycaster: THREE.Raycaster) => 'screen' | 'hardware' | 'none';
  onPointerDown: (raycaster: THREE.Raycaster, button: number) => boolean;
  onPointerUp: (raycaster: THREE.Raycaster, button: number) => void;
  onKeyDown: (e: KeyboardEvent) => boolean;
  onKeyUp: (e: KeyboardEvent) => void;
  resetMachine: () => void;
  dispose: () => void;
  /** True while the machine shows something that Esc should close instead of leaning out. */
  /** True when Esc (or Tab) should go to the machine instead of leaning out; the key event is passed in. */
  wantsEscape?: (e?: KeyboardEvent) => boolean;
  /** Switches shown in the hardware panel while leaned in. */
  getPanel?: () => StationPanelItem[];
  onPanelAction?: (id: string) => void;
}

const _vec = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _norm = new THREE.Vector3();
const _up = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();
const _offMat = new THREE.Matrix4();

function computeFitScreenPose(
  screenHitMesh: THREE.Mesh,
  screenH: number,
  fovDeg: number,
  fillFraction: number,
  outPos: THREE.Vector3,
  outTarget: THREE.Vector3
): number {
  screenHitMesh.getWorldPosition(outTarget);
  screenHitMesh.getWorldQuaternion(_quat);
  _norm.set(0, 0, 1).applyQuaternion(_quat).normalize();
  _up.set(0, 1, 0).applyQuaternion(_quat).normalize();
  // Shift camera target very slightly lower along screen-up so the bottom taskbar clears the Lean HUD dock
  outTarget.addScaledVector(_up, -screenH * 0.045);
  const visibleH = screenH / fillFraction;
  const dist = visibleH / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5)));
  outPos.copy(outTarget).addScaledVector(_norm, dist);
  return fovDeg;
}

const STATION_SCALES: Record<StationId, number> = {
  mac_plus: 0.62,
  imac_g3: 1.30,
  imac_g4: 1.28,
  dos_pc: 0.82,
  win31: 0.8,
  win95: 0.78,
};

function enableStationShadows(modelGroup: THREE.Group, isSoftwareGl: boolean): void {
  if (isSoftwareGl) return;
  modelGroup.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    if (!Array.isArray(mat)) {
      if ((mat as THREE.ShaderMaterial).isShaderMaterial) return;
      if (mat.visible === false) return;
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
}

function setPartsVisible(parts: THREE.Object3D[], visible: boolean): void {
  for (const p of parts) {
    if (p.visible !== visible) p.visible = visible;
  }
}

export function buildAllHallStations(
  scene: THREE.Scene,
  maxAniso: number,
  isSoftwareGl: boolean,
  onSync: () => void
): HallStationHandle[] {
  const handles: HallStationHandle[] = [];

  for (const meta of HALL_STATIONS) {
    const root = new THREE.Group();
    root.position.set(meta.position[0], meta.deskTopY, meta.position[2]);
    root.rotation.y = meta.rotY;
    scene.add(root);

    const stationScale = STATION_SCALES[meta.id] ?? 1.0;
    const modelGroup = new THREE.Group();
    root.add(modelGroup);

    // Invisible generous hitbox for FPS look-at detection
    const interactCollider = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.80, 0.90),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    interactCollider.position.set(0, 0.34, -0.05);
    interactCollider.userData.stationId = meta.id;
    root.add(interactCollider);

    const worldFromLocal = (lx: number, ly: number, lz: number, out: THREE.Vector3) => {
      out.set(lx * stationScale, ly * stationScale, lz * stationScale);
      root.localToWorld(out);
    };

    if (meta.id === 'mac_plus') {
      let engine = new MacEngine(true);
      const canvas = document.createElement('canvas');
      canvas.width = MAC_WIDTH;
      canvas.height = MAC_HEIGHT;
      const ctx = canvas.getContext('2d')!;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.anisotropy = maxAniso;

      const refs: MacSceneRefs = buildEntireMacScene(modelGroup, tex, maxAniso, isSoftwareGl, {
        includeRoom: false,
      });
      modelGroup.scale.setScalar(stationScale);
      enableStationShadows(modelGroup, isSoftwareGl);
      const fpParts = refs.firstPersonParts ?? [];
      setPartsVisible(fpParts, false);

      const hwList: THREE.Object3D[] = [
        refs.fddEjectHitMesh,
        refs.brightnessHitMesh,
        refs.powerHitMesh,
        ...refs.floppyMeshes.map((f) => f.group),
      ];

      let powerBlend = 1;
      let degaussAnim = 0;
      let handX = 0;
      let handZ = 0;
      let curX = 0;
      let curZ = 0;
      let clickAnim = 0;
      const fingerAnim = [0, 0, 0, 0];
      let lastTap = 0;
      let idleRenderAcc = 0;

      renderMacScreen(ctx, engine);
      tex.needsUpdate = true;
      engine.dirty = false;

      handles.push({
        meta,
        root,
        interactCollider,
        screenHitMesh: refs.crtHitMesh,
        firstPersonParts: fpParts,
        hardwareHitObjects: hwList,
        getScreenWorldCenter: (out) => refs.crtHitMesh.getWorldPosition(out),
        getLeanPose: (fit, outPos, outTarget) => {
          if (fit) {
            return computeFitScreenPose(refs.crtHitMesh, 0.235 * stationScale, 42, 0.70, outPos, outTarget);
          }
          worldFromLocal(0.0, 0.56, 0.88, outPos);
          worldFromLocal(0.0, 0.36, -0.06, outTarget);
          return 48;
        },
        getBootPhase: () => engine.bootPhase,
        getHintText: () =>
          'Click CRT to operate System 6 · Click 3.5" floppies, power switch or brightness dial · Use Zoom slider below',
        tick: (dt, elapsed, isActive, handsVisible) => {
          setPartsVisible(fpParts, handsVisible);
          idleRenderAcc += dt;
          if (isActive || idleRenderAcc > 0.45) {
            engine.tick(isActive ? dt : idleRenderAcc);
            idleRenderAcc = 0;
            if (engine.dirty) {
              renderMacScreen(ctx, engine);
              tex.needsUpdate = true;
              engine.dirty = false;
            }
          }
          const powered = engine.bootPhase !== 'off';
          powerBlend += ((powered ? 1 : 0) - powerBlend) * (1 - Math.exp(-6 * dt));
          degaussAnim = Math.max(0, degaussAnim - dt * 1.4);
          refs.crtShaderMat.uniforms.uTime.value = elapsed;
          refs.crtShaderMat.uniforms.uPower.value = powerBlend;
          refs.crtShaderMat.uniforms.uBrightness.value = engine.settings.brightness;
          refs.crtShaderMat.uniforms.uContrast.value = engine.settings.contrast;
          refs.crtShaderMat.uniforms.uDegauss.value = degaussAnim;

          // Animate floppy disk insertion
          const busyReading = engine.floppy.busyUntil > performance.now();
          for (const f of refs.floppyMeshes) {
            const inserted = engine.floppy.insertedDiskId === f.id;
            const targetPos = inserted
              ? busyReading
                ? refs.fddReadingPos
                : refs.fddSeatedPos
              : f.restPos;
            const targetQuat = inserted ? refs.fddSeatedQuat : f.restQuat;
            f.group.position.lerp(targetPos, 1 - Math.exp(-10 * dt));
            f.group.quaternion.slerp(targetQuat, 1 - Math.exp(-10 * dt));
          }

          if (!isActive) return;
          curX += (handX - curX) * (1 - Math.exp(-16 * dt));
          curZ += (handZ - curZ) * (1 - Math.exp(-16 * dt));
          refs.mouseGroup.position.set(0.37 + curX * 0.08, 0.004, 0.25 + curZ * 0.06);
          refs.rightArmGroup.position.set(0.37 + curX * 0.08, 0.036, 0.25 + curZ * 0.06);
          clickAnim = Math.max(0, clickAnim - dt * 6);
          refs.rightIndexFinger.rotation.x = -clickAnim * 0.24;
          refs.mouseBtn.position.y = 0.025 - clickAnim * 0.003;

          for (let i = 0; i < 4; i++) {
            fingerAnim[i] = Math.max(0, fingerAnim[i] - dt * 7);
            if (refs.leftFingers[i]) refs.leftFingers[i].rotation.x = -fingerAnim[i] * 0.28;
          }
          for (let k = 0; k < refs.keyPressOffsets.length; k++) {
            if (refs.keyPressOffsets[k] > 0.001) {
              refs.keyPressOffsets[k] = Math.max(0, refs.keyPressOffsets[k] - dt * 8);
              _offMat.makeTranslation(0, -refs.keyPressOffsets[k] * 0.006, 0);
              _tmpMat.multiplyMatrices(refs.keycapBaseMatrices[k], _offMat);
              refs.keycapsInstanced.setMatrixAt(k, _tmpMat);
              refs.keycapsInstanced.instanceMatrix.needsUpdate = true;
            }
          }
        },
        onPointerMove: (rc) => {
          const hits = rc.intersectObject(refs.crtHitMesh, false);
          if (hits.length > 0 && hits[0].uv) {
            const sx = hits[0].uv.x * MAC_WIDTH;
            const sy = (1 - hits[0].uv.y) * MAC_HEIGHT;
            engine.onPointerMove(sx, sy);
            handX = (sx / MAC_WIDTH) * 2 - 1;
            handZ = (sy / MAC_HEIGHT) * 2 - 1;
            return 'screen';
          }
          const hw = rc.intersectObjects(hwList, true);
          return hw.length > 0 ? 'hardware' : 'none';
        },
        onPointerDown: (rc, btn) => {
          macAudio.unlock();
          const hits = rc.intersectObject(refs.crtHitMesh, false);
          if (hits.length > 0 && hits[0].uv && btn === 0) {
            clickAnim = 1;
            macAudio.playMouseClick(true);
            const sx = hits[0].uv.x * MAC_WIDTH;
            const sy = (1 - hits[0].uv.y) * MAC_HEIGHT;
            const now = performance.now();
            const isDbl = now - lastTap < 350;
            lastTap = now;
            engine.onPointerDown(sx, sy);
            if (isDbl) engine.onDoubleClick(sx, sy);
            onSync();
            return true;
          }
          const hw = rc.intersectObjects(hwList, true);
          if (hw.length > 0) {
            const u = hw[0].object.userData;
            if (u.macFloppyEject || (u.macFloppyId && u.macFloppyId === engine.floppy.insertedDiskId)) {
              engine.ejectFloppyDisk();
            } else if (u.macFloppyId) {
              engine.insertFloppyDisk(u.macFloppyId as MacFloppyId);
            } else if (u.macBrightness) {
              const nextBr = engine.settings.brightness >= 1.25 ? 0.65 : engine.settings.brightness + 0.15;
              engine.adjustBrightnessContrast(nextBr, engine.settings.contrast);
              macAudio.playKeyClick(false);
            } else if (u.macPowerSwitch) {
              engine.powerSwitchToggle();
              if (engine.bootPhase !== 'off') degaussAnim = 1;
              macAudio.playKeyClick(true);
            }
            onSync();
            return true;
          }
          return false;
        },
        onPointerUp: (rc, btn) => {
          if (btn !== 0) return;
          macAudio.playMouseClick(false);
          const hits = rc.intersectObject(refs.crtHitMesh, false);
          if (hits.length > 0 && hits[0].uv) {
            engine.onPointerUp(hits[0].uv.x * MAC_WIDTH, (1 - hits[0].uv.y) * MAC_HEIGHT);
          } else {
            engine.onPointerUp(engine.cursorX, engine.cursorY);
          }
        },
        onKeyDown: (e) => {
          macAudio.unlock();
          macAudio.playKeyClick(e.key === ' ' || e.key === 'Enter');
          fingerAnim[e.code.length % 4] = 1;
          if (refs.keyPressOffsets.length > 0) {
            refs.keyPressOffsets[e.code.charCodeAt(0) % refs.keyPressOffsets.length] = 1;
          }
          const h = engine.onKeyDown(e);
          if (h) onSync();
          return h;
        },
        onKeyUp: (e) => engine.onKeyUp(e),
        resetMachine: () => {
          try {
            localStorage.removeItem('mac_plus_sys6_vfs_v1');
            localStorage.removeItem('mac_plus_settings_v1');
            localStorage.removeItem('mac_plus_icons_v1');
            localStorage.removeItem('mac_plus_notepad_v1');
            localStorage.removeItem('mac_plus_scrapbook_v1');
          } catch {
            // ignore
          }
          engine = new MacEngine(false);
          degaussAnim = 1;
          onSync();
        },
        dispose: () => tex.dispose(),
      });
    } else if (meta.id === 'imac_g3') {
      let engine = new PantherEngine(true);
      let curW = engine.screenWidth;
      let curH = engine.screenHeight;
      const canvas = document.createElement('canvas');
      canvas.width = curW;
      canvas.height = curH;
      const ctx = canvas.getContext('2d')!;
      let tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;

      const refs: ImacSceneRefs = buildEntireImacScene(modelGroup, tex, maxAniso, isSoftwareGl, {
        includeRoom: false,
      });
      modelGroup.scale.setScalar(stationScale);
      enableStationShadows(modelGroup, isSoftwareGl);
      const fpParts = refs.firstPersonParts ?? [];
      setPartsVisible(fpParts, false);

      const applyColor = () => {
        const spec = IMAC_COLORS.find((c) => c.id === engine.prefs.imacColor) ?? IMAC_COLORS[0];
        refs.shellMat.color.setHex(spec.shellHex);
        refs.shellMat.opacity = spec.id === 'snow' ? 0.65 : 0.74;
        refs.appleLogoMats.forEach((m) => m.color.setHex(spec.id === 'snow' ? 0xcbd5e1 : spec.shellHex));
      };
      applyColor();

      let colorId = engine.prefs.imacColor;
      let powerBlend = 1;
      let degauss = 0;
      let portOpen = false;
      let portAngle = 0;
      let handX = 0;
      let handZ = 0;
      let curX = 0;
      let curZ = 0;
      let clickAnim = 0;
      const fingerAnim = [0, 0, 0, 0];
      let idleAcc = 0;

      renderPantherScreen(ctx, engine);
      tex.needsUpdate = true;
      engine.dirty = false;

      const mapUv = (uv: THREE.Vector2) => {
        const uvScale = (refs.crtMat.uniforms.uUvScale?.value as number) || 1.025;
        const cx = (uv.x * 2 - 1) * uvScale;
        const cy = (uv.y * 2 - 1) * uvScale;
        const r2 = cx * cx + cy * cy;
        const u = Math.max(0, Math.min(1, cx * (1 + 0.026 * r2) * 0.5 + 0.5));
        const v = Math.max(0, Math.min(1, cy * (1 + 0.026 * r2) * 0.5 + 0.5));
        return {
          x: Math.round(u * (engine.screenWidth - 1)),
          y: Math.round((1 - v) * (engine.screenHeight - 1)),
        };
      };

      handles.push({
        meta,
        root,
        interactCollider,
        screenHitMesh: refs.crtHitMesh,
        firstPersonParts: fpParts,
        hardwareHitObjects: refs.hardwareHitMeshes,
        getScreenWorldCenter: (out) => refs.crtHitMesh.getWorldPosition(out),
        getLeanPose: (fit, outPos, outTarget) => {
          if (fit) {
            return computeFitScreenPose(refs.crtHitMesh, 0.234 * stationScale, 42, 0.70, outPos, outTarget);
          }
          worldFromLocal(0.0, 0.48, 0.86, outPos);
          worldFromLocal(0.0, 0.25, -0.10, outTarget);
          return 48;
        },
        getBootPhase: () => engine.bootPhase,
        getHintText: () =>
          'Operate Mac OS X Panther · Click CD slot, power button or side port · Right-click for menu · Use Zoom slider below',
        tick: (dt, elapsed, isActive, handsVisible) => {
          setPartsVisible(fpParts, handsVisible);
          idleAcc += dt;
          const idleThreshold = engine.screensaverActive ? 0.08 : 0.45;
          if (isActive || idleAcc > idleThreshold) {
            engine.tick(isActive ? dt : idleAcc);
            idleAcc = 0;
            if (colorId !== engine.prefs.imacColor) {
              colorId = engine.prefs.imacColor;
              applyColor();
            }
            if (curW !== engine.screenWidth || curH !== engine.screenHeight) {
              curW = engine.screenWidth;
              curH = engine.screenHeight;
              canvas.width = curW;
              canvas.height = curH;
              const old = tex;
              tex = new THREE.CanvasTexture(canvas);
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.minFilter = THREE.LinearFilter;
              tex.magFilter = THREE.LinearFilter;
              refs.crtMat.uniforms.tScreen.value = tex;
              old.dispose();
              engine.dirty = true;
            }
            if (engine.dirty) {
              renderPantherScreen(ctx, engine);
              tex.needsUpdate = true;
              engine.dirty = false;
            }
          }
          powerBlend += ((engine.bootPhase !== 'off' ? 1 : 0) - powerBlend) * (1 - Math.exp(-6 * dt));
          degauss = Math.max(0, degauss - dt * 1.3);
          portAngle += ((portOpen ? 1.15 : 0) - portAngle) * (1 - Math.exp(-9 * dt));
          refs.portDoorPivot.rotation.y = portAngle;
          refs.crtMat.uniforms.uTime.value = elapsed;
          refs.crtMat.uniforms.uPower.value = powerBlend;
          refs.crtMat.uniforms.uDegauss.value = degauss;
          refs.crtMat.uniforms.uBrightness.value = engine.prefs.crtBrightness;
          refs.crtMat.uniforms.uContrast.value = engine.prefs.crtContrast;

          if (!isActive) return;
          curX += (handX - curX) * (1 - Math.exp(-16 * dt));
          curZ += (handZ - curZ) * (1 - Math.exp(-16 * dt));
          refs.mouseGroup.position.set(0.34 + curX, 0.004, 0.25 + curZ);
          refs.rightHandGroup.position.set(0.34 + curX, 0.025, 0.25 + curZ);
          clickAnim = Math.max(0, clickAnim - dt * 7);
          refs.rightClickFinger.rotation.x = -clickAnim * 0.22;
          for (let i = 0; i < 4; i++) {
            fingerAnim[i] = Math.max(0, fingerAnim[i] - dt * 7);
            if (refs.leftFingers[i]) refs.leftFingers[i].rotation.x = -fingerAnim[i] * 0.22;
          }
        },
        onPointerMove: (rc) => {
          const hits = rc.intersectObject(refs.crtHitMesh, false);
          if (hits.length > 0 && hits[0].uv) {
            const pt = mapUv(hits[0].uv);
            handX = (pt.x / engine.screenWidth - 0.5) * 0.085;
            handZ = (pt.y / engine.screenHeight - 0.5) * 0.055;
            engine.onPointerMove(pt.x, pt.y);
            return 'screen';
          }
          return rc.intersectObjects(refs.hardwareHitMeshes, false).length > 0 ? 'hardware' : 'none';
        },
        onPointerDown: (rc, btn) => {
          imacAudio.unlock();
          const hits = rc.intersectObject(refs.crtHitMesh, false);
          if (hits.length > 0 && hits[0].uv) {
            clickAnim = 1;
            const pt = mapUv(hits[0].uv);
            engine.onPointerDown(pt.x, pt.y, btn);
            onSync();
            return true;
          }
          const hw = rc.intersectObjects(refs.hardwareHitMeshes, false);
          if (hw.length > 0) {
            const tag = hw[0].object.userData.hwTag as string;
            if (tag === 'power') {
              if (engine.bootPhase === 'off') {
                engine.powerOn('normal');
                degauss = 1;
              } else {
                engine.toggleSleep();
              }
            } else if (tag === 'cd_slot') {
              if (engine.opticalDisc) engine.ejectOpticalDisc();
              else engine.insertOpticalDisc('panther_cd');
            } else if (tag === 'port_door') {
              portOpen = !portOpen;
            }
            onSync();
            return true;
          }
          return false;
        },
        onPointerUp: () => engine.onPointerUp(),
        onKeyDown: (e) => {
          imacAudio.unlock();
          imacAudio.playKey();
          fingerAnim[e.code.length % 4] = 1;
          const h = engine.onKeyDown(e);
          if (h) onSync();
          return h;
        },
        onKeyUp: () => {},
        resetMachine: () => {
          try {
            localStorage.removeItem('imac_g3_panther_vfs_v1');
            localStorage.removeItem('imac_g3_panther_prefs_v1');
          } catch {
            // ignore
          }
          engine = new PantherEngine(false);
          degauss = 1;
          applyColor();
          onSync();
        },
        dispose: () => tex.dispose(),
      });
    } else if (meta.id === 'imac_g4') {
      let engine = new PumaEngine(true);
      let curW = engine.screenWidth;
      let curH = engine.screenHeight;
      const canvas = document.createElement('canvas');
      canvas.width = curW;
      canvas.height = curH;
      const ctx = canvas.getContext('2d')!;
      let tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = maxAniso;

      const refs: ImacG4SceneRefs = buildEntireImacG4Scene(modelGroup, tex, maxAniso, isSoftwareGl, {
        includeRoom: false,
      });
      modelGroup.scale.setScalar(stationScale);
      enableStationShadows(modelGroup, isSoftwareGl);
      const fpParts = refs.firstPersonParts ?? [];
      setPartsVisible(fpParts, false);

      let trayBlend = 0;
      let handX = 0;
      let handZ = 0;
      let curX = 0;
      let curZ = 0;
      let clickAnim = 0;
      const fingerAnim = [0, 0, 0, 0];
      let idleAcc = 0;

      renderPumaScreen(ctx, engine);
      tex.needsUpdate = true;
      engine.dirty = false;

      handles.push({
        meta,
        root,
        interactCollider,
        screenHitMesh: refs.lcdHitMesh,
        firstPersonParts: fpParts,
        hardwareHitObjects: refs.hardwareHitMeshes,
        getScreenWorldCenter: (out) => refs.lcdHitMesh.getWorldPosition(out),
        getLeanPose: (fit, outPos, outTarget) => {
          if (fit) {
            return computeFitScreenPose(refs.lcdHitMesh, 0.229 * stationScale, 42, 0.70, outPos, outTarget);
          }
          worldFromLocal(0.0, 0.46, 0.84, outPos);
          worldFromLocal(0.0, 0.31, -0.04, outTarget);
          return 48;
        },
        getBootPhase: () => engine.bootPhase,
        getHintText: () =>
          'Operate Mac OS X Puma · Click SuperDrive tray or dome button · Right-click for menu · Use Zoom slider below',
        tick: (dt, elapsed, isActive, handsVisible) => {
          setPartsVisible(fpParts, handsVisible);
          idleAcc += dt;
          if (isActive || idleAcc > 0.45) {
            engine.tick(isActive ? dt : idleAcc);
            idleAcc = 0;
            if (curW !== engine.screenWidth || curH !== engine.screenHeight) {
              curW = engine.screenWidth;
              curH = engine.screenHeight;
              canvas.width = curW;
              canvas.height = curH;
              const old = tex;
              tex = new THREE.CanvasTexture(canvas);
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.minFilter = THREE.LinearMipmapLinearFilter;
              tex.magFilter = THREE.LinearFilter;
              tex.anisotropy = maxAniso;
              refs.lcdMat.uniforms.tScreen.value = tex;
              old.dispose();
              engine.dirty = true;
            }
            if (engine.dirty) {
              renderPumaScreen(ctx, engine);
              tex.needsUpdate = true;
              engine.dirty = false;
            }
          }

          refs.armLowerPivot.rotation.y = engine.prefs.neckSwivel * 0.55;
          refs.armUpperPivot.rotation.x = 0.36 + engine.prefs.neckTilt * 0.28;
          refs.displayHeadPivot.rotation.x = -0.44 - engine.prefs.neckTilt * 0.16;

          trayBlend += ((engine.trayOpen ? 1 : 0) - trayBlend) * (1 - Math.exp(-8 * dt));
          refs.traySlideGroup.position.z = trayBlend * 0.11;
          refs.cdDiscMesh.visible = engine.opticalDisc !== null;

          refs.lcdMat.uniforms.uTime.value = elapsed;
          refs.lcdMat.uniforms.uPower.value = engine.bootPhase === 'off' ? 0 : 1;
          refs.lcdMat.uniforms.uBrightness.value = engine.prefs.lcdBrightness;

          if (!isActive) return;
          curX += (handX - curX) * (1 - Math.exp(-16 * dt));
          curZ += (handZ - curZ) * (1 - Math.exp(-16 * dt));
          refs.mouseGroup.position.set(0.31 + curX, 0.004, 0.21 + curZ);
          refs.rightHandGroup.position.set(0.31 + curX, 0.025, 0.21 + curZ);
          clickAnim = Math.max(0, clickAnim - dt * 7);
          refs.rightClickFinger.rotation.x = -clickAnim * 0.22;
          for (let i = 0; i < 4; i++) {
            fingerAnim[i] = Math.max(0, fingerAnim[i] - dt * 7);
            if (refs.leftFingers[i]) refs.leftFingers[i].rotation.x = -fingerAnim[i] * 0.22;
          }
        },
        onPointerMove: (rc) => {
          const hits = rc.intersectObject(refs.lcdHitMesh, false);
          if (hits.length > 0 && hits[0].uv) {
            const px = Math.round(hits[0].uv.x * (engine.screenWidth - 1));
            const py = Math.round((1 - hits[0].uv.y) * (engine.screenHeight - 1));
            handX = (px / engine.screenWidth - 0.5) * 0.085;
            handZ = (py / engine.screenHeight - 0.5) * 0.055;
            engine.onPointerMove(px, py);
            return 'screen';
          }
          return rc.intersectObjects(refs.hardwareHitMeshes, false).length > 0 ? 'hardware' : 'none';
        },
        onPointerDown: (rc, btn) => {
          imacAudio.unlock();
          const hits = rc.intersectObject(refs.lcdHitMesh, false);
          if (hits.length > 0 && hits[0].uv) {
            clickAnim = 1;
            const px = Math.round(hits[0].uv.x * (engine.screenWidth - 1));
            const py = Math.round((1 - hits[0].uv.y) * (engine.screenHeight - 1));
            engine.onPointerDown(px, py, btn);
            onSync();
            return true;
          }
          const hw = rc.intersectObjects(refs.hardwareHitMeshes, false);
          if (hw.length > 0) {
            const tag = hw[0].object.userData.hwTag as string;
            if (tag === 'power') {
              if (engine.bootPhase === 'off') engine.powerOn('normal');
              else engine.toggleSleep();
            } else if (tag === 'cd_tray') {
              engine.toggleTray();
            }
            onSync();
            return true;
          }
          return false;
        },
        onPointerUp: () => engine.onPointerUp(),
        onKeyDown: (e) => {
          imacAudio.unlock();
          imacAudio.playKey();
          fingerAnim[e.code.length % 4] = 1;
          const h = engine.onKeyDown(e);
          if (h) onSync();
          return h;
        },
        onKeyUp: () => {},
        resetMachine: () => {
          try {
            localStorage.removeItem('imac_g4_puma_vfs_v1');
            localStorage.removeItem('imac_g4_puma_prefs_v1');
          } catch {
            // ignore
          }
          engine = new PumaEngine(false);
          onSync();
        },
        dispose: () => tex.dispose(),
      });
    } else if (meta.id === 'dos_pc') {
      let engine = new DosEngine(true);
      engine.onBeep = () => hallAudio.playDosBeep();
      const canvas = document.createElement('canvas');
      canvas.width = DOS_WIDTH;
      canvas.height = DOS_HEIGHT;
      const ctx = canvas.getContext('2d')!;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = maxAniso;

      const refs: DosSceneRefs = buildDosStationProps(modelGroup, tex, maxAniso, isSoftwareGl);
      modelGroup.scale.setScalar(stationScale);
      enableStationShadows(modelGroup, isSoftwareGl);
      setPartsVisible(refs.firstPersonParts, false);

      let clickAnim = 0;
      const fingerAnim = [0, 0, 0, 0];
      let degauss = 0;
      let idleAcc = 0;

      renderDosScreen(ctx, engine);
      tex.needsUpdate = true;
      engine.dirty = false;

      handles.push({
        meta,
        root,
        interactCollider,
        screenHitMesh: refs.crtHitMesh,
        firstPersonParts: refs.firstPersonParts,
        hardwareHitObjects: refs.hardwareHitMeshes,
        getScreenWorldCenter: (out) => refs.crtHitMesh.getWorldPosition(out),
        getLeanPose: (fit, outPos, outTarget) => {
          if (fit) {
            return computeFitScreenPose(refs.crtHitMesh, 0.285 * stationScale, 42, 0.70, outPos, outTarget);
          }
          worldFromLocal(-0.01, 0.56, 0.98, outPos);
          worldFromLocal(-0.02, 0.40, -0.14, outTarget);
          return 48;
        },
        getBootPhase: () => engine.bootPhase,
        getHintText: () =>
          'Type MS-DOS commands (DIR, SNAKE, MATRIX, EDIT README.TXT, PHOSPHOR AMBER) · Use Zoom slider below',
        tick: (dt, elapsed, isActive, handsVisible) => {
          setPartsVisible(refs.firstPersonParts, handsVisible);
          idleAcc += dt;
          if (isActive || idleAcc > 0.45) {
            engine.tick(isActive ? dt : idleAcc);
            idleAcc = 0;
            if (engine.dirty) {
              renderDosScreen(ctx, engine);
              tex.needsUpdate = true;
              engine.dirty = false;
            }
          }
          const powered = engine.bootPhase !== 'off';
          degauss = Math.max(0, degauss - dt * 1.2);
          refs.setMhzDigits(engine.settings.turbo ? '33' : '16', powered);
          refs.crtShaderMat.uniforms.uTime.value = elapsed;
          refs.crtShaderMat.uniforms.uPower.value = powered ? 1 : 0;
          refs.crtShaderMat.uniforms.uWarmup.value = powered ? 1 : 0;
          refs.crtShaderMat.uniforms.uDegauss.value = degauss;

          if (!isActive) return;
          clickAnim = Math.max(0, clickAnim - dt * 7);
          refs.rightIndexFinger.rotation.x = -clickAnim * 0.22;
          for (let i = 0; i < 4; i++) {
            fingerAnim[i] = Math.max(0, fingerAnim[i] - dt * 7);
            if (refs.leftFingers[i]) refs.leftFingers[i].rotation.x = -fingerAnim[i] * 0.24;
          }
          for (let k = 0; k < refs.keyPressOffsets.length; k++) {
            if (refs.keyPressOffsets[k] > 0.001) {
              refs.keyPressOffsets[k] = Math.max(0, refs.keyPressOffsets[k] - dt * 8);
              _offMat.makeTranslation(0, -refs.keyPressOffsets[k] * 0.006, 0);
              _tmpMat.multiplyMatrices(refs.keycapBaseMatrices[k], _offMat);
              refs.keycapsInstanced.setMatrixAt(k, _tmpMat);
              refs.keycapsInstanced.instanceMatrix.needsUpdate = true;
            }
          }
        },
        onPointerMove: (rc) => {
          if (rc.intersectObject(refs.crtHitMesh, false).length > 0) return 'screen';
          return rc.intersectObjects(refs.hardwareHitMeshes, false).length > 0 ? 'hardware' : 'none';
        },
        onPointerDown: (rc) => {
          if (rc.intersectObject(refs.crtHitMesh, false).length > 0) {
            clickAnim = 1;
            return true;
          }
          const hw = rc.intersectObjects(refs.hardwareHitMeshes, false);
          if (hw.length > 0) {
            const act = hw[0].object.userData.hardwareAction as string;
            if (act === 'power') {
              engine.powerToggle();
              if (engine.bootPhase !== 'off') degauss = 1;
            } else if (act === 'turbo') {
              engine.toggleTurbo();
            } else if (act === 'reset') {
              engine.reboot();
            } else if (act === 'degauss') {
              degauss = 1;
              retroAudio.playCrtDegauss();
            }
            onSync();
            return true;
          }
          return false;
        },
        onPointerUp: () => {},
        onKeyDown: (e) => {
          hallAudio.playXpSound('click');
          fingerAnim[e.code.length % 4] = 1;
          if (refs.keyPressOffsets.length > 0) {
            refs.keyPressOffsets[e.code.charCodeAt(0) % refs.keyPressOffsets.length] = 1;
          }
          engine.onKeyDown(e);
          onSync();
          return engine.bootPhase !== 'off';
        },
        onKeyUp: () => {},
        resetMachine: () => {
          DosEngine.resetStorage();
          engine = new DosEngine(false);
          engine.onBeep = () => hallAudio.playDosBeep();
          degauss = 1;
          onSync();
        },
        dispose: () => tex.dispose(),
      });
    } else if (meta.id === 'win31') {
      let engine = new Win31Engine(true);
      const wire = (en: Win31Engine) => {
        en.onSound = (kind, arg) => playWin31Sound(kind, arg);
        if (import.meta.env.DEV) (window as unknown as { __win31?: Win31Engine }).__win31 = en;
        if (import.meta.env.DEV) (window as unknown as { __win31Canvas?: () => HTMLCanvasElement }).__win31Canvas = () => canvas;
      };
      wire(engine);
      let curW = engine.screenWidth;
      let curH = engine.screenHeight;
      const canvas = document.createElement('canvas');
      canvas.width = curW;
      canvas.height = curH;
      const ctx = canvas.getContext('2d')!;
      const makeTex = () => {
        const t = new THREE.CanvasTexture(canvas);
        t.colorSpace = THREE.SRGBColorSpace;
        t.minFilter = THREE.LinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = false;
        t.anisotropy = maxAniso;
        return t;
      };
      let tex = makeTex();

      const refs: Win31SceneRefs = buildWin31StationProps(modelGroup, tex, maxAniso, isSoftwareGl);
      modelGroup.scale.setScalar(stationScale);
      enableStationShadows(modelGroup, isSoftwareGl);
      setPartsVisible(refs.firstPersonParts, false);

      let warm = 1;
      let degauss = 0;
      let handX = 0;
      let handZ = 0;
      let curX = 0;
      let curZ = 0;
      let clickAnim = 0;
      const fingerAnim = [0, 0, 0, 0];
      let idleAcc = 0;
      let wasPowered = engine.powered;

      renderWin31Screen(ctx, engine);
      tex.needsUpdate = true;
      engine.dirty = false;

      const lit = (mat: THREE.MeshStandardMaterial, on: boolean, strength = 1.6) => {
        const v = on ? strength : 0;
        if (mat.emissiveIntensity !== v) mat.emissiveIntensity = v;
      };
      const cycleFloppy = () => {
        const order: Array<Win31FloppyId | null> = [null, ...FLOPPY_SPECS.map((f) => f.id)];
        const next = order[(order.indexOf(engine.inserted) + 1) % order.length] ?? null;
        if (next) engine.insertFloppy(next);
        else engine.ejectFloppy();
      };
      const factoryReset = () => {
        Win31Engine.clearStorage();
        engine = new Win31Engine(false);
        wire(engine);
        engine.powerToggle();
        degauss = 1;
        warm = 0;
        onSync();
      };
      const hardware = (action: string) => {
        if (action === 'power') {
          engine.powerToggle();
          if (engine.powered) degauss = 1;
        } else if (action === 'turbo') {
          engine.toggleTurbo();
        } else if (action === 'reset') {
          engine.pressReset();
        } else if (action === 'eject') {
          engine.ejectFloppy();
        } else if (action === 'brightness' || action === 'contrast') {
          engine.adjustPicture(action);
        } else if (action === 'degauss') {
          degauss = 1;
          playWin31Sound('degauss');
        }
      };

      handles.push({
        meta,
        root,
        interactCollider,
        screenHitMesh: refs.crtHitMesh,
        firstPersonParts: refs.firstPersonParts,
        hardwareHitObjects: refs.hardwareHitMeshes,
        getScreenWorldCenter: (out) => refs.crtHitMesh.getWorldPosition(out),
        getLeanPose: (fit, outPos, outTarget) => {
          if (fit) {
            return computeFitScreenPose(refs.crtHitMesh, 0.3 * stationScale, 42, 0.7, outPos, outTarget);
          }
          worldFromLocal(0.05, 0.6, 1.06, outPos);
          worldFromLocal(0.04, 0.33, -0.14, outTarget);
          return 48;
        },
        getBootPhase: () => engine.statusText(),
        getHintText: () =>
          engine.bootPhase === 'windows' && !engine.box
            ? 'Double-click an icon to start it · Drag title bars and borders · Double-click the desktop for the Task List · File > Exit Windows returns to DOS'
            : engine.box
              ? 'MS-DOS Prompt inside Windows · Type EXIT to return to Windows'
              : 'Type WIN to start Windows 3.1, or MS-DOS commands (DIR, HELP, EDIT, MEM, FORMAT A:, SCANDISK, DEFRAG) · Click the power switch, turbo, reset or a floppy',
        wantsEscape: (e) => {
          const inWindows = engine.bootPhase === 'windows' && !engine.box;
          if (e?.key === 'Tab') return engine.wantsTab || (inWindows && (e.ctrlKey || e.altKey));
          // Ctrl+Esc is the Task List
          return (inWindows && !!e?.ctrlKey) || engine.wantsEscape;
        },
        getPanel: () => {
          const disk = FLOPPY_SPECS.find((f) => f.id === engine.inserted);
          return [
            { id: 'power', label: 'Power switch', value: engine.powered ? 'On' : 'Off' },
            { id: 'reset', label: 'Reset button', value: 'Press' },
            { id: 'turbo', label: 'Turbo', value: engine.settings.turbo ? '66 MHz' : '33 MHz' },
            { id: 'floppy', label: 'Drive A:', value: disk ? disk.subtitle : 'Empty' },
            { id: 'sound', label: 'Sound', value: engine.settings.sound === 'sb16' ? 'Sound Blaster 16' : 'PC speaker only' },
            { id: 'autowin', label: 'Start Windows', value: engine.winAutostart ? 'At power-on' : 'By typing WIN' },
            ...(engine.bootPhase === 'windows' ? [{ id: 'cad', label: 'Ctrl+Alt+Del', value: 'Press' }, { id: 'faults', label: 'Service menu', value: engine.randomFaults ? 'Faults: now and then' : 'Faults: on request' }] : []),
            { id: 'factory', label: 'Reset to factory', value: '' },
          ];
        },
        onPanelAction: (id) => {
          if (id === 'floppy') cycleFloppy();
          else if (id === 'sound') engine.setSoundDevice(engine.settings.sound === 'sb16' ? 'speaker' : 'sb16');
          else if (id === 'autowin') engine.setWinAutostart(!engine.winAutostart);
          else if (id === 'factory') factoryReset();
          else if (id === 'cad') engine.ctrlAltDel();
          else if (id === 'faults') engine.openFaultMenu();
          else hardware(id);
          onSync();
        },
        tick: (dt, elapsed, isActive, handsVisible) => {
          setPartsVisible(refs.firstPersonParts, handsVisible);
          idleAcc += dt;
          if (isActive || idleAcc > 0.3) {
            engine.tick(isActive ? dt : idleAcc);
            idleAcc = 0;
            if (curW !== engine.screenWidth || curH !== engine.screenHeight) {
              curW = engine.screenWidth;
              curH = engine.screenHeight;
              canvas.width = curW;
              canvas.height = curH;
              const old = tex;
              tex = makeTex();
              refs.crtShaderMat.uniforms.tScreen.value = tex;
              refs.crtShaderMat.uniforms.uResY.value = curH;
              old.dispose();
              engine.dirty = true;
            }
            if (engine.dirty) {
              renderWin31Screen(ctx, engine);
              tex.needsUpdate = true;
              engine.dirty = false;
            }
          }

          const powered = engine.powered;
          if (powered !== wasPowered) {
            wasPowered = powered;
            hallAudio.setStationPowered('win31', powered);
          }
          // The picture grows from a dot as the tube warms up and collapses when power is cut
          const tubeOn = powered && engine.bootPhase !== 'warmup';
          warm += ((tubeOn ? 1 : 0) - warm) * (1 - Math.exp(-(tubeOn ? 2.4 : 7) * dt));
          degauss = Math.max(0, degauss - dt * 1.2);
          const u = refs.crtShaderMat.uniforms;
          u.uTime.value = elapsed;
          u.uWarmup.value = warm;
          u.uPower.value = warm > 0.02 ? 1 : 0;
          u.uDegauss.value = degauss;
          u.uBrightness.value = engine.settings.brightness;
          u.uContrast.value = engine.settings.contrast * 1.05;
          refs.brightnessKnob.rotation.y = (engine.settings.brightness - 1) * 4;
          refs.contrastKnob.rotation.y = (engine.settings.contrast - 1) * 4;

          refs.setMhzDigits(engine.settings.turbo ? '66' : '33', powered);
          lit(refs.powerLedMat, powered);
          lit(refs.turboLedMat, powered && engine.settings.turbo);
          lit(refs.hddLedMat, powered && engine.hddLed > 0, 2.2);
          lit(refs.fddLedMat, powered && engine.fddLed > 0, 2.2);
          lit(refs.crtLedMat, powered);
          lit(refs.speakerLedMat, powered && engine.settings.sound === 'sb16');
          lit(refs.lockLedMats[0]!, powered && engine.num);
          lit(refs.lockLedMats[1]!, powered && engine.caps);
          lit(refs.lockLedMats[2]!, powered && engine.scrollLock);

          for (const f of refs.floppyMeshes) {
            const ins = engine.inserted === f.id;
            const k = 1 - Math.exp(-10 * dt);
            f.group.position.lerp(ins ? refs.fddSeatedPos : f.restPos, k);
            f.group.quaternion.slerp(ins ? refs.fddSeatedQuat : f.restQuat, k);
          }

          if (!isActive) return;
          curX += (handX - curX) * (1 - Math.exp(-16 * dt));
          curZ += (handZ - curZ) * (1 - Math.exp(-16 * dt));
          refs.mouseGroup.position.set(refs.mouseHome.x + curX * 0.06, refs.mouseHome.y, refs.mouseHome.z + curZ * 0.05);
          refs.rightArmGroup.position.set(refs.mouseHome.x + curX * 0.06, 0.043, refs.mouseHome.z + curZ * 0.05);
          clickAnim = Math.max(0, clickAnim - dt * 7);
          refs.rightIndexFinger.rotation.x = -clickAnim * 0.22;
          for (let i = 0; i < 4; i++) {
            fingerAnim[i] = Math.max(0, fingerAnim[i] - dt * 7);
            if (refs.leftFingers[i]) refs.leftFingers[i].rotation.x = -fingerAnim[i] * 0.24;
          }
          for (let k = 0; k < refs.keyPressOffsets.length; k++) {
            if (refs.keyPressOffsets[k] > 0.001) {
              refs.keyPressOffsets[k] = Math.max(0, refs.keyPressOffsets[k] - dt * 8);
              _offMat.makeTranslation(0, -refs.keyPressOffsets[k] * 0.006, 0);
              _tmpMat.multiplyMatrices(refs.keycapBaseMatrices[k], _offMat);
              refs.keycapsInstanced.setMatrixAt(k, _tmpMat);
              refs.keycapsInstanced.instanceMatrix.needsUpdate = true;
            }
          }
        },
        onPointerMove: (rc) => {
          const hits = rc.intersectObject(refs.crtHitMesh, false);
          if (hits.length > 0 && hits[0].uv) {
            handX = hits[0].uv.x * 2 - 1;
            handZ = 1 - hits[0].uv.y * 2;
            engine.onMouseMove(hits[0].uv.x * engine.screenWidth, (1 - hits[0].uv.y) * engine.screenHeight);
            return 'screen';
          }
          return rc.intersectObjects(refs.hardwareHitMeshes, true).length > 0 ? 'hardware' : 'none';
        },
        onPointerDown: (rc, btn) => {
          hallAudio.unlock();
          const screenHits = rc.intersectObject(refs.crtHitMesh, false);
          if (screenHits.length > 0) {
            clickAnim = 1;
            const uv = screenHits[0].uv;
            if (uv && engine.onMouseDown(uv.x * engine.screenWidth, (1 - uv.y) * engine.screenHeight, btn === 2 ? 2 : 0)) {
              playWin31Sound('click');
              onSync();
            }
            return true;
          }
          const hw = rc.intersectObjects(refs.hardwareHitMeshes, true);
          if (hw.length > 0) {
            const u = hw[0].object.userData;
            if (u.floppyId) {
              if (u.floppyId === engine.inserted) engine.ejectFloppy();
              else engine.insertFloppy(u.floppyId as Win31FloppyId);
            } else if (u.hardwareAction) {
              hardware(u.hardwareAction as string);
            }
            onSync();
            return true;
          }
          return false;
        },
        onPointerUp: (rc) => {
          const hits = rc.intersectObject(refs.crtHitMesh, false);
          const uv = hits.length > 0 ? hits[0].uv : undefined;
          if (uv) engine.onMouseUp(uv.x * engine.screenWidth, (1 - uv.y) * engine.screenHeight);
          else engine.releaseMouse();
          onSync();
        },
        onKeyDown: (e) => {
          const handled = engine.onKeyDown(e);
          if (handled) {
            playWin31Sound('key');
            fingerAnim[e.code.length % 4] = 1;
            const idx = refs.keyIndexByCode.get(e.code);
            if (idx !== undefined) refs.keyPressOffsets[idx] = 1;
            onSync();
          }
          return handled;
        },
        onKeyUp: (e) => engine.onKeyUp(e),
        resetMachine: factoryReset,
        dispose: () => tex.dispose(),
      });
    } else if (meta.id === 'win95') {
      let engine = new Win95Engine(true);
      let curW = engine.screenWidth;
      let curH = engine.screenHeight;
      const canvas = document.createElement('canvas');
      canvas.width = curW;
      canvas.height = curH;
      const ctx = canvas.getContext('2d')!;
      let tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = maxAniso;

      const refs: DeskSceneRefs = buildEntireDeskScene(modelGroup, tex, maxAniso, isSoftwareGl, {
        includeRoom: false,
      });
      modelGroup.scale.setScalar(stationScale);
      enableStationShadows(modelGroup, isSoftwareGl);
      const fpParts = refs.firstPersonParts ?? [];
      setPartsVisible(fpParts, false);

      const floppyHits: THREE.Object3D[] = [
        refs.fddEjectHitMesh,
        ...refs.floppyMeshes.map((f) => f.group),
      ];

      let handX = 0;
      let handZ = 0;
      let curX = 0;
      let curZ = 0;
      let clickAnim = 0;
      const fingerAnim = [0, 0, 0, 0];
      let degauss = 0;
      let lastTap = 0;
      let idleAcc = 0;

      renderWin95Screen(ctx, engine);
      tex.needsUpdate = true;
      engine.dirty = false;

      handles.push({
        meta,
        root,
        interactCollider,
        screenHitMesh: refs.crtHitMesh,
        firstPersonParts: fpParts,
        hardwareHitObjects: [...refs.hardwareHitMeshes, ...floppyHits],
        getScreenWorldCenter: (out) => refs.crtHitMesh.getWorldPosition(out),
        getLeanPose: (fit, outPos, outTarget) => {
          if (fit) {
            return computeFitScreenPose(refs.crtHitMesh, 0.5025 * stationScale, 42, 0.70, outPos, outTarget);
          }
          worldFromLocal(-0.02, 0.64, 1.34, outPos);
          worldFromLocal(-0.04, 0.48, -0.12, outTarget);
          return 50;
        },
        getBootPhase: () => engine.bootPhase,
        getHintText: () =>
          'Click CRT to use Windows 95 · Right-click for desktop/menus · Click floppies/power · Use Zoom slider below',
        tick: (dt, elapsed, isActive, handsVisible) => {
          setPartsVisible(fpParts, handsVisible);
          idleAcc += dt;
          const idleThreshold = engine.screensaverActive ? 0.08 : 0.45;
          if (isActive || idleAcc > idleThreshold) {
            engine.tick(isActive ? dt : idleAcc);
            idleAcc = 0;
            if (curW !== engine.screenWidth || curH !== engine.screenHeight) {
              curW = engine.screenWidth;
              curH = engine.screenHeight;
              canvas.width = curW;
              canvas.height = curH;
              const old = tex;
              tex = new THREE.CanvasTexture(canvas);
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.minFilter = THREE.LinearFilter;
              tex.magFilter = THREE.LinearFilter;
              tex.anisotropy = maxAniso;
              refs.crtShaderMat.uniforms.tScreen.value = tex;
              old.dispose();
              engine.dirty = true;
            }
            if (engine.dirty) {
              renderWin95Screen(ctx, engine);
              tex.needsUpdate = true;
              engine.dirty = false;
            }
          }

          const powered = engine.bootPhase !== 'off';
          degauss = Math.max(0, degauss - dt * 1.2);
          refs.setMhzDigits(engine.turboEnabled ? '40' : '25', powered);
          refs.crtShaderMat.uniforms.uTime.value = elapsed;
          refs.crtShaderMat.uniforms.uPower.value = powered ? 1 : 0;
          refs.crtShaderMat.uniforms.uWarmup.value = powered ? 1 : 0;
          refs.crtShaderMat.uniforms.uDegauss.value = degauss;

          for (const f of refs.floppyMeshes) {
            const ins = engine.floppy.insertedDiskId === f.id;
            const targetPos = ins ? refs.fddSeatedPos : f.restPos;
            const targetQuat = ins ? refs.fddSeatedQuat : f.restQuat;
            f.group.position.lerp(targetPos, 1 - Math.exp(-10 * dt));
            f.group.quaternion.slerp(targetQuat, 1 - Math.exp(-10 * dt));
          }

          if (!isActive) return;
          curX += (handX - curX) * (1 - Math.exp(-16 * dt));
          curZ += (handZ - curZ) * (1 - Math.exp(-16 * dt));
          refs.mouseGroup.position.set(0.49 + curX * 0.08, 0.004, 0.34 + curZ * 0.06);
          refs.rightArmGroup.position.set(0.49 + curX * 0.08, 0.044, 0.34 + curZ * 0.06);
          clickAnim = Math.max(0, clickAnim - dt * 7);
          refs.rightIndexFinger.rotation.x = -clickAnim * 0.22;
          for (let i = 0; i < 4; i++) {
            fingerAnim[i] = Math.max(0, fingerAnim[i] - dt * 7);
            if (refs.leftFingers[i]) refs.leftFingers[i].rotation.x = -fingerAnim[i] * 0.24;
          }
          for (let k = 0; k < refs.keyPressOffsets.length; k++) {
            if (refs.keyPressOffsets[k] > 0.001) {
              refs.keyPressOffsets[k] = Math.max(0, refs.keyPressOffsets[k] - dt * 8);
              _offMat.makeTranslation(0, -refs.keyPressOffsets[k] * 0.006, 0);
              _tmpMat.multiplyMatrices(refs.keycapBaseMatrices[k], _offMat);
              refs.keycapsInstanced.setMatrixAt(k, _tmpMat);
              refs.keycapsInstanced.instanceMatrix.needsUpdate = true;
            }
          }
        },
        onPointerMove: (rc) => {
          const hits = rc.intersectObject(refs.crtHitMesh, false);
          if (hits.length > 0 && hits[0].uv) {
            const sx = hits[0].uv.x * engine.screenWidth;
            const sy = (1 - hits[0].uv.y) * engine.screenHeight;
            handX = (sx / engine.screenWidth) * 2 - 1;
            handZ = (sy / engine.screenHeight) * 2 - 1;
            engine.onPointerMove(sx, sy);
            return 'screen';
          }
          if (rc.intersectObjects(floppyHits, true).length > 0) return 'hardware';
          return rc.intersectObjects(refs.hardwareHitMeshes, false).length > 0 ? 'hardware' : 'none';
        },
        onPointerDown: (rc, btn) => {
          retroAudio.unlock();
          const hits = rc.intersectObject(refs.crtHitMesh, false);
          if (hits.length > 0 && hits[0].uv) {
            clickAnim = 1;
            retroAudio.playMouseClick(true);
            const sx = hits[0].uv.x * engine.screenWidth;
            const sy = (1 - hits[0].uv.y) * engine.screenHeight;
            const now = performance.now();
            const isDbl = btn === 0 && now - lastTap < 340;
            lastTap = now;
            engine.onPointerDown(sx, sy, btn === 2 ? 2 : 0);
            if (isDbl) engine.onDoubleClick(sx, sy);
            onSync();
            return true;
          }
          const fl = rc.intersectObjects(floppyHits, true);
          if (fl.length > 0) {
            const u = fl[0].object.userData;
            if (u.floppyEject || (u.floppyId && u.floppyId === engine.floppy.insertedDiskId)) {
              engine.ejectFloppyDisk();
            } else if (u.floppyId) {
              engine.insertFloppyDisk(u.floppyId as FloppyDiskId);
            }
            onSync();
            return true;
          }
          const hw = rc.intersectObjects(refs.hardwareHitMeshes, false);
          if (hw.length > 0) {
            const act = hw[0].object.userData.hardwareAction as string;
            if (act === 'power') {
              engine.powerToggle();
              if (engine.bootPhase !== 'off') degauss = 1;
            } else if (act === 'turbo') {
              engine.toggleTurbo();
            } else if (act === 'reset') {
              engine.restartWindows();
            } else if (act === 'degauss') {
              degauss = 1;
              retroAudio.playCrtDegauss();
            }
            onSync();
            return true;
          }
          return false;
        },
        onPointerUp: (rc, btn) => {
          const hits = rc.intersectObject(refs.crtHitMesh, false);
          if (hits.length > 0 && hits[0].uv) {
            engine.onPointerUp(
              hits[0].uv.x * engine.screenWidth,
              (1 - hits[0].uv.y) * engine.screenHeight,
              btn === 2 ? 2 : 0
            );
          } else {
            engine.onPointerUp(engine.cursorX, engine.cursorY, btn === 2 ? 2 : 0);
          }
        },
        onKeyDown: (e) => {
          retroAudio.unlock();
          retroAudio.playKeyClick(e.key === ' ' || e.key === 'Enter');
          fingerAnim[e.code.length % 4] = 1;
          if (refs.keyPressOffsets.length > 0) {
            refs.keyPressOffsets[e.code.charCodeAt(0) % refs.keyPressOffsets.length] = 1;
          }
          const h = engine.onKeyDown(e);
          if (h) onSync();
          return h;
        },
        onKeyUp: () => {},
        resetMachine: () => {
          try {
            localStorage.removeItem('win95_pov_vfs_v2');
            localStorage.removeItem('win95_pov_settings_v3');
            localStorage.removeItem('win95_pov_icons_v3');
          } catch {
            // ignore
          }
          engine = new Win95Engine(false);
          degauss = 1;
          onSync();
        },
        dispose: () => tex.dispose(),
      });
    }

    // Touch unused _vec suppress if needed
    void _vec;
  }

  return handles;
}

export function findStationById(handles: HallStationHandle[], id: StationId): HallStationHandle | null {
  return handles.find((h) => h.meta.id === id) ?? null;
}
