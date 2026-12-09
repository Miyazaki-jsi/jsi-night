// 音: すべてブラウザの中で合成する（外部の音源・人の声の録音は使わない）。
//   雨 / ネオンのうなり（見ている看板で大きく）/ 静かで少し懐かしいBGM / 入店・小ネタの効果音
// 音を出せるのは、人が操作したあと（Enterボタン）から。
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createAudio() {
  let ctx = null, master = null, reverb = null, rainG = null, bgmBus = null;
  let echoIn = null, nextBar = 0, barN = 0, nextDrop = 0;
  let hums = [], on = false, listOpen = false, holdDuck = 1, timers = [], noiseBuf = null;
  const A = { get on() { return on; }, get ready() { return !!ctx; } };

  const noise = (sec = 3) => {
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  };
  const loopNoise = () => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(); return s; };
  // 左右の振り分け（古いSafariに無い場合は、振り分けなしで続ける）
  const panner = () => { if (ctx.createStereoPanner) return ctx.createStereoPanner(); const g = ctx.createGain(); g.pan = { value: 0, setTargetAtTime() {} }; return g; };
  const biq = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  // 乾いた音とリバーブ（残響）の両方へ送る出口
  const out = (node, dry = 1, wet = 0.5, dest = master) => {
    const d = gain(dry), w = gain(wet); node.connect(d); node.connect(w); d.connect(dest); w.connect(reverb); return node;
  };

  function build(signCount) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ctx = new AC(); noiseBuf = noise(3);
    master = gain(0); master.connect(ctx.destination);
    // 残響: 減衰するノイズでつくった空間
    const len = Math.floor(ctx.sampleRate * 2.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    reverb = ctx.createConvolver(); reverb.buffer = ir; const rv = gain(0.65); reverb.connect(rv); rv.connect(master);

    // 雨: 細かい雨粒 + 遠い屋根の低いざわめき
    rainG = gain(0.5); rainG.connect(master);
    const r1 = loopNoise(); const lp = biq('lowpass', 6500), hp = biq('highpass', 900); r1.connect(lp); lp.connect(hp); const g1 = gain(0.014); hp.connect(g1); g1.connect(rainG);
    const r2 = loopNoise(); const bp = biq('bandpass', 240, 0.6); r2.connect(bp); const g2 = gain(0.006); bp.connect(g2); g2.connect(rainG);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13; const lg = gain(0.004); lfo.connect(lg); lg.connect(g1.gain); lfo.start();

    // ネオンのうなり: 看板ごとに少しずつ違う高さ。左右の位置で聞こえ方が変わる
    hums = [];
    for (let i = 0; i < signCount; i++) {
      const f = 100 * (1 + i * 0.0125), g = gain(0), pan = panner();
      [[f, 1, 'sine'], [f * 2, 0.45, 'sine'], [f * 3, 0.16, 'triangle']].forEach(([fr, v, ty]) => { const o = ctx.createOscillator(); o.type = ty; o.frequency.value = fr; const og = gain(v); o.connect(og); og.connect(g); o.start(); });
      const lpf = biq('lowpass', 700); g.connect(lpf); lpf.connect(pan); pan.connect(master); hums.push({ g, pan });
    }

    bgmBus = gain(0.9); bgmBus.connect(master);
    // 少しだけ残るこだま（やまびこ）で、懐かしい響きに
    echoIn = gain(1); const dl = ctx.createDelay(1); dl.delayTime.value = 0.395; const fb = gain(0.33), ew = gain(0.42), elp = biq('lowpass', 2400);
    echoIn.connect(dl); dl.connect(elp); elp.connect(fb); fb.connect(dl); elp.connect(ew); ew.connect(bgmBus);
    nextBar = ctx.currentTime + 0.6; nextDrop = ctx.currentTime + 0.2; barN = 0;
    timers.push(setInterval(scheduler, 220));
    return true;
  }

  // ---- BGM: 夜の街のジャズ風（ニ短調）。ゆったりしたエレピの和音 + 静かな低音 + ごくまばらな旋律 ----
  // 16小節（約1分）のコード進行。旋律は毎回ちがう音を少しだけ選ぶので、繰り返しても飽きにくい。
  const BEAT = 0.92, SWING = 0.13;   // 1拍の長さ（秒）≒65拍/分。SWINGは「はねる」ぶん
  const IDX = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  const hz = (n) => { const m = /^([A-G]#?)(\d)$/.exec(n); const midi = 12 * (Number(m[2]) + 1) + IDX[m[1]]; return 440 * Math.pow(2, (midi - 69) / 12); };
  // コード: 低音 / 和音（4音）/ 旋律に使える音
  const CH = {
    Dm9:   { b: 'D2',  v: ['F3', 'A3', 'C4', 'E4'],   m: ['D5', 'E5', 'F5', 'A5', 'C5'] },
    G13:   { b: 'G2',  v: ['F3', 'B3', 'D4', 'E4'],   m: ['D5', 'E5', 'G5', 'B4', 'F5'] },
    Cmaj9: { b: 'C3',  v: ['E3', 'G3', 'B3', 'D4'],   m: ['E5', 'G5', 'B4', 'D5', 'C5'] },
    Fmaj9: { b: 'F2',  v: ['A3', 'C4', 'E4', 'G4'],   m: ['A4', 'C5', 'E5', 'G5', 'F5'] },
    Bbmaj7:{ b: 'A#2', v: ['A3', 'D4', 'F4', 'G4'],   m: ['D5', 'F5', 'A4', 'G5', 'C5'] },
    Em7b5: { b: 'E2',  v: ['G3', 'A#3', 'D4', 'E4'],  m: ['G5', 'A#4', 'D5', 'E5', 'A4'] },
    A7b9:  { b: 'A2',  v: ['C#4', 'G3', 'A#3', 'E4'], m: ['C#5', 'E5', 'G5', 'A#4', 'A4'] },
    Gm9:   { b: 'G2',  v: ['F3', 'A#3', 'D4', 'A3'],  m: ['A#4', 'D5', 'F5', 'A4', 'G5'] },
  };
  const PROG = ['Dm9', 'G13', 'Cmaj9', 'Fmaj9', 'Bbmaj7', 'Em7b5', 'A7b9', 'Dm9', 'Gm9', 'Cmaj9', 'Fmaj9', 'Bbmaj7', 'Em7b5', 'A7b9', 'Dm9', 'A7b9'];
  const HOOK = [[0.5, 'F5', 0.8], [1.25, 'E5', 0.5], [2, 'D5', 1.8]];   // 16小節ごとに戻ってくる、耳に残る3音
  function ep(t, f, peak, dur, send = 1) {   // エレピ（FM音）: やわらかく、ぼんやり丸い音
    const car = ctx.createOscillator(); car.type = 'sine'; car.frequency.value = f;
    const mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = f; const mg = gain(0); mod.connect(mg); mg.connect(car.frequency);
    mg.gain.setValueAtTime(f * 1.4, t); mg.gain.exponentialRampToValueAtTime(f * 0.12, t + 0.45);
    const tine = ctx.createOscillator(); tine.type = 'sine'; tine.frequency.value = f * 4; const tg = gain(0.0001);
    tg.gain.setValueAtTime(0.0001, t); tg.gain.exponentialRampToValueAtTime(peak * 0.16, t + 0.004); tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    const e = gain(0.0001); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(peak, t + 0.008); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    car.connect(e); tine.connect(tg); tg.connect(e);
    const lp = biq('lowpass', 2300); e.connect(lp);
    const d = gain(0.9), w = gain(0.5 * send), ec = gain(0.7 * send); lp.connect(d); d.connect(bgmBus); lp.connect(w); w.connect(reverb); lp.connect(ec); ec.connect(echoIn);
    [car, mod, tine].forEach((o) => { o.start(t); o.stop(t + dur + 0.1); });
  }
  function bass(t, f, len, peak = 0.12) {   // やさしい低音（スマホの小さなスピーカーでも聞こえるよう、倍音を少し足す）
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2; const g2 = gain(0.45);
    const e = gain(0.0001); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(peak, t + 0.015); e.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const lp = biq('lowpass', 420); o.connect(e); o2.connect(g2); g2.connect(e); e.connect(lp); lp.connect(bgmBus); o.start(t); o2.start(t); o.stop(t + len + 0.1); o2.stop(t + len + 0.1);
  }
  let loopN = 0;
  function scheduleBar(i, t) {
    const ch = CH[PROG[i]], sw = SWING * BEAT;
    // 和音: 1拍目にゆるく弾く + 奇数小節は「2拍目のうしろ」でもう一度（はねる）
    ch.v.forEach((n, k) => ep(t + k * 0.022, hz(n), 0.03, 2.6));
    if (i % 2 === 1) ch.v.forEach((n, k) => ep(t + 1.5 * BEAT + sw + k * 0.02, hz(n), 0.02, 1.3));
    bass(t, hz(ch.b), 1.5); bass(t + 2 * BEAT, hz(ch.b) * Math.pow(2, 7 / 12) / 2, 1.1, 0.085);
    // ごく軽いブラシ: 2・4拍目のかすかな音と、はねる小さなシェイカー
    burst(t + BEAT, 1900, 0.7, 0.18, 0.012, 'bandpass'); burst(t + 3 * BEAT, 1900, 0.7, 0.18, 0.012, 'bandpass');
    for (let k = 0; k < 4; k++) burst(t + (k + 0.5) * BEAT + sw, 7600, 0.8, 0.05, 0.005, 'highpass');
    // 旋律: 16小節に1度だけ決まった3音。ほかは「たまに1〜2音」だけ（毎回ちがう）
    if (i === 0) { HOOK.forEach(([b, n, d]) => ep(t + b * BEAT + (b % 1 ? sw : 0), hz(n), 0.05, d * BEAT + 0.9)); }
    else if (Math.random() < 0.38) {
      const slots = [1.5, 2.5, 3.5].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * 2)).sort();
      slots.forEach((b) => ep(t + b * BEAT + sw, hz(ch.m[Math.floor(Math.random() * ch.m.length)]), 0.04, 1.4 * BEAT + 0.8));
    }
  }
  function scheduler() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (!on) { nextBar = Math.max(nextBar, now + 0.3); nextDrop = Math.max(nextDrop, now + 0.3); return; }   // オフの間は、音を作らない
    while (nextBar < now + 0.8) { scheduleBar(barN++ % PROG.length, nextBar); nextBar += 4 * BEAT; }
    // 小雨: パラパラと、まばらな雨粒の音
    while (nextDrop < now + 0.4) { rainDrop(nextDrop); nextDrop += 0.05 + Math.random() * Math.random() * 0.32; }
  }
  function rainDrop(t) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; const b = biq('bandpass', 2200 + Math.random() * 4200, 1.4); const e = gain(0.0001); const pan = panner(); pan.pan.value = Math.random() * 1.8 - 0.9;
    const pk = 0.012 + Math.random() * 0.035, dur = 0.012 + Math.random() * 0.03;
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(pk, t + 0.002); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b); b.connect(e); e.connect(pan); pan.connect(rainG); s.start(t, Math.random() * 2); s.stop(t + dur + 0.02);
  }

  // ---- 効果音 ----
  const burst = (t, f, q, dur, peak, type = 'bandpass', sweepTo = null) => {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; const b = biq(type, f, q); const e = gain(0.0001);
    if (sweepTo) { b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(sweepTo, t + dur); }
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(peak, t + dur * 0.4); e.gain.linearRampToValueAtTime(0.0001, t + dur);
    s.connect(b); b.connect(e); out(e, 0.8, 0.4); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
  };
  const bell = (t, f, peak = 0.08, dec = 1.4) => {
    [[f, 1], [f * 2.76, 0.25]].forEach(([fr, v]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fr; const e = gain(0.0001);
      e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(peak * v, t + 0.008); e.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(e); out(e, 0.7, 0.9); o.start(t); o.stop(t + dec + 0.1);
    });
  };
  const ready = () => ctx && on && ctx.state === 'running';

  A.enterSfx = (breakSec, doorSec) => {   // 入店: ほどける細かい音 → 吸い込まれる風 → 戸のベル
    if (!ready()) return; const t = ctx.currentTime + 0.02;
    burst(t, 5200, 0.8, breakSec, 0.05, 'highpass');
    burst(t + breakSec * 0.85, 260, 1.1, doorSec * 1.1, 0.22, 'bandpass', 2400);
    const o = ctx.createOscillator(); o.frequency.value = 58; const e = gain(0.0001); const tt = t + breakSec + doorSec * 0.8;
    e.gain.setValueAtTime(0.0001, tt); e.gain.exponentialRampToValueAtTime(0.18, tt + 0.03); e.gain.exponentialRampToValueAtTime(0.0001, tt + 0.7);
    o.connect(e); e.connect(master); o.start(tt); o.stop(tt + 0.8);
  };
  // 蛍光灯の「ジッ」: 短いノイズのパチッ＋ブーンという低い唸り
  const zap = (t, len = 0.12, vol = 1) => {
    burst(t, 3200, 1.4, 0.03, 0.06 * vol, 'highpass');
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 100; const lp = biq('lowpass', 800), e = gain(0.0001);
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(0.05 * vol, t + 0.01); e.gain.linearRampToValueAtTime(0.0001, t + len);
    o.connect(lp); lp.connect(e); out(e, 0.8, 0.25); o.start(t); o.stop(t + len + 0.05);
  };
  // 部屋にはじめて入ったとき、漢字が古い裏路地の蛍光灯のように「ビビッ・ビビビ」とつく。pattern=[[つく,消える],...]（秒）、最後は点きっぱなし
  A.tubeSfx = (pat, offs = [0]) => {
    if (!ctx || !on) return;
    const go = () => {
      const t = ctx.currentTime + 0.05;
      offs.forEach((off, k) => {
        const sc = 1 / (1 + k * 0.7);
        pat.forEach(([a, b], i) => {
          const ta = t + off + a;
          if (i < pat.length - 1) { zap(ta, Math.max(0.05, b - a), sc); burst(ta, 1800, 2, Math.max(0.05, b - a), 0.03 * sc, 'bandpass'); }
          else {                                                                  // 最後: 点いてから、うなりが静かに落ち着く
            zap(ta, 0.5, sc * 1.2);
            const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 100; const lp = biq('lowpass', 500), e = gain(0.0001);
            e.gain.setValueAtTime(0.0001, ta); e.gain.linearRampToValueAtTime(0.03 * sc, ta + 0.05); e.gain.exponentialRampToValueAtTime(0.004, ta + 1.2); e.gain.linearRampToValueAtTime(0.0001, ta + 1.6);
            o.connect(lp); lp.connect(e); out(e, 0.7, 0.3); o.start(ta); o.stop(ta + 1.7);
          }
        });
      });
    };
    if (ctx.state === 'running') go(); else { const r = ctx.resume?.(); if (r && r.then) r.then(go, go); }
  };
  // ENTER の演出の音: 文字が雨粒になる → 低い音がふくらんで見上げる → 看板がともるたびに小さなベル
  A.introSfx = (dur, signAt = []) => {
    if (!ctx || !on) return;
    const go = () => {
      const t = ctx.currentTime + 0.04;
      burst(t, 7000, 0.6, Math.min(2.6, dur * 0.6), 0.05, 'bandpass', 1300);                       // 砂のような音が下へ流れ落ちる
      for (let i = 0; i < 18; i++) burst(t + 0.1 + Math.random() * 2.0, 2600 + Math.random() * 3800, 2.5, 0.03, 0.02 + Math.random() * 0.02, 'bandpass');   // 水滴（音程のない、粒の音）
      burst(t + dur * 0.12, 300, 1.0, dur * 0.85, 0.1, 'bandpass', 2400);                          // 見上げる風
      [[55, 0.06], [110, 0.035], [146.8, 0.022], [220, 0.022], [293.7, 0.014]].forEach(([f, pk], i) => {   // ふくらむ低い和音
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = (i % 2 ? 5 : -5); const e = gain(0.0001);
        e.gain.setValueAtTime(0.0001, t + dur * 0.1); e.gain.linearRampToValueAtTime(pk, t + dur * 0.8); e.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.6);
        o.connect(e); out(e, 0.6, 0.9); o.start(t); o.stop(t + dur + 1.8);
      });
      signAt.forEach((at) => zap(t + at));                                          // 看板がともるたびに、電気のジジッ（音程のある音は使わない）
    };
    if (ctx.state === 'running') go(); else { const r = ctx.resume?.(); if (r && r.then) r.then(go, go); }
  };
  A.exitSfx = () => { if (ready()) burst(ctx.currentTime + 0.02, 1800, 1, 0.7, 0.12, 'bandpass', 300); };
  A.wordChime = () => { if (ready()) { const t = ctx.currentTime + 0.02; bell(t, 1568, 0.05, 1.8); bell(t + 0.12, 2093, 0.04, 2); } };
  A.setHold = (h) => { holdDuck = h ? 0.12 : 1; applyRain(); };

  // ---- 毎フレーム: 見ている看板のうなりを大きくする ----
  A.update = (list) => {
    if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime;
    list.forEach((s, i) => {
      const h = hums[i]; if (!h) return;
      const v = listOpen || !on ? 0 : s.on * s.flick * (0.007 + 0.04 * s.focus);
      h.g.gain.setTargetAtTime(v, t, 0.04); h.pan.pan.setTargetAtTime(clamp(Math.sin(s.rel) * 0.8, -0.8, 0.8), t, 0.1);
    });
  };
  const applyRain = () => { if (rainG) rainG.gain.setTargetAtTime((listOpen ? 0.35 : 0.5) * holdDuck, ctx.currentTime, 0.25); };
  A.setList = (v) => {   // 作品一覧の間は、雨を遠くし、うなりを止める
    listOpen = v; if (!ctx) return; applyRain();
    if (v) hums.forEach((h) => h.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1));
  };

  // ---- 入り口: Enterボタンの操作の中で呼ぶ ----
  A.init = (signCount, wantOn) => {
    if (!ctx) { let ok = false; try { ok = build(signCount); } catch (e) { console.warn('audio build failed', e); } if (!ok) { try { ctx?.close?.(); } catch (_) { /* 閉じられなくても続ける */ } ctx = null; return; } }
    A.setOn(wantOn);
  };
  A.setOn = (v) => {   // 音のオン・オフ。オフでも止めずに「音量0」にするだけ（iPhoneは止めると戻りにくいため）
    on = v; if (!ctx) return;
    const ramp = (to, sec) => { const t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(to, t + sec); };
    if (v) {
      const go = () => { if (on) ramp(0.9, 0.5); };
      if (ctx.state === 'running') go(); else { const r = ctx.resume?.(); if (r && r.then) r.then(go, go); else go(); }
    } else ramp(0, 0.25);
  };
  // 戻ってきたとき・別アプリから戻ったとき: 音が止まったままなら、次に触った瞬間に再開する（iPhoneは操作がないと再開できない）
  const unlock = () => { if (ctx && on && ctx.state !== 'running') ctx.resume?.(); };
  ['pointerdown', 'touchend', 'keydown'].forEach((ev) => document.addEventListener(ev, unlock, true));
  document.addEventListener('visibilitychange', () => {   // 見えない間は音を止める
    if (!ctx) return;
    if (document.hidden) ctx.suspend?.(); else if (on) ctx.resume?.();
  });
  A.debug = () => ({ state: ctx?.state, master: master?.gain.value, on, listOpen });   // 確認用
  // 音のどこかで失敗しても、サイトの操作は止めない
  for (const k of Object.keys(A)) if (typeof A[k] === 'function') { const f = A[k]; A[k] = (...a) => { try { return f(...a); } catch (e) { console.warn('audio:', k, e); } }; }
  return A;
}
