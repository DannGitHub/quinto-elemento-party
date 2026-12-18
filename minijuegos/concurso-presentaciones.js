// Concurso de presentaciones en parejas: 10 minutos para preparar, presentan y se rankean entre sí.
import { minijuego, premiosPorLugar } from './_helpers.js';

export default minijuego({
  id: 'concurso-presentaciones',
  nombre: 'Concurso de presentaciones',
  icono: '🎤',
  modo: 'equipos',
  descripcion: 'En parejas, tienen 10 minutos para preparar una presentación del tema que quieran. Luego presentan y todos votan.',
  reglas: [
    'Se arman parejas (si somos impares, un equipo será de 3). Primero se vota si van al azar o las elige cada quien.',
    'Cada pareja tiene 10 minutos para preparar una presentación sobre el tema que quiera.',
    'Al terminar el tiempo, la app escoge el orden: cada pareja pasa a presentar cuando le toque.',
    'Cuando todas terminan, cada pareja ordena las presentaciones de las demás (sin contar la suya) de la que más le gustó a la que menos.',
    'Se promedia el lugar que le dio cada pareja a cada presentación: el mejor promedio gana.',
    'Premios por persona: 1º 15 🪙, 2º 10 🪙, 3º 7 🪙, 4º 4 🪙, el resto 2 🪙.',
  ],
  flujo: {
    equipos: { tamano: 2, votacion: true },
    juego: 'presentaciones',
    prepMinutos: 10,
  },
  entrada: 'posicion',
  premios: premiosPorLugar({ 1: 15, 2: 10, 3: 7, 4: 4 }, 2),
});
