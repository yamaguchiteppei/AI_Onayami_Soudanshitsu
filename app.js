import { MODELS, GENERATION, HISTORY_CHARS, STYLES, STARTERS, systemPrompt } from "./config.js";
import { classify, cleanOutput, LINES, LINE_GROUPS, LOCKED_REPLIES, RESPONSES, OUTPUT_FALLBACK } from "./safety.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* 保存できなくても動く */ } },
};

let lib;            // WebLLM
let engine = null;
let worker = null;
let modelKey;       // 選択中のモデル
let hasF16 = false;
let style = "think";
let history = [];   // モデルに渡す会話だけ。安全対応のやりとりは入れない
let locked = null;  // 安全対応中の種類
let lockedCount = 0;
let run = 0;        // 会話を消したとき、古い返事を捨てるための番号
let loadRun = 0;
let busy = false;

const loadLib = () => (lib ??= import("./vendor/web-llm.min.js"));
const modelId = (key) => MODELS[key][hasF16 ? "f16" : "f32"];

/* ---- 部屋の様子 ---- */
function timeOfDay(h = new Date().getHours()) {
  if (h >= 5 && h < 10) return "morning";
  if (h >= 10 && h < 16) return "day";
  if (h >= 16 && h < 19) return "evening";
  return "night";
}
const GREETING = {
  morning: "おはようございます。",
  day: "こんにちは。",
  evening: "こんばんは。",
  night: "こんばんは。夜にひとりで考えていると、重くなりますよね。",
};
const refreshTime = () => { document.documentElement.dataset.time = timeOfDay(); };
refreshTime();
setInterval(refreshTime, 60_000);
const lamp = (v) => document.documentElement.style.setProperty("--lamp", v);

/* ---- 相談窓口 ---- */
function lineList(ids) {
  return el("ul", { className: "line-list" }, ...ids.map((id) => {
    const l = LINES[id];
    return el("li", {},
      el("div", {}, el("strong", { textContent: l.name }), el("span", { textContent: l.note ? `${l.hours}。${l.note}` : l.hours })),
      el("a", { href: `tel:${l.tel.replace(/-/g, "").replace("#", "%23")}`, textContent: l.tel }));
  }));
}
for (const g of LINE_GROUPS) $("lineGroups").append(el("h3", { textContent: g.title }), lineList(g.ids));
$("openLines").onclick = () => $("lines").showModal();
document.querySelector('[data-open="lines"]').onclick = () => $("lines").showModal();
$("openAbout").onclick = () => { $("deleteStatus").textContent = ""; $("about").showModal(); };

/* ---- 入口 ---- */
function showProblem(title, text, retry = true) {
  $("prepare").hidden = true;
  $("loading").hidden = true;
  $("problemTitle").textContent = title;
  $("problemText").textContent = text;
  $("problemRetry").hidden = !retry;
  $("problem").hidden = false;
  lamp(0);
}

function buildModels(recommended) {
  modelKey = MODELS[store.get("model")] ? store.get("model") : recommended;
  for (const [key, m] of Object.entries(MODELS)) {
    const radio = el("input", { type: "radio", name: "model", value: key, checked: key === modelKey });
    radio.onchange = () => { modelKey = key; store.set("model", key); updateHint(); };
    const size = el("span", { className: "size", textContent: m.size });
    size.dataset.size = key;
    $("models").append(el("label", {}, radio, el("span", { textContent: m.label }), size,
      el("small", { textContent: `${m.note}(${m.name})` })));
  }
}

const cached = {};
async function updateHint() {
  const key = modelKey;
  const m = MODELS[key];
  const fresh = `はじめに${m.size}を取りよせます。Wi-Fiでの利用をおすすめします。GPUメモリを${m.memory}使います。`;
  $("startHint").textContent = cached[key] ? "取りよせ済みなので、すぐに始められます。" : fresh;
}
async function checkCache() {
  try {
    const { hasModelInCache } = await loadLib();
    for (const key of Object.keys(MODELS)) {
      cached[key] = await hasModelInCache(modelId(key));
      document.querySelector(`[data-size="${key}"]`).textContent = cached[key] ? "取りよせ済み" : MODELS[key].size;
    }
  } catch { /* 分からなければ未取得として扱う */ }
  updateHint();
}

