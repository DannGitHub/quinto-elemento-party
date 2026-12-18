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
  HABILIDADES — cada personaje tiene UNA:

  Pasiva (influye toda la noche). Puede definir cualquiera de estos "modificadores":
    modDado(valor)                 -> nuevo valor del dado
    modCasilla(tipo, monedas)      -> monedas al caer en azul/roja
    modPremioMinijuego(monedas)    -> monedas ganadas en un minijuego
    modCostoEstrella(costo)        -> costo de la estrella

  Activa (se usa UNA vez en la noche, con un botón):
    objetivo: true                 -> pide escoger a otro jugador
    usar({ yo, objetivo, api })    -> api.monedas(id, n), api.efecto(id, nombre, valor)
    Efectos que entiende el motor en la siguiente tirada:
      dadosExtra: n   (tira n dados más)
      sumaDado: n     (suma n al dado)
      escudoRojo: true (la próxima casilla roja no quita monedas)
*/
export function personaje(def) {
  return { ...def, sprite: def.sprite || spriteBase(def.colores) };
}
