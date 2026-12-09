// ネオン看板。漢字の「線」から、光る管を作る。
// 光は3層: ①細い芯（白っぽい） ②すこし太い色の光 ③ぼかした大きなにじみ（画像1枚）
import * as THREE from '../vendor/three.module.min.js';
import { KANJI_STROKES } from './data/kanji-strokes.js';
import { clamp, lerp, rad, rng, smooth, reducedMotion } from './util.js';
import { SETTINGS } from '../config/works.js';
import { lightUniforms, LIGHT_GLSL } from './lights.js';

const COLORS = {
  vermilion: { core: [1.0, 0.82, 0.74], mid: [1.0, 0.23, 0.1], halo: [1.0, 0.2, 0.07] },
  white:     { core: [1.0, 1.0, 1.0],   mid: [0.86, 0.9, 1.0],  halo: [0.8, 0.86, 1.0] },
};

// ---------- 管（リボン）用の見た目 ----------
const LIGHT_GLSL_URA = `float uraPuddle(vec2 p){ vec2 d = p - uUra.xy; float a = atan(d.y, d.x); float r = uUra.z * (1.0 + 0.22 * sin(a * 3.0 + 1.0) + 0.14 * sin(a * 5.0 + 2.0));
    return uUra.w * (1.0 - smoothstep(r * 0.62, r, length(d))); }`;
