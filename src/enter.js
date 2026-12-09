// 入店の演出。このサイトの一番の見せ場。
//
//  看板が消える → 漢字の線が一本ずつほどけて光の粒になる → 雨に混ざって落ちる
//  → 戻りながら「入口」の形になる → カメラが入口に吸い込まれる → 作品一覧
//
// 時間(t)だけで全部の位置が決まる作りなので、逆再生すれば「戻る」演出になる。
// 演出は SETTINGS.entryEffect で切替: 'unravel'(ほどける) / 'shatter'(割れる) / 'noren'(のれん)
// 看板ごとに def.entry で変えられる。'dive'＝裏: 漢字の粒が空中の漢字の場所へ渦を巻いて吸い込まれ、カメラが飛び込みながら裏返る
import * as THREE from '../vendor/three.module.min.js';
import { SETTINGS } from '../config/works.js';
import { clamp, smooth, lerp, rad, rng } from './util.js';

const T_FULL = 2.0;          // 全体の長さ（秒）
const DOOR = { halfW: 0.6, h: 2.2, inset: 0.18 };   // 入口の大きさ(m)

const PARTICLE_VS = /* glsl */ `
  attribute vec3 aP0; attribute vec3 aT; attribute vec4 aR; attribute float aS; attribute float aEnd;
  uniform float uT, uMode, uMirror, uAppear, uScale, uSize, uPoint; uniform vec3 uC;
  varying float vA; varying float vHead;
  float ease(float x){ return x < 0.5 ? 4.0*x*x*x : 1.0 - pow(-2.0*x + 2.0, 3.0) / 2.0; }
  void main(){
    const float G = 14.0;
    vec3 c0 = vec3(0.0); // 看板の中心（割れる演出の向き用に aP0 から求めるので uniform は使わない）
    float td, tf, k;
    vec3 fall; float L = 0.0; vec3 vel;
    if (uMode < 0.5 || uMode > 1.5) {           // ほどける（dive もここから始まる）: 線に沿って順番に、ほつれるように落ちる
      td = 0.14 + aS * 0.30 + aR.x * 0.10;
      tf = max(0.0, uT - td);
      fall = aP0;
      fall.x += (aR.z - 0.5) * 0.55 * tf;
      fall.z += (aR.w - 0.5) * 0.35 * tf;
      fall.y -= 0.5 * G * tf * tf * (0.7 + aR.y * 0.6);
      vel = vec3((aR.z - 0.5) * 0.55, -G * tf * (0.7 + aR.y * 0.6), (aR.w - 0.5) * 0.35);
    } else {                     // 割れる: ピシッと一瞬ためて、いっせいに砕けて飛ぶ
      td = 0.26 + aR.x * 0.03;
      tf = max(0.0, uT - td);
      vec3 dir = normalize(vec3(aR.z - 0.5, aR.w - 0.35, (aR.x - 0.5) * 0.6) + 1e-4);
      float sp = 1.2 + aR.y * 3.2;
      fall = aP0 + dir * sp * tf * (1.0 - 0.35 * tf);
      fall.y -= 0.5 * G * tf * tf * (0.5 + aR.y * 0.5);
      vel = dir * sp + vec3(0.0, -G * tf, 0.0);
      if (uT < td) fall += (vec3(aR.xyz) - 0.5) * 0.012 * step(0.12, uT);   // ひび割れの震え
    }
    float floorY = 0.02 + aR.w * 0.06;
    float hit = step(fall.y, floorY);
    fall.y = max(fall.y, floorY);
    float speed = length(vel) * (1.0 - hit);
    L = clamp(speed * 0.035, 0.0, 0.55) * smoothstep(0.0, 0.05, tf);

    float tr = 0.70 + aR.w * 0.12;
    k = ease(clamp((uT - tr) / 0.55, 0.0, 1.0));
    vec3 pos = mix(fall, aT, k);
    vec3 aim = aT;
    if (uMode > 1.5) {            // dive: 空中の漢字があった場所へ、渦を巻きながら吸い込まれていく
      k = ease(clamp((uT - (0.5 + aR.w * 0.2)) / 0.95, 0.0, 1.0));
      vec2 rel = fall.xz - uC.xz;
      float ang = k * (7.0 + aR.x * 5.0), cs = cos(ang), sn = sin(ang);
      vec2 r2 = vec2(rel.x * cs - rel.y * sn, rel.x * sn + rel.y * cs) * (1.0 - 0.985 * k);
      pos = vec3(uC.x + r2.x, mix(fall.y, uC.y, k), uC.z + r2.y);
      aim = uC;
    }
    float sw = sin(k * 3.14159) * step(uMode, 1.5);
    pos += vec3((aR.x - 0.5) * 0.9, aR.y * 0.6, (aR.z - 0.5) * 0.5) * sw;   // 戻るときの、ふわっとした寄り道
    vec3 tailDir = normalize(mix(vec3(0.0, 1.0, 0.0), normalize(fall - aim + 1e-4), step(0.001, k)));
    float Lr = mix(L, 0.28 * sw + L * (1.0 - k), step(0.001, k));
    vec3 tail = pos + tailDir * Lr;
    vec3 p = (uPoint > 0.5 || aEnd < 0.5) ? pos : tail;

    float flip = uMirror > 0.5 ? -1.0 : 1.0;
    p.y *= flip;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = max(2.0, uScale * uSize / max(0.3, -mv.z));
    float mir = uMirror > 0.5 ? 0.45 * exp(-abs(p.y) * 0.5) : 1.0;
    float tailFade = (uPoint > 0.5) ? 1.0 : (aEnd < 0.5 ? 1.0 : 0.0);
    vA = uAppear * mir * (0.55 + 0.45 * aR.y) * (uPoint > 0.5 ? 1.0 : (aEnd < 0.5 ? 1.0 : 0.0));
    vHead = 1.0;
  }`;
