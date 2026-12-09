// ENTER を押した直後の演出: 「JSI NIGHT」の文字が雨粒になって、左から順に下へ流れ落ちる。
// 2D の canvas だけで描く（3D の描画とは別に動くので、重くならない）。
const VERMILION = [255, 59, 31];

export function createIntro(canvas, titleEl) {
  const g = canvas.getContext('2d');
  let raf = 0, parts = [], t0 = 0, W = 0, H = 0;
  const I = { active: false };

  // 文字を、いまの見た目のまま点にする（1文字ずつ、字間もそろえる）
  function sampleTitle() {
    const r = titleEl.getBoundingClientRect(), cs = getComputedStyle(titleEl);
    const size = parseFloat(cs.fontSize), ls = parseFloat(cs.letterSpacing) || 0, text = titleEl.textContent.trim();
    const off = document.createElement('canvas'); off.width = Math.ceil(r.width + 40); off.height = Math.ceil(r.height + 40);
    const o = off.getContext('2d'); o.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`; o.fillStyle = '#fff'; o.textBaseline = 'alphabetic';
    const widths = [...text].map((c) => o.measureText(c).width);
    const total = widths.reduce((a, b) => a + b, 0) + ls * (widths.length - 1);
    let x = 20 + (r.width - parseFloat(cs.paddingLeft) - total) / 2 + parseFloat(cs.paddingLeft);
    const base = 20 + r.height / 2 + size * 0.36;
    [...text].forEach((c, i) => { o.fillText(c, x, base); x += widths[i] + ls; });
    // 細い線の文字なので、少し太らせて粒を拾いやすくする
    o.lineWidth = Math.max(1, size * 0.012); o.strokeStyle = '#fff'; x = 20 + (r.width - parseFloat(cs.paddingLeft) - total) / 2 + parseFloat(cs.paddingLeft);
    [...text].forEach((c, i) => { o.strokeText(c, x, base); x += widths[i] + ls; });
    const d = o.getImageData(0, 0, off.width, off.height).data, pts = [];
    const step = Math.max(2, Math.round(size / 26));
    for (let yy = 0; yy < off.height; yy += step) for (let xx = 0; xx < off.width; xx += step) if (d[(yy * off.width + xx) * 4 + 3] > 110) pts.push([r.left - 20 + xx, r.top - 20 + yy]);
    return { pts, left: r.left, width: r.width };
  }

  I.start = (dur, onDone) => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight; canvas.width = W * dpr; canvas.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { pts, left, width } = sampleTitle();
    const fall = Math.min(2.3, dur * 0.55);                       // 落ちはじめの波が、左から右へ流れる長さ
    parts = pts.map(([x, y]) => ({ x, y, y0: y, v: 0, delay: ((x - left) / width) * fall * 0.8 + Math.random() * 0.3, g: 620 + Math.random() * 380, len: 0.7 + Math.random() * 0.9, red: Math.random() < 0.14, a: 0.55 + Math.random() * 0.45 }));
    canvas.hidden = false; I.active = true; t0 = performance.now(); let last = t0;
    const tick = (now) => {
      const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
      g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; let alive = 0;
      for (const p of parts) {
        const col = p.red ? VERMILION : [255, 255, 255];
        if (t < p.delay) {                                        // まだ文字のまま、ほんの少し震える
          g.fillStyle = `rgba(${col},${p.a * 0.9})`; g.fillRect(p.x + Math.sin(t * 40 + p.y) * 0.4, p.y, 1.8, 1.8); alive++; continue;
        }
        p.v += p.g * dt; p.y += p.v * dt;
        if (p.y > H + 40) continue; alive++;
        const fade = Math.max(0, 1 - (p.y - p.y0) / (H * 0.9)), len = Math.min(70, p.v * 0.045 * p.len);
        g.strokeStyle = `rgba(${col},${p.a * fade})`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(p.x, p.y - len); g.lineTo(p.x, p.y); g.stroke();
      }
      if (alive && t < dur + 1.8) raf = requestAnimationFrame(tick); else I.stop(onDone);
    };
    raf = requestAnimationFrame(tick);
  };
  I.stop = (onDone) => { cancelAnimationFrame(raf); g.clearRect(0, 0, W, H); canvas.hidden = true; I.active = false; parts = []; onDone?.(); };
  return I;
}