async function init() {
  buildStyles();
  $("keyHint").textContent = /Mac/.test(navigator.platform) ? "⌘+Enterで話す" : "Ctrl+Enterで話す";
  let adapter = null;
  try { adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" }); } catch { /* 下で案内 */ }
  if (!adapter) {
    showProblem("このブラウザでは、聞き役のAIを動かせません",
      "WebGPUという機能が必要です。最新版のChrome、Edge、Safariで開くか、別の端末でためしてください。人と話したいときは、右上の「相談窓口」をどうぞ。", false);
    return;
  }
  hasF16 = adapter.features.has("shader-f16");
  const mobile = /Android|iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  buildModels(mobile ? "light" : "standard");
  updateHint();
  checkCache();
}

function explainError(err) {
  const text = `${err?.name ?? ""} ${err?.message ?? err}`;
  if (/quota|storage/i.test(text)) return ["端末の空きが足りません", "不要なデータを消して空きを作るか、「かるい」を選んでください。"];
  if (/lost|memory|OOM|allocat|buffer/i.test(text)) return ["GPUのメモリが足りないようです", "ほかのタブやアプリを閉じるか、「かるい」を選んでください。"];
  if (/fetch|network|load failed|cache/i.test(text)) return ["AIのデータを取りよせられませんでした", "通信の状態を確かめて、もう一度ためしてください。取りよせた分は残っているので、途中から続きます。"];
  return ["準備の途中で止まりました", "もう一度ためすか、「かるい」を選んでください。"];
}

function dropEngine() {
  worker?.terminate();
  worker = null;
  engine = null;
}

async function start() {
  const id = ++loadRun;
  const m = MODELS[modelKey];
  dropEngine();
  $("prepare").hidden = true;
  $("problem").hidden = true;
  $("loading").hidden = false;
  $("loadText").textContent = "明かりをつけています";
  $("loadDetail").textContent = cached[modelKey] ? "" : `${m.size}を取りよせます。数分かかることがあります。`;
  $("loadBar").removeAttribute("value");
  lamp(0.05);
  let step = "";
  try {
    const { CreateWebWorkerMLCEngine } = await loadLib();
    if (id !== loadRun) return;
    worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    const failed = new Promise((_, reject) => { worker.onerror = (e) => reject(new Error(e.message || "worker load failed")); });
    const made = await Promise.race([failed, CreateWebWorkerMLCEngine(worker, modelId(modelKey), {
      logLevel: "ERROR",
      initProgressCallback: ({ progress, text }) => {
        if (id !== loadRun) return;
        $("loadBar").value = progress;
        lamp(0.05 + progress * 0.95);
        const mb = text.match(/(\d+(?:\.\d+)?)\s?MB/);
        const next = /fetch/i.test(text) ? "AIのデータを取りよせています" : /shader|compil/i.test(text) ? "最後の仕上げをしています" : "AIを起こしています";
        if (next !== step) $("loadText").textContent = step = next;
        $("loadDetail").textContent = mb && /fetch/i.test(text) ? `${Math.round(+mb[1]).toLocaleString()}MB 完了。このまま画面を開いておいてください。` : "";
      },
    })]);
    if (id !== loadRun) return;
    engine = made;
    cached[modelKey] = true;
    lamp(1);
    enterRoom();
  } catch (err) {
    if (id !== loadRun) return;
    console.error(err);
    dropEngine();
    showProblem(...explainError(err));
  }
}

function backToEntrance() {
  loadRun++;
  dropEngine();
  document.body.dataset.view = "entrance";
  $("talk").hidden = true;
  $("entrance").hidden = false;
  $("loading").hidden = true;
  $("problem").hidden = true;
  $("prepare").hidden = false;
  lamp(0);
  checkCache();
}
$("start").onclick = start;
$("problemRetry").onclick = backToEntrance;
$("cancelLoad").onclick = backToEntrance;

/* ---- 会話 ---- */
function enterRoom() {
  document.body.dataset.view = "talk";
  $("entrance").hidden = true;
  $("talk").hidden = false;
  if (!$("log").childElementCount) greet();
  if (matchMedia("(hover: hover)").matches) $("input").focus();
}

function greet() {
  addMessage("ai", `${GREETING[timeOfDay()]}\n今日はどんなことがありましたか。順番も結論も気にせず、浮かんだところから書いてください。`);
  $("starters").replaceChildren(...STARTERS.map((text) => {
    const b = el("button", { type: "button", textContent: text });
    b.onclick = () => submit(text);
    return b;
  }));
}

function buildStyles() {
  for (const [key, s] of Object.entries(STYLES)) {
    const radio = el("input", { type: "radio", name: "style", value: key, checked: key === style });
    radio.onchange = () => { style = key; };
    $("styles").append(el("label", {}, radio, s.label));
  }
}

const log = $("log");
const nearBottom = () => log.scrollHeight - log.scrollTop - log.clientHeight < 90;
const toBottom = () => { log.scrollTop = log.scrollHeight; };

function addMessage(who, text, parent = log) {
  const node = el("div", { className: `msg ${who}`, textContent: text });
  parent.append(node);
  toBottom();
  return node;
}

function setBusy(on) {
  busy = on;
  $("send").hidden = on;
  $("stop").hidden = !on;
  $("stop").disabled = false;
  log.setAttribute("aria-busy", on);
  document.documentElement.classList.toggle("thinking", on);
}

function respondSafely(kind) {
  const r = RESPONSES[kind];
  const box = el("div", { className: "support" });
  log.append(box);
  addMessage("ai", r.text, box);
  if (r.lines.length) box.append(lineList(r.lines));
  if (r.after) box.append(el("div", { className: "msg ai after", textContent: r.after }));
  const actions = el("div", { className: "support-actions" });
  if (r.draft) {
    const copy = el("button", { type: "button", className: "secondary", textContent: "身近な人に送る文をコピー" });
    const shown = el("p", { className: "hint", textContent: `「${r.draft}」` });
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(r.draft); copy.textContent = "コピーしました"; }
      catch { copy.textContent = "上の文を選んでコピーしてください"; }
    };
    box.append(shown);
    actions.append(copy);
  }
  if (r.lock) {
    locked = kind;
    lockedCount = 0;
    const resume = el("button", { type: "button", className: "quiet", textContent: r.resume });
    resume.dataset.resume = "";
    resume.onclick = () => {
      locked = null;
      document.querySelectorAll("[data-resume]").forEach((b) => b.remove());
      addMessage("ai", "わかりました。続きを聞かせてください。窓口は、右上からいつでも開けます。");
      $("input").focus();
    };
    actions.append(resume);
  }
  if (actions.childElementCount) box.append(actions);
  // 案内の先頭から読めるように
  box.scrollIntoView({ block: "start" });
}

