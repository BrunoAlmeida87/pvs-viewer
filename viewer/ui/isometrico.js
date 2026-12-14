// Isométrico: o sistema de isométricos de tubulação (cópia do fork de github.com/vladimirgianotti/isometrico,
// em viewer/isometrico/, atualizada por tools/sync_isometrico.py) aberto como uma aba de tela cheia sobre o
// visualizador. As duas páginas são do mesmo site e conversam por mensagens:
//   visualizador → isométrico  { type: "isometrico:importar", pacote, nome, abrir }  (spools gerados aqui)
//                               { type: "isometrico:abrir", id }
//   isométrico → visualizador  { type: "isometrico:pronto" }                       (carregou)
//                               { type: "isometrico:mostrar", id, pvs }            ("ver no modelo")
// A lista de spools fica guardada pelo próprio isométrico, neste aparelho.
import { $, status } from "./util.js";

export function initIsometrico(app) {
  const pane = $("#isoPane"), frame = $("#isoFrame"), btn = $("#isoBtn");
  let ready = null, readyOk = null; // promessa resolvida quando a página do isométrico avisa que carregou

  function load() {
    if (ready) return ready;
    ready = new Promise((ok) => { readyOk = ok; });
    frame.src = "isometrico/index.html";
    return ready;
  }
  function open() {
    load();
    pane.hidden = false;
    btn?.classList.add("on");
    document.documentElement.classList.add("isoOpen");
  }
  function close() {
    pane.hidden = true;
    btn?.classList.remove("on");
    document.documentElement.classList.remove("isoOpen");
    app.requestRender?.();
  }
  async function send(msg) {
    await load();
    frame.contentWindow.postMessage(msg, "/");
  }

  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
    const m = e.data || {};
    if (m.type === "isometrico:pronto") readyOk?.();
    if (m.type === "isometrico:mostrar") show(m);
  });

  // "ver no modelo": as peças do spool, pelo número do nó (se o modelo aberto é o mesmo) ou pelo nome
  function show({ id, pvs }) {
    if (!app.tree) { status(`Abra o modelo para ver o spool ${id}.`); return; }
    let nodes = [];
    if (pvs && pvs.assinatura === app.modelSignature && Array.isArray(pvs.nos)) nodes = pvs.nos.filter((n) => n >= 0 && n < app.nNodes);
    if (!nodes.length) {
      const names = new Set([...(pvs?.nomes || []), id].map(String));
      for (let n = 0; n < app.nNodes; n++) if (names.has(String(app.tree.names[n]))) nodes.push(n);
    }
    if (!nodes.length) { status(`O spool ${id} não foi encontrado no modelo aberto (${app.title || "nenhum"}).`); return; }
    close();
    app.select(nodes, "replace");
    app.frameNodes(nodes);
    app.flashNodes?.(nodes);
    status(`Spool ${id}: ${nodes.length} item(ns) selecionado(s).`);
  }

  btn.onclick = () => (pane.hidden ? open() : close());
  $("#isoBack").onclick = close;

  // para o gerador de spools: abre a aba e manda o pacote (que o isométrico guarda na lista)
  app.openIsometrico = open;
  app.sendSpools = (pacote, { nome = "spools", abrir = null } = {}) => {
    open();
    send({ type: "isometrico:importar", pacote, nome, abrir });
  };
}
