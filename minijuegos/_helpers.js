// Herramientas para definir minijuegos. Ver _plantilla.js para un ejemplo completo.

export function minijuego(def) {
  const base = { modo: 'individual', entrada: 'posicion', reglas: [], icono: '🎮' };
  const m = { ...base, ...def };
  if (!m.id || !m.nombre || !m.premios) throw new Error(`Minijuego incompleto: ${m.id}`);
  return m;
}

// --- Formas de repartir monedas -------------------------------------------
// Cada una devuelve una función (resultados) => { idJugador: monedas }

/** entrada 'posicion': 1º lugar recibe tabla[0], 2º tabla[1]... el resto `resto`. */
export const premiosPorPosicion = (tabla, resto = 0) => (resultados) =>
  Object.fromEntries(Object.entries(resultados).map(([id, pos]) => [id, tabla[Number(pos) - 1] ?? resto]));

/** entrada 'gano_perdio': ganadores reciben `gana`, perdedores `pierde`. */
export const premiosGanador = (gana, pierde = 0) => (resultados) =>
  Object.fromEntries(Object.entries(resultados).map(([id, gano]) => [id, gano ? gana : pierde]));

/** entrada 'puntos': monedas = puntos × factor (redondeado), con tope opcional. */
export const premiosPorPuntos = (factor = 1, tope = Infinity) => (resultados) =>
  Object.fromEntries(Object.entries(resultados).map(([id, pts]) => [id, Math.min(tope, Math.round(Number(pts || 0) * factor))]));

/** entrada 'posicion' con lugares de torneo (1, 2, 3, 5, 9...): tabla { lugar: monedas }, el resto `resto`. */
export const premiosPorLugar = (tabla, resto = 0) => (resultados) =>
  Object.fromEntries(Object.entries(resultados).map(([id, lugar]) => [id, tabla[Number(lugar)] ?? resto]));

/** entrada 'puntos' → monedas según el LUGAR en el ranking de puntos (empates comparten lugar).
 *  Así la economía no depende de cuántos puntos se hicieron. */
export const premiosPorRanking = (tabla, resto = 0) => (resultados) => {
  const orden = Object.entries(resultados).sort((a, b) => Number(b[1]) - Number(a[1]));
  return Object.fromEntries(orden.map(([id, pts]) => {
    const lugar = orden.findIndex(([, p]) => Number(p) === Number(pts));
    return [id, tabla[lugar] ?? resto];
  }));
};
