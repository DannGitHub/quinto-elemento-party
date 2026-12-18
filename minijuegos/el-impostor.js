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
    'Puntos (nadie pierde puntos): el impostor gana +2 por cada ronda que sobrevive, y +2 extra si gana. Si gana el grupo, cada inocente gana (jugadores − 1) menos las rondas que el impostor sobrevivió, y +2 extra si lo sacan en la primera ronda. Si el impostor gana, el grupo suma 0.',
    'Se juegan varias partidas (una palabra nueva y otro impostor cada vez). Al final, las monedas se reparten según el ranking de puntos.',
  ],
  flujo: { juego: 'impostor' },
  puntos: { porRonda: 2, impostorGana: 2, grupoPrimeraRonda: 2 },
  palabras: [
    'Pescadito Ruiz', 'Brianna', 'Gaby', 'Mia Khalifa', 'Neto Bran', 'Kirby', 'Sandra Torres',
    'El dedo de Gali', 'El cuello de Saguach', 'La cagada del Ares', 'La pija torcida del 8a',
    'ITownGameplay', 'Papa', 'Erick', 'Zuko', 'Gordo', 'Ares', 'Galo', 'Danzuz', 'Saguach',
    'Edorasu', 'Ale', 'Ochoa', 'La hermana de Papa',
  ],
  entrada: 'puntos',
  // monedas por lugar en el ranking de puntos del impostor
  premios: premiosPorRanking([15, 10, 5, 4, 3, 2, 1, 0], 0),
});
