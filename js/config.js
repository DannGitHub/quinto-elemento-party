// ============================================================
//  REGLAS DEL JUEGO — cambia aquí los números sin tocar nada más
// ============================================================
export const REGLAS = {
  monedasIniciales: 10,
  costoEstrella: 20,
  dadoCaras: 6,

  casillas: {
    azul:     { monedas: +3 },
    roja:     { monedas: -3 },
    // Casillas especiales: cumplir o rajarse
    negra:    { cumplir: +3, rajarse: -3 },   // shot
    amarilla: { cumplir: +3, rajarse: -3 },   // verdad
    verde:    { cumplir: +3, rajarse: -3 },   // reto
    // tienda: abre la tienda de objetos (ver objetos/index.js)
  },

  // Distribución del tablero (28 casillas en un cuadrado de 8x8)
  // La casilla 0 es INICIO. Las especiales se reparten separadas entre sí.
  tablero: {
    lado: 8,
    especiales: { negra: 2, amarilla: 2, verde: 2, tienda: 2 },
    rojas: 7, // el resto son azules
  },
};

export const TIPOS_CASILLA = {
  inicio:   { nombre: 'Inicio',  icono: '★', color: '#f8f8f8' },
  azul:     { nombre: 'Azul',    icono: '+3', color: '#3b78ff' },
  roja:     { nombre: 'Roja',    icono: '-3', color: '#e83b3b' },
  negra:    { nombre: 'Shot',    icono: '🥃', color: '#1a1a1a' },
  amarilla: { nombre: 'Verdad',  icono: '?',  color: '#ffd23b' },
  verde:    { nombre: 'Reto',    icono: '!',  color: '#3bd16f' },
  tienda:   { nombre: 'Tienda',  icono: '🛒', color: '#b05cff' },
};
