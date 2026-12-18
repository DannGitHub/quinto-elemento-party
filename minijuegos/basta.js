// Basta: la app da la letra y las categorías; todos escriben en papel.
import { minijuego, premiosPorRanking } from './_helpers.js';

export default minijuego({
  id: 'basta',
  nombre: 'Basta',
  icono: '✋',
  modo: 'individual',
  descripcion: 'El clásico Basta con papel y lápiz. La app sortea la letra y las categorías; ustedes escriben y cuentan sus respuestas válidas.',
  reglas: [
    'Todos necesitan papel y lápiz. En cada ronda la app sortea una LETRA y 7 CATEGORÍAS.',
    'Escriban una respuesta que empiece con esa letra para cada categoría, lo más rápido que puedan.',
    'Quien termine toca ¡BASTA! en la app. Todas las listas se ocultan y se deja de escribir.',
    'Cada quien lee sus respuestas en voz alta y el grupo decide cuáles son válidas.',
    'Cada jugador ingresa en la app cuántas respuestas VÁLIDAS tiene. Cada una vale 1 punto.',
    'Entre rondas se ve la tabla de puntos y sale otra letra. Siguen hasta que el admin termine o se acaben las letras.',
    'Las monedas se reparten según el ranking de puntos.',
  ],
  flujo: { juego: 'basta' },
  porRonda: 7,
  categorias: [
    'Animal',
    'Color',
    'Profesión',
    'Comida o bebida guatemalteca',
    'Lugar de Guatemala (departamento, zona, municipio, colonia)',
    'Cosa que se encontraría en la terminal',
    'Nombre, apodo o apellido de alguien del grupo',
    'Cosas que haría el Saguach borracho',
    'Personaje de videojuego/anime',
    'Excusa por la que el Ares no llegaría a una juntada',
  ],
  entrada: 'puntos',
  premios: premiosPorRanking([15, 10, 5, 4, 3, 2, 1], 0),
});
