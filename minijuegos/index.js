// REGISTRO DE MINIJUEGOS
// Para agregar uno: crea su archivo (copia _plantilla.js), impórtalo aquí y súmalo a la lista.
// El número de rondas de la partida = cuántos minijuegos haya en esta lista.
import smashACiegas from './smash-a-ciegas.js';

export const MINIJUEGOS = [smashACiegas];
export const minijuegoPorId = (id) => MINIJUEGOS.find((m) => m.id === id);
