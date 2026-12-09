// 端末の力に合わせて、雨・映り込み・解像度を自動で減らす。
// tier 0=高 / 1=中 / 2=低
const TIERS = [
  { dpr: 2,   rain: 3800, mirror: true },
  { dpr: 1.5, rain: 2200, mirror: true },
  { dpr: 1,   rain: 1000, mirror: false },
];
export function createPerf(onChange) {
  const ua = navigator.userAgent;
  const weak = /Android|iPhone|iPad/.test(ua) && (navigator.hardwareConcurrency || 4) <= 4;
  let tier = weak ? 1 : 0, ema = 16, frames = 0, cool = 0;
  const api = {
    get tier() { return tier; },
    get q() { return { ...TIERS[tier], dpr: Math.min(TIERS[tier].dpr, window.devicePixelRatio || 1) }; },
    // 毎フレーム呼ぶ。重い状態が続いたら1段階下げる
    tick(dtMs) {
      ema = ema * 0.95 + Math.min(dtMs, 100) * 0.05; frames++;
      if (cool > 0) { cool--; return; }
      if (frames > 90 && ema > 27 && tier < TIERS.length - 1) { tier++; cool = 120; ema = 16; onChange?.(api.q, tier); }
    },
  };
  return api;
}
