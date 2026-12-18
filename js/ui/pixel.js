// Convierte sprites de texto (16x16) en imágenes pixel art.
const cache = new Map();

export function spriteURL(sprite, escala = 1) {
  const clave = JSON.stringify(sprite) + escala;
  if (cache.has(clave)) return cache.get(clave);
  const filas = sprite.filas;
  const alto = filas.length, ancho = filas[0].length;
  const c = document.createElement('canvas');
  c.width = ancho * escala; c.height = alto * escala;
  const ctx = c.getContext('2d');
  filas.forEach((fila, y) => [...fila].forEach((ch, x) => {
    const color = sprite.paleta[ch];
    if (!color) return;
    ctx.fillStyle = color;
    ctx.fillRect(x * escala, y * escala, escala, escala);
  }));
  const url = c.toDataURL();
  cache.set(clave, url);
  return url;
}

export const spriteImg = (sprite, clase = 'sprite') => `<img class="${clase}" src="${spriteURL(sprite)}" alt="">`;

// Estrella de 5 puntas para el logo
export const ESTRELLA = {
  filas: [
    '.......YY.......',
    '.......YY.......',
    '......YYYY......',
    '......YYYY......',
    'YYYYYYYYYYYYYYYY',
    '.YYYYYYYYYYYYYY.',
    '..YYYYY55YYYYY..',
    '...YYYY5YYYYY...',
    '....YYY55YYY....',
    '....YYYYY5YY....',
    '...YYYY55YYYY...',
    '...YYYYYYYYYY...',
    '..YYYYY..YYYYY..',
    '..YYYY....YYYY..',
    '.YYY........YYY.',
    '.YY..........YY.',
  ],
  paleta: { Y: '#ffd23b', 5: '#ff4fa3' },
};

export const MONEDA = {
  filas: [
    '..OOOO..',
    '.OYYYYO.',
    'OYYWYYYO',
    'OYWYYYYO',
    'OYYYYYYO',
    'OYYYYYYO',
    '.OYYYYO.',
    '..OOOO..',
  ],
  paleta: { O: '#b8860b', Y: '#ffd23b', W: '#fff7c2' },
};