const PARTICLE_FS = /* glsl */ `
  uniform vec3 uColor; uniform float uPoint; uniform float uGain;
  varying float vA; varying float vHead;
  void main(){
    float a = 1.0;
    vec3 col = uColor;
    if (uPoint > 0.5) {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      if (d > 1.0) discard;
      a = exp(-d * d * 3.2);
      col = mix(uColor, vec3(1.0), pow(a, 3.0) * 0.8);
    } else { col = mix(uColor, vec3(1.0), 0.45); }
    gl_FragColor = vec4(col * a * vA * uGain, 1.0);
  }`;

// 入口の枠の上の点（下が開いた「コ」の字を逆にした形）
function framePoint(u, halfW, h) {
  const L = 2 * h + 2 * halfW; let d = clamp(u, 0, 0.9999) * L;
  if (d < h) return [-halfW, d];
  d -= h; if (d < 2 * halfW) return [-halfW + d, h];
  d -= 2 * halfW; return [halfW, h - d];
}

function makeParticles(sign, step) {
  const r = rng(31 + sign.def.id.length * 17);
  const th = sign.yaw, c = Math.cos(th), s = Math.sin(th);
  const toWorld = (x, y) => new THREE.Vector3(sign.root.position.x + x * c, y, sign.root.position.z - x * s);
  // 輪郭を、一定の間隔で点にする
  const pts = [];
  for (const loop of sign.strokes) {
    for (let i = 0; i < loop.length - 2; i += 2) {
      const x0 = loop[i], y0 = loop[i + 1], x1 = loop[i + 2], y1 = loop[i + 3];
      const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(len / step));
      for (let k = 0; k < n; k++) pts.push([lerp(x0, x1, k / n), lerp(y0, y1, k / n)]);
    }
  }
  const N = pts.length;
  const P0 = new Float32Array(N * 3), T = new Float32Array(N * 3), R = new Float32Array(N * 4), S = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const w = toWorld(pts[i][0], sign.baseY + pts[i][1]);
    P0.set([w.x, w.y, w.z], i * 3);
    const f = i / N; S[i] = f;
    // 入口の外枠と内枠に割り振る
    const outer = f < 0.54;
    const u = outer ? f / 0.54 : (f - 0.54) / 0.46;
    const [fx, fy] = framePoint(u, outer ? DOOR.halfW : DOOR.halfW - DOOR.inset, outer ? DOOR.h : DOOR.h - DOOR.inset * 0.5);
    const tw = toWorld(fx, fy + (outer ? 0 : 0.02)); T.set([tw.x, tw.y, tw.z], i * 3);
    R.set([r(), r(), r(), r()], i * 4);
  }
  return { N, P0, T, R, S };
}

