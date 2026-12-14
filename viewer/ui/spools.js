// Exportar spools: os spools de tubulação do modelo aberto (ou da seleção) no formato de isométrico do
// sistema do Vladimir ("isometrico-spools", lib/spools.js): salva o .json e manda para a aba Isométrico,
// que guarda a lista. Do botão direito (os spools do item clicado ou da seleção), do botão "Spools do
// modelo" na aba Isométrico e de Ferramentas no celular (a seleção, ou o modelo todo).
import { $, status, saveBytes, fmt, VERSION } from "./util.js";
import { findSpools, spoolRecord, spoolsPackage } from "../lib/spools.js";

export function initSpools(app) {
  let all = null; // spools do modelo aberto (calculado na primeira vez que for preciso)
  app.on("model", () => { all = null; });
  const spools = () => (all ||= findSpools(app.tree));
  // spools dentro dos nós, ou que contêm um deles
  function spoolsIn(nodes) {
    if (!nodes || !nodes.length) return spools();
    const set = new Set(nodes);
    return spools().filter((s) => {
      for (let a = s.node; a >= 0; a = app.tree.parent[a]) if (set.has(a)) return true;
      return nodes.some((n) => n > s.node && n <= s.last);
    });
  }
  const base = () => (app.title || "modelo").replace(/\.pvs$/i, "");

  let busy = false;
  async function run(list, label) {
    if (busy) return;
    if (!app.tree) { status("Abra um modelo para exportar os spools."); return; }
    if (!list.length) { status("Nenhum spool de tubulação aqui (itens com código XX5…, como EW5… ou DV5…)."); return; }
    busy = true;
    try {
      const geo = app.canReadGeometry();
      const modelo = app.title || "", assinatura = app.modelSignature, gerado = new Date().toISOString();
      const recs = [];
      for (let k = 0; k < list.length; k++) {
        const s = list[k];
        const geoms = [];
        for (const l of s.leaves) geoms.push(geo ? await app.partGeometry(l.part) : null);
        recs.push(spoolRecord(s, geoms, { modelo, assinatura, gerado }));
        if (k % 10 === 9 || k === list.length - 1) {
          status(`Spools: ${fmt(k + 1)}/${fmt(list.length)}`);
          await new Promise((r) => setTimeout(r));
        }
      }
      const pacote = spoolsPackage(recs, { modelo, gerado, programa: `Visualizador PVS ${VERSION}` });
      const name = `spools-${base()}${label ? "-" + label : ""}.json`;
      const where = await saveBytes(name, new TextEncoder().encode(JSON.stringify(pacote, null, 1)),
        { description: "Spools (JSON)", mime: "application/json", ext: "json" });
      const avisos = recs.filter((r) => r.avisos.length).length;
      app.sendSpools(pacote, { nome: name, abrir: recs.length === 1 ? recs[0].id : null });
      status(`${fmt(recs.length)} spool(s) enviados ao Isométrico` + (where ? ` e salvos em ${where}` : "") +
        (avisos ? ` · ${fmt(avisos)} com avisos` : "") + (geo ? "" : " · sem geometria (abra a pasta do modelo para ter o traçado)") + ".");
    } catch (e) {
      status(`Erro ao exportar spools: ${e.message}`);
      console.error(e);
    } finally { busy = false; }
  }
  const labelOf = (nodes, list) => (list.length === 1 ? list[0].id : nodes.length ? "selecao" : "").replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 60);

  app.addContextItems((nodes, node) => {
    if (!app.tree) return [];
    const target = nodes.includes(node) ? nodes : [node];
    const list = spoolsIn(target);
    if (!list.length) return [];
    return [{ label: list.length === 1 ? `Exportar spool ${list[0].id} (isométrico)…` : `Exportar ${fmt(list.length)} spools (isométrico)…`,
      title: "Gera o isométrico de cada spool de tubulação, salva o .json e abre a lista na aba Isométrico", onClick: () => run(list, labelOf(target, list)) }];
  });
  // a seleção, ou o modelo todo
  app.exportSpools = () => {
    if (!app.tree) { status("Abra um modelo para exportar os spools."); return; }
    const nodes = [...app.selNodes], list = spoolsIn(nodes);
    run(list, labelOf(nodes, list));
  };
  $("#spoolExport").onclick = () => app.exportSpools();
}
