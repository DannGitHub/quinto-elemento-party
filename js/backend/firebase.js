// Backend real: Firebase Realtime Database (sincroniza todos los teléfonos al instante).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getDatabase, ref, get, set, update, push, onValue, runTransaction, onDisconnect,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

export function crearBackendFirebase(config) {
  const app = initializeApp(config);
  const db = getDatabase(app);
  return {
    nombre: 'firebase',
    async get(path) { const s = await get(ref(db, path)); return s.exists() ? s.val() : null; },
    async set(path, valor) { await set(ref(db, path), valor); },
    async update(path, cambios) { await update(ref(db, path), cambios); },
    async push(path, valor) { const r = push(ref(db, path)); await set(r, valor); return r.key; },
    async transaction(path, fn) {
      const res = await runTransaction(ref(db, path), (actual) => fn(actual));
      return { committed: res.committed, value: res.snapshot.val() };
    },
    subscribe(path, cb) { return onValue(ref(db, path), (s) => cb(s.exists() ? s.val() : null)); },
    // Marca a un jugador como "en línea" mientras tenga la página abierta
    presence(path) {
      onValue(ref(db, '.info/connected'), (s) => {
        if (s.val() === true) {
          onDisconnect(ref(db, path)).set(false);
          set(ref(db, path), true);
        }
      });
    },
    onConexion(cb) { onValue(ref(db, '.info/connected'), (s) => cb(s.val() === true)); },
  };
}
