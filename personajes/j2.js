// Personaje placeholder — lo diseñamos con la persona real después.
import { personaje } from './_base.js';

export default personaje({
  id: 'j2',
  nombre: 'Jugador 2',
  lema: 'Por definir',
  color: '#3b78ff',
  colores: { pelo: '#111111', piel: '#c68642', camisa: '#3b78ff', pantalon: '#3a3a3a' },
  habilidad: { tipo: 'pasiva', nombre: 'Imán', descripcion: 'Las casillas azules te dan +1 moneda extra.',
    modCasilla(tipo, monedas) { return tipo === 'azul' ? monedas + 1 : monedas; } },
});
