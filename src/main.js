// 起動と全体のつなぎ。
import * as THREE from '../vendor/three.module.min.js';
import { SETTINGS, SIGNS, FRONT_SIGN } from '../config/works.js';
import { lightUniforms } from './lights.js';
import { createSky, createGround, createBuildings, createRain, createWalkers } from './scene.js';
import { createSign } from './signs.js';
import { createLook } from './look.js';
import { createPerf } from './perf.js';
import { createEnter } from './enter.js';
import { createList } from './list.js';
import { createIntro } from './intro.js';
import { createAudio } from './audio.js';
import { createExtras } from './extras.js';
import { track } from './track.js';
import { clamp, deg, rad, lerp, smooth, reducedMotion } from './util.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#gl');
const calm = reducedMotion();

// ---------- 3Dが使えるか ----------
let renderer;
try {
  if (location.search.includes('no3d')) throw new Error('3Dなしの確認');   // ?no3d で、3Dが使えない場合の画面を確認できる
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
} catch (e) { renderer = null; }
if (!renderer) {
  // 3Dが使えない環境: 普通の作品一覧だけを出す
  document.body.classList.add('no3d');
  $('#start').classList.add('gone'); $('#bar').hidden = true;
  createList({ onBack() {}, onShowAll() {} }).open(null);
  throw new Error('WebGL not available — showing the plain works list');
}
renderer.setClearColor(0x000000, 1);

// ---------- シーン ----------
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
camera.position.set(0, 1.0, 0);
camera.rotation.order = 'YXZ';
const ground = createGround();
scene.add(createSky(), ground, createBuildings());
const audio = createAudio();
const rain = createRain(3800); scene.add(rain);
const walkers = createWalkers(); scene.add(walkers);

const signs = SIGNS.map((d, i) => createSign(d, i));
signs.forEach((s) => scene.add(s.root));
const front = signs.find((s) => s.def.id === FRONT_SIGN) ?? signs[0];

// ---------- 画面サイズ（縦画面は広く・近く） ----------
const fov = { v: 60, h: 90 };
let baseFov = 60;
function layout() {
  const w = window.innerWidth, h = window.innerHeight, aspect = w / h;
  const t = smooth(0.62, 1.45, aspect);                 // 0=縦長 1=横長
  const vfov = lerp(78, 52, t);
  baseFov = vfov; camera.fov = vfov; camera.aspect = aspect; camera.updateProjectionMatrix();
  fov.v = rad(vfov); fov.h = 2 * Math.atan(Math.tan(fov.v / 2) * aspect);
  const spread = lerp(0.58, 1, t), dist = lerp(4.4, 4.8, t);
  signs.forEach((s) => s.place(rad(s.def.angle * (s.def.fixed ? 1 : spread)), dist * (s.def.distScale ?? 1)));   // fixed: 縦画面でも角度を狭めない（裏は真後ろ）
  look.state.rest = lerp(rad(-5), rad(10), t); if (!started) look.state.pitch = look.state.rest;
  renderer.setPixelRatio(perf.q.dpr); walkers.userData.setPx(perf.q.dpr * h / 800);
  renderer.setSize(w, h, false);
}
const perf = createPerf((q) => { applyQuality(q); layout(); });
function applyQuality(q) {
  rain.userData.setCount(q.rain); walkers.visible = q.rain > 400;
  signs.forEach((s) => { s.root.children[1].visible = q.mirror || !!s.def.hidden; });   // 裏だけは、弱い端末でも映り込みを残す
}
applyQuality(perf.q);

// ---------- 見回し ----------
const hint = $('#hint');
const look = createLook(canvas, {
  getFov: () => { const z = look.state.zoom; return { hfov: 2 * Math.atan(Math.tan(fov.h / 2) / z), vfov: 2 * Math.atan(Math.tan(fov.v / 2) / z) }; },
  onFirstInput: () => hint.classList.remove('show'),
  onTap: (x, y) => { if (enter.active) { enter.skip(); return; } if (!started || list.isOpen) return; const s = hitTest(x, y); if (s) openSign(s); else extras.tap(x, y); },
  holdOk: (x, y) => started && !introOn() && !enter.active && !list.isOpen && !hitTest(x, y),
  onHold: () => extras.holdStart(),
  onHoldEnd: () => extras.holdEnd(),
});
const extras = createExtras({ scene, camera, ground, rain, audio, wordEl: $('#word'), getNow: () => clock.elapsedTime, getYaw: () => look.state.yaw, getPitch: () => look.state.pitch, isActive: () => started && !enter.active && !list.isOpen });
function wrap(a) { return ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; }

