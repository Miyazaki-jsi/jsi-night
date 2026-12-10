// =====================================================================
//  JSI NIGHT 設定ファイル
//  ここだけ直せば、作品や看板を増やせます（コードは触らなくてOK）。
// =====================================================================

// ---------- サイト全体の設定 ----------
export const SETTINGS = {
  siteName: 'JSI NIGHT',            // 仮の名前（あとで変えてOK）
  channelName: 'JAPANESE SUPER IMMERSION',
  youtubeUrl: 'https://youtube.com/@jsi55',
  kofiUrl: '',                      // 支援ページ(Ko-fi)のURL。空欄の間はボタンを出さない
  entryEffect: 'unravel',           // 入店の演出（開発中だけ切替）: 'unravel'=ほどける / 'shatter'=割れる / 'noren'=のれん
  entryBreakSeconds: 2.4,           // 入店の演出①: 漢字がほどけて入口の形になるまでの長さ（秒）。長いほどゆっくり崩れる
  entryDoorSeconds: 0.9,            // 入店の演出②: 入口に吸い込まれるところの長さ（秒）。2回目以降はどちらも半分
  glitchEvery: [3, 8],              // 看板が「ビビビ」と電光切れみたいになる間隔（秒の最短・最長）。数字を小さくすると増える
  soundDefault: true,               // 最初から音ありにするか
};

// ---------- 看板 ----------
// 看板を増やすとき: 下に1項目足すだけ。
//   kanji   : 看板の漢字（1文字なら大きく、2文字以上は縦に並ぶ）
//             ※新しい漢字は `python3 -I tools/build-glyphs.py <otf> 漢 字` で線データを作る（README参照）
//   label   : 漢字の下に出す小さな英語
//   angle   : 正面(学)から何度ずらすか。+は左、-は右（横画面のとき。縦画面は自動で少し狭める）
//   color   : 'vermilion'（朱色）か 'white'（白）。朱色は一番押したい看板だけ
//   size    : 漢字1文字の高さ(m)。省略すると自動
// 並び順は「正面→左→右」を見て決めています。
export const SIGNS = [
  { id: 'learn', kanji: '学',   label: 'LEARN', angle: 0,   color: 'vermilion' },
  { id: 'play',  kanji: '遊',   label: 'GAMES', angle: 64,  color: 'white' },
  { id: 'tools', kanji: '具', label: 'TOOLS', angle: -64, color: 'white' },
  // 裏: 真後ろ(180度)。空中には見えず、地面の水たまりにだけ映る。見えない看板の場所をタップすると「裏の部屋」に入る
  { id: 'ura',   kanji: '裏',   label: 'SOURCE', angle: 180, color: 'white', hidden: true, fixed: true, size: 2.6, distScale: 1.55, entry: 'dive' },
];
export const FRONT_SIGN = 'learn';   // 最初に正面に見える看板

