// Elige el backend: Firebase si hay configuración, si no el modo local de pruebas.
// Forzar modo local: agrega ?local a la URL.
import { firebaseConfig } from '../firebase-config.js';

export async function cargarBackend() {
  const forzarLocal = new URLSearchParams(location.search).has('local');
  if (firebaseConfig && !forzarLocal) {
    const { crearBackendFirebase } = await import('./firebase.js');
    return crearBackendFirebase(firebaseConfig);
  }
  const { backend } = await import('./local.js');
  return backend;
}
