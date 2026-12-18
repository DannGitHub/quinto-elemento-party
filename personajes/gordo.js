import { personaje } from './_base.js';

export default personaje({
  id: 'gordo',
  nombre: 'Gordo',
  lema: 'The Fat',
  color: '#e83b3b',
  retrato: 'personajes/img/gordo.png',
  habilidad: {
    tipo: 'activa', nombre: 'Panzazo',
    descripcion: 'Los jugadores a 2 casillas de distancia o menos pierden su siguiente turno.',
    usar({ yo, otros, distancia, api }) {
      const golpeados = otros.filter((o) => distancia(yo.pos, o.pos) <= 2);
      golpeados.forEach((o) => api.perderTurno(o.id));
      return golpeados.length ? `aplastó a ${golpeados.length} jugador(es)` : 'no le cayó a nadie';
    },
  },
});
