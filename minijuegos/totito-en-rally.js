// Totito en rally: dos equipos corren por turnos a poner fichas en un Totito gigante.
import { minijuego, premiosPorRanking } from './_helpers.js';

export default minijuego({
  id: 'totito-en-rally',
  nombre: 'Totito en rally',
  icono: '⭕',
  modo: 'equipos',
  descripcion: 'Un Totito gigante y dos equipos en fila. Corran a colocar o mover una ficha: ¡gana el primer equipo en hacer línea!',
  reglas: [
    'En cada ronda los jugadores se parten en DOS equipos (❌ y ⭕) con casi la misma cantidad de gente. En cada ronda se sortean otra vez.',
    'Hay un tablero de Totito gigante. Cada equipo hace una fila lejos del tablero.',
    'A la señal, el primero de cada fila corre al tablero y hace UN solo movimiento: coloca una ficha de su equipo o mueve una ficha PROPIA que ya esté puesta. No se pueden mover las fichas de otros jugadores.',
    'Regresa corriendo y le toca al siguiente de la fila. Los dos equipos corren a la vez.',
    'Gana la ronda el primer equipo que haga Totito (tres en línea). Alguien de ese equipo toca "¡HICIMOS TOTITO!" en la app y todo su equipo suma 1 punto.',
    'Se juegan rondas hasta que el admin decida terminar. Entre rondas se ve la tabla de puntos. Las monedas se reparten según el ranking.',
  ],
  flujo: { juego: 'totito' },
  puntos: { gana: 1 },
  entrada: 'puntos',
  premios: premiosPorRanking([15, 11, 8, 6, 4, 3, 2, 1], 1),
});
