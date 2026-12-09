// 店の中の作品一覧。読みやすさ最優先の、平らな画面。
import { SETTINGS, SIGNS, WORKS } from '../config/works.js';
import { track } from './track.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// 見えている動画だけ再生する（電池と通信を使いすぎない）
const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => {
  for (const e of es) { const v = e.target; if (e.isIntersecting && !reduceMotion()) { if (!v.src) v.src = v.dataset.src; v.play?.().catch(() => {}); } else v.pause?.(); }
}, { threshold: 0.35 }) : null;

// iPhone の枠。中でアプリが動いて見える
function phone(w) {
  const ph = el('div', 'phone'); ph.setAttribute('aria-hidden', w.video ? 'false' : 'true');
  const scr = el('div', 'screen');
  const poster = w.poster || w.image;
  if (w.video && !reduceMotion() && io) {
    const v = el('video'); v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'none';
    if (poster) v.poster = poster; v.dataset.src = w.video; v.setAttribute('aria-label', w.imageAlt || w.name); io.observe(v); scr.append(v);
  } else if (poster) { const img = el('img'); img.src = poster; img.alt = w.imageAlt || ''; img.loading = 'lazy'; img.decoding = 'async'; scr.append(img); }
  ph.append(el('i', 'notch'), scr);
  return ph;
}

function card(w) {
  const c = el('article', 'card' + (w.featured ? ' featured' : ''));
  c.dataset.work = w.id;
  const t = w.thumb || { title: w.name, catch: w.ja || '', bg: '#222', ink: '#fff' };
  const thumb = el('div', 'thumb'); thumb.style.background = t.bg; thumb.style.color = t.ink;
  const tx = el('div', 'tt');
  tx.append(el('p', 'ttl', esc(t.title).replace(/\n/g, '<br>')), el('p', 'cat', esc(t.catch || '')));
  thumb.append(tx, phone(w));
  if (w.featured) thumb.append(el('span', 'badge', 'Featured · おすすめ'));
  const body = el('div', 'body');
  body.append(el('h3', 'name', esc(w.name)));
  body.append(el('p', 'en', esc(w.en)));
  body.append(el('p', 'ja', esc(w.ja)));
  if (w.langs?.length) body.append(el('ul', 'langs', w.langs.map((l) => `<li>${esc(l)}</li>`).join('')));
  if (w.note) body.append(el('p', 'note', esc(w.note)));
  c.append(thumb, body);
  if (w.url) {
    const a = el('a', 'bar-open', `<span class="kind">${esc(w.kind || 'WEB APP')}</span><span class="go"><span class="en">${esc(w.cta || 'Open')}</span><span class="ja">${esc(w.ctaJa || '開く')}</span><span class="arr" aria-hidden="true">→</span></span>`);
    a.href = w.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.addEventListener('click', () => track('work_open', { work: w.id }));
    c.append(a);
  } else {
    c.append(el('span', 'bar-open soon', `<span class="kind">${esc(w.kind || 'WEB APP')}</span><span class="go"><span class="en">Coming soon</span><span class="ja">近日公開</span></span>`));
  }
  return c;
}

// 部屋にはじめて入ったときだけ、漢字が蛍光灯のようにつく。[つく秒, 消える秒, 明るさ]（最後は点きっぱなし）
const TUBE_T = 2.4;
const TUBE = [[0.30, 0.36, 0.55], [0.62, 0.66, 0.4], [0.80, 0.90, 0.8], [1.02, 1.06, 0.5], [1.18, TUBE_T, 1]];
const ROOM_WAIT = 1.0;   // 部屋に入ってから、漢字がつき始めるまでの待ち（秒）
const FRESH = location.search.includes('fresh');

