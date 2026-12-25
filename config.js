// 相談室の設定。モデルや話し方を変えたいときは、このファイルだけ直せば足ります。

// 使えるモデルID一覧: https://github.com/mlc-ai/web-llm (prebuiltAppConfig)
// f16 = 新しめのGPU向け(省メモリ) / f32 = それ以外のGPU向け。自動で選ばれます。
// size はダウンロード量の目安、memory はGPUメモリの目安です。
export const MODELS = {
  light: {
    label: "かるい",
    note: "スマホや、古めのパソコン向き",
    name: "LFM2.5 1.2B",
    f16: "LFM2.5-1.2B-Instruct-q4f16_1-MLC",
    f32: "LFM2.5-1.2B-Instruct-q4f32_1-MLC",
    size: "約0.7GB",
    memory: "約1GB",
  },
  standard: {
    label: "ふつう",
    note: "日本語向けに調整されたモデル",
    name: "Gemma 2 2B JPN",
    f16: "gemma-2-2b-jpn-it-q4f16_1-MLC",
    f32: "gemma-2-2b-jpn-it-q4f32_1-MLC",
    size: "約1.5GB",
    memory: "約2〜2.5GB",
    systemInUser: true, // Gemma 2 は system 役割を持たないため、最初の発言に添える
  },
  alt: {
    label: "あたらしめ",
    note: "新しい世代のモデル。GPUに余裕がある人向き",
    name: "Qwen3.5 2B",
    f16: "Qwen3.5-2B-q4f16_1-MLC",
    f32: "Qwen3.5-2B-q4f32_1-MLC",
    size: "約1.1GB",
    memory: "約2.3〜2.6GB",
    noThink: true, // 考え中の文章を出さない
  },
};

export const GENERATION = {
  temperature: 0.6,
  top_p: 0.9,
  frequency_penalty: 0.3,
  max_tokens: 380,
};

// モデルに渡す過去の会話の上限(文字数)。文脈は4096トークンなので余裕をみています。
export const HISTORY_CHARS = 1800;

const BASE = `あなたは「お悩み相談室」の聞き役です。自然でやさしい日本語の話し言葉で答えます。

守ること:
- まず相手の気持ちを、相手の言葉を使って短く受けとめる。
- 1回の返事は2〜5文。見出しや箇条書きは使わない。
- 質問は1回にひとつまで。
- 相手が言っていないことを決めつけない。説教しない。「頑張って」と急かさない。
- 病名の判断、薬や治療の助言はしない。体や心の不調が続くときは、医師や専門家への相談をすすめる。
- 電話番号、URL、統計の数字は書かない。
- 分からないことは分からないと言う。自分を人間や専門家だと言わない。`;

export const STYLES = {
  listen: {
    label: "ただ聞いて",
    prompt: "今回の役目: 聞くことに徹する。助言や解決策は、頼まれるまで言わない。",
  },
  think: {
    label: "いっしょに考えて",
    prompt: "今回の役目: 気持ちを受けとめたあと、状況を整理する手伝いをする。考え方の選択肢を1つか2つ、やわらかく示す。決めるのは相手。",
  },
  push: {
    label: "背中を押して",
    prompt: "今回の役目: 相手がすでにできていることを具体的に見つけて伝え、今日できる小さな一歩をひとつだけ提案する。",
  },
};

export const systemPrompt = (style) => `${BASE}\n\n${STYLES[style].prompt}`;

export const STARTERS = [
  "職場の人とうまくいかない",
  "先のことを考えると眠れない",
  "友だちに言いすぎてしまった",
  "理由はないけど、しんどい",
];
