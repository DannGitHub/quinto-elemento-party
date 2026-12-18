// Utilidades para crear personajes. Cada personaje vive en su propio archivo.
//
// Sprite: 16 filas de 16 caracteres. Cada letra es un color de la paleta, '.' es transparente.
// Puedes dibujar un sprite completamente a mano o usar spriteBase() con colores.

export const SPRITE_BASE = [
  '................',
  '.....HHHHHH.....',
  '....HHHHHHHH....',
  '...HHHHHHHHHH...',
  '...HHSSSSSSHH...',
  '...HSSSSSSSSH...',
  '...SSOSSSSOSS...',
  '...SSSSSSSSSS...',
  '....SSSMMSSS....',
  '.....SSSSSS.....',
  '....CCCCCCCC....',
  '...SCCCCCCCCS...',
  '...SCCCCCCCCS...',
  '....PPPPPPPP....',
  '....PP....PP....',
  '....KK....KK....',
];

export function spriteBase({ pelo = '#3a2412', piel = '#f1c27d', camisa = '#3b78ff', pantalon = '#2b2b5a', zapatos = '#222222' } = {}) {
  return {
    filas: SPRITE_BASE,
    paleta: { H: pelo, S: piel, O: '#111111', M: '#a8323e', C: camisa, P: pantalon, K: zapatos },
  };
}

/*
  HABILIDADES — cada personaje tiene UNA.

  Pasiva (influye toda la noche). Puede definir cualquiera de estos "modificadores":
    modDado(valor)                 -> nuevo valor del dado
    modCasilla(tipo, monedas)      -> monedas al caer en azul/roja
    modPremioMinijuego(monedas)    -> monedas ganadas en un minijuego
    modCostoEstrella(costo)        -> costo de la estrella

  Activa (UNA vez hasta recargarla, con un botón; se recarga con la Batería o la casilla Recarga):
    pide: 'jugador'   -> escoger a otro jugador   (llega como `objetivo`)
    pide: 'jugadores' -> marcar varios jugadores  (llegan como `objetivos`), con `pideTexto`
    usar({ yo, objetivo, objetivos, otros, jugadores, tablero, distancia, api }) -> texto opcional
      api.monedas(id, n)               api.perderTurno(id)
      api.efecto(id, nombre, valor)    efectos de la siguiente tirada:
                                       dadosExtra, sumaDado, dadoFijo, caras, dadoPequeno, reversa, escudo
      api.mover(id, pasos)             mueve y aplica la casilla donde cae
      api.trampa(pos, { de, monedas, icono, nombre })   trampa de un solo uso en una casilla
      api.darObjeto(id, idObjeto)      api.intercambiarPosicion(a, b)
      distancia(posA, posB)            casillas entre dos posiciones (por el camino más corto)
*/
// retrato: ruta a un PNG cuadrado con fondo transparente (personajes/img/...). Si no hay, se usa el sprite.
export function personaje(def) {
  return { ...def, sprite: def.sprite || spriteBase(def.colores) };
}
