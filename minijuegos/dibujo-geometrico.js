// Dibujo geométrico: uno describe con puras formas, el otro dibuja y adivina.
import { minijuego, premiosPorRanking } from './_helpers.js';

const D = 'assets/dibujos/';

export default minijuego({
  id: 'dibujo-geometrico',
  nombre: 'Dibujo geométrico',
  icono: '✏️',
  modo: 'equipos',
  descripcion: 'En parejas: uno describe una imagen SOLO con formas geométricas y el otro la dibuja en papel hasta adivinar quién o qué es.',
  reglas: [
    'Se arman parejas (si somos impares, un equipo será de 3). Primero se vota si van al azar o las elige cada quien. Todos necesitan papel y lápiz.',
    'En cada pareja, un jugador DESCRIBE y el otro DIBUJA. El grupo decide quién empieza describiendo; después los roles rotan solos cada ronda.',
    'A la señal del admin, la app le muestra la misma imagen a todos los que describen (y SOLO a ellos). El que dibuja no puede mirar la pantalla.',
    'El que describe solo puede usar FORMAS GEOMÉTRICAS: "haz un círculo grande, abajo un óvalo para la nariz...". Prohibido decir cosas como "haz la cara de Homero" o nombrar lo que es.',
    'El que dibuja va dibujando lo que escucha en su hoja. Cuando crea saber qué es, dice el nombre en voz alta.',
    'Si acierta, el que describe toca ¡ADIVINÓ! en su app. El primer equipo en lograrlo gana la ronda y TODO su equipo suma 1 punto.',
    'Entre rondas se ve la tabla de puntos. Siguen hasta que se acaben las imágenes o el admin termine. Las monedas se reparten según el ranking.',
  ],
  flujo: { juego: 'dibujo', equipos: { tamano: 2, votacion: true } },
  puntos: { gana: 1 },
  // El nombre es la respuesta que debe decir el que dibuja.
  imagenes: [
    { nombre: 'Calamardo guapo', archivo: D + 'calamardo_guapo.png' },
    { nombre: 'Heisenberg', archivo: D + 'heisenberg.png' },
    { nombre: 'Homero chino', archivo: D + 'homero_chino.png' },
    { nombre: 'Pollo Campero', archivo: D + 'pollo_campero.jpg' },
    { nombre: 'Sticker culo abierto', archivo: D + 'sticker_culo_abierto.png' },
    { nombre: 'Trollface', archivo: D + 'trollface.png' },
    { nombre: 'Ares onichan', archivo: D + 'ares_onichan.jpg' },
    { nombre: 'Bandera de Brasil', archivo: D + 'bandera_de_brasil.png' },
  ],
  entrada: 'puntos',
  premios: premiosPorRanking([15, 10, 5, 4, 3, 2, 1], 0),
});
