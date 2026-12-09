// 世界そのもの: 空、地面、うっすら見える建物の線、雨
import * as THREE from '../vendor/three.module.min.js';
import { lightUniforms, LIGHT_GLSL, MAX_LIGHTS } from './lights.js';
import { rng } from './util.js';

// ---- 空（地平線にだけ、ほんの少し明るさ） ----
export function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { ...lightUniforms },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vD;
      ${LIGHT_GLSL}
      void main(){
        float h = vD.y;
        float glow = exp(-abs(h) * 9.0) * 0.045;
        vec3 c = vec3(0.012, 0.012, 0.016) + vec3(0.9, 0.93, 1.0) * glow;
        // 看板の方向だけ、地平線から低くにじむ（雨と霧ごしの光）
        for (int i = 0; i < ${MAX_LIGHTS}; i++) {
          if (uLInt[i] < 0.001) continue;
          vec3 L = normalize(uLPos[i] - uCam); float a = max(dot(normalize(vD), L), 0.0);
          float bleed = pow(a, 16.0) * 0.12 + pow(a, 3.0) * 0.012;
          c += uLCol[i] * uLInt[i] * bleed * exp(-max(h, 0.0) * 5.0) * (h < 0.0 ? 0.5 : 1.0);
        }
        gl_FragColor = vec4(c * (h < 0.0 ? 0.5 : 1.0), 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 12), mat);
  m.renderOrder = -10; m.frustumCulled = false;
  return m;
}

// ---- 濡れた地面（光の筋と水たまりのにじみ） ----
export function createGround() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { ...lightUniforms, uRip: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, -999)) } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform vec3 uRip[4];
      ${LIGHT_GLSL}
      void main(){
        vec2 rel = vW.xz - uCam.xz;
        float puddle = smoothstep(0.32, 0.72, fbm(vW.xz * 0.28 + 3.0));
        float ripple = fbm(vW.xz * 6.0 + vec2(0.0, uTime * 0.6));
        vec3 acc = vec3(0.0);
        for (int i = 0; i < ${MAX_LIGHTS}; i++) {
          if (uLInt[i] < 0.001) continue;
          vec2 toL = uLPos[i].xz - uCam.xz; float L = max(length(toL), 0.001); vec2 dir = toL / L;
          float along = dot(rel, dir) / L;
          float perp = dot(rel, vec2(-dir.y, dir.x)) + (ripple - 0.5) * 0.55;
          float sigma = 0.35 + 0.5 * clamp(along, 0.0, 1.2);
          float streak = exp(-perp * perp / (2.0 * sigma * sigma)) * smoothstep(0.15, 0.9, along) * (1.0 - smoothstep(1.0, 1.35, along));
          vec2 d2 = vW.xz - uLPos[i].xz; float pool = exp(-dot(d2, d2) / 7.0);
          acc += uLCol[i] * uLInt[i] * (streak * (0.12 + 0.55 * puddle) + pool * 0.1 * (0.4 + puddle));
        }
        // 雨粒の波紋: 1.4m四方ごとに、ずれたタイミングで輪が広がる
        vec2 cell = floor(vW.xz / 1.4); vec2 cp = fract(vW.xz / 1.4) - 0.5;
        float ph = fract(uTime * 0.9 + h21(cell) * 7.0), rr = ph * 0.46;
        vec2 off = (vec2(h21(cell + 3.1), h21(cell + 8.7)) - 0.5) * 0.4;
        float ring = exp(-pow((length(cp - off) - rr) * 30.0, 2.0)) * (1.0 - ph) * step(0.45, h21(cell + 1.3));
        float lit = 0.0, lcol = 0.0; vec3 lc = vec3(0.0);
        for (int i = 0; i < ${MAX_LIGHTS}; i++) {
          if (uLInt[i] < 0.001) continue;
          vec2 d3 = vW.xz - uLPos[i].xz; float f = exp(-dot(d3, d3) / 26.0) * uLInt[i]; lit += f; lc += uLCol[i] * f;
        }
        acc += lc * ring * (0.2 + 0.4 * puddle) * 0.16;
        // タップでできる波紋（広がりながら消える。光がなくても見える）
        for (int i = 0; i < 4; i++) {
          float age = uTime - uRip[i].z; if (age < 0.0 || age > 3.0) continue;
          float d = length(vW.xz - uRip[i].xy), r = age * 1.5;
          acc += vec3(0.8, 0.85, 1.0) * (exp(-pow((d - r) * 5.0, 2.0)) + 0.5 * exp(-pow((d - r * 0.62) * 6.0, 2.0))) * (1.0 - age / 3.0) * 0.5;
        }
        // 裏の水たまり: 空の明るさをうっすら映す（波紋でゆれる）
        acc += vec3(0.05, 0.06, 0.1) * uraPuddle(vW.xz + (ripple - 0.5) * 0.08) * (0.7 + 0.3 * ripple);
        float dist = length(rel);
        acc *= exp(-dist * 0.018);
        gl_FragColor = vec4(acc, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), mat);
  m.renderOrder = -5; m.frustumCulled = false;
  let ri = 0; m.userData.addRipple = (x, z, t) => { mat.uniforms.uRip.value[ri++ % 4].set(x, z, t); };
  return m;
}

