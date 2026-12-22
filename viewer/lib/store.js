// Small values kept in this browser (localStorage), as JSON. get: the default when missing, unreadable or
// blocked; set: false when it could not be kept (storage full or blocked), so the caller can tell the user.
export const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
