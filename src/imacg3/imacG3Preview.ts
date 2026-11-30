import * as THREE from 'three';
import { buildImacG3Body } from './imacG3Model';

/**
 * Dev tool: renders the iMac alone from a chosen direction and returns a PNG data URL.
 * Browser checks import this file by URL; nothing in the app imports it.
 */
export function previewImacG3(az: number, el: number, dist = 1.1, w = 640, h = 520, extra?: (g: THREE.Group, t: THREE.Texture) => void): string {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf1f1ee);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb0b0a8, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(1.2, 2, 1.6);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.9);
  fill.position.set(-1.5, 1, -1.5);
  scene.add(fill);
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshStandardMaterial({ color: 0xdedcd6, roughness: 0.9 }));
  desk.rotation.x = -Math.PI / 2;
  scene.add(desk);
  const cv = document.createElement('canvas');
  cv.width = 80;
  cv.height = 60;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#20404a';
  c.fillRect(0, 0, 80, 60);
  const tex = new THREE.CanvasTexture(cv);
  const g = new THREE.Group();
  scene.add(g);
  buildImacG3Body(g, tex, 1, true);
  extra?.(g, tex);
  const cam = new THREE.PerspectiveCamera(32, w / h, 0.05, 20);
  const t = new THREE.Vector3(0, 0.2, 0);
  cam.position.set(t.x + dist * Math.cos(el) * Math.sin(az), t.y + dist * Math.sin(el), t.z + dist * Math.cos(el) * Math.cos(az));
  cam.lookAt(t);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/png');
  renderer.dispose();
  return url;
}

/** The whole station (computer, keyboard, mouse, desk things) seen from further away. */
export async function previewImacG3Station(az: number, el: number): Promise<string> {
  const { buildImacG3Station } = await import('./imacG3Desk');
  return previewImacG3(az, el, 1.9, 760, 560, (g, t) => {
    g.clear();
    const refs = buildImacG3Station(g, t, 1, true);
    refs.firstPersonParts.forEach((p) => (p.visible = false));
  });
}
