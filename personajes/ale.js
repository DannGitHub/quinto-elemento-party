import { personaje } from './_base.js';

export default personaje({
  id: 'ale',
  nombre: 'Ale',
  lema: 'El mismísimo Wombat',
  color: '#ff4fa3',
  retrato: 'personajes/img/ale.png',
  habilidad: {
    tipo: 'activa', nombre: 'Caca cúbica',
    descripcion: 'Convierte tu casilla actual en caca 💩: el siguiente jugador que caiga ahí pierde 15 monedas. La caca desaparece después.',
    usar({ yo, api }) {
      api.trampa(yo.pos, { de: yo.id, monedas: -15, icono: '💩', nombre: 'Caca cúbica' });
      return `dejó una caca 💩 en la casilla ${yo.pos}`;
    },
  },
});