// ---------- 看板をタップ ----------
const _v = new THREE.Vector3();
function projectRect(s, mirrored = false) {
  // 看板の四隅を画面に写して、押せる範囲（少し大きめ）を決める
  const w = window.innerWidth, h = window.innerHeight;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, any = false;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    _v.set(sx * s.halfW, (mirrored ? -s.center.y : s.center.y) + sy * s.halfH, 0).applyMatrix4(s.root.matrixWorld).project(camera);
    if (_v.z > 1) continue; any = true;
    const px = (_v.x * 0.5 + 0.5) * w, py = (-_v.y * 0.5 + 0.5) * h;
    x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
  }
  return any ? { x0, y0, x1, y1 } : null;
}
function hitTest(x, y) {
  camera.updateMatrixWorld(); signs.forEach((s) => s.root.updateMatrixWorld(true));
  let best = null, bd = 1e9;
  for (const s of signs) {
    for (const mirrored of s.def.hidden ? [false, true] : [false]) {   // 裏は、見えない空中の場所と、水たまりの映り込みの、どちらを押しても開く
      const r = projectRect(s, mirrored); if (!r) continue;
      const pad = 16;
      if (x < r.x0 - pad || x > r.x1 + pad || y < r.y0 - pad || y > r.y1 + pad) continue;
      const d = Math.hypot(x - (r.x0 + r.x1) / 2, y - (r.y0 + r.y1) / 2);
      if (d < bd) { bd = d; best = s; }
    }
  }
  return best;
}
// ---------- 入店 → 一覧 → 戻る ----------
let idle = false;                       // 一覧を見ている間は描画を止める
let entered = null;                     // いま入っている看板（All works から開いたときは null）
let zoom0 = 1;                          // 入店の直前のズーム（入店中に、ふつうの画角へなめらかに戻す）
const zoomFov = (z) => THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov) / 2) / z));
const enter = createEnter(scene, {
  getTier: () => perf.tier,
  onOpen: (sign) => { audio.setList(true); list.open(sign.def.id); setTimeout(() => { if (list.isOpen) idle = true; }, 500); },
  onClosed: (sign, c) => {
    // 戻る演出のあとは、演出が最後に映していた向き・ズームのままにする（ここで別の値に上書きすると、画面がズレて見える）
    if (c && c.reverse) { look.state.zoom = look.state.zoomT = zoom0; look.state.yaw = c.fromYaw; look.state.pitch = c.fromPitch; }
    else { look.state.zoom = look.state.zoomT = 1; look.state.yaw = sign.yaw; look.state.pitch = look.state.rest; }
    idle = false; look.state.vYaw = look.state.vPitch = 0; entered = null;
    camera.fov = baseFov; camera.updateProjectionMatrix();
  },
});
const list = createList({
  onLight: (pattern, offsets) => audio.tubeSfx(pattern, offsets),
  onBack: () => history.back(),
  onShowAll: () => list.open(null),
});
function openSign(s) {
  if (enter.active || list.isOpen || !started || introOn()) return;
  track('sign_open', { sign: s.def.id });
  const visited = localStorage.getItem('jsi-visited') === '1';
  try { localStorage.setItem('jsi-visited', '1'); } catch (_) { /* 保存できなくても続ける */ }
  history.pushState({ jsi: 'list', sign: s.def.id }, '', '#' + s.def.id);
  entered = s; zoom0 = look.state.zoom; extras.cancel();
  if (!calm) { const k = visited ? 2 : 1; audio.enterSfx((SETTINGS.entryBreakSeconds || 1.7) / k, (SETTINGS.entryDoorSeconds || 0.9) / k); }
  if (calm) {                            // 動きを減らす設定: 演出なしで、すっと開く
    s.boost = 0; audio.setList(true); list.open(s.def.id); idle = true; document.body.classList.add('entering'); setTimeout(() => document.body.classList.remove('entering'), 50);
    return;
  }
  enter.start(s, { fromYaw: look.state.yaw, fromPitch: look.state.pitch, short: visited });
}
function closeList() {
  if (!list.isOpen) return;
  list.close(); idle = false; audio.setList(false); audio.exitSfx();
  if (entered && !calm) enter.exit(entered, { fromYaw: look.state.yaw, fromPitch: look.state.pitch, short: true });
  else { if (entered) { look.state.yaw = entered.yaw; look.state.pitch = look.state.rest; } entered = null; }
}
window.addEventListener('popstate', () => closeList());
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && list.isOpen) history.back(); });

