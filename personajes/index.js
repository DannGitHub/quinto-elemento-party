// REGISTRO DE PERSONAJES
// Para agregar o cambiar uno: edita/crea su archivo y ponlo en esta lista.
import j1 from './j1.js';
import j2 from './j2.js';
import j3 from './j3.js';
import j4 from './j4.js';
import j5 from './j5.js';
import j6 from './j6.js';
import j7 from './j7.js';
import j8 from './j8.js';

export const PERSONAJES = [j1, j2, j3, j4, j5, j6, j7, j8];
export const personajePorId = (id) => PERSONAJES.find((p) => p.id === id);
