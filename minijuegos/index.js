// REGISTRO DE MINIJUEGOS
// Para agregar uno: crea su archivo (copia _plantilla.js), impórtalo aquí y súmalo a la lista.
// El número de rondas de la partida = cuántos minijuegos haya en esta lista.
import smashACiegas from './smash-a-ciegas.js';
import elImpostor from './el-impostor.js';
import concursoPresentaciones from './concurso-presentaciones.js';
import sueterYGlobo from './sueter-y-globo.js';
import parenLaNave from './paren-la-nave.js';
import tresMonosSabios from './tres-monos-sabios.js';
import marioKartTandem from './mario-kart-tandem.js';
import totitoEnRally from './totito-en-rally.js';
import basta from './basta.js';
import dibujoGeometrico from './dibujo-geometrico.js';

export const MINIJUEGOS = [smashACiegas, elImpostor, concursoPresentaciones, sueterYGlobo, parenLaNave, tresMonosSabios, marioKartTandem, totitoEnRally, basta, dibujoGeometrico];
export const minijuegoPorId = (id) => MINIJUEGOS.find((m) => m.id === id);
