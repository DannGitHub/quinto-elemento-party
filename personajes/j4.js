// Personaje placeholder — lo diseñamos con la persona real después.
import { personaje } from './_base.js';

export default personaje({
  id: 'j4',
  nombre: 'Jugador 4',
  lema: 'Por definir',
  color: '#9b59ff',
  colores: { pelo: '#7b2d26', piel: '#e0ac69', camisa: '#9b59ff', pantalon: '#2b2b2b' },
  habilidad: { tipo: 'pasiva', nombre: 'Escudo', descripcion: 'Las casillas rojas solo te quitan 1 moneda.',
    modCasilla(tipo, monedas) { return tipo === 'roja' ? -1 : monedas; } },
});