// ---------- 端の印・キーボード用ボタン ----------
const marksEl = $('#marks'), navEl = $('#signnav');
signs.forEach((s) => {
  const m = document.createElement('button'); m.type = 'button'; m.className = `mark ${s.def.color}`;
  m.setAttribute('aria-label', `${s.def.kanji} ${s.def.label}`);
  m.innerHTML = `<span class="k">${s.def.kanji}</span><span class="arrow"></span>`;
  m.addEventListener('click', () => look.lookAt(s.yaw));
  marksEl.append(m); s.mark = m;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'sr-only';
  b.textContent = `${s.def.kanji} ${s.def.label}`;
  b.addEventListener('focus', () => look.lookAt(s.yaw));
  b.addEventListener('click', () => openSign(s));
  navEl.append(b);
});
function updateMarks() {
  const left = [], right = [];
  camera.updateMatrixWorld();
  for (const s of signs) {
    _v.copy(s.worldPos).project(camera);
    const on = _v.z < 1 && Math.abs(_v.x) < 0.9 && Math.abs(_v.y) < 0.95 && s.on > 0.5;
    const d = wrap(s.yaw - look.state.yaw);
    if (s.def.hidden) { s.mark.classList.remove('show'); continue; }   // 裏は端の印も出さない（見つけてもらう楽しみ）
    s.mark.classList.toggle('show', !on && s.on > 0.5 && started && !enter.active && !list.isOpen);
    s.mark.classList.toggle('left', d > 0); s.mark.classList.toggle('right', d <= 0);
    if (!on) (d > 0 ? left : right).push({ s, d: Math.abs(d) });
  }
  for (const side of [left, right]) {
    side.sort((a, b) => a.d - b.d);
    side.forEach((e, i) => { e.s.mark.style.transform = `translateY(${-50 + i * 112 - (side.length - 1) * 56}%)`; });
  }
}

// ---------- 開始 ----------
let started = false;
// ENTER の演出: 文字が雨粒になって落ちる（intro.js）＋ カメラが地面から看板へ見上げる（frame の中）＋ 音（audio.introSfx）
const intro = createIntro($('#intro'), $('#start-title'));
let introT0 = -1, introDur = 0;
const introOn = () => introT0 >= 0;
const LOW_PITCH = rad(-34);
function introPitch(p, rest) {            // はじめに少し地面をのぞき込み、そこからゆっくり看板まで見上げる
  if (p < 0.12) return lerp(rest, LOW_PITCH, smooth(0, 0.12, p));
  const u = (p - 0.12) / 0.88, e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  return lerp(LOW_PITCH, rest, e);
}
$('#enter').addEventListener('click', () => {
  if (started) return; started = true; track('enter');
  $('#bar').hidden = false; $('#jsi').hidden = false;
  const now = clock.elapsedTime;
  const FRESH = location.search.includes('fresh');   // ?fresh をつけると「はじめて来た人」として見られる（確認用）
  let seen = false; try { seen = localStorage.getItem('jsi-intro') === '1'; localStorage.setItem('jsi-intro', '1'); } catch (_) { /* 保存できなくても続ける */ }
  const dur = calm ? 0 : ((seen && !FRESH) ? 2.9 : 4.2);          // 2回目以降は短く
  const order = [front, ...signs.filter((s) => s !== front)];
  const at = order.map((_, i) => dur * 0.45 + i * 0.5);   // 見上げて看板が見えてきたころに、順にともる
  order.forEach((s, i) => s.turnOn(now, calm ? 0.35 + i * 0.55 : at[i]));
  try { audio.init(signs.length, SETTINGS.soundDefault !== false); if (!calm) audio.introSfx(dur, at); } catch (e) { console.warn(e); }   // 音は、この操作のあとから出せる（失敗しても入れる）
  if (calm) { $('#start').classList.add('gone'); } else {
    $('#start').classList.add('intro-go'); $('#start').classList.add('gone');
    introDur = dur; introT0 = performance.now(); intro.start(dur);
  }
  setTimeout(() => look.startAuto(), (dur + 1.2) * 1000);
  setTimeout(() => { if (!hint.dataset.done) hint.classList.add('show'); }, (dur + 1.9) * 1000);
  setTimeout(() => hint.classList.remove('show'), (dur + 11) * 1000);
});
$('#allworks').addEventListener('click', () => {
  track('all_works'); if (enter.active || list.isOpen) return;
  history.pushState({ jsi: 'list', sign: null }, '', '#all'); entered = null; audio.setList(true); list.open(null); idle = true;
});
const soundBtn = $('#sound');
soundBtn.addEventListener('click', () => {
  const on = soundBtn.getAttribute('aria-pressed') !== 'true';
  soundBtn.setAttribute('aria-pressed', String(on)); track('sound', { on }); audio.setOn(on);
});
$('#jsi').addEventListener('click', () => track('jsi_youtube'));
if (!SETTINGS.soundDefault) soundBtn.setAttribute('aria-pressed', 'false');