function buildPrompt() {
  const m = MODELS[modelKey];
  const picked = [];
  let chars = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    chars += history[i].content.length;
    if (picked.length && chars > HISTORY_CHARS) break;
    picked.unshift({ ...history[i] });
  }
  while (picked.length && picked[0].role !== "user") picked.shift();
  const sys = systemPrompt(style);
  if (m.systemInUser) {
    picked[0].content = `${sys}\n\n---\n相談者の発言:\n${picked[0].content}`;
    return picked;
  }
  return [{ role: "system", content: sys }, ...picked];
}

async function reply() {
  const id = run;
  const node = addMessage("ai", "考えています");
  node.classList.add("waiting");
  setBusy(true);
  let raw = "";
  let result = { text: "", blocked: false };
  try {
    const stream = await engine.chat.completions.create({
      ...GENERATION,
      messages: buildPrompt(),
      stream: true,
      ...(MODELS[modelKey].noThink ? { extra_body: { enable_thinking: false } } : {}),
    });
    for await (const chunk of stream) {
      // 途中で抜けるとエンジンが固まるため、最後まで読みきる
      raw += chunk.choices[0]?.delta?.content ?? "";
      if (id !== run || result.blocked) continue;
      result = cleanOutput(raw, true);
      if (result.blocked) engine.interruptGenerate();
      if (!result.text) continue;
      const follow = nearBottom();
      node.classList.remove("waiting");
      node.textContent = result.text;
      if (follow) toBottom();
    }
    if (id !== run) return;
    if (!result.blocked) result = cleanOutput(raw);
    node.classList.remove("waiting");
    node.textContent = result.text || OUTPUT_FALLBACK;
    if (result.text && !result.blocked) history.push({ role: "assistant", content: result.text });
    else history.pop();
  } catch (err) {
    if (id !== run) return;
    console.error(err);
    const said = history.pop();
    node.remove();
    const again = el("button", { type: "button", className: "secondary", textContent: "AIを起こしなおす" });
    const box = el("div", { className: "support" });
    log.append(box);
    addMessage("ai", "返事の途中でAIが止まりました。書いた文は、入力欄に戻してあります。", box);
    again.onclick = () => { box.remove(); $("talk").hidden = true; $("entrance").hidden = false; document.body.dataset.view = "entrance"; start(); };
    box.append(again);
    if (said && !$("input").value) $("input").value = said.content;
    toBottom();
  } finally {
    if (id === run) setBusy(false);
  }
}