// ---------- 作品 ----------
// 作品を増やすとき: 下に1項目足すだけ。
//   sign     : どの看板の店に置くか（上の id）
//   name     : 作品名
//   thumb    : サムネの左の文字（title は \n で改行）・キャッチ・背景・文字色
//   video / poster : iPhone枠の中で動く紹介動画と、動く前・動きを減らす設定のときの1枚（なければ image を使う）
//   image    : 実際の画面の画像（assets/ に置く）。imagePos で見せる位置を調整（例 '50% 0%'=上、'50% 60%'=中ほど）
//   en       : 英語の1行説明
//   ja       : 小さな日本語
//   langs    : 対応言語（確認できたものだけ書く）
//   url      : 公開URL。null か空なら「Coming soon」でリンクなし
//   featured : true なら一番目立たせる
//   note     : 補足（例: 有料版あり）
export const WORKS = [
  {
    id: 'jsw',
    sign: 'learn',
    featured: true,
    name: 'Japanese super Words',
    image: 'assets/jsw.jpg',
    thumb: { title: 'Japanese\nsuper Words', catch: '聞いた日本語を、言える形に', bg: 'linear-gradient(135deg,#f6c26b,#e9902f)', ink: '#2a1805' },   // サムネ（左の文字と背景色）
    video: 'assets/jsw-demo.mp4', poster: 'assets/jsw-demo-poster.jpg',   // iPhone枠の中で動く紹介動画（tools/record.mjs で撮る）
    imageAlt: 'The Japanese super Words start screen: "Turn listening into speaking"',
    en: 'Flashcards, roleplay and quizzes that turn the Japanese you hear on the channel into Japanese you can say.',
    ja: '聞いた日本語を、現地で言える形に',
    langs: ['English', '日本語'],
    note: 'Free to start · Paid version available  /  有料版あり',
    url: 'https://japanese-super-words.vercel.app/?from=yt',
    cta: 'Open the app',
    ctaJa: 'アプリを開く',
  },
  {
    id: 'n5-pack',
    sign: 'learn',
    name: 'N5 Guess the Word Study Pack',
    image: 'assets/n5-demo-poster.jpg',
    video: 'assets/n5-demo.mp4', poster: 'assets/n5-demo-poster.jpg',
    thumb: { title: 'N5 Study\nPack', catch: '動画の単語を、12ページで復習', bg: 'linear-gradient(135deg,#f5d6d9,#ee5565)', ink: '#2a1418' },
    imageAlt: 'The N5 Guess the Word Study Pack PDF: answer words, hints, grammar, quizzes',
    en: 'A 12-page study PDF for the N5 Guess the Word video: readings, example sentences, grammar notes, word maps and quizzes.',
    ja: '動画の単語を学べる12ページのPDF（Ko-fi）',
    langs: ['English', '日本語'],
    note: 'Pay what you want  /  金額は自由',
    url: 'https://ko-fi.com/s/b4027c83a6',
    cta: 'Get it on Ko-fi',
    ctaJa: 'Ko-fiで見る',
  },
  {
    id: 'super-learning-sample',
    sign: 'learn',
    name: 'Super Learning PDF (sample)',
    image: 'assets/se-demo-poster.jpg',
    video: 'assets/se-demo.mp4', poster: 'assets/se-demo-poster.jpg',
    thumb: { title: 'Super\nLearning PDF', catch: '動詞10個を、例文つきで', bg: 'linear-gradient(135deg,#3b4658,#1c2330)', ink: '#ffffff' },
    imageAlt: 'A Super Learning PDF page: verbs starting with "se", readings, English and two example sentences each',
    en: 'Free sample worksheet: ten Japanese verbs with readings, English and two example sentences each.',
    ja: '無料サンプル：動詞10個と例文のワークシート',
    langs: ['English', '日本語'],
    note: 'Free PDF  /  無料',
    url: 'assets/super-learning-se-so.pdf',
    cta: 'Open the PDF',
    ctaJa: 'PDFを開く',
  },
  {
    id: 'hint-hirake',
    sign: 'play',
    name: 'Hint Hirake  ヒント開け',
    thumb: { title: 'ヒント開け', catch: '1枚ずつ開いて、国を当てろ', bg: 'linear-gradient(135deg,#3a2a9a,#150f45)', ink: '#ffffff' },
    imageAlt: 'The Hint Hirake start screen: open hints one by one and guess the country',
    en: 'A GeoGuessr clue quiz: open the hints one by one — poles, bollards, road lines — and guess the country.',
    ja: '1枚ずつヒントを開いて、国を当てるクイズ',
    langs: ['日本語'],
    url: 'https://hint-hirake.vercel.app',
  },
  {
    id: 'today-words',
    sign: 'learn',
    name: 'Super Learning with Photos  写真で超学習',
    image: 'assets/tw-demo-poster.jpg',
    video: 'assets/tw-demo.mp4', poster: 'assets/tw-demo-poster.jpg',
    thumb: { title: '写真で\n超学習', catch: '写真から、日本語の単語を拾う', bg: 'linear-gradient(135deg,#f3e9dc,#d9694f)', ink: '#2e211a' },
    imageAlt: 'The Super Learning with Photos start screen: choose photos and learn the Japanese words in them',
    en: 'Pick photos from your phone and see the Japanese words in them, with readings, English and example sentences. Photos never leave your device.',
    ja: '写真をえらぶと、日本語の単語が出ます。写真は送信されません',
    langs: ['English', '日本語'],
    url: 'https://today-words.pages.dev/',
  },
  {
    id: 'share-the-sekai',
    sign: 'tools',
    name: 'SHARE THE SEKAI  世界のどこか。',
    image: 'assets/sekai-demo-poster.jpg',
    video: 'assets/sekai-demo.mp4', poster: 'assets/sekai-demo-poster.jpg',
    thumb: { title: 'SHARE THE\nSEKAI', catch: '世界のどこか。', bg: 'linear-gradient(135deg,#1aa391,#075247)', ink: '#ffffff' },
    imageAlt: 'SHARE THE SEKAI: a list of places found on Street View, with the Street View shown right on the page',
    en: 'Found something odd in GeoGuessr? Paste the Google Maps link and share it. Browse places from around the world, Street View included.',
    ja: 'ジオゲで見つけた場所のリンクを貼るだけ。世界のどこかが一覧で見られます',
    langs: ['English', '日本語'],
    url: 'https://geo-meta-gallery.morning-report.workers.dev/',
    cta: 'Open the site',
    ctaJa: 'サイトを開く',
  },
  {
    id: 'jsi-night-source',
    sign: 'ura',
    kind: 'GITHUB',
    name: 'JSI NIGHT — Source code  このサイトの作り方',
    image: 'assets/ogp.png',
    thumb: { title: 'JSI NIGHT\nsource code', catch: 'このサイトの作り方', bg: 'linear-gradient(135deg,#1b1f27,#07080b)', ink: '#ffffff' },
    imageAlt: 'JSI NIGHT: a rainy night lit only by kanji neon signs',
    en: 'The code behind this site — a rainy night built with three.js only. No servers, no AI images, no tracking.',
    ja: 'このサイトのソースコード。three.jsだけで作った雨の夜です',
    langs: ['English', '日本語'],
    note: 'Free & open source  /  無料・公開',
    url: 'https://github.com/Miyazaki-jsi/jsi-night',
    cta: 'View on GitHub',
    ctaJa: 'GitHubで見る',
  },
  {
    id: 'today-words-source',
    sign: 'ura',
    kind: 'GITHUB',
    name: 'Super Learning with Photos — Source code  写真で超学習の作り方',
    image: 'assets/tw-demo-poster.jpg',
    thumb: { title: 'Photos\nsource code', catch: '写真で超学習の作り方', bg: 'linear-gradient(135deg,#1b1f27,#07080b)', ink: '#ffffff' },
    imageAlt: 'The Super Learning with Photos start screen',
    en: 'In-browser AI that finds Japanese words in your photos — and how we measured its accuracy on 1,000+ photos.',
    ja: '写真から日本語の単語を見つけるAI（ブラウザの中だけで動く）と、1,000枚以上での正解率の測り方',
    langs: ['English', '日本語'],
    note: 'Free & open source  /  無料・公開',
    url: 'https://github.com/Miyazaki-jsi/today-words',
    cta: 'View on GitHub',
    ctaJa: 'GitHubで見る',
  },
];

// ---------------------------------------------------------------------------
// 雨を長押しすると、雨粒が1語の形になる。ふりがな・ローマ字・英語つき。
// 1語ずつ足すだけで増やせる（jp=日本語 / kana=ふりがな / romaji=ローマ字 / en=英語）
// ---------------------------------------------------------------------------
export const WORDS = [
  { jp: '雨',       kana: 'あめ',       romaji: 'ame',        en: 'rain' },
  { jp: '傘',       kana: 'かさ',       romaji: 'kasa',       en: 'umbrella' },
  { jp: '夜',       kana: 'よる',       romaji: 'yoru',       en: 'night' },
  { jp: '灯り',     kana: 'あかり',     romaji: 'akari',      en: 'light, lamp' },
  { jp: '猫',       kana: 'ねこ',       romaji: 'neko',       en: 'cat' },
  { jp: '踏切',     kana: 'ふみきり',   romaji: 'fumikiri',   en: 'railroad crossing' },
  { jp: '水たまり', kana: 'みずたまり', romaji: 'mizutamari', en: 'puddle' },
  { jp: '静けさ',   kana: 'しずけさ',   romaji: 'shizukesa',  en: 'quietness' },
];
