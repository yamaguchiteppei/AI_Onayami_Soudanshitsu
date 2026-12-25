// モデルの計算を画面とは別のスレッドで行う
import { WebWorkerMLCEngineHandler } from "./vendor/web-llm.min.js";

const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (event) => handler.onmessage(event);