// ---------- ループ ----------
const clock = new THREE.Clock();
let raf = 0, running = false;
function frame() {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05), now = clock.elapsedTime;
  if (idle) return;                       // 一覧を見ている間は描かない（電池を節約）
  perf.tick(dt * 1000);
  const st = look.state;
  if (enter.active) {
    enter.update(dt, camera, renderer);
    const c = enter.cam;
    camera.position.copy(c.pos); camera.rotation.set(c.pitch, c.yaw, c.roll || 0);
    const cur = enter.current(); const z = lerp(zoom0, 1, smooth(0, 0.4, cur ? cur.t : 1));
    const f = zoomFov(z) + c.fovAdd; if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
  } else {
    look.update(dt);
    let fovAdd = 0;
    if (introOn()) {                                   // ENTER の演出中: 見上げる動きはここで決める（指で動かすのは、終わってから）
      const p = clamp((performance.now() - introT0) / 1000 / introDur, 0, 1);
      st.pitch = introPitch(p, st.rest); st.vPitch = 0; st.vYaw = 0; fovAdd = 9 * (1 - smooth(0.1, 1, p));
      if (p >= 1) introT0 = -1;
    }
    camera.position.set(0, 1.0, 0);
    camera.rotation.set(st.pitch, st.yaw, 0);
    const f = zoomFov(st.zoom) + fovAdd; if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
  }

  extras.update(dt, now, st.yaw);
  rain.material.uniforms.uRT.value += dt * (1 - extras.hold);
  audio.update(signs.map((s) => ({ on: s.on, flick: s.flick, focus: s.focus, rel: wrap(s.yaw - st.yaw) })));
  lightUniforms.uTime.value = now; lightUniforms.uCam.value.copy(camera.position);
  signs.forEach((s, i) => {
    if (!enter.active) s.vis = 1 - 0.7 * extras.hold;   // 雨が止まっている間は、看板の光を落として言葉を読みやすくする
    s.update(now, dt, st.yaw, 0, calm);
    lightUniforms.uLPos.value[i].copy(s.worldPos);
    lightUniforms.uLCol.value[i].set(...s.color.toArray ? s.color.toArray() : s.color);
    lightUniforms.uLInt.value[i] = s.def.hidden ? 0 : (s.intensity ?? 0);   // 裏は空中の光（雨・建物）を出さない
    if (s.def.hidden) {   // 裏の水たまり: 映り込みが地面と交わる位置に置く
      const c = s.worldPos, cam = camera.position, y = -(s.baseY + s.height / 2), t = cam.y / (cam.y - y);
      lightUniforms.uUra.value.set(cam.x + (c.x - cam.x) * t, cam.z + (c.z - cam.z) * t, 1.5, s.on > 0.5 ? 1 : 0);
    }
  });
  updateMarks();
  renderer.render(scene, camera);
}
function start() { if (running) return; running = true; clock.getDelta(); raf = requestAnimationFrame(frame); }
function stop() { running = false; cancelAnimationFrame(raf); }
document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));   // 隠れている間は止める
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });   // ブラウザの「戻る」で古い状態が戻ったときは、最初から読み直す（音が止まったままになるのを防ぐ）
window.addEventListener('resize', layout);
layout(); start();

// 確認用（?debug の時だけ）
if (location.search.includes('debug')) window.__jsi = { audio, extras, look, signs, camera, perf, scene, renderer, enter, list, openSign, get idle() { return idle; } };
