// The real desktop app (main.js, Electron) with the sample model of tests/fixtures: opens with no errors
// (CSP, app:// and model:// protocols, workers), computes a spool in its worker, and asks before leaving
// with unsaved work (will-prevent-unload: "Ficar" keeps the window, "Sair" closes it). The native dialog is
// replaced by a fixed answer. Run: npm run test:electron (in desktop/, after npm run copy); on Linux
// without a screen: xvfb-run -a npm run test:electron.
const path = require("node:path");
const { app, dialog } = require("electron");

const MODEL = path.join(__dirname, "..", "..", "tests", "fixtures", "modelo-exemplo");
let answer = 1, asked = 0;
dialog.showMessageBoxSync = () => { asked++; return answer; };
process.argv.push(MODEL); // the folder, as given on the command line
require("../main.js");

const results = [];
const check = (name, ok, detail = "") => { results.push(ok); process.stdout.write(`${ok ? "ok" : "FALHOU"} - ${name}${detail ? " · " + detail : ""}\n`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const finish = () => { process.stdout.write(`${results.filter(Boolean).length} de ${results.length} verificações\n`); app.exit(results.every(Boolean) ? 0 : 1); };
setTimeout(() => { check("terminou a tempo", false); finish(); }, 90000);

app.on("browser-window-created", (_e, win) => {
  const wc = win.webContents, errors = [];
  wc.on("console-message", (e, level, message) => { if ((e.level ?? level) === "error" || (e.level ?? level) === 3) errors.push(e.message ?? message); });
  wc.once("did-finish-load", async () => {
    const js = (code) => wc.executeJavaScript(code);
    let status = "";
    for (let i = 0; i < 150 && !/Modelo carregado/.test(status); i++) { status = await js(`document.querySelector("#load").textContent`); await wait(200); }
    check("abre o modelo de exemplo", /Modelo carregado/.test(status), status);
    status = await js(`(async () => { const app = window.pvsViewer; app.tree.names[27] = "X - PIPING SPOOL"; app.viewSpools([27]);
      for (let i = 0; i < 150 && !/Isométrico do spool|Erro/.test(document.querySelector("#load").textContent); i++) await new Promise((r) => setTimeout(r, 100));
      return document.querySelector("#load").textContent; })()`);
    check("calcula um spool no worker", /^Isométrico do spool LPR-TB70001/.test(status), status);
    const n = await js(`(async () => { const app = window.pvsViewer; app.select([19, 20]); document.querySelector("#mPair").click();
      for (let i = 0; i < 50 && !app.measurements().length; i++) await new Promise((r) => setTimeout(r, 100)); return app.measurements().length; })()`);
    check("medição feita (trabalho não salvo)", n === 1);
    check("nenhum erro no console", errors.length === 0, errors.join(" | "));
    let closed = false;
    // closing the last window quits the app (main.js): the last check runs right then
    win.on("closed", () => { closed = true; check("“Sair mesmo assim” fecha", answer === 0 && asked === 2, `perguntou ${asked}×`); finish(); });
    answer = 1; win.close(); await wait(1500);
    check("com trabalho não salvo, pergunta; “Ficar” mantém a janela", asked === 1 && !closed, `perguntou ${asked}×`);
    answer = 0; win.close(); await wait(3000);
    if (!closed) { check("“Sair mesmo assim” fecha", false, `perguntou ${asked}×`); finish(); }
  });
});
