// Torneo 1 vs 1: ponerse el suéter sin dejar caer el globo.
import { minijuego, premiosPorLugar } from './_helpers.js';

export default minijuego({
  id: 'sueter-y-globo',
  nombre: 'Torneo de suéter y globo',
  icono: '🎈',
  modo: 'vs',
  descripcion: 'Torneo 1 vs 1: ponte el suéter que está en el suelo sin dejar caer tu globo.',
  reglas: [
    'Torneo de eliminación directa 1 vs 1: la app sortea los enfrentamientos.',
    'Cada quien tiene un globo inflado y un suéter en el suelo.',
    'Hay que ponerse el suéter sin dejar caer el globo. El globo solo se puede tocar golpeándolo hacia arriba.',
    'Gana el primero que se ponga el suéter completo sin que se le caiga el globo, o pierde el primero que deje caer su globo.',
    'Al terminar cada enfrentamiento, el ganador o el perdedor reporta el resultado en su teléfono.',
    'Premios: campeón 15 🪙, finalista 10 🪙, semifinal 6 🪙, cuartos 3 🪙, el resto 1 🪙.',
  ],
  flujo: {
    equipos: { tamano: 1 },  // individual: cada "equipo" es una persona
    bracket: true,
  },
  entrada: 'posicion',
  premios: premiosPorLugar({ 1: 15, 2: 10, 3: 6, 5: 3 }, 1),
});
