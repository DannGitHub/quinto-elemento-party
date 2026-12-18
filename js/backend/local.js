// Backend local de PRUEBA: guarda todo en localStorage y sincroniza pestañas
// del mismo navegador con el evento 'storage'. Misma interfaz que firebase.js.
const KEY = 'qe-local-db';
const subs = new Set();

const leerTodo = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const partes = (p) => p.split('/').filter(Boolean);
const clonar = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

function leer(path) {
  let n = leerTodo();
  for (const k of partes(path)) { if (n == null || typeof n !== 'object') return null; n = n[k]; }
  return n === undefined ? null : clonar(n);
}

function limpiar(o) {
  if (o && typeof o === 'object') {
    for (const k of Object.keys(o)) {
      if (o[k] === null || o[k] === undefined) delete o[k];
      else { limpiar(o[k]); if (typeof o[k] === 'object' && !Array.isArray(o[k]) && !Object.keys(o[k]).length) delete o[k]; }
    }
  }
  return o;
}

// Aplica varias escrituras y guarda UNA sola vez (atómico, como Firebase)
function escribirVarios(lista) {
  const raiz = leerTodo();
  for (const [path, valor] of lista) {
    const ks = partes(path);
    let n = raiz;
    for (let i = 0; i < ks.length - 1; i++) {
      if (n[ks[i]] == null || typeof n[ks[i]] !== 'object') n[ks[i]] = {};
      n = n[ks[i]];
    }
    if (valor === null || valor === undefined) delete n[ks.at(-1)];
    else n[ks.at(-1)] = clonar(valor);
  }
  localStorage.setItem(KEY, JSON.stringify(limpiar(raiz)));
  notificarLocal();
}
const escribir = (path, valor) => escribirVarios([[path, valor]]);

function notificarLocal() { for (const s of subs) s.revisar(); }
// el evento 'storage' llega a las otras pestañas cuando el dato ya está disponible
window.addEventListener('storage', (e) => { if (e.key === KEY) notificarLocal(); });

export const backend = {
  nombre: 'local',
  async get(path) { return leer(path); },
  async set(path, valor) { escribir(path, valor); },
  async update(path, cambios) {
    escribirVarios(Object.entries(cambios).map(([k, v]) => [`${path}/${k}`, v]));
  },
  async push(path, valor) {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    escribir(`${path}/${id}`, valor);
    return id;
  },
  async transaction(path, fn) {
    const actual = leer(path);
    const nuevo = fn(actual);
    if (nuevo === undefined) return { committed: false, value: actual };
    escribir(path, nuevo);
    return { committed: true, value: nuevo };
  },
  subscribe(path, cb) {
    let ultimo;
    const s = {
      revisar() {
        const v = leer(path);
        const txt = JSON.stringify(v);
        if (txt !== ultimo) { ultimo = txt; cb(v); }
      },
    };
    subs.add(s);
    setTimeout(() => s.revisar(), 0);
    return () => subs.delete(s);
  },
  presence() {},
  onConexion(cb) { cb(true); },
};
