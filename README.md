# AIお悩み相談室

ブラウザの中だけで動く小規模LLMに、悩みを話せる相談室です。サーバーもAPIキーも要りません。GitHub Pagesに置くだけで動きます。

## 公開のしかた

1. GitHubで新しいリポジトリを作る(無料プランではPublic)。
2. このフォルダの**中身**を、リポジトリの一番上の階層にアップロードする(`index.html`が一番上に来るように)。
3. リポジトリの Settings → Pages → Source で「Deploy from a branch」を選び、`main` と `/ (root)` を指定して保存する。
4. 数分後に `https://ユーザー名.github.io/リポジトリ名/` で開ける。

ビルドは不要です。

## 手元で動かす

`index.html`を直接開いても動きません。このフォルダで次を実行し、`http://localhost:8000` を開いてください。

```
python3 -m http.server 8000
```

## 動く環境

WebGPUが使えるブラウザ(最新版のChrome、Edge、Safari)が必要です。対応するモデルの型(f16 / f32)は自動で選びます。

| 選択肢 | モデル | 取りよせる量(目安) | GPUメモリ(目安) |
| --- | --- | --- | --- |
| かるい | LFM2.5 1.2B Instruct | 約0.7GB | 約1GB |
| ふつう | Gemma 2 2B JPN | 約1.5GB | 約2〜2.5GB |
| あたらしめ | Qwen3.5 2B | 約1.1GB | 約2.3〜2.6GB |

「かるい」と「あたらしめ」の量はパラメータ数からの概算です。スマホでは「かるい」、パソコンでは「ふつう」が最初に選ばれます。取りよせたデータは端末に残り、次からはすぐ始まります。

## 直す場所

| ファイル | 内容 |
| --- | --- |
| `config.js` | モデル、AIの話し方(プロンプト)、返事の長さ、最初の話題 |
| `safety.js` | 危険な言葉の見分け、用意した返事、相談窓口の一覧 |
| `style.css` | 色や配置 |
| `index.html` | 画面の文章、部屋の絵 |
| `app.js` / `worker.js` | 動作 |

見出しのフォントは、使っている文字だけを抜き出したものです。見出しを書きかえて新しい漢字を使うと、その字だけ別の書体になります。

## 安全のしくみ

小規模LLMは、深刻な相談に安定して応じられません。そのため次のようにしています。

- 自殺、自傷、虐待、摂食障害、加害、服薬量などの言葉があると、LLMに渡さず、用意した文章と窓口を出す。
- LLMの返事に出てきた電話番号とURLは、作り話のおそれがあるため消す。
- 相談窓口のボタンはいつも画面に出す。

言葉の一致で見分けているので、見落としは必ずあります。公開したあとも、**窓口の番号と受付時間を定期的に確認**してください(最終確認: 2026年12月26日)。

- [厚生労働省 まもろうよ こころ](https://www.mhlw.go.jp/mamorouyokokoro/soudan/tel/index.html)
- [警察庁 犯罪被害者等に関する相談先一覧](https://www.npa.go.jp/hanzaihigai/whitepaper/2026/zenbun/part3_siryo/siryo-10.html)

## ライセンス

- WebLLM 0.2.89: Apache License 2.0(`vendor/LICENSE-web-llm.txt`)。`vendor/web-llm.min.js`は、必要な部分をesbuildでまとめたものです。
- Klee One: SIL Open Font License 1.1(`fonts/OFL-KleeOne.txt`)
- モデルは利用者の端末がHugging Faceから直接取りよせます。それぞれの利用条件(Gemma Terms of Use、LFM Open License、Qwenのライセンス)を確認してください。LFM Open Licenseには、年間売上1,000万ドルを超える組織の商用利用に制限があります。
