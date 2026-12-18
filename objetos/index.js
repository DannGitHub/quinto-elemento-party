// OBJETOS DE LA TIENDA
// Se compran al caer en una casilla de tienda 🛒 y se guardan en el inventario (máximo 3).
// Para agregar uno, súmalo a esta lista.
//
// Campos:
//   id, nombre, icono, precio, descripcion
//   pide: null | 'jugador' | 'numero'   → qué hay que escoger al usarlo
//   cuando: 'turno' (antes de tirar, por defecto) | 'carta' (cuando tienes shot/verdad/reto pendiente)
//   usar({ yo, objetivo, numero, api })
//     api.monedas(id, n)              suma/resta monedas
//     api.efecto(id, nombre, valor)   efectos para la siguiente tirada: dadosExtra, sumaDado, dadoFijo, escudoRojo
//     api.intercambiarPosicion(a, b)  cambia de casilla a dos jugadores
//     api.perdonarCarta(id)           quita la carta pendiente sin castigo

export const OBJETOS = [
  {
    id: 'dado-doble', nombre: 'Dado doble', icono: '🎲', precio: 8,
    descripcion: 'En tu siguiente tirada tiras 2 dados.',
    usar: ({ yo, api }) => api.efecto(yo.id, 'dadosExtra', 1),
  },
  {
    id: 'dado-triple', nombre: 'Dado triple', icono: '🎰', precio: 14,
    descripcion: 'En tu siguiente tirada tiras 3 dados.',
    usar: ({ yo, api }) => api.efecto(yo.id, 'dadosExtra', 2),
  },
  {
    id: 'dado-magico', nombre: 'Dado mágico', icono: '🔮', precio: 10, pide: 'numero',
    descripcion: 'Escoges cuánto sale en tu siguiente tirada (1 a 6).',
    usar: ({ yo, numero, api }) => api.efecto(yo.id, 'dadoFijo', numero),
  },
  {
    id: 'escudo', nombre: 'Escudo', icono: '🛡️', precio: 5,
    descripcion: 'La próxima casilla roja en la que caigas no te quita monedas.',
    usar: ({ yo, api }) => api.efecto(yo.id, 'escudoRojo', true),
  },
  {
    id: 'ganzua', nombre: 'Ganzúa', icono: '🦝', precio: 12, pide: 'jugador',
    descripcion: 'Le robas hasta 6 monedas a otro jugador.',
    usar: ({ yo, objetivo, api }) => { const n = Math.min(6, objetivo.monedas || 0); api.monedas(objetivo.id, -n); api.monedas(yo.id, n); },
  },
  {
    id: 'portal', nombre: 'Portal', icono: '🌀', precio: 9, pide: 'jugador',
    descripcion: 'Intercambias tu lugar en el tablero con otro jugador.',
    usar: ({ yo, objetivo, api }) => api.intercambiarPosicion(yo.id, objetivo.id),
  },
  {
    id: 'pase', nombre: 'Pase VIP', icono: '🎟️', precio: 6, cuando: 'carta',
    descripcion: 'Te salvas de un shot, verdad o reto sin perder monedas.',
    usar: ({ yo, api }) => api.perdonarCarta(yo.id),
  },
];

export const MAX_INVENTARIO = 3;
export const objetoPorId = (id) => OBJETOS.find((o) => o.id === id);
