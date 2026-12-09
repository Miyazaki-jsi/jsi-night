// 作品の紹介動画（スマホ画面の短いループ動画）を、自動で撮る道具。
// 使い方:  node tools/record.mjs tools/recipes/hint-hirake.json
//   - まっさらな Chrome（記録・ログインなし）で、スマホの大きさ(360x640)でアプリを開く
//   - 指でタップする動きを自動でやって、その画面を動画（mp4）と、最初の1枚（jpg）にする
//   - 必要なもの: Google Chrome、ffmpeg（どちらもこのMacに入っている）
// レシピ（recipes/*.json）の steps:
//   { "wait": ミリ秒 } / { "click": "ボタンの文字" } / { "clickAt": [x, y] } / { "scroll": [下に動かす量, ミリ秒] }
//   { "clickSel": "CSS", "nth": 0 } または { "clickSel": "CSS", "random": true } セレクタで押す
//   { "expect": "文字" } 画面にその文字が出ていなければ失敗して終了（やり直し用）
//   { "eval": "JSの式" } 結果を表示（確認用）
//   { "start": true } ここから録画を始める / { "stop": true } ここで録画を終える / { "snap": "ファイル名.png" } 確認用の1枚
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const W = cfg.width || 360, H = cfg.height || 640, DSF = cfg.scale || 2;
const outDir = path.resolve(path.dirname(process.argv[2]), cfg.outDir || '../../assets');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'jsi-rec-'));
const PORT = 9300 + Math.floor(Math.random() * 400);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(work, 'profile')}`,
  '--no-first-run', '--no-default-browser-check', '--mute-audio', '--hide-scrollbars', '--disable-gpu-vsync', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
const cleanup = () => { try { chrome.kill('SIGKILL'); } catch (_) { /* すでに終わっている */ } };
process.on('exit', cleanup);

let target;
for (let i = 0; i < 60; i++) {
  try { const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); target = list.find((t) => t.type === 'page'); if (target) break; } catch (_) { /* まだ起動中 */ }
  await sleep(250);
}
if (!target) { console.error('Chrome に接続できませんでした'); process.exit(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const pending = new Map(), handlers = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { const { res, rej } = pending.get(d.id); pending.delete(d.id); d.error ? rej(new Error(d.error.message)) : res(d.result); }
  else if (d.method && handlers.has(d.method)) handlers.get(d.method)(d.params);
};
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const on = (ev, fn) => handlers.set(ev, fn);
const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.value;

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DSF, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' });

// 録画（画面が変わるたびに1枚ずつ届く）
const frames = []; let recording = false; const fdir = path.join(work, 'frames'); fs.mkdirSync(fdir);
on('Page.screencastFrame', async (p) => {
  if (recording) { const f = path.join(fdir, String(frames.length).padStart(5, '0') + '.jpg'); fs.writeFileSync(f, Buffer.from(p.data, 'base64')); frames.push({ f, t: p.metadata.timestamp }); }
  try { await send('Page.screencastFrameAck', { sessionId: p.sessionId }); } catch (_) { /* 終了中 */ }
});

const rippleJs = (x, y) => `(()=>{const d=document.createElement('div');d.style.cssText='position:fixed;z-index:2147483647;pointer-events:none;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.55);border:2px solid rgba(255,255,255,.9);transform:scale(.4);opacity:1;transition:transform .32s ease-out,opacity .45s ease-out';document.body.appendChild(d);requestAnimationFrame(()=>requestAnimationFrame(()=>{d.style.transform='scale(1.15)';d.style.opacity='0'}));setTimeout(()=>d.remove(),700)})()`;
async function tap(x, y) {
  await evalJs(rippleJs(x, y));
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await sleep(70);
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
// 文字でボタンを探す（いちばん内側の、見えている要素）
const findJs = (text) => `(()=>{const t=${JSON.stringify(text)};let best=null,bd=1e9;for(const e of document.querySelectorAll('button,a,[role=button],div,span,label,li')){const s=(e.innerText||'').trim();if(!s||!s.includes(t))continue;const r=e.getBoundingClientRect();if(r.width<8||r.height<8||r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth)continue;const area=r.width*r.height;if(area<bd){bd=area;best=r}}return best?[best.left+best.width/2,best.top+best.height/2]:null})()`;

await send('Page.navigate', { url: cfg.url });
await sleep(cfg.loadMs || 3500);
let t0 = null;
for (const st of cfg.steps) {
  if (st.wait) await sleep(st.wait);
  if (st.start) { await send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W * DSF, maxHeight: H * DSF, everyNthFrame: 1 }); recording = true; await sleep(200); }
  if (st.click) {
    let pos = null; for (let i = 0; i < 20 && !pos; i++) { pos = await evalJs(findJs(st.click)); if (!pos) await sleep(250); }
    if (!pos) { console.error('見つかりません:', st.click); } else { await tap(pos[0], pos[1]); }
  }
  if (st.clickSel) {   // CSSセレクタで探す。"random": true なら、見えている中からランダムに1つ
    const pos = await evalJs(`(()=>{const els=[...document.querySelectorAll(${JSON.stringify(st.clickSel)})].filter(e=>{const r=e.getBoundingClientRect();return r.width>8&&r.height>8});if(!els.length)return null;const e=els[${st.random ? 'Math.floor(Math.random()*els.length)' : (st.nth || 0)}];e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
    await sleep(120); if (!pos) console.error('見つかりません:', st.clickSel); else await tap(pos[0], pos[1]);
  }
  if (st.clickAt) await tap(st.clickAt[0], st.clickAt[1]);
  if (st.scroll) {
    const [dy, ms] = st.scroll; const steps = Math.max(1, Math.round(ms / 16));
    for (let i = 0; i < steps; i++) { await evalJs(`(()=>{const e=document.scrollingElement;const t=${dy / steps};e.scrollTop+=t;for(const el of document.querySelectorAll('*')){if(el.scrollHeight>el.clientHeight+20&&getComputedStyle(el).overflowY.match(/auto|scroll/)&&el.clientHeight>300)el.scrollTop+=t}})()`); await sleep(16); }
  }
  if (st.expect) { const ok = await evalJs(`document.body.innerText.includes(${JSON.stringify(st.expect)})`); if (!ok) { console.error('期待した文字が出ませんでした:', st.expect); cleanup(); process.exit(3); } }
  if (st.eval) console.log('eval:', JSON.stringify(await evalJs(st.eval)));
  if (st.snap) { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(work, st.snap), Buffer.from(r.data, 'base64')); console.log('snap:', path.join(work, st.snap)); }
  if (st.stop) { recording = false; await send('Page.stopScreencast'); }
}
if (recording) { recording = false; await send('Page.stopScreencast'); }
ws.close(); cleanup();