export function createList({ onBack, onShowAll, onShowSign, onLight }) {
  const root = document.getElementById('list');
  const inner = el('div', 'list-inner'); root.append(inner);

  function render(signId) {
    io?.disconnect(); inner.replaceChildren();
    const head = el('header', 'list-head');
    const back = el('button', 'btn btn-small back', '<span aria-hidden="true">←</span><span class="en">Back</span><span class="ja">戻る</span>');
    back.type = 'button'; back.addEventListener('click', () => onBack?.());
    head.append(back);
    inner.append(head);
    const nWorks = signId ? WORKS.filter((w) => w.sign === signId).length : WORKS.length;
    if (!signId) inner.append(el('p', 'count', `${nWorks} works<span class="ja">${nWorks}作品</span>`));

    const groups = signId ? SIGNS.filter((s) => s.id === signId) : SIGNS;
    const title = signId
      ? null
      : el('h2', 'all-title', '<span class="en">All works</span><span class="ja">作品一覧</span>');
    if (title) inner.append(title);
    for (const s of groups) {
      const works = WORKS.filter((w) => w.sign === s.id);
      if (!works.length && !signId) continue;   // 作品がない看板は、All works には出さない
      const sec = el('section', 'group ' + s.color);
      sec.setAttribute('aria-label', `${s.kanji} ${s.label}`);
      sec.append(el('h2', 'sign-title', `<span class="k" lang="ja">${esc(s.kanji)}</span><span class="l">${esc(s.label)}</span>`));
      if (!works.length) sec.append(el('p', 'empty', '<span class="en">Coming soon</span><span class="ja">準備中</span>'));
      const grid = el('div', 'cards');
      works.forEach((w) => grid.append(card(w)));
      sec.append(grid);
      inner.append(sec);
    }
    if (signId) {
      const more = el('button', 'btn btn-small more', '<span class="en">See all works</span><span class="ja">ぜんぶの作品</span>');
      more.type = 'button'; more.addEventListener('click', () => onShowAll?.());
      inner.append(more);
    }
    // 足もと: YouTube への道（押し売りにしない小さなリンク）と出典
    const foot = el('footer', 'list-foot');
    const links = el('div', 'foot-links');
    const yt = el('a', 'foot-link', '<span class="en">More on YouTube</span><span class="ja">YouTubeで見る</span>');
    yt.href = SETTINGS.youtubeUrl; yt.target = '_blank'; yt.rel = 'noopener noreferrer';
    yt.addEventListener('click', () => track('youtube_footer'));
    links.append(yt);
    if (SETTINGS.kofiUrl) {
      const k = el('a', 'foot-link', '<span class="en">Support on Ko-fi</span><span class="ja">応援する</span>');
      k.href = SETTINGS.kofiUrl; k.target = '_blank'; k.rel = 'noopener noreferrer';
      k.addEventListener('click', () => track('kofi_footer'));
      links.append(k);
    }
    foot.append(links);
    foot.append(el('p', 'credit', `${esc(SETTINGS.siteName)} · ${esc(SETTINGS.channelName)} · by Miyazaki<br>Sign lettering: Source Han Serif JP Bold © Adobe (SIL OFL 1.1) · 3D: three.js (MIT)`));
    inner.append(foot);
    root.scrollTop = 0;
    lightRoom();
  }

  // 漢字を、最初から「消えた状態」にしておき、タイマーでパチパチ点ける（アニメーション機能に頼らない＝どの端末でも同じに動く）
  let tubeTimers = [];
  const clearTube = () => { tubeTimers.forEach(clearTimeout); tubeTimers = []; };
  function lightRoom() {
    clearTube();
    let seen = false; try { seen = !FRESH && localStorage.getItem('jsi-room-lit') === '1'; } catch (_) { /* 読めなくても続ける */ }
    if (seen || reduceMotion()) return;
    const ks = [...inner.querySelectorAll('.sign-title .k')]; if (!ks.length) return;
    try { localStorage.setItem('jsi-room-lit', '1'); } catch (_) { /* 保存できなくても続ける */ }
    const offs = ks.map((_, i) => ROOM_WAIT + i * 0.45);   // 部屋が見えてから、しばらく消えたまま待つ
    ks.forEach((k, i) => {
      const glow = getComputedStyle(k).textShadow;
      const set = (lv) => { k.style.transition = 'none'; k.style.opacity = String(lv); k.style.textShadow = lv > 0.1 ? glow : 'none'; };
      set(0.06);                                                    // まず消す（最初の1コマから消えている）
      TUBE.forEach(([a, b, lv], j) => {
        tubeTimers.push(setTimeout(() => set(lv), (offs[i] + a) * 1000));
        if (j < TUBE.length - 1) tubeTimers.push(setTimeout(() => set(0.06), (offs[i] + b) * 1000));
      });
      tubeTimers.push(setTimeout(() => { k.style.opacity = ''; k.style.textShadow = ''; k.style.transition = ''; }, (offs[i] + TUBE_T) * 1000));   // 最後は、ふだんの見た目に戻す
    });
    onLight?.(TUBE.map(([a, b]) => [a, b]), offs);
  }

  return {
    open(signId) { render(signId); root.hidden = false; requestAnimationFrame(() => root.classList.add('show')); document.body.classList.add('in-list'); setTimeout(() => back_focus(), 60); },
    close() { clearTube(); root.classList.remove('show'); document.body.classList.remove('in-list'); setTimeout(() => { if (!root.classList.contains('show')) root.hidden = true; }, 450); },
    get isOpen() { return root.classList.contains('show'); },
  };
  function back_focus() { root.querySelector('.back')?.focus({ preventScroll: true }); }
}
