import { personaje } from './_base.js';

export default personaje({
  id: 'gali',
  nombre: 'Gali',
  lema: 'Gali panito',
  color: '#9b59ff',
  retrato: 'personajes/img/gali.png',
  habilidad: {
    tipo: 'activa', nombre: 'Minimeñique',
    descripcion: 'Tu siguiente tirada usa un dado especial que solo tiene 1 y 2.',
    usar({ yo, api }) { api.efecto(yo.id, 'caras', 2); },
  },
});
