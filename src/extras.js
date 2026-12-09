// 小ネタ2つ（看板より目立たせない）
//   ① 地面をタップ → 水の波紋
//   ② 雨を長押し → 雨が一瞬止まり、雨粒が日本語の単語の形になる（ふりがな・ローマ字・英語つき）
import * as THREE from '../vendor/three.module.min.js';
import { WORDS } from '../config/works.js';
import { clamp, damp, smooth } from './util.js';

const wrap = (a) => ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

export function createExtras({ scene, camera, ground, rain, audio, wordEl, getNow, getYaw, getPitch, isActive }) {
  const X = { hold: 0 };

  // ---------- ① 地面の波紋 ----------
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  function groundTap(x, y) {
    ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    camera.updateMatrixWorld(); ray.setFromCamera(ndc, camera);
    if (ray.ray.direction.y > -0.02) return false;                  // 空や地平線は無視
    if (!ray.ray.intersectPlane(plane, hit) || hit.length() > 40 || hit.length() < 1.2) return false;
    ground.userData.addRipple(hit.x, hit.z, getNow()); return true;
  }

  // ---------- ② 雨が止まって、言葉になる ----------
  let wi = Math.floor(Math.random() * WORDS.length), frz = null;
  const order = WORDS.map((_, i) => i).sort(() => Math.random() - 0.5);
  function sampleWord(text) {
    const W = 640, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    let size = 220; g.font = `700 ${size}px "Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif`;
    while (g.measureText(text).width > W * 0.9 && size > 60) { size -= 8; g.font = `700 ${size}px "Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(text, W / 2, H / 2 + size * 0.04);
    const d = g.getImageData(0, 0, W, H).data, pts = [], step = 4;
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) if (d[(y * W + x) * 4 + 3] > 128) pts.push([x - W / 2, H / 2 - y]);
    while (pts.length > 1100) pts.splice(Math.floor(Math.random() * pts.length), 1);
    return pts;
  }
  function holdStart() {
    if (frz || !isActive()) return;
    const w = WORDS[order[wi++ % order.length]], pts = sampleWord(w.jp), n = pts.length;
    const yaw = getYaw(), fw = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const pitch = Math.max(0, getPitch()), C = fw.clone().multiplyScalar(1.8).setY(1.0 + 1.8 * Math.tan(Math.min(pitch, 0.5))), k = 1.7 / 640;   // 看板より手前に出して、重なっても読める
    const tgt = new Float32Array(n * 3), st = new Float32Array(n * 3), de = new Float32Array(n), col = new Float32Array(n);
    pts.forEach(([px, py], i) => {
      const t = C.clone().addScaledVector(right, px * k).add(new THREE.Vector3(0, py * k, 0));
      tgt.set([t.x, t.y, t.z], i * 3);
      st.set([t.x + (Math.random() - 0.5) * 0.5, t.y + 2.2 + Math.random() * 3.5, t.z + (Math.random() - 0.5) * 0.5], i * 3);
      de[i] = Math.random() * 0.55; col[i] = Math.random() < 0.14 ? 1 : 0;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(tgt, 3)); geo.setAttribute('aStart', new THREE.BufferAttribute(st, 3));
    geo.setAttribute('aDelay', new THREE.BufferAttribute(de, 1)); geo.setAttribute('aRed', new THREE.BufferAttribute(col, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uOut: { value: 0 }, uPx: { value: window.innerHeight / 800 } },
      vertexShader: `attribute vec3 aStart; attribute float aDelay; attribute float aRed; uniform float uT, uOut, uPx; varying float vR; varying float vA;
        void main(){
          float e = clamp((uT - aDelay) / 0.45, 0.0, 1.0); e = 1.0 - pow(1.0 - e, 3.0);
          vec3 p = mix(aStart, position, e);
          p.y -= uOut * uOut * 4.5; p.x += sin(uT * 2.0 + aDelay * 20.0) * 0.004 * e;
          vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(uPx * 26.0 / max(-mv.z, 0.8), 2.5, 9.0); vR = aRed; vA = (1.0 - uOut) * (0.35 + 0.65 * e);
        }`,
      fragmentShader: `varying float vR; varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0; float a = exp(-d * d * 4.0);
        gl_FragColor = vec4(mix(vec3(1.0), vec3(1.0, 0.4, 0.25), vR) * a * vA * 1.3, 1.0); }`,
    });
    const pts3 = new THREE.Points(geo, mat); pts3.renderOrder = 7; pts3.frustumCulled = false; scene.add(pts3);
    frz = { pts: pts3, mat, geo, t: 0, out: -1, w, shown: false };
    wordEl.querySelector('.furi').textContent = w.kana; wordEl.querySelector('.romaji').textContent = w.romaji; wordEl.querySelector('.en').textContent = w.en;
    audio.setHold(true);
  }
  function holdEnd() { if (frz && frz.out < 0) { frz.out = 0; wordEl.classList.remove('show'); audio.setHold(false); } }

  function update(dt, now, camYaw) {
    const target = frz && frz.out < 0 ? 1 : 0; X.hold = damp(X.hold, target, target ? 8 : 4, dt);
    if (frz) {
      frz.t += dt; frz.mat.uniforms.uT.value = frz.t;
      if (!frz.shown && frz.t > 1.0 && frz.out < 0) { frz.shown = true; wordEl.classList.add('show'); audio.wordChime(); }
      if (frz.out >= 0) { frz.out += dt; frz.mat.uniforms.uOut.value = clamp(frz.out / 0.9, 0, 1); if (frz.out > 0.95) { scene.remove(frz.pts); frz.geo.dispose(); frz.mat.dispose(); frz = null; } }
    }
  }

  X.update = update; X.holdStart = holdStart; X.holdEnd = holdEnd;
  X.tap = (x, y) => groundTap(x, y);
  X.cancel = () => { holdEnd(); };
  return X;
}
