import { personaje } from './_base.js';

export default personaje({
  id: 'erick',
  nombre: 'Erick',
  lema: 'Lujo de bolo',
  color: '#9a9aa8',
  retrato: 'personajes/img/erick.png',
  habilidad: {
    tipo: 'activa', nombre: 'Erick rata',
    descripcion: 'Le robas 3 monedas a todos los demás jugadores.',
    usar({ yo, otros, api }) {
      let total = 0;
      for (const o of otros) { const n = Math.min(3, o.monedas || 0); if (n) { api.monedas(o.id, -n); total += n; } }
      api.monedas(yo.id, total);
      return `se robó ${total} 🪙 en total`;
    },
  },
});
