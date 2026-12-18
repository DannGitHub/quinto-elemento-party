// Torneo de Smash en parejas: uno juega a ciegas y el otro lo guía.
import { minijuego, premiosPorLugar } from './_helpers.js';

export default minijuego({
  id: 'smash-a-ciegas',
  nombre: 'Smash a ciegas',
  icono: '🕹️',
  modo: 'equipos',
  descripcion: 'Torneo de Smash en parejas: uno juega con los ojos cerrados y su pareja lo guía solo con la voz.',
  reglas: [
    'Se arman parejas (si somos impares, un equipo será de 3). Primero se vota si van al azar o las elige cada quien.',
    'En cada pareja, uno agarra el control con los ojos cerrados o vendados; el otro solo puede guiarlo hablando.',
    'Prohibido tocar el control o al jugador. Si son 3, se turnan quién juega en cada partida.',
    'Torneo de eliminación directa: la pareja que pierde queda fuera.',
    'Al terminar cada partida, alguien de la pareja ganadora o de la perdedora reporta el resultado en su teléfono.',
    'Premios por persona: campeones 15 🪙, finalistas 10 🪙, semifinal 6 🪙, el resto 3 🪙.',
  ],
  // Pasos del servicio de flujo (js/game/flujo.js)
  flujo: {
    equipos: { tamano: 2, votacion: true },
    bracket: true,
  },
  entrada: 'posicion',
  premios: premiosPorLugar({ 1: 15, 2: 10, 3: 6 }, 3),
});
