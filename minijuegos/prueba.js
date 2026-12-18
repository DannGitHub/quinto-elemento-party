// Minijuego temporal para probar el flujo completo. Lo quitamos cuando haya minijuegos reales.
import { minijuego, premiosPorPosicion } from './_helpers.js';

export default minijuego({
  id: 'prueba',
  nombre: 'Minijuego de prueba',
  icono: '🧪',
  modo: 'individual',
  descripcion: 'Piedra, papel o tijera todos contra todos hasta que quede un ganador.',
  reglas: [
    'Todos juegan piedra, papel o tijera al mismo tiempo.',
    'Los que pierden van saliendo; el orden de salida define los lugares.',
    'Cada quien reporta en qué lugar quedó.',
  ],
  entrada: 'posicion',
  premios: premiosPorPosicion([15, 11, 8, 6, 4, 3, 2, 1]),
});
