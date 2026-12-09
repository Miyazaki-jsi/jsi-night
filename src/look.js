// 見回し: 立ち位置は固定。ドラッグ・矢印キー・慣性だけ。移動と拡大はなし。
import { clamp, damp, rad, reducedMotion } from './util.js';

export function createLook(canvas, { onFirstInput, onTap, getFov, holdOk, onHold, onHoldEnd }) {
  const PITCH_MIN = rad(-16), PITCH_MAX = rad(34), MAXV = rad(160);   // 流れる速さの上限
  const ZMIN = 0.8, ZMAX = 3.2;   // ズームの範囲（1=ふつう）
  const pts = new Map(); let pinch = null;
  const s = { zoom: 1, zoomT: 1, yaw: 0, pitch: rad(2), rest: rad(2), vYaw: 0, vPitch: 0, dragging: false, auto: false, autoT: 0, goal: null };
  const keys = new Set();
  let holdTimer = 0, holding = false;
  let id = null, lastX = 0, lastY = 0, lastT = 0, downX = 0, downY = 0, downT = 0, moved = 0, interacted = false;

  const markInput = () => { s.auto = false; if (!interacted) { interacted = true; onFirstInput?.(); } };   // 触ったら、自動の動きは必ず止める
  // 画面の横幅いっぱい = 横の視野角。指が動いた分だけ世界がついてくる
  const radPerPx = () => { const { hfov, vfov } = getFov(); return { x: hfov / canvas.clientWidth, y: vfov / canvas.clientHeight }; };

  const pdist = () => { const a = pts.get(id), b = pts.get(pinch.id2); return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : pinch.d0; };
  canvas.addEventListener('pointerdown', (e) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (id !== null) {                       // 2本目の指: ピンチでズーム
      clearTimeout(holdTimer);
      if (!pinch) { pinch = { id2: e.pointerId, d0: 1, z0: s.zoomT }; pinch.d0 = Math.max(30, pdist()); moved = 999; s.vYaw = s.vPitch = 0; markInput(); }
      return;
    }
    id = e.pointerId; try { canvas.setPointerCapture(id); } catch (_) { /* 取れなくても続ける */ }
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => { if (id === e.pointerId && !pinch && moved < 8 && holdOk?.(downX, downY)) { holding = true; moved = 999; onHold?.(downX, downY); } }, 550);
    s.auto = false; s.dragging = true; s.goal = null; lastX = downX = e.clientX; lastY = downY = e.clientY; lastT = downT = performance.now(); moved = 0; s.vYaw = s.vPitch = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch) { s.zoomT = clamp(pinch.z0 * (pdist() / pinch.d0), ZMIN, ZMAX); return; }
    if (e.pointerId !== id) return;
    const now = performance.now(), dt = Math.max(8, now - lastT) / 1000;
    const dx = e.clientX - lastX, dy = e.clientY - lastY; moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 6) markInput();
    const k = radPerPx();
    const dYaw = dx * k.x, dPitch = dy * k.y * 0.8;
    s.yaw += dYaw; s.pitch = clamp(s.pitch + dPitch, PITCH_MIN, PITCH_MAX);
    // 速さ（指を離したあとの慣性に使う）
    s.vYaw = 0.6 * s.vYaw + 0.4 * (dYaw / dt); s.vPitch = 0.6 * s.vPitch + 0.4 * (dPitch / dt);
    s.vYaw = clamp(s.vYaw, -MAXV, MAXV); s.vPitch = clamp(s.vPitch, -MAXV, MAXV);
    lastX = e.clientX; lastY = e.clientY; lastT = now;
  });
  const end = (e) => {
    pts.delete(e.pointerId); clearTimeout(holdTimer);
    if (holding && e.pointerId === id) { holding = false; s.dragging = false; id = null; s.vYaw = s.vPitch = 0; onHoldEnd?.(); return; }
    if (pinch) {                             // ピンチ終わり: 残った指があれば、そのままドラッグを続ける
      pinch = null;
      const rest = [...pts.entries()][0];
      if (rest) { id = rest[0]; lastX = rest[1].x; lastY = rest[1].y; lastT = performance.now(); } else { id = null; s.dragging = false; }
      moved = 999; s.vYaw = s.vPitch = 0; return;
    }
    if (e.pointerId !== id) return;
    s.dragging = false; id = null;
    const dt = performance.now() - downT;
    if (moved < 10 && dt < 500) { onTap?.(e.clientX, e.clientY); s.vYaw = s.vPitch = 0; }
    else if (performance.now() - lastT > 90) { s.vYaw = s.vPitch = 0; }  // 止めてから離したら流さない
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);

  // マウスホイール・トラックパッドのピンチ
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); markInput(); s.zoomT = clamp(s.zoomT * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), ZMIN, ZMAX); }, { passive: false });
  canvas.addEventListener('gesturestart', (e) => e.preventDefault());   // iPhoneのページ拡大を止める
  window.addEventListener('keydown', (e) => {
    if (['+', '=', '-', '_'].includes(e.key) && !e.target.closest?.('input,textarea')) { markInput(); s.zoomT = clamp(s.zoomT * (e.key === '-' || e.key === '_' ? 1 / 1.2 : 1.2), ZMIN, ZMAX); }
  });
  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && !e.target.closest?.('input,textarea')) {
      keys.add(e.key); markInput(); s.goal = null; e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key));
  window.addEventListener('blur', () => keys.clear());

  return {
    state: s,
    // 入った直後だけ、ゆっくり少し回る（操作したら止まる）
    startAuto() { if (reducedMotion() || interacted) return;   // もう触っているなら、自動では動かさない
      s.auto = true; s.autoT = 0; },
    // 看板のほうへ、なめらかに向ける（キーボード・端の印から）
    lookAt(yaw, pitch = s.rest) {
      // いちばん近い回り方を選ぶ
      let d = ((yaw - s.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      s.goal = { yaw: s.yaw + d, pitch }; s.vYaw = s.vPitch = 0; markInput();
    },
    update(dt) {
      s.zoom = damp(s.zoom, s.zoomT, 12, dt);
      const k = radPerPx();
      if (s.dragging || s.vYaw || s.vPitch) s.auto = false;
      if (s.auto) {
        s.autoT += dt;
        const t = s.autoT; const amp = rad(16);
        // 0 → 左へ → 右へ → 正面、と一度だけ回る
        const target = t < 4.2 ? amp * Math.sin((t / 4.2) * Math.PI * 2) * (1 - t / 6) : 0;
        s.yaw = damp(s.yaw, target, 4, dt);
        s.pitch = damp(s.pitch, s.rest, 2, dt);
        if (t > 4.6) s.auto = false;
      }
      if (!s.dragging) {
        if (keys.size) {
          const sp = Math.min(k.x * 700, rad(70));
          if (keys.has('ArrowLeft')) s.vYaw = damp(s.vYaw, sp, 8, dt);
          if (keys.has('ArrowRight')) s.vYaw = damp(s.vYaw, -sp, 8, dt);
          if (keys.has('ArrowUp')) s.vPitch = damp(s.vPitch, -rad(45), 8, dt);
          if (keys.has('ArrowDown')) s.vPitch = damp(s.vPitch, rad(45), 8, dt);
        }
        if (s.goal) {
          s.yaw = damp(s.yaw, s.goal.yaw, 5, dt); s.pitch = damp(s.pitch, s.goal.pitch, 5, dt);
          if (Math.abs(s.goal.yaw - s.yaw) < 0.002) s.goal = null;
        } else {
          s.yaw += s.vYaw * dt; s.pitch = clamp(s.pitch + s.vPitch * dt, PITCH_MIN, PITCH_MAX);
          const f = Math.exp(-4.2 * dt);       // 慣性: すこし流れて止まる
          s.vYaw *= f; s.vPitch *= f;
          if (Math.abs(s.vYaw) < 0.002) s.vYaw = 0; if (Math.abs(s.vPitch) < 0.002) s.vPitch = 0;
        }
      }
      s.pitch = clamp(s.pitch, PITCH_MIN, PITCH_MAX);
      if (Math.abs(s.yaw) > Math.PI) { const sh = Math.PI * 2 * Math.sign(s.yaw); s.yaw -= sh; if (s.goal) s.goal.yaw -= sh; }   // 角度が増え続けないように
    },
  };
}
