// Personaje placeholder — lo diseñamos con la persona real después.
import { personaje } from './_base.js';

export default personaje({
  id: 'j3',
  nombre: 'Jugador 3',
  lema: 'Por definir',
  color: '#3bd16f',
  colores: { pelo: '#d4a017', piel: '#ffdbac', camisa: '#3bd16f', pantalon: '#1e3a5f' },
  habilidad: { tipo: 'activa', nombre: 'Ladrón', descripcion: 'Una vez en la noche: róbale 5 monedas a otro jugador.', objetivo: true,
    usar({ yo, objetivo, api }) { api.monedas(objetivo.id, -5); api.monedas(yo.id, Math.min(5, objetivo.monedas)); } },
});
