// El impostor: todos reciben la misma palabra secreta menos uno.
import { minijuego, premiosPorRanking } from './_helpers.js';

export default minijuego({
  id: 'el-impostor',
  nombre: 'El impostor',
  icono: '🕵️',
  modo: 'individual',
  descripcion: 'Todos reciben la misma palabra secreta menos uno: el impostor, que tiene que dar pistas creíbles sin conocerla para que no lo descubran.',
  reglas: [
    'La app le muestra la palabra secreta a todos, menos al impostor (a él le dice que es el impostor). ¡Que nadie vea tu pantalla!',
    'Por turnos (en el orden que muestra la app), cada quien dice UNA sola palabra relacionada con la palabra secreta.',
    'Prohibido repetir palabras ya dichas, dar explicaciones largas, hacer gestos o decir la palabra exacta.',
    'El impostor escucha las pistas e intenta decir una palabra que encaje sin delatarse.',
    'Tras una o dos vueltas de pistas, debaten y votan en la app por quién creen que es el impostor. El más votado sale (si hay empate, nadie sale).',
    'Gana el grupo si expulsan al impostor... a menos que él adivine la palabra secreta.',
    'Gana el impostor si sobrevive hasta quedar solo contra otro jugador, o si lo expulsan pero adivina la palabra.',
    'Puntos: cada ronda que el impostor sobrevive él gana 2 y todos los demás pierden 1. Si gana, +5 extra. Si el grupo lo saca en la primera ronda, todos los demás ganan 2.',
    'Se juegan varias partidas (una palabra nueva y otro impostor cada vez). Al final, las monedas se reparten según el ranking de puntos.',
  ],
  flujo: { juego: 'impostor' },
  puntos: { sobrevivir: 2, grupoPierde: 1, impostorGana: 5, grupoPrimeraRonda: 2 },
  palabras: [
    'Pescadito Ruiz', 'Brianna', 'Gaby', 'Mia Khalifa', 'Neto Bran', 'Kirby', 'Sandra Torres',
    'El dedo de Gali', 'El cuello de Saguach', 'La cagada del Ares', 'La pija torcida del 8a',
    'ITownGameplay', 'Papa', 'Erick', 'Zuko', 'Gordo', 'Ares', 'Galo', 'Danzuz', 'Saguach',
    'Edorasu', 'Ale', 'Ochoa', 'La hermana de Papa',
  ],
  entrada: 'puntos',
  // monedas por lugar en el ranking de puntos del impostor
  premios: premiosPorRanking([15, 11, 8, 6, 4, 3, 2, 1], 1),
});