// ---- 建物: 描き込まず、光に当たったところだけ輪郭の線が見える ----
export function createBuildings(seed = 7) {
  const r = rng(seed); const pos = [];
  const edge = (a, b) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
  for (let n = 0; n < 70; n++) {
    const ang = r() * Math.PI * 2, rad = 11 + r() * 48;
    const w = 3 + r() * 7, d = 3 + r() * 6, h = 4 + r() * 20 * (0.4 + r());
    const cx = -Math.sin(ang) * rad, cz = -Math.cos(ang) * rad, rot = r() * 1.2 - 0.6 + ang;
    const c = Math.cos(rot), s = Math.sin(rot);
    const corner = (sx, sz, y) => new THREE.Vector3(cx + (sx * w * c - sz * d * s) / 2, y, cz + (sx * w * s + sz * d * c) / 2);
    const bot = [corner(-1, -1, 0), corner(1, -1, 0), corner(1, 1, 0), corner(-1, 1, 0)];
    const top = [corner(-1, -1, h), corner(1, -1, h), corner(1, 1, h), corner(-1, 1, h)];
    for (let i = 0; i < 4; i++) { edge(bot[i], bot[(i + 1) % 4]); edge(top[i], top[(i + 1) % 4]); edge(bot[i], top[i]); }
    // 階の線を数本
    const floors = Math.floor(h / 3.2);
    for (let f = 1; f < floors; f++) { const y = f * 3.2; for (let i = 0; i < 4; i++) { const p = bot[i], q = bot[(i + 1) % 4]; edge(new THREE.Vector3(p.x, y, p.z), new THREE.Vector3(q.x, y, q.z)); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { ...lightUniforms },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW;
      ${LIGHT_GLSL}
      void main(){
        vec3 acc = vec3(0.0);
        for (int i = 0; i < ${MAX_LIGHTS}; i++) {
          if (uLInt[i] < 0.001) continue;
          vec3 d = vW - uLPos[i].xyz; float f = exp(-dot(d, d) / 380.0);
          acc += uLCol[i] * uLInt[i] * f;
        }
        float dist = length(vW - uCam);
        float low = 1.0 - smoothstep(0.0, 14.0, vW.y) * 0.45;  // 下のほうがやや明るい
        gl_FragColor = vec4(acc * 0.075 * low * exp(-dist * 0.02), 1.0);
      }`,
  });
  const m = new THREE.LineSegments(g, mat); m.renderOrder = -4; m.frustumCulled = false;
  return m;
}

// ---- 雨 ----
export function createRain(maxCount) {
  const r = rng(99); const R = 26, H = 14;
  const pos = new Float32Array(maxCount * 2 * 3), info = new Float32Array(maxCount * 2 * 3);
  for (let i = 0; i < maxCount; i++) {
    const a = r() * Math.PI * 2, rad = Math.sqrt(r()) * R;   // 円の中に均等に
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad, y0 = r() * H, speed = 9 + r() * 5, len = 0.22 + r() * 0.38;
    for (let k = 0; k < 2; k++) {
      const o = (i * 2 + k) * 3;
      pos[o] = x; pos[o + 1] = y0; pos[o + 2] = z;
      info[o] = speed; info[o + 1] = k * len; info[o + 2] = r();
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { ...lightUniforms, uRT: { value: 0 } },
    vertexShader: `attribute vec3 aInfo; varying vec3 vW; varying float vSeed; uniform float uRT;   // uRT=雨の時間（止めると雨が止まる）
      ${LIGHT_GLSL}
      void main(){
        vec3 p = position;
        float y = mod(p.y - aInfo.x * uRT, ${H.toFixed(1)});
        p.y = y + aInfo.y; p.x += aInfo.y * 0.08;
        vW = (modelMatrix * vec4(p, 1.0)).xyz; vSeed = aInfo.z;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: `varying vec3 vW; varying float vSeed;
      ${LIGHT_GLSL}
      void main(){
        vec3 acc = vec3(0.026);
        for (int i = 0; i < ${MAX_LIGHTS}; i++) {
          if (uLInt[i] < 0.001) continue;
          vec3 d = vW - uLPos[i].xyz; float f = exp(-dot(d, d) / 30.0);
          acc += (uLCol[i] * 0.8 + 0.2) * uLInt[i] * f * 0.6;
        }
        float dist = length(vW - uCam);
        float a = (1.0 - smoothstep(10.0, 26.0, dist)) * smoothstep(0.8, 4.0, dist);
        gl_FragColor = vec4(acc * a * (0.6 + 0.4 * vSeed), 1.0);
      }`,
  });
  const m = new THREE.LineSegments(g, mat); m.renderOrder = 5; m.frustumCulled = false;
  m.userData.setCount = (n) => { g.setDrawRange(0, Math.max(0, Math.floor(n)) * 2); };
  return m;
}

// ---- 遠くを通る、傘の光の粒（人影は描かない。光だけが行き交う） ----
export function createWalkers(count = 9) {
  const r = rng(31); const pos = new Float32Array(count * 3), info = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    // info: x=開始位置の角度 y=速さ（rad/秒・向きつき） z=半径 w=ずれ
    const dir = r() < 0.5 ? -1 : 1;
    info[i * 4] = r() * Math.PI * 2; info[i * 4 + 1] = dir * (0.018 + r() * 0.02);
    info[i * 4 + 2] = 15 + r() * 22; info[i * 4 + 3] = r() * 10;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
  const make = (mirror) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { ...lightUniforms, uPx: { value: 1 } },
      vertexShader: `attribute vec4 aInfo; varying float vA; varying float vK; uniform float uPx;
        ${LIGHT_GLSL}
        void main(){
          float ang = aInfo.x + aInfo.y * (uTime + aInfo.w * 40.0);
          float bob = sin(uTime * 3.1 + aInfo.w) * 0.035;                       // 歩くたびの小さな上下
          vec3 p = vec3(-sin(ang) * aInfo.z, 1.75 + bob, -cos(ang) * aInfo.z);   // 傘の高さ
          p.y *= ${mirror ? '-1.0' : '1.0'};
          // 道を行き来する: ときどき姿を消す
          float cyc = fract(uTime * 0.012 + aInfo.w * 0.37);
          vA = smoothstep(0.0, 0.08, cyc) * (1.0 - smoothstep(0.82, 1.0, cyc)) * ${mirror ? '0.35' : '1.0'};
          vK = step(7.5, aInfo.w);                                              // 一部だけ朱色
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(uPx * 190.0 / max(-mv.z, 1.0), 3.5, 18.0);
        }`,
      fragmentShader: `varying float vA; varying float vK;
        void main(){
          vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0;
          float core = exp(-d * d * 7.0), halo = exp(-d * d * 2.2) * 0.35;
          vec3 col = mix(vec3(0.92, 0.94, 1.0), vec3(1.0, 0.32, 0.18), vK);
          gl_FragColor = vec4(col * (core + halo) * vA * 0.55, 1.0);
        }`,
    });
    const m = new THREE.Points(g, mat); m.renderOrder = 4; m.frustumCulled = false; return m;
  };
  const grp = new THREE.Group(); grp.add(make(false), make(true));
  grp.userData.setPx = (v) => grp.children.forEach((c) => { c.material.uniforms.uPx.value = v; });
  return grp;
}
