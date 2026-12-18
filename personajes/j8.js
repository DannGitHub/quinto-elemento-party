// Personaje placeholder — lo diseñamos con la persona real después.
import { personaje } from './_base.js';

export default personaje({
  id: 'j8',
  nombre: 'Jugador 8',
  lema: 'Por definir',
  color: '#f8f8f8',
  colores: { pelo: '#5a3825', piel: '#c68642', camisa: '#f8f8f8', pantalon: '#1a1a3a' },
  habilidad: { tipo: 'pasiva', nombre: 'Suertudo', descripcion: 'Nunca sacas 1 en el dado: si sale 1, cuenta como 3.',
    modDado(valor) { return valor === 1 ? 3 : valor; } },
});
