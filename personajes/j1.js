// Personaje placeholder — lo diseñamos con la persona real después.
import { personaje } from './_base.js';

export default personaje({
  id: 'j1',
  nombre: 'Jugador 1',
  lema: 'Por definir',
  color: '#e83b3b',
  colores: { pelo: '#3a2412', piel: '#f1c27d', camisa: '#e83b3b', pantalon: '#2b2b5a' },
  habilidad: { tipo: 'activa', nombre: 'Dado doble', descripcion: 'Una vez en la noche: en tu siguiente tirada tiras 2 dados.',
    usar({ yo, api }) { api.efecto(yo.id, 'dadosExtra', 1); } },
});