function particleObjects(data, color) {
  const { N, P0, T, R, S } = data;
  // 点
  const gp = new THREE.BufferGeometry();
  gp.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  gp.setAttribute('aP0', new THREE.BufferAttribute(P0, 3)); gp.setAttribute('aT', new THREE.BufferAttribute(T, 3));
  gp.setAttribute('aR', new THREE.BufferAttribute(R, 4)); gp.setAttribute('aS', new THREE.BufferAttribute(S, 1));
  gp.setAttribute('aEnd', new THREE.BufferAttribute(new Float32Array(N), 1));
  // 線（頭としっぽ）
  const gl = new THREE.BufferGeometry();
  const dup = (src, size) => { const o = new Float32Array(N * 2 * size); for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) o.set(src.subarray(i * size, i * size + size), (i * 2 + k) * size); return o; };
  gl.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
  gl.setAttribute('aP0', new THREE.BufferAttribute(dup(P0, 3), 3)); gl.setAttribute('aT', new THREE.BufferAttribute(dup(T, 3), 3));
  gl.setAttribute('aR', new THREE.BufferAttribute(dup(R, 4), 4)); gl.setAttribute('aS', new THREE.BufferAttribute(dup(S, 1), 1));
  const ends = new Float32Array(N * 2); for (let i = 0; i < N; i++) ends[i * 2 + 1] = 1;
  gl.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));

  const shared = { uC: { value: new THREE.Vector3() }, uT: { value: 0 }, uMode: { value: 0 }, uAppear: { value: 0 }, uScale: { value: 800 }, uColor: { value: new THREE.Color(...color) }, uGain: { value: 1 } };
  const mk = (point, mirror, size) => new THREE.ShaderMaterial({
    vertexShader: PARTICLE_VS, fragmentShader: PARTICLE_FS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { ...shared, uPoint: { value: point ? 1 : 0 }, uMirror: { value: mirror ? 1 : 0 }, uSize: { value: size } },
  });
  const objs = [];
  for (const mirror of [false, true]) {
    const pt = new THREE.Points(gp, mk(true, mirror, 0.045)); const ln = new THREE.LineSegments(gl, mk(false, mirror, 0.045));
    for (const o of [pt, ln]) { o.frustumCulled = false; o.renderOrder = 8; objs.push(o); }
  }
  return { objs, uniforms: shared, mats: objs.map((o) => o.material) };
}

// 入口の中の明かり（吸い込まれるときに画面いっぱいに広がる）
function interiorLight(sign, color) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry((DOOR.halfW - 0.04) * 2, DOOR.h - 0.04),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, color: new THREE.Color(...color).multiplyScalar(0.9).lerp(new THREE.Color(1, 0.97, 0.94), 0.6), side: THREE.DoubleSide }));
  m.position.set(sign.root.position.x, DOOR.h / 2, sign.root.position.z); m.rotation.y = sign.yaw; m.renderOrder = 7;
  return m;
}

// 空中の光の玉（dive 用・いつもカメラのほうを向く）: 白い芯＋ひろがる輪
function poolLight(color) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.7)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 3;
  for (const r of [60, 92, 120]) { g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.stroke(); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, color: new THREE.Color(...color).lerp(new THREE.Color(1, 1, 1), 0.5) }));
  m.renderOrder = 7; m.frustumCulled = false;
  return m;
}

