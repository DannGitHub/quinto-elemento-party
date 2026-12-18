// PLANTILLA — copia este archivo para crear un minijuego nuevo y regístralo en index.js.
// (Este archivo NO está registrado, así que no aparece en el juego.)
import { minijuego, premiosPorPosicion } from './_helpers.js';

export default minijuego({
  id: 'mi-minijuego',            // único, sin espacios
  nombre: 'Mi minijuego',
  icono: '🎯',

  // 'individual' → todos contra todos
  // 'equipos'    → se arman equipos al azar (ver `equipos`)
  // 'vs'         → solo algunos juegan (ver `participantes`), el resto mira
  modo: 'individual',
  // equipos: 2,                 // solo con modo 'equipos'
  // participantes: 2,           // solo con modo 'vs'

  descripcion: 'Una línea que explique el minijuego.',
  reglas: [
    'Regla 1',
    'Regla 2',
  ],

  // OPCIONAL — pasos guiados (ver js/game/flujo.js y smash-a-ciegas.js):
  //   reglas (todos confirman que leyeron) → votación azar/elegir → armar equipos → bracket
  // flujo: { equipos: { tamano: 2, votacion: true }, bracket: true },
  // Sin `flujo`, cada jugador reporta su resultado y el admin revisa y confirma.

  // Cómo reporta cada jugador su resultado en el teléfono:
  // 'posicion'    → en qué lugar quedó (1º, 2º, 3º...)
  // 'gano_perdio' → ganó o perdió (en equipos: si ganó su equipo)
  // 'puntos'      → un número
  entrada: 'posicion',

  // Cuántas monedas recibe cada quien (ver _helpers.js). La estrella cuesta 30:
  // guía → 1º ≈ 15, último ≈ 1-2; equipo ganador ≈ 10 c/u, perdedor ≈ 2.
  premios: premiosPorPosicion([15, 11, 8, 6, 4, 3, 2, 1]),
});
