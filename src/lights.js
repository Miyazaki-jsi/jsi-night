// 看板の光の情報。地面・雨・建物の線が、同じ光を見て明るさを決める。
import * as THREE from '../vendor/three.module.min.js';
export const MAX_LIGHTS = 8;
export const lightUniforms = {
  uLPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3(0, 2, -99)) },
  uLCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3(1, 1, 1)) },
  uLInt: { value: new Array(MAX_LIGHTS).fill(0) },
  uTime: { value: 0 },
  uCam: { value: new THREE.Vector3(0, 1, 0) },
  uUra: { value: new THREE.Vector4(0, 0, 1.2, 0) },   // 「裏」の水たまり: x, z, 半径, 有効(0/1)
};
export const LIGHT_GLSL = /* glsl */ `
  uniform vec3 uLPos[${MAX_LIGHTS}];
  uniform vec3 uLCol[${MAX_LIGHTS}];
  uniform float uLInt[${MAX_LIGHTS}];
  uniform float uTime;
  uniform vec3 uCam;
  uniform vec4 uUra;
  float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
  // 裏の水たまり（ふちが不規則にゆがんだ丸）。1=中 0=外
  float uraPuddle(vec2 p){ vec2 d = p - uUra.xy; float a = atan(d.y, d.x); float r = uUra.z * (1.0 + 0.22 * sin(a * 3.0 + 1.0) + 0.14 * sin(a * 5.0 + 2.0));
    return uUra.w * (1.0 - smoothstep(r * 0.62, r, length(d))); }
  float fbm(vec2 p){ return 0.5*vnoise(p) + 0.3*vnoise(p*2.1+7.3) + 0.2*vnoise(p*4.3+1.7); }
`;
