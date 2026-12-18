// OBJETOS DE LA TIENDA
// Se compran al caer en una casilla de tienda 🛒 y se guardan en el inventario (máximo 3).
// Para agregar uno, súmalo a esta lista.
//
// Campos:
//   id, nombre, icono, precio, descripcion
//   pide: null | 'jugador' | 'numero'   → qué hay que escoger al usarlo
//   cuando: cuándo se puede usar (siempre durante la fase de tirar dados):
//     'turno'           cuando no tienes nada pendiente (por defecto)
//     'carta'           cuando tienes un shot o reto pendiente
//     'todosTiraron'    solo cuando todos ya tiraron su dado en la ronda
//     'habilidadUsada'  solo si ya gastaste tu habilidad activa
//   usar({ yo, objetivo, numero, api }) → puede devolver un texto con el detalle
//     api.monedas(id, n)              suma/resta monedas
//     api.efecto(id, nombre, valor)   efectos para la siguiente tirada:
//                                     dadosExtra, sumaDado, dadoFijo, dadoPequeno, reversa, escudoRojo
//     api.intercambiarPosicion(a, b)  cambia de casilla a dos jugadores
//     api.perdonarCarta(id)           quita la carta pendiente sin castigo
//     api.recargarHabilidad(id)       la habilidad activa se puede volver a usar

export const OBJETOS = [
  {
    id: 'dado-doble', nombre: 'Dado doble', icono: '🎲', precio: 8,
    descripcion: 'En tu siguiente tirada tiras 2 dados.',
    usar: ({ yo, api }) => api.efecto(yo.id, 'dadosExtra', 1),
  },
  {
    id: 'dado-triple', nombre: 'Dado triple', icono: '🎰', precio: 10,
    descripcion: 'En tu siguiente tirada tiras 3 dados.',
    usar: ({ yo, api }) => api.efecto(yo.id, 'dadosExtra', 2),
  },
  {
    id: 'dado-reversa', nombre: 'Dado reversa', icono: '⏪', precio: 5,
    descripcion: 'En tu siguiente tirada retrocedes en vez de avanzar.',
    usar: ({ yo, api }) => api.efecto(yo.id, 'reversa', true),
  },
  {
    id: 'dado-pequeno', nombre: 'Dado pequeño', icono: '🔹', precio: 5,
    descripcion: 'En tu siguiente tirada solo sale del 1 al 3.',
    usar: ({ yo, api }) => api.efecto(yo.id, 'dadoPequeno', true),
  },
  {
    id: 'dado-admin', nombre: 'Dado admin', icono: '🔮', precio: 15, pide: 'numero',
    descripcion: 'Escoges qué número sale en tu siguiente tirada (1 a 6).',
    usar: ({ yo, numero, api }) => api.efecto(yo.id, 'dadoFijo', numero),
  },
  {
    id: 'escudo', nombre: 'Escudo', icono: '🛡️', precio: 1,
    descripcion: 'La próxima casilla roja en la que caigas no te quita monedas.',
    usar: ({ yo, api }) => api.efecto(yo.id, 'escudoRojo', true),
  },
  {
    id: 'mano-de-mono', nombre: 'Mano de mono', icono: '🐒', precio: 8, pide: 'jugador',
    descripcion: 'Le robas de 1 a 10 monedas (al azar) a otro jugador.',
    usar: ({ yo, objetivo, api }) => {
      const n = Math.min(objetivo.monedas || 0, 1 + Math.floor(Math.random() * 10));
      api.monedas(objetivo.id, -n); api.monedas(yo.id, n);
      return `le robó ${n} 🪙`;
    },
  },
  {
    id: 'portal', nombre: 'Portal', icono: '🌀', precio: 10, pide: 'jugador', cuando: 'todosTiraron',
    descripcion: 'Intercambias tu lugar en el tablero con otro jugador. Solo cuando todos ya tiraron.',
    usar: ({ yo, objetivo, api }) => api.intercambiarPosicion(yo.id, objetivo.id),
  },
  {
    id: 'pase', nombre: 'Pase VIP', icono: '🎟️', precio: 5, cuando: 'carta',
    descripcion: 'Te salvas de un shot o reto sin perder monedas.',
    usar: ({ yo, api }) => api.perdonarCarta(yo.id),
  },
  {
    id: 'bateria', nombre: 'Batería', icono: '🔋', precio: 10, cuando: 'habilidadUsada',
    descripcion: 'Recarga tu habilidad activa para usarla otra vez.',
    usar: ({ yo, api }) => api.recargarHabilidad(yo.id),
  },
];

export const MAX_INVENTARIO = 3;
export const objetoPorId = (id) => OBJETOS.find((o) => o.id === id);

export const TEXTO_CUANDO = {
  carta: 'Úsalo cuando te salga un shot o reto',
  todosTiraron: 'Úsalo cuando todos hayan tirado',
  habilidadUsada: 'Úsalo después de gastar tu habilidad activa',
};
