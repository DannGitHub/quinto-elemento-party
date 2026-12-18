// Tres monos sabios: equipos de 3 (ciego, sordo, mudo) compiten a la vez por adivinar la palabra.
import { minijuego, premiosPorRanking } from './_helpers.js';

export default minijuego({
  id: 'tres-monos-sabios',
  nombre: 'Tres monos sabios',
  icono: '🙈',
  modo: 'equipos',
  descripcion: 'Equipos de 3 con roles: el mudo actúa la palabra con mímica, el sordo la describe con sonidos y el ciego intenta adivinarla. ¡Todos los equipos juegan a la vez!',
  reglas: [
    'Se arman equipos de 3 (si sobran jugadores, algunos equipos serán de 4). Antes se vota si los equipos son al azar o elegidos.',
    'En cada ronda cada integrante recibe un rol: MUDO, SORDO o CIEGO. En equipos de 4, el extra espera esa ronda. Los roles rotan cada ronda.',
    'La app le muestra la palabra SOLO a los mudos. El mudo la describe con mímica, SIN hablar.',
    'El sordo observa al mudo y describe lo que ve usando ÚNICAMENTE onomatopeyas y sonidos (nada de palabras).',
    'El ciego NO puede mirar: solo escucha los sonidos del sordo e intenta adivinar la palabra.',
    'Cuando el mudo oiga al ciego decir su palabra, toca "¡ADIVINAMOS!" en la app. El primer equipo en tocarlo gana la ronda y TODO su equipo puntúa.',
    'Entre rondas se ve la tabla de puntos. Siguen hasta que se acaben las palabras o el admin termine. Las monedas se reparten según el ranking de puntos.',
  ],
  flujo: { juego: 'monos', equipos: { tamano: 3, votacion: true } },
  puntos: { gana: 1 },
  palabras: [
    'Coger de perrito', 'Saguach bolo', 'Luis cagando', 'Gorila', 'Gato bebé', 'Kirby', 'Oveja', 'Spiderman',
  ],
  entrada: 'puntos',
  premios: premiosPorRanking([15, 11, 8, 6, 4, 3, 2, 1], 1),
});