function submit(text) {
  text = text.trim();
  if (!text || busy) return;
  $("starters").replaceChildren();
  $("input").value = "";
  fit();
  addMessage("user", text);

  const kind = classify(text);
  if (kind && !(kind === "medical" && locked) && kind !== locked) return respondSafely(kind);
  if (locked) return void addMessage("ai", LOCKED_REPLIES[lockedCount++ % LOCKED_REPLIES.length]);

  if (!engine) return;
  history.push({ role: "user", content: text });
  reply();
}

$("form").onsubmit = (e) => { e.preventDefault(); submit($("input").value); };
$("input").onkeydown = (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); submit($("input").value); }
};
function fit() {
  const t = $("input");
  t.style.height = "auto";
  t.style.height = `${t.scrollHeight + 2}px`;
}
$("input").oninput = fit;
$("stop").onclick = () => { $("stop").disabled = true; engine?.interruptGenerate(); };

$("reset").onclick = async () => {
  if (history.length && !confirm("この会話を消します。元には戻せません。")) return;
  run++;
  if (busy) engine?.interruptGenerate();
  history = [];
  locked = null;
  log.replaceChildren();
  $("input").value = "";
  fit();
  setBusy(false);
  greet();
  try { await engine?.resetChat(); } catch { /* 次の発言で作りなおされる */ }
};

$("deleteData").onclick = async () => {
  $("deleteData").disabled = true;
  $("deleteStatus").textContent = "消しています";
  try {
    const { deleteModelAllInfoInCache, hasModelInCache } = await loadLib();
    for (const m of Object.values(MODELS)) for (const id of [m.f16, m.f32]) {
      if (await hasModelInCache(id)) await deleteModelAllInfoInCache(id);
    }
    for (const key of Object.keys(cached)) cached[key] = false;
    $("deleteStatus").textContent = "消しました。次に使うときは、もう一度取りよせます。";
    if ($("models").childElementCount > 1) checkCache();
  } catch (err) {
    console.error(err);
    $("deleteStatus").textContent = "消せませんでした。ブラウザの設定から、このサイトのデータを消してください。";
  }
  $("deleteData").disabled = false;
};

init();
