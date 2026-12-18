// ============================================================
//  REGLAS DEL JUEGO — cambia aquí los números sin tocar nada más
// ============================================================
//
//  ECONOMÍA (guía): una estrella cuesta 30. Cada ronda un jugador gana en promedio
//  ~1-2 monedas en el tablero, así que la mayor parte sale de los minijuegos:
//  1º lugar ≈ 15, último ≈ 1-2, equipo ganador ≈ 10 c/u. Con 6-8 minijuegos,
//  el líder termina con ~3 estrellas y la mayoría con 1-2.
export const REGLAS = {
  monedasIniciales: 10,
  costoEstrella: 30,
  dadoCaras: 6,

  casillas: {
    azul:     { monedas: +3 },
    roja:     { monedas: -3 },
    dorada:   { monedas: +10 },
    maldita:  { monedas: -10 },
    estrella: { estrellas: +1 },              // solo al caer exactamente en ella
    // Casillas de carta: cumplir o rajarse
    negra:    { cumplir: +3, rajarse: -3 },   // shot
    verde:    { cumplir: +3, rajarse: -3 },   // reto
    recarga:  {},                             // recarga tu habilidad (puedes usarla otra vez)
    // tienda: abre la tienda de objetos (ver objetos/index.js)
  },

  // Distribución del tablero (32 casillas en un cuadrado de 9x9)
  // La casilla 0 es INICIO. Las especiales se reparten separadas entre sí.
  tablero: {
    lado: 9,
    especiales: { negra: 3, verde: 3, tienda: 2, estrella: 1, dorada: 1, maldita: 1, recarga: 1 },
    rojas: 7, // el resto son azules
  },
};

// Orden en que aparecen en la leyenda
export const TIPOS_CASILLA = {
  inicio:   { nombre: 'Inicio',   icono: 'GO', color: '#f8f8f8', efecto: 'Salida' },
  azul:     { nombre: 'Azul',     icono: '+3', color: '#3b78ff', efecto: '+3 🪙' },
  roja:     { nombre: 'Roja',     icono: '-3', color: '#e83b3b', efecto: '-3 🪙' },
  dorada:   { nombre: 'Dorada',   icono: '+10', color: '#ffd23b', efecto: '+10 🪙' },
  maldita:  { nombre: 'Maldita',  icono: '-10', color: '#6b0f2a', efecto: '-10 🪙' },
  estrella: { nombre: 'Estrella', icono: '⭐', color: '#ff9f1a', efecto: '+1 ⭐' },
  negra:    { nombre: 'Shot',     icono: '🥃', color: '#1a1a1a', efecto: 'Shot' },
  verde:    { nombre: 'Reto',     icono: '!',  color: '#3bd16f', efecto: 'Reto' },
  tienda:   { nombre: 'Tienda',   icono: '🛒', color: '#b05cff', efecto: 'Tienda' },
  recarga:  { nombre: 'Recarga',  icono: '🔋', color: '#19c9c9', efecto: 'Recarga tu habilidad' },
  // tipos viejos (por si una partida anterior los tiene guardados)
  amarilla: { nombre: 'Verdad',   icono: '?',  color: '#c9a400', efecto: '—' },
};
