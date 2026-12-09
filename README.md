**English** · [日本語](#日本語)

# JSI NIGHT

A quiet rainy night in Japan, lit only by kanji neon signs. Look around, tap a sign, and walk into a small shop of free tools, games and lessons for learning Japanese.

**Play it:** https://jsi-night.pages.dev/
**Made by:** Miyazaki — [JAPANESE SUPER IMMERSION on YouTube](https://youtube.com/@jsi55)

## What it is

JSI NIGHT is the front door to the apps and study materials from the JAPANESE SUPER IMMERSION channel. Everything is free to start.

- **学 LEARN** — lessons and study packs
- **遊 GAMES** — games
- **具 TOOLS** — small tools
- **裏 SOURCE** — how this site is made (you are here, in a way)

The fourth sign is hidden. Turn around, look down at the puddle, and tap what you see there.

## How to play

1. Press **Enter** (sound starts after that).
2. Drag to look around. Pinch or scroll to zoom. On a keyboard: arrow keys to look, `+` / `-` to zoom, `Esc` to go back.
3. Tap a sign to walk into its shop and open the works inside.
4. Press and hold the rain. It stops, and the drops spell a Japanese word with reading and English.
5. Tap the ground for ripples.

## Built with

- [three.js](https://threejs.org/) (r170, bundled in `vendor/`) — the only dependency
- Plain HTML, CSS and JavaScript (ES modules). No build step, no server, no database
- Everything you see is drawn in code: the sky, wet ground, rain, building lines, neon tubes and reflections. **No AI images, no photos, no 360° panoramas**
- Sound is synthesized in the browser with the Web Audio API (rain, neon hum, jazz-like BGM, sound effects). No audio files
- Kanji neon tubes are built from the outlines of Source Han Serif JP Bold (SIL OFL 1.1)
- The page adapts to the device: it lowers rain and reflection quality on weak phones, respects "reduce motion", and works with a keyboard
- No analytics, no cookies, no tracking. Click events go to a single function (`src/track.js`) that does nothing by default

## Run it on your computer

```bash
git clone <this repository>
cd <this repository>
python3 tools/serve.py        # then open http://127.0.0.1:8777/
```

To test on a phone on the same Wi-Fi: `python3 tools/serve.py 8777 lan`, then open `http://<your Mac's IP>:8777/` on the phone.

Add `?debug` to the URL for developer info, and `?fresh` to replay the first-visit animations.

## Make your own shop

All content lives in one file: `config/works.js` (commented in Japanese and English-friendly).

- Add a work: add one entry to `WORKS`. Set `sign` to the sign it belongs to.
- Add a sign: add one entry to `SIGNS` (kanji, label, angle, color). A hidden sign (`hidden: true`) appears only as a reflection in the puddle.
- New kanji need outline data: `python3 tools/build-glyphs.py <font.otf> 遊 学 具 裏 <new kanji>` (needs `fonttools`).
- Works with a `url` of `null` show "Coming soon".

## Credits and licenses

- three.js — MIT License (`vendor/three.LICENSE`)
- Source Han Serif JP — SIL Open Font License 1.1, © Adobe (`vendor/SourceHanSerif.LICENSE.txt`)
- Code: **License to be decided by the author** (MIT suggested)
- The works shown in the shops are separate apps by the same author; their code is not part of this repository.

## Links

- JAPANESE SUPER IMMERSION (YouTube): https://youtube.com/@jsi55
- JSI NIGHT: https://jsi-night.pages.dev/

---

# JSI NIGHT（ジェーエスアイ・ナイト）

雨の夜、漢字のネオン看板だけが光る街です。見回して、看板をタップすると、日本語を学ぶための無料のツール・ゲーム・レッスンのお店に入れます。

**遊ぶ：** https://jsi-night.pages.dev/
**作った人：** Miyazaki — [JAPANESE SUPER IMMERSION（YouTube）](https://youtube.com/@jsi55)

## これは何？

JAPANESE SUPER IMMERSION チャンネルのアプリや学習教材への入口です。最初はすべて無料で使えます。

- **学 LEARN** — レッスン・学習パック
- **遊 GAMES** — ゲーム
- **具 TOOLS** — 小さな道具
- **裏 SOURCE** — このサイトの作り方（いま見ているこの場所への入口）

4つ目の看板は隠れています。振り返って、水たまりを見下ろして、そこに見えるものをタップしてください。

## 遊び方

1. **Enter** を押します（音はそのあとから鳴ります）。
2. ドラッグで見回します。ピンチかスクロールで拡大・縮小。キーボードなら矢印キーで見回し、`+` `-` で拡大・縮小、`Esc` で戻ります。
3. 看板をタップすると、その看板のお店に入って、中の作品が開きます。
4. 雨を長押しすると、雨が止まって、雨粒が日本語の単語（読み・英語つき）の形になります。
5. 地面をタップすると、水の波紋が広がります。

## 使っている技術

- [three.js](https://threejs.org/)（r170・`vendor/` に同梱）だけで動きます
- ふつうの HTML・CSS・JavaScript（ES modules）。ビルド作業もサーバーもデータベースもありません
- 見えているものは全部コードで描いています：空・濡れた地面・雨・建物の線・ネオン管・映り込み。**AI画像・写真・360度素材は使っていません**
- 音はブラウザの中で合成しています（Web Audio API。雨・ネオンのうなり・ジャズ風BGM・効果音）。音声ファイルはありません
- 看板の漢字は、源ノ明朝 JP Bold の文字の輪郭から作っています（SIL OFL 1.1）
- 端末に合わせて、弱いスマホでは雨と映り込みの品質を自動で下げます。「動きを減らす」設定やキーボード操作にも対応しています
- アクセス解析・クッキー・追跡はありません。クリックの記録は1つの関数（`src/track.js`）に集めてあり、初期状態では何もしません

## 自分のパソコンで動かす

```bash
git clone <このリポジトリ>
cd <このリポジトリ>
python3 tools/serve.py        # http://127.0.0.1:8777/ を開く
```

同じWi-Fiのスマホで試すとき：`python3 tools/serve.py 8777 lan` を実行し、スマホで `http://<MacのIPアドレス>:8777/` を開きます。

URLの最後に `?debug` をつけると開発用の情報が出ます。`?fresh` をつけると、はじめて来た人の演出をもう一度見られます。

## 自分のお店を作る

中身は全部 `config/works.js` 1つに入っています（日本語コメントつき）。

- 作品を増やす：`WORKS` に1項目足します。`sign` に、置きたい看板のIDを入れます。
- 看板を増やす：`SIGNS` に1項目足します（漢字・英語ラベル・角度・色）。`hidden: true` の看板は、水たまりの映り込みにだけ見えます。
- 新しい漢字には線データが要ります：`python3 tools/build-glyphs.py <フォント.otf> 遊 学 具 裏 <新しい漢字>`（`fonttools` が必要）。
- `url` が `null` の作品は「Coming soon」と表示されます。

## クレジットとライセンス

- three.js — MIT License（`vendor/three.LICENSE`）
- 源ノ明朝 JP — SIL Open Font License 1.1、© Adobe（`vendor/SourceHanSerif.LICENSE.txt`）
- コード：**ライセンスは作者が決めます**（MIT を提案）
- お店に並んでいる作品は、同じ作者の別のアプリです。そのコードはこのリポジトリには含まれません。

## リンク

- JAPANESE SUPER IMMERSION（YouTube）：https://youtube.com/@jsi55
- JSI NIGHT：https://jsi-night.pages.dev/
