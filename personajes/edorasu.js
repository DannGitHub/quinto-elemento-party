import { personaje } from './_base.js';

export default personaje({
  id: 'edorasu',
  nombre: 'Edorasu',
  lema: 'El mamado de Pinula',
  color: '#f4f4f4',
  retrato: 'personajes/img/edorasu.png',
  habilidad: {
    tipo: 'activa', nombre: 'Pechito al fallo', pide: 'jugadores',
    pideTexto: '¡Todos a hacer 10 despechadas! Marca a quienes NO pudieron (cada uno te da 5 monedas):',
    descripcion: 'Todos hacen 10 despechadas; quien no pueda te da 5 monedas.',
    usar({ yo, objetivos, api }) {
      let total = 0;
      for (const o of objetivos) { const n = Math.min(5, o.monedas || 0); if (n) { api.monedas(o.id, -n); total += n; } }
      api.monedas(yo.id, total);
      return objetivos.length ? `${objetivos.length} no aguantaron (+${total} 🪙)` : '¡todos aguantaron!';
    },
  },
});
