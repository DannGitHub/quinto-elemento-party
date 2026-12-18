import { personaje } from './_base.js';

export default personaje({
  id: 'luis',
  nombre: 'Luis',
  lema: 'Ares1912',
  color: '#8b5a2b',
  retrato: 'personajes/img/luis.png',
  habilidad: {
    tipo: 'activa', nombre: 'Ahorita vengo, me voy a cagar',
    descripcion: 'Pierdes tu siguiente turno, pero ganas 10 monedas.',
    usar({ yo, api }) { api.perderTurno(yo.id); api.monedas(yo.id, 10); return 'se fue al baño (+10 🪙, pierde su siguiente turno)'; },
  },
});
