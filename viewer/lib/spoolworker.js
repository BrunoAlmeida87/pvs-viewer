// Worker of "Exportar spools" / "Ver isométrico" (ui/spools.js): the centerline of each spool is computed
// here, off the page, so the viewer keeps answering while hundreds of spools are calculated.
// in : {id, spool, opts, ol: ArrayBuffer}  (the .ol file, original model folder)
//      {id, spool, opts, geom: {pos, edges}}  (the viewer's geometry, converted folder)
//      {id, spool, opts}  (no geometry: an empty record with a warning)
// out: {id, record} or {id, error}
import { loadOL } from "./ol.js";
import { geomFromOL, spoolRecord } from "./spools.js";

self.onmessage = (e) => {
  const { id, spool, opts, ol, geom } = e.data;
  try {
    const g = ol ? geomFromOL(loadOL(new Uint8Array(ol))) : geom || null;
    self.postMessage({ id, record: spoolRecord(spool, g, opts), geometry: !!g });
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
