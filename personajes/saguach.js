import { personaje } from './_base.js';

export default personaje({
  id: 'saguach',
  nombre: 'Saguach',
  lema: 'Re hueco',
  color: '#ff8c1a',
  retrato: 'personajes/img/saguach.png',
  habilidad: {
    tipo: 'activa', nombre: 'Chapulín', pide: 'jugador',
    descripcion: 'Le robas 10 monedas al jugador que escojas.',
    usar({ yo, objetivo, api }) {
      const n = Math.min(10, objetivo.monedas || 0);
      api.monedas(objetivo.id, -n); api.monedas(yo.id, n);
      return `le robó ${n} 🪙`;
    },
  },
});