// のれん（予備の演出用）: 光る縁の布が3枚、左右にひらく
function norenGroup(sign, color) {
  const g = new THREE.Group(); g.position.set(sign.root.position.x, 0, sign.root.position.z); g.rotation.y = sign.yaw;
  const col = new THREE.Color(...color); const panels = [];
  const w = (DOOR.halfW * 2) / 3 - 0.02, hgt = 0.95, top = DOOR.h;
  for (let i = 0; i < 3; i++) {
    const hinge = new THREE.Group(); hinge.position.set(-DOOR.halfW + w / 2 + 0.01 + i * (w + 0.02), top, 0.02);
    const geo = new THREE.PlaneGeometry(w, hgt).translate(0, -hgt / 2, 0);
    const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: col.clone().lerp(new THREE.Color(1, 1, 1), 0.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    hinge.add(fill, edge); g.add(hinge); panels.push({ hinge, fill, edge, i });
  }
  g.traverse((o) => { o.renderOrder = 9; });
  return { group: g, panels };
}

export function createEnter(scene, { getTier, onOpen, onClosed }) {
  const E = { active: false, cam: { pos: new THREE.Vector3(), yaw: 0, pitch: 0, fovAdd: 0 } };
  let cur = null;
  const cache = new Map();

  function setup(sign, step) {
    const key = sign.def.id + step;
    if (!cache.has(key)) {
      const data = makeParticles(sign, step);
      cache.set(key, { data, ...particleObjects(data, sign.color), light: interiorLight(sign, sign.color), pool: poolLight(sign.color), noren: norenGroup(sign, sign.color) });
    }
    return cache.get(key);
  }

  // 開始。fromYaw/fromPitch は、いまの見ている向き
  E.start = (sign, { fromYaw, fromPitch, short = false, reverseFrom = false }) => {
    const step = getTier() === 0 ? 0.014 : 0.02;
    const set = setup(sign, step);
    const effect = sign.def.entry || SETTINGS.entryEffect;
    const mode = effect === 'shatter' ? 1 : effect === 'dive' ? 2 : 0;
    set.uniforms.uMode.value = mode;
    const speed = short ? 2 : 1;
    cur = { sign, set, fromYaw, fromPitch, t: reverseFrom ? T_FULL : 0, dir: reverseFrom ? -1 : 1, speed, opened: false, effect, camBase: null, reverse: reverseFrom };
    // 看板の手前の近くへ向かうので、向き（左右の近いほう）をそろえる
    let d = ((sign.yaw - fromYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; cur.toYaw = fromYaw + d;
    cur.door = new THREE.Vector3(sign.root.position.x, 1.0, sign.root.position.z);
    for (const o of set.objs) { o.visible = effect !== 'noren'; scene.add(o); }
    scene.add(set.light); if (effect === 'dive') scene.add(set.pool);
    if (effect === 'noren') scene.add(set.noren.group);
    E.active = true; document.body.classList.add('entering');
    return cur;
  };
  E.exit = (sign, opts) => E.start(sign, { ...opts, reverseFrom: true });
  E.skip = () => { if (cur && cur.dir > 0) cur.t = T_FULL; };

  E.update = (dt, camera, renderer) => {
    if (!cur) return;
    const c = cur;
    // 時間の進み方: 崩れる前半はゆっくり、入口に入る後半はそのまま（設定は config/works.js）
    const T_DOOR = 1.3;                                   // 演出内の時間で、入口に入り始めるところ
    const rate = c.t < T_DOOR ? T_DOOR / (SETTINGS.entryBreakSeconds || 1.7) : (T_FULL - T_DOOR) / (SETTINGS.entryDoorSeconds || 0.9);
    c.t = clamp(c.t + c.dir * dt * c.speed * rate, 0, T_FULL);
    const t = c.t, sign = c.sign;
    // 看板は消えて、同じ位置に光の粒が現れる（入れ替え）
    const appear = smooth(0.0, 0.16, t);
    sign.vis = 1 - appear;
    const u = c.set.uniforms;
    u.uT.value = t; u.uAppear.value = appear;
    const fov = THREE.MathUtils.degToRad(camera.fov);
    u.uScale.value = renderer.domElement.height / (2 * Math.tan(fov / 2));
    // 入口の明かり（dive は水たまりの光）
    const dive = c.effect === 'dive';
    c.set.light.material.opacity = dive ? 0 : smooth(1.25, 1.9, t) * 0.7;
    if (dive) {
      const A = sign.worldPos; u.uC.value.copy(A);   // 空中の漢字の中心
      const pl = c.set.pool, grow = 0.9 + 6.0 * smooth(0.9, 2.0, t);
      pl.position.copy(A); pl.quaternion.copy(camera.quaternion); pl.scale.set(grow, grow, 1);
      pl.material.opacity = smooth(0.55, 1.5, t) * 0.85;
    }
    if (c.effect === 'noren') updateNoren(c, t);
    // 粒の入口が出来上がるまで、入口の枠はうっすら光らせる
    u.uGain.value = 1 + 0.5 * smooth(1.2, 1.7, t);

    // カメラ: 正面を向く → 入口へ吸い込まれる（dive: 水たまりを見下ろす → 水面へ落ちながら裏返る）
    const turn = smooth(0.0, 0.4, t), p = Math.pow(clamp((t - 1.3) / 0.7, 0, 1), 2.1);
    E.cam.yaw = lerp(c.fromYaw, c.toYaw, turn);
    E.cam.roll = 0;
    if (dive) {
      const A = sign.worldPos, pd = clamp((t - 1.0) / 1.0, 0, 1);
      E.cam.pos.set(0, 1.0, 0).lerp(A, pd * pd * 0.97);                 // 空中の漢字へ飛び込む
      const dx = A.x - E.cam.pos.x, dy = A.y - E.cam.pos.y, dz = A.z - E.cam.pos.z;
      const look = Math.atan2(dy, Math.max(0.05, Math.hypot(dx, dz)));   // 空中の漢字の中心を見続ける
      E.cam.pitch = lerp(c.fromPitch, look, turn);
      E.cam.roll = Math.PI * smooth(0.0, 1.0, clamp((t - 1.15) / 0.8, 0, 1));
      E.cam.fovAdd = 26 * pd * pd;
    } else {
      E.cam.pitch = lerp(c.fromPitch, rad(3), turn);
      E.cam.pos.set(0, 1.0, 0).lerp(c.door, p * 0.985);
      E.cam.pos.y = lerp(1.0, 1.0, p);
      E.cam.fovAdd = 16 * p;
    }

    // 一覧を開くタイミング（終わりかけ）／戻りきったら終了
    if (c.dir > 0 && !c.opened && t >= T_FULL * 0.9) { c.opened = true; onOpen?.(sign); }
    if (c.dir > 0 && t >= T_FULL) { c.dir = 0; /* 一覧の裏で待機 */ }
    if (c.dir < 0 && t <= 0) { finish(); }
  };

  function updateNoren(c, t) {
    const show = smooth(0.15, 0.5, t), open = smooth(0.62, 1.2, t);
    for (const p of c.set.noren.panels) {
      const dir = p.i - 1;                       // 左=-1 中=0 右=+1
      p.fill.material.opacity = 0.16 * show; p.edge.material.opacity = 0.9 * show * (1 - smooth(1.3, 1.7, t));
      p.hinge.rotation.z = dir * open * 1.15; p.hinge.rotation.y = dir * open * 0.5;
      if (dir === 0) { p.hinge.rotation.x = -open * 1.3; }
    }
  }

  function finish() {
    const c = cur; cur = null;
    for (const o of c.set.objs) scene.remove(o);
    scene.remove(c.set.light); scene.remove(c.set.pool); scene.remove(c.set.noren.group);
    c.sign.vis = 1; E.active = false; document.body.classList.remove('entering');
    onClosed?.(c.sign, c);
  }
  E.finishNow = () => { if (cur) finish(); };
  E.isFinished = () => cur && cur.dir === 0;
  E.current = () => cur;
  return E;
}
