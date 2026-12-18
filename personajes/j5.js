// Personaje placeholder — lo diseñamos con la persona real después.
import { personaje } from './_base.js';

export default personaje({
  id: 'j5',
  nombre: 'Jugador 5',
  lema: 'Por definir',
  color: '#ff8c1a',
  colores: { pelo: '#2e2e2e', piel: '#8d5524', camisa: '#ff8c1a', pantalon: '#3a2a1a' },
  habilidad: { tipo: 'activa', nombre: 'Lluvia de monedas', descripcion: 'Una vez en la noche: ganas 7 monedas al instante.',
    usar({ yo, api }) { api.monedas(yo.id, 7); } },
});
