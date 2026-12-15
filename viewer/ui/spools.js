// Exportar spools: os spools de tubulação da seleção (ou, sem seleção, os visíveis) no formato de isométrico
// do sistema do Vladimir ("isometrico-spools", lib/spools.js): salva o .json, manda para a aba Isométrico
// (que guarda a lista) e desenha a linha de centro de cada um sobre o modelo, para conferir.
// Do botão direito (os spools do item clicado ou da seleção), do botão "Spools do modelo" na aba
// Isométrico e de "Exportar spools" na aba Estrutura.
// "Ver isométrico" faz o mesmo cálculo na hora, sem salvar arquivo: no botão direito, nas propriedades da peça,
// no cartão da seleção e em Ferramentas › Spools no celular. Nada fica guardado além da lista da aba Isométrico.
import * as THREE from "three";
import { $, status, saveBytes, fmt, VERSION } from "./util.js";
import { loadOL } from "../lib/ol.js";
import { findSpools, spoolRecord, spoolsPackage, geomFromOL } from "../lib/spools.js";

export function initSpools(app) {
  let all = null; // spools do modelo aberto (calculado na primeira vez que for preciso)
  const spools = () => (all ||= findSpools(app.tree));
  // spools dentro dos nós, ou que contêm um deles; sem nós: os visíveis
  function spoolsIn(nodes) {
    if (!nodes || !nodes.length) return spools().filter((s) => app.partVisible[s.part]);
    const set = new Set(nodes);
    return spools().filter((s) => {
      for (let a = s.node; a >= 0; a = app.tree.parent[a]) if (set.has(a)) return true;
      return false;
    });
  }
  const base = () => (app.title || "modelo").replace(/\.pvs$/i, "");

  // Geometria do spool: o .ol lido direto (sem unir vértices: igual a tools/pvs_spools.py) quando o
  // modelo veio da pasta original; na pasta convertida, a geometria do visualizador.
  // A leitura tenta de novo (até 4 vezes, com espera crescente): num servidor, enquanto o modelo ainda carrega,
  // um pedido pode falhar só por excesso de pedidos ao mesmo tempo.
  async function geometryOf(p) {
    if (app.access && app.readModelFile) {
      for (let k = 0; k < 4; k++) {
        if (k) await new Promise((r) => setTimeout(r, 400 * k));
        try {
          const f = await app.readModelFile(app.tree.shapes[p]);
          if (f) return geomFromOL(loadOL(new Uint8Array(await f.arrayBuffer())));
        } catch (e) { console.warn("spool: .ol da peça", p, e); }
      }
    }
    return app.canReadGeometry() ? await app.partGeometry(p) : null;
  }
  function boxOf(p) {
    const B = app.partBoxes && app.partBoxes();
    if (!B) return null;
    const b = Array.from(B.subarray(6 * p, 6 * p + 6));
    return b.every((v) => v === 0) ? null : b;
  }

  // ------------------------------------------------------------------ linhas de centro sobre o modelo
  const group = new THREE.Group();
  group.renderOrder = 12;
  app.helpers.add(group);
  const lineMat = new THREE.LineBasicMaterial({ color: 0xe03131, depthTest: false, transparent: true });
  const warnMat = new THREE.LineBasicMaterial({ color: 0xf08c00, depthTest: false, transparent: true });
  const iniMat = new THREE.PointsMaterial({ color: 0x2f9e44, size: 8, sizeAttenuation: false, depthTest: false, transparent: true });
  const fimMat = new THREE.PointsMaterial({ color: 0x1971c2, size: 8, sizeAttenuation: false, depthTest: false, transparent: true });
  const cornerMat = new THREE.PointsMaterial({ color: 0xe03131, size: 5, sizeAttenuation: false, depthTest: false, transparent: true });
  function clearLines() {
    for (const o of [...group.children]) { group.remove(o); o.geometry.dispose(); }
    app.requestRender();
  }
  // alertas que pedem conferência da geometria (as notas de conexão estimada das pontas não contam)
  const alerta = (r) => r.avisos.some((a) => !a.startsWith("Ponta "));
  // vermelho: linha de centro; laranja: spool com alerta; verde: ponta inicial; azul: ponta final
  function drawLines(recs) {
    clearLines();
    const seg = [], segW = [], ini = [], fim = [], cor = [];
    for (const r of recs) {
      const P = [[r.iso.start.x * 1000, r.iso.start.y * 1000, r.iso.start.z * 1000], ...r.iso.segs.filter((s) => s.src === "pt").map((s) => [s.x, s.y, s.z])];
      if (P.length < 2 || P.some((p) => p.some((v) => typeof v !== "number" || !isFinite(v)))) continue;
      const out = alerta(r) ? segW : seg;
      for (let k = 0; k + 1 < P.length; k++) out.push(...P[k].map((v) => v / 1000), ...P[k + 1].map((v) => v / 1000));
      ini.push(...P[0].map((v) => v / 1000));
      fim.push(...P[P.length - 1].map((v) => v / 1000));
      for (const p of P.slice(1, -1)) cor.push(...p.map((v) => v / 1000));
    }
    const add = (arr, mat, Kind) => {
      if (!arr.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
      const o = new Kind(g, mat);
      o.renderOrder = 12;
      o.frustumCulled = false;
      group.add(o);
    };
    add(seg, lineMat, THREE.LineSegments); add(segW, warnMat, THREE.LineSegments);
    add(cor, cornerMat, THREE.Points); add(ini, iniMat, THREE.Points); add(fim, fimMat, THREE.Points);
    app.requestRender();
  }
  app.on("model", () => { all = null; clearLines(); });

  // ------------------------------------------------------------------ exportar
  let busy = false;
  async function run(list, label, { salvar = true } = {}) {
    if (busy) return;
    if (!app.tree) { status("Abra um modelo para exportar os spools."); return; }
    if (!list.length) { status("Nenhum spool de tubulação aqui (peças com “SPOOL” no nome, como SMB-P… - PIPING SPOOL…)."); return; }
    if (!salvar && list.length > 300 && !confirm(`Calcular o isométrico de ${fmt(list.length)} spools pode levar alguns minutos. Continuar?\n(Para menos, selecione uma linha ou um pacote.)`)) return;
    busy = true;
    try {
      const modelo = app.title || "", assinatura = app.modelSignature, gerado = new Date().toISOString();
      const recs = [];
      let semGeo = 0;
      for (let k = 0; k < list.length; k++) {
        const s = list[k], geom = await geometryOf(s.part);
        if (!geom) semGeo++;
        recs.push(spoolRecord(s, geom, { modelo, assinatura, gerado, box: boxOf(s.part) }));
        if (k % 10 === 9 || k === list.length - 1) {
          status(`Spools: ${fmt(k + 1)}/${fmt(list.length)}`);
          await new Promise((r) => setTimeout(r));
        }
      }
      const pacote = spoolsPackage(recs, { modelo, gerado, programa: `Visualizador PVS ${VERSION}` });
      const name = `spools-${base()}${label ? "-" + label : ""}.json`;
      const where = salvar ? await saveBytes(name, new TextEncoder().encode(JSON.stringify(pacote, null, 1)),
        { description: "Spools (JSON)", mime: "application/json", ext: "json" }) : null;
      drawLines(recs);
      const avisos = recs.filter(alerta).length;
      app.sendSpools(pacote, { nome: name, abrir: recs.length === 1 ? recs[0].id : null });
      status((salvar || recs.length > 1 ? `${fmt(recs.length)} spool(s) enviados ao Isométrico` : `Isométrico do spool ${recs[0].id}`) + (where ? ` e salvos em ${where}` : "") +
        (avisos ? ` · ${fmt(avisos)} para conferir (em laranja no modelo; veja os avisos na lista)` : "") +
        (semGeo ? ` · ${fmt(semGeo)} sem geometria (abra a pasta do modelo para ter o traçado)` : "") + ".");
    } catch (e) {
      status(`Erro ao ${salvar ? "exportar" : "calcular"} spools: ${e.message}`);
      console.error(e);
    } finally { busy = false; }
  }
  const labelOf = (nodes, list) => (list.length === 1 ? list[0].id : nodes.length ? "selecao" : "visiveis").replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 60);

  app.addContextItems((nodes, node) => {
    if (!app.tree) return [];
    const target = nodes.includes(node) ? nodes : [node];
    const list = spoolsIn(target);
    const items = [];
    if (list.length) items.push({ label: list.length === 1 ? `Ver isométrico do spool ${list[0].id}` : `Ver isométricos (${fmt(list.length)} spools)`,
      title: "Calcula na hora, pela malha do modelo, e abre na aba Isométrico (sem salvar arquivo)",
      onClick: () => run(list, labelOf(target, list), { salvar: false }) });
    if (list.length) items.push({ label: list.length === 1 ? `Exportar spool ${list[0].id} (isométrico)…` : `Exportar ${fmt(list.length)} spools (isométrico)…`,
      title: "Gera o isométrico de cada spool de tubulação, salva o .json, abre a lista na aba Isométrico e desenha a linha de centro sobre o modelo",
      onClick: () => run(list, labelOf(target, list)) });
    if (group.children.length) items.push({ label: "Ocultar linhas de centro dos spools", onClick: clearLines });
    return items;
  });
  // a seleção, ou o que está visível
  app.exportSpools = () => {
    if (!app.tree) { status("Abra um modelo para exportar os spools."); return; }
    const nodes = [...app.selNodes], list = spoolsIn(nodes);
    run(list, labelOf(nodes, list));
  };
  // ver na hora, sem salvar: os spools dos nós dados, ou da seleção, ou os visíveis
  app.viewSpools = (nodes = [...app.selNodes]) => {
    if (!app.tree) { status("Abra um modelo para ver os spools."); return; }
    const list = spoolsIn(nodes);
    run(list, labelOf(nodes, list), { salvar: false });
  };
  app.clearSpoolLines = clearLines;

  // propriedades da peça: botão "Ver isométrico" quando ela é (ou contém) spool de tubulação
  const listOf = (n) => (n >= 0 && app.tree ? spoolsIn([n]) : []);
  app.on("info", ({ node, box }) => {
    const list = listOf(node);
    if (!list.length) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "spoolView";
    b.textContent = list.length === 1 ? "Ver isométrico do spool" : `Ver isométricos (${fmt(list.length)} spools)`;
    b.title = "Calcula na hora, pela malha do modelo, e abre na aba Isométrico (sem salvar arquivo)";
    b.onclick = () => run(list, labelOf([node], list), { salvar: false });
    box.append(b);
  });
  // celular: botão do isométrico no cartão da seleção
  const cardBtn = $("#selCard [data-act=iso]");
  if (cardBtn) app.on("selection", () => { cardBtn.hidden = !(app.selNodes.size && app.tree && spoolsIn([...app.selNodes]).length); });
  for (const id of ["#spoolExport", "#spoolExport2"]) { const b = $(id); if (b) b.onclick = () => app.exportSpools(); }
}