const RIBBON_VS = /* glsl */ `
  attribute vec2 aNormal; attribute float aAcross; attribute float aStroke;
  uniform float uWidth; uniform float uTime; uniform float uMirror; uniform float uPud;
  varying float vAcross; varying float vStroke; varying float vWorldY; varying vec3 vWP;
  float hh(float n){ return fract(sin(n * 91.7) * 43758.5453); }
  void main(){
    vec3 p = position + vec3(aNormal * aAcross * uWidth, 0.0);
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldY = wp.y; vWP = wp.xyz;
    // 電光掲示板のように、横の帯がときどきズレる（裏の映り込みだけ）
    if (uPud > 0.5) { float row = floor(wp.y * 7.0), tk = floor(uTime * 13.0); float j = step(0.86, hh(row * 1.7 + tk * 3.1)); wp.x += j * (hh(row + tk) - 0.5) * 0.34; }
    if (uMirror > 0.5) { wp.x += sin(wp.y * 22.0 + uTime * 1.9) * 0.018 + sin(wp.y * 61.0 - uTime * 2.7) * 0.007; }
    vAcross = aAcross; vStroke = aStroke;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const RIBBON_FS = /* glsl */ `
  uniform vec3 uColor; uniform float uSharp; uniform float uIntensity; uniform float uBad; uniform float uBadLevel; uniform float uMirror; uniform float uPud; uniform float uTime;
  uniform vec3 uCam; uniform vec4 uUra;
  varying float vAcross; varying float vStroke; varying float vWorldY; varying vec3 vWP;
  ${LIGHT_GLSL_URA}
  void main(){
    float a = exp(-vAcross * vAcross * uSharp);
    float k = abs(vStroke - uBad) < 0.5 ? uBadLevel : 1.0;
    float m = uMirror > 0.5 ? 0.55 * exp(-abs(vWorldY) * 0.55) : 1.0;
    if (uPud > 0.5) {
      // 目に見える場所＝この映り込みが地面と交わるところ。水たまりの中だけ見える
      float t = uCam.y / max(uCam.y - vWP.y, 0.001); vec2 g = uCam.xz + (vWP.xz - uCam.xz) * t;
      m *= uraPuddle(g);
      // 電光掲示板: 横の帯が時間でぱちぱち消える
      float tk = floor(uTime * 15.0); m *= 1.0 - 0.85 * step(0.8, fract(sin((floor(vWP.y * 9.0) + tk * 7.0) * 91.7) * 43758.5));
    }
    gl_FragColor = vec4(uColor * a * uIntensity * k * m, 1.0);
  }`;

function ribbonMaterial({ color, width, sharp, mirror, pud }) {
  return new THREE.ShaderMaterial({
    vertexShader: RIBBON_VS, fragmentShader: RIBBON_FS,
    uniforms: {
      uColor: { value: new THREE.Color(...color) }, uWidth: { value: width }, uSharp: { value: sharp },
      uIntensity: { value: 0 }, uBad: { value: -1 }, uBadLevel: { value: 1 },
      uMirror: { value: mirror ? 1 : 0 }, uTime: { value: 0 }, uPud: { value: pud ? 1 : 0 },
      uCam: lightUniforms.uCam, uUra: lightUniforms.uUra,
    },
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

// ---------- 漢字 → 線の点列（メートル単位） ----------
// 戻り値: { strokes:[Float32Array [x,y,...]], width, height }
function layoutKanji(kanji, charH) {
  const chars = [...kanji];
  const gap = charH * 0.1;
  const strokes = [];
  chars.forEach((ch, ci) => {
    const data = KANJI_STROKES[ch];
    if (!data) throw new Error(`漢字「${ch}」の線データがありません。README の手順で作ってください`);
    const bottom = (chars.length - 1 - ci) * (charH + gap);   // 上の字ほど大きい y
    data.forEach((flat) => {
      const pts = new Float32Array(flat.length);
      for (let i = 0; i < flat.length; i += 2) {
        pts[i] = ((flat[i] - 54.5) / 109) * charH;
        pts[i + 1] = bottom + ((109 - flat[i + 1]) / 109) * charH;
      }
      strokes.push(pts);
    });
  });
  return { strokes, width: charH, height: chars.length * charH + (chars.length - 1) * gap };
}

// ---------- 線 → リボンの形 ----------
function buildRibbonGeometry(strokes) {
  const pos = [], nor = [], acr = [], strokeId = [], idx = [];
  strokes.forEach((pts, si) => {
    const n = pts.length / 2;
    const base = pos.length / 3;
    // 線分ごとの向き
    const seg = [];
    for (let i = 0; i < n - 1; i++) {
      let dx = pts[2 * i + 2] - pts[2 * i], dy = pts[2 * i + 3] - pts[2 * i + 1];
      const l = Math.hypot(dx, dy) || 1; seg.push([dx / l, dy / l]);
    }
    // 閉じた輪郭（始点=終点）は、つなぎ目もなめらかにする
    const closed = n > 3 && Math.abs(pts[0] - pts[2 * n - 2]) < 1e-5 && Math.abs(pts[1] - pts[2 * n - 1]) < 1e-5;
    for (let i = 0; i < n; i++) {
      const a = closed && i === 0 ? seg[n - 2] : seg[Math.max(0, i - 1)];
      const b = closed && i === n - 1 ? seg[0] : seg[Math.min(n - 2, i)];
      let nx = -(a[1] + b[1]), ny = a[0] + b[0];
      let l = Math.hypot(nx, ny);
      if (l < 1e-4) { nx = -a[1]; ny = a[0]; l = 1; }
      nx /= l; ny /= l;
      // 角で細くなりすぎないよう補正（ただし伸びすぎも止める）
      const fix = clamp(1 / Math.max(0.55, nx * -a[1] + ny * a[0]), 1, 1.45);
      nx *= fix; ny *= fix;
      for (const s of [-1, 1]) {
        pos.push(pts[2 * i], pts[2 * i + 1], 0); nor.push(nx, ny); acr.push(s); strokeId.push(si);
      }
    }
    for (let i = 0; i < n - 1; i++) {
      const a = base + 2 * i;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aNormal', new THREE.Float32BufferAttribute(nor, 2));
  g.setAttribute('aAcross', new THREE.Float32BufferAttribute(acr, 1));
  g.setAttribute('aStroke', new THREE.Float32BufferAttribute(strokeId, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// ---------- にじみ画像（キャンバスにぼかして描く） ----------
function glowTexture(strokes, w, h, blurPx, lineW, tint) {
  const scale = 1024 / h;                               // 高さ1024pxで描く
  const pad = 0.55;                                     // まわりの余白(m)
  const cw = Math.ceil((w + pad * 2) * scale), ch = Math.ceil((h + pad * 2) * scale);
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d');
  g.lineCap = 'round'; g.lineJoin = 'round';
  const draw = (lw, blur, alpha) => {
    g.save(); g.shadowColor = tint; g.shadowBlur = blur; g.strokeStyle = tint; g.globalAlpha = alpha; g.lineWidth = lw;
    for (const pts of strokes) {
      g.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        const x = (pts[i] + w / 2 + pad) * scale, y = ch - (pts[i + 1] + pad) * scale;
        i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
    }
    g.restore();
  };
  draw(lineW, blurPx, 0.9);
  draw(lineW * 0.7, blurPx * 0.4, 0.9);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, width: cw / scale, height: ch / scale };
}

// 小さな英語ラベル（キャンバスで文字を描く）
function labelTexture(text, tint) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
  const g = c.getContext('2d');
  g.font = '300 76px "Helvetica Neue", Helvetica, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if ('letterSpacing' in g) g.letterSpacing = '26px';
  g.fillStyle = tint; g.shadowColor = tint; g.shadowBlur = 22;
  g.fillText(text, 512 + 13, 82);
  g.shadowBlur = 8; g.fillText(text, 512 + 13, 82);
  g.shadowBlur = 0; g.fillStyle = '#fff'; g.globalAlpha = 0.85; g.fillText(text, 512 + 13, 82);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 光のもや（看板の後ろにうっすら広がる）
function hazeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  gr.addColorStop(0.7, 'rgba(255,255,255,0.08)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); return t;
}
let _haze;

const additiveQuad = (tex, w, h, opacity, tint) => {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, color: tint ?? 0xffffff, side: THREE.DoubleSide }),
  );
  return m;
};

// ---------- 看板1枚をつくる ----------
export function createSign(def, index) {
  const palette = COLORS[def.color] ?? COLORS.white;
  const charCount = [...def.kanji].length;
  const charH = def.size ?? (charCount === 1 ? 1.9 : 1.05);
  const k = charH / 1.9;                                  // 太さの比
  const baseY = 1.45;                                     // 漢字の下端の高さ(m)
  const { strokes, width, height } = layoutKanji(def.kanji, charH);
  const geo = buildRibbonGeometry(strokes);

  const group = new THREE.Group();                        // 実物
  if (def.hidden) group.visible = false;                  // 裏: 空中には見えない（水たまりの映り込みだけ見える）
  const mirror = new THREE.Group();                       // 地面への映り込み
  mirror.scale.y = -1;
  const root = new THREE.Group(); root.add(group, mirror);

  const mats = [];
  const addLayer = (target, mirrored) => {
    const defs = [
      { color: palette.mid,  width: 0.052 * k, sharp: 4.0, mul: 0.55 },   // 色の光
      { color: palette.core, width: 0.017 * k, sharp: 2.4, mul: 1.0 },    // 白い芯
    ];
    for (const d of defs) {
      const m = ribbonMaterial({ color: d.color, width: d.width, sharp: d.sharp, mirror: mirrored, pud: !!(mirrored && def.hidden) });
      m.userData.mul = d.mul;
      const mesh = new THREE.Mesh(geo, m); mesh.position.y = baseY; mesh.frustumCulled = false;
      target.add(mesh); mats.push(m);
    }
  };
  addLayer(group, false); addLayer(mirror, true);

  // にじみ
  const tint = '#' + new THREE.Color(...palette.halo).getHexString();
  const gl = glowTexture(strokes, width, height, 34 * (charH / 1.9) + 14, 18 * k + 4, tint);
  const glowMain = additiveQuad(gl.tex, gl.width, gl.height, 0, 0xffffff);
  glowMain.position.set(0, baseY + height / 2, -0.01);
  const glowMir = additiveQuad(gl.tex, gl.width, gl.height, 0, 0xffffff);
  glowMir.position.copy(glowMain.position);
  group.add(glowMain); mirror.add(glowMir);

  // 英語ラベル
  const labelTex = labelTexture(def.label, tint);
  const lw = Math.max(1.5, width * 1.0) * (charCount === 1 ? 1.0 : 1.0), lh = lw * 160 / 1024;
  const label = additiveQuad(labelTex, lw, lh, 0, 0xffffff);
  label.position.set(0, baseY - 0.34 * Math.max(k, 0.7), 0);
  const labelMir = additiveQuad(labelTex, lw, lh, 0, 0xffffff);
  labelMir.position.copy(label.position);
  group.add(label); mirror.add(labelMir);
  if (def.hidden) { glowMir.visible = false; labelMir.visible = false; }   // 裏: 四角いにじみは水たまりで切れないので使わない（管の光だけで見せる）

  // もや（空中の光）
  _haze ??= hazeTexture();
  const haze = additiveQuad(_haze, 13, 10, 0, new THREE.Color(...palette.halo));
  haze.position.set(0, baseY + height / 2, -0.4);
  group.add(haze);

  // 画面タップ判定に使う大きさ（看板の中心と、四隅）
  const center = new THREE.Vector3(0, baseY + height / 2 - 0.1, 0);
  const halfW = Math.max(width, lw) / 2 + 0.25, halfH = (height + 0.55) / 2 + 0.12;

  // ---- 状態 ----
  const rand = rng(1000 + index * 77);
  const state = {
    def, root, group, center, halfW, halfH, yaw: 0, dist: 5,
    on: 0,            // 点灯（0〜1）
    focus: 0,         // 見られている度合い
    flick: 1,         // ちらつき倍率
    boost: 0,         // タップしたとき一瞬明るく
    startAt: -1, glitchUntil: 0, nextGlitch: 0, pattern: [], badStroke: -1, badUntil: 0,
    strokeCount: strokes.length, color: palette.halo, mats, strokes, baseY, height, vis: 1,
    worldPos: new THREE.Vector3(), rand,
  };

  // 次の不安定になるまでの間隔（秒）。設定は config/works.js の glitchEvery
  const nextGap = () => { const [a, b] = SETTINGS.glitchEvery || [7, 21]; return a + rand() * (b - a); };

  // ジジッと点く（かたい点滅の並びを先につくる）
  function makePattern(long) {
    const p = []; let t = 0;
    const n = long ? 7 : 4;
    for (let i = 0; i < n; i++) {
      p.push({ t, v: 0.06 + rand() * 0.25 }); t += 0.03 + rand() * 0.07;
      p.push({ t, v: 0.7 + rand() * 0.3 });   t += 0.04 + rand() * 0.1 * (i + 1) * 0.5;
    }
    p.push({ t, v: 1 });
    state.patternEnd = t;
    return p;
  }
  state.turnOn = (now, delay = 0) => { state.startAt = now + delay; state.pattern = makePattern(true); state.nextGlitch = now + delay + nextGap() * 0.7; };
  const evalPattern = (pat, t) => { let v = 0; for (const e of pat) { if (t >= e.t) v = e.v; else break; } return v; };

  state.update = (now, dt, camYaw, focusYaw, calm) => {
    // 点灯
    if (state.startAt >= 0 && now >= state.startAt) {
      const t = now - state.startAt;
      if (calm) state.on = Math.min(1, t / 0.7);
      else { state.on = t < state.patternEnd ? evalPattern(state.pattern, t) : 1; }
      // ときどき不安定になる
      if (!calm && state.on >= 1) {
        if (now > state.nextGlitch) {
          state.glitchUntil = now + 0.28; state.pattern2 = makePattern(false); state.g0 = now;
          state.badStroke = Math.floor(rand() * state.strokeCount); state.badUntil = now + 1.4 + rand() * 1.5;
          state.nextGlitch = now + nextGap();
        }
        if (now < state.glitchUntil) state.flick = Math.min(1, 0.15 + evalPattern(state.pattern2, now - state.g0) * 0.9);
        else state.flick = 1;
        if (now > state.badUntil) state.badStroke = -1;
      } else { state.flick = 1; state.badStroke = -1; }
    } else state.on = 0;
    // 視線が向いたら明るく
    let dy = Math.abs(((camYaw - state.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const target = smooth(rad(20), rad(4), dy);
    state.focus = lerp(state.focus, target, 1 - Math.exp(-5 * dt));
    state.boost = Math.max(0, state.boost - dt * 2.5);
    if (def.hidden && state.on >= 1 && !calm) {
      // 電光掲示板: 細かくビビビと落ちる＋ときどき一瞬消える
      const tk = Math.floor(now * 14), n = Math.abs(Math.sin(tk * 12.9898) * 43758.5453) % 1, n2 = Math.abs(Math.sin(Math.floor(now * 2.2) * 78.233) * 43758.5453) % 1;
      state.flick = (n2 > 0.82 ? 0.08 : 1) * (0.55 + 0.45 * (n > 0.18 ? 1 : 0.2));
    }
    const hum = (0.85 + 0.4 * state.focus + state.boost * 0.5);
    state.intensity = state.on * state.flick * hum * state.vis;
    const bad = state.badStroke >= 0 ? 0.12 + 0.25 * Math.abs(Math.sin(now * 40)) : 1;
    for (const m of mats) {
      m.uniforms.uIntensity.value = state.intensity * m.userData.mul;
      m.uniforms.uBad.value = state.badStroke; m.uniforms.uBadLevel.value = bad; m.uniforms.uTime.value = now;
    }
    const I = state.intensity;
    glowMain.material.opacity = 0.8 * I; glowMir.material.opacity = 0.22 * I;
    if (def.hidden) { for (const m of mats) m.uniforms.uIntensity.value *= 2.2; }   // 映り込みだけなので、ふつうの看板より明るく
    label.material.opacity = 0.9 * I * (0.8 + 0.2 * state.focus); labelMir.material.opacity = 0.3 * I;
    haze.material.opacity = (0.2 + 0.1 * state.focus) * state.on * state.flick * state.vis;
  };

  // 位置を決める（半径 dist のところに、中心を向いて置く）
  state.place = (yawRad, dist) => {
    state.yaw = yawRad; state.dist = dist;
    root.position.set(-Math.sin(yawRad) * dist, 0, -Math.cos(yawRad) * dist);
    root.rotation.y = yawRad;
    state.worldPos.set(root.position.x, baseY + height / 2, root.position.z);
  };
  return state;
}
