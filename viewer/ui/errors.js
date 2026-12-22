// Unexpected errors made visible. On a phone or in the desktop app there is no console to look at, so an
// error nobody handled (a script error, a rejected promise) shows a small bar at the bottom with the
// message and "Copiar diagnóstico": the version, browser, graphics card, model and the last errors, as
// text to paste in a message. Imported first by viewer.js, so that it also sees errors while starting.
// Nothing is sent anywhere.
import { VERSION } from "./util.js";

const MAX = 20;
const errors = []; // {t, msg, stack}
let app = null, bar = null, shownMsg = "";

// Errors that are not ours or say nothing useful: browser extensions, scripts of other sites, the
// harmless ResizeObserver notice, the "Script error." of a cross-origin script.
function ignored(msg, file) {
  if (/ResizeObserver loop|^Script error\.?$/i.test(msg)) return true;
  if (file && !file.startsWith(location.origin) && !/^(app|model|blob):/.test(file)) return true;
  return false;
}

export function reportError(err, where = "") {
  const msg = (where ? where + ": " : "") + (err && err.message ? err.message : String(err));
  errors.push({ t: new Date().toISOString(), msg, stack: err && err.stack ? String(err.stack).split("\n").slice(0, 8).join("\n") : "" });
  if (errors.length > MAX) errors.shift();
  show(msg);
}

function show(msg) {
  if (typeof document === "undefined" || !document.body) return;
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "errBar";
    bar.setAttribute("role", "alert");
    const text = document.createElement("span");
    const copy = Object.assign(document.createElement("button"), { type: "button", textContent: "Copiar diagnóstico" });
    const close = Object.assign(document.createElement("button"), { type: "button", textContent: "✕", title: "Fechar" });
    copy.onclick = async () => {
      const t = diagnostics();
      try { await navigator.clipboard.writeText(t); copy.textContent = "Copiado"; }
      catch { prompt("Copie o diagnóstico:", t); }
      setTimeout(() => { copy.textContent = "Copiar diagnóstico"; }, 2000);
    };
    close.onclick = () => { bar.hidden = true; shownMsg = ""; };
    bar.append(text, copy, close);
    document.body.append(bar);
  }
  if (!bar.hidden && shownMsg === msg) return;
  shownMsg = msg;
  bar.firstChild.textContent = "Erro inesperado: " + msg + (errors.length > 1 ? ` (${errors.length} erros)` : "");
  bar.hidden = false;
}

// Text for a support message: no file contents, only names and counts.
export function diagnostics() {
  const a = app || {};
  const lines = [
    `Visualizador PVS ${VERSION}${window.desktop ? " (aplicativo desktop)" : ""}`,
    `Data: ${new Date().toISOString()}`,
    `Endereço: ${location.origin + location.pathname}`,
    `Navegador: ${navigator.userAgent}`,
    `Tela: ${screen.width}×${screen.height} @${window.devicePixelRatio || 1} · ${document.documentElement.className}`,
    `Placa de vídeo: ${a.gpu || "desconhecida"}`,
    `Modelo: ${a.title || "nenhum"}${a.nParts ? ` · ${a.nParts} peças` : ""}${a.partLoaded ? ` · ${a.partLoaded.reduce((s, v) => s + v, 0)} carregadas` : ""}`,
    `Memória JS: ${performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + " MB" : "—"}`,
    "",
    `Últimos erros (${errors.length}):`,
    ...errors.map((e) => `- ${e.t} ${e.msg}${e.stack ? "\n  " + e.stack.replace(/\n/g, "\n  ") : ""}`),
  ];
  return lines.join("\n");
}

export function initErrors(theApp) { app = theApp; app.diagnostics = diagnostics; app.reportError = reportError; }

if (typeof window !== "undefined") {
  window.addEventListener("error", (e) => {
    if (e.error === undefined && e.target && e.target !== window) return; // a failed <img>/<script> load
    const msg = e.message || String(e.error);
    if (ignored(msg, e.filename)) return;
    reportError(e.error || msg);
  });
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason;
    if (r && r.name === "AbortError") return; // a cancelled save dialog or fetch
    const msg = r && r.message ? r.message : String(r);
    if (ignored(msg, "")) return;
    reportError(r);
  });
}
