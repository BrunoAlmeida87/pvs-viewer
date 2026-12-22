// Start of the viewer page (index.html). On the published site (GitHub Pages) tools/build-site.mjs replaces
// this file by one that imports the bundled, content-hashed files (app/), which never go stale.
// Right after a site update the browser may still hold old copies of some modules (GitHub Pages lets
// it keep them for 10 minutes), which mixes old and new code: buttons that do nothing, no "open
// model" box. So before starting, every module is revalidated with the server (a cheap "not
// modified" answer when unchanged), which also refreshes the browser's copy that the imports use.
async function refreshModules() {
  const seen = new Set();
  const visit = async (url) => {
    if (seen.has(url)) return;
    seen.add(url);
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) return;
    const src = await r.text();
    const next = new Set();
    for (const m of src.matchAll(/(?:from\s*|import\s*\(\s*|new URL\(\s*)["'](\.{1,2}\/[^"']+\.js)["']/g)) next.add(new URL(m[1], url).href);
    await Promise.all([...next].filter((u) => !u.includes("/vendor/")).map(visit));
  };
  await visit(new URL("viewer.js?v=f-2", location.href).href);
}
// The service worker (sw.js) does the same revalidation for every file and keeps a copy, so the
// viewer also opens without a connection and can be installed as an app on the phone. It is not
// used in the desktop app nor from plain http on the local network (browsers do not allow it).
const sw = "serviceWorker" in navigator && !window.desktop && /^https?:$/.test(location.protocol);
if (sw) navigator.serviceWorker.register("sw.js").catch(() => {});
if (!(sw && navigator.serviceWorker.controller) && !window.desktop) { // the desktop app's files cannot be stale
  try { await Promise.race([refreshModules(), new Promise((ok) => setTimeout(ok, 5000))]); } catch { /* offline or file:// — start anyway */ }
}
import("./viewer.js?v=f-2").catch((err) => {
  console.error(err);
  document.querySelector("#load").textContent = "Não foi possível iniciar: " + err.message +
    ". Se o site acabou de ser atualizado, recarregue com Ctrl+F5.";
});
