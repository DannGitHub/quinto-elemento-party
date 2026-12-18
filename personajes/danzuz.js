import { personaje } from './_base.js';

export default personaje({
  id: 'danzuz',
  nombre: 'Danzuz',
  lema: 'Admin',
  color: '#6fd3ff',
  retrato: 'personajes/img/danzuz.png',
  habilidad: {
    tipo: 'activa', nombre: 'Trampa de admin',
    descripcion: 'Consigues un 🔮 Dado admin en tu inventario.',
    usar({ yo, api }) { api.darObjeto(yo.id, 'dado-admin'); return 'consiguió un 🔮 Dado admin'; },
  },
});