if (!frames.length) { console.error('録画できた画面がありません'); process.exit(1); }
// 1枚ごとの長さを、次の画面が来るまでの時間から決めて、動画にする
const list = path.join(work, 'list.txt'); let txt = '';
frames.forEach((fr, i) => { const dur = i < frames.length - 1 ? Math.max(0.016, frames[i + 1].t - fr.t) : (cfg.lastMs || 600) / 1000; txt += `file '${fr.f}'\nduration ${dur.toFixed(4)}\n`; });
txt += `file '${frames[frames.length - 1].f}'\n`; fs.writeFileSync(list, txt);
fs.mkdirSync(outDir, { recursive: true });
const mp4 = path.join(outDir, cfg.name + '.mp4'), poster = path.join(outDir, cfg.name + '-poster.jpg');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `fps=30,scale=${W}:${H}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-crf', String(cfg.crf || 27), '-preset', 'slow', '-movflags', '+faststart', '-an', mp4]);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', frames[Math.min(frames.length - 1, cfg.posterFrame || 0)].f, '-vf', `scale=${W}:${H}`, '-q:v', '3', poster]);
console.log('できました:', mp4, `(${(fs.statSync(mp4).size / 1024).toFixed(0)} KB, ${frames.length}枚)`);
console.log('確認用の作業フォルダ:', work);
