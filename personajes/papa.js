import { personaje } from './_base.js';

export default personaje({
  id: 'papa',
  nombre: 'Papa',
  lema: 'Yo conocí a su hermana',
  color: '#3b78ff',
  retrato: 'personajes/img/papa.png',
  habilidad: {
    tipo: 'activa', nombre: 'Maratón',
    descripcion: 'Tiras dados: si sale par, avanzas eso y tiras otra vez; sigues hasta que salga impar.',
    usar({ yo, api }) {
      const tiradas = [];
      let total = 0;
      for (let k = 0; k < 30; k++) {
        const d = 1 + Math.floor(Math.random() * 6);
        tiradas.push(d);
        if (d % 2) break;
        total += d;
      }
      if (total) api.mover(yo.id, total);
      return `tiró ${tiradas.join(', ')} → ${total ? `avanza ${total}` : 'no avanza'}`;
    },
  },
});
