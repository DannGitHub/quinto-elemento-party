// Personaje placeholder — lo diseñamos con la persona real después.
import { personaje } from './_base.js';

export default personaje({
  id: 'j7',
  nombre: 'Jugador 7',
  lema: 'Por definir',
  color: '#20c5c5',
  colores: { pelo: '#e8e8e8', piel: '#ffdbac', camisa: '#20c5c5', pantalon: '#444466' },
  habilidad: { tipo: 'pasiva', nombre: 'Regateador', descripcion: 'Las estrellas te cuestan 17 monedas en vez de 20.',
    modCostoEstrella(costo) { return costo - 3; } },
});
