// Personaje placeholder — lo diseñamos con la persona real después.
import { personaje } from './_base.js';

export default personaje({
  id: 'j6',
  nombre: 'Jugador 6',
  lema: 'Por definir',
  color: '#ff4fa3',
  colores: { pelo: '#b5651d', piel: '#f1c27d', camisa: '#ff4fa3', pantalon: '#22224a' },
  habilidad: { tipo: 'pasiva', nombre: 'Competitivo', descripcion: 'Ganas +2 monedas extra cada vez que ganas monedas en un minijuego.',
    modPremioMinijuego(monedas) { return monedas > 0 ? monedas + 2 : monedas; } },
});
