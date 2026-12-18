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
//     'todosTiraron'    solo cuando todos ya tiraron su dado en la ronda (ya no lo usa ningún objeto)
//   reclamar(jugador) → cambios que se aplican de inmediato al gastar el objeto (evita dobles usos)
//   bloqueado(jugador) → true si NO se puede usar ahora (p. ej. ya tienes un escudo activo)
//   textoBloqueo      → pista que se muestra cuando está bloqueado
// Todos los objetos solo se usan en TU turno.
//     'habilidadUsada'  solo si ya gastaste tu habilidad activa
//   usar({ yo, objetivo, numero, api }) → puede devolver un texto con el detalle
//     api.monedas(id, n)              suma/resta monedas
//     api.efecto(id, nombre, valor)   efectos para la siguiente tirada:
//                                     dadosExtra, sumaDado, dadoFijo, dadoPequeno, reversa, escudo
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
    descripcion: 'Te protege de la próxima casilla roja o maldita (no de shots ni retos). Solo puedes tener un escudo activo.',
    bloqueado: (j) => !!j.efectos?.escudo,
    textoBloqueo: 'Ya tienes un escudo activo',
    reclamar: (j) => ({ efectos: { ...(j.efectos || {}), escudo: true } }), // se aplica al instante, en el mismo paso que se gasta
    usar: () => {},
  },
  {
    id: 'mano-de-mono', nombre: 'Mano de mono', icono: '🐒', precio: 8, pide: 'jugador',
    descripcion: 'Le robas de 5 a 15 monedas (al azar) a otro jugador.',
    usar: ({ yo, objetivo, api }) => {
      const n = Math.min(objetivo.monedas || 0, 5 + Math.floor(Math.random() * 11));
      api.monedas(objetivo.id, -n); api.monedas(yo.id, n);
      return `le robó ${n} 🪙`;
    },
  },
  {
    id: 'portal', nombre: 'Portal', icono: '🌀', precio: 10, pide: 'jugador',
    descripcion: 'Intercambias tu lugar en el tablero con otro jugador. Úsalo en cualquier momento de tu turno.',
    usar: ({ yo, objetivo, api }) => api.intercambiarPosicion(yo.id, objetivo.id),
  },
  {
    id: 'pase', nombre: 'Pase VIP', icono: '🎟️', precio: 3, cuando: 'carta',
    descripcion: 'Te salvas de un shot o reto sin perder monedas (se gasta al instante: no se acumulan).',
    reclamar: () => ({ pendiente: null }), // quita el shot/reto al instante
    usar: () => {},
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
  habilidadUsada: 'Úsalo después de gastar tu habilidad activa',
};
