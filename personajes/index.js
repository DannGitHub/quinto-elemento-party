// REGISTRO DE PERSONAJES
// Para agregar o cambiar uno: edita/crea su archivo y ponlo en esta lista.
import ale from './ale.js';
import gali from './gali.js';
import ochoa from './ochoa.js';
import zuko from './zuko.js';
import papa from './papa.js';
import gordo from './gordo.js';
import saguach from './saguach.js';
import luis from './luis.js';
import erick from './erick.js';
import edorasu from './edorasu.js';
import danzuz from './danzuz.js';

export const PERSONAJES = [ale, gali, ochoa, zuko, papa, gordo, saguach, luis, erick, edorasu, danzuz];
export const personajePorId = (id) => PERSONAJES.find((p) => p.id === id);
