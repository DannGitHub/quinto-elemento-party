// Mario Kart en tándem: dos jugadores comparten un solo control.
import { minijuego, premiosPorPosicion } from './_helpers.js';

export default minijuego({
  id: 'mario-kart-tandem',
  nombre: 'Mario Kart Tándem',
  icono: '🏎️',
  modo: 'equipos',
  descripcion: 'Parecido al Smash por equipos, pero en Mario Kart: la pareja comparte UN control. Uno solo mueve la palanca y el otro maneja todo lo demás. ¡Todos corren a la vez!',
  reglas: [
    'Se arman parejas (si somos impares, uno o varios equipos serán de 3). Primero se vota si van al azar o las elige cada quien.',
    'Cada pareja comparte UN solo control. Un jugador controla ÚNICAMENTE la palanca para moverse; el otro controla el resto del control (acelerar, objetos, derrapar, etc.).',
    'En un equipo de 3, uno lleva la palanca y los otros dos se reparten entre los dos el resto del control.',
    'La app le dice a cada quien su rol. Pueden pedir al admin que sortee los roles de nuevo.',
    'Todos los equipos juegan a la vez en la misma carrera. Solo hay UNA ronda.',
    'Al terminar, el admin ingresa el orden de llegada de los equipos. Todos los de un equipo reciben el mismo lugar.',
    'Premios por persona según el lugar de su equipo: 1º 15 🪙, 2º 11 🪙, 3º 8 🪙, 4º 6 🪙, 5º 4 🪙, el resto 3 🪙.',
  ],
  flujo: { juego: 'kart', equipos: { tamano: 2, votacion: true } },
  entrada: 'posicion',
  premios: premiosPorPosicion([15, 11, 8, 6, 4], 3),
});
