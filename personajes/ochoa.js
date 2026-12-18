import { personaje } from './_base.js';

export default personaje({
  id: 'ochoa',
  nombre: 'Ochoa',
  lema: 'El pija torcida',
  color: '#3bd16f',
  retrato: 'personajes/img/ochoa.png',
  habilidad: {
    tipo: 'activa', nombre: 'Ocho-A',
    descripcion: 'Tu siguiente tirada usa un dado especial que solo tiene 8.',
    usar({ yo, api }) { api.efecto(yo.id, 'dadoFijo', 8); },
  },
});
