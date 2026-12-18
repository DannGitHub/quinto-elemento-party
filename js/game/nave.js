// PAREN LA NAVE — se monta sobre el servicio de flujo (paso 'nave').
//
// Una "partida" = una pregunta numérica y un Alien que conoce la respuesta real (los demás son tripulantes).
//   fase 'alien'  : el Alien escribe la respuesta real en secreto
//   fase 'turnos' : la tripulación se turna; el primero dice un número y queda de CAPITÁN.
//                   Después cada quien sube el número (y pasa a ser capitán), se baja de la nave o CONFÍA en el capitán.
//                   La ronda termina cuando todos los que siguen en la nave (menos el capitán) confían o se bajaron.
//   fase 'reveal' : se revela la respuesta real. Si era MENOR que el número del capitán la nave explota
//                   (puntúan los que se bajaron); si era mayor o igual, puntúan los que siguen en la nave
//                   y el capitán gana extra.
//
// Estado: flujo.nave = { partida, pregunta, alien, orden, fase, respuesta, valor, capitan, turnoDe,
//                        bajados, apuestas, ultimo, puntos, usadas, vecesAlien, historial }

const azar = (arr) => arr[Math.floor(Math.random() * arr.length)];
const mezclar = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export const PUNTOS_NAVE = { salvarse: 3, enNave: 2, capitan: 2 };

export const quedanPreguntas = (f, conf) => conf.preguntas.some((_, i) => !f.nave?.usadas?.[i]);

/** Empieza una pregunta nueva: sin usar, y un Alien (prioriza a quien lo ha sido menos). */
export function nuevaPregunta(f, conf) {
  const n = f.nave || {};
  const disp = conf.preguntas.map((_, i) => i).filter((i) => !n.usadas?.[i]);
  if (!disp.length || f.jugadores.length < 3) return false;
  const pregunta = azar(disp);
  const veces = n.vecesAlien || {};
  const min = Math.min(...f.jugadores.map((id) => veces[id] || 0));
  const alien = azar(f.jugadores.filter((id) => (veces[id] || 0) === min));
  f.nave = {
    usadas: { ...(n.usadas || {}), [pregunta]: true },
    vecesAlien: { ...veces, [alien]: (veces[alien] || 0) + 1 },
    puntos: Object.fromEntries(f.jugadores.map((id) => [id, n.puntos?.[id] || 0])),
    historial: n.historial || [],
    partida: (n.partida || 0) + 1,
    pregunta, alien, fase: 'alien',
    orden: mezclar(f.jugadores.filter((id) => id !== alien)),
    bajados: {}, confian: {}, apuestas: [], capitan: null, valor: null, turnoDe: null, respuesta: null, ultimo: null,
  };
  return true;
}

/** Pasa el turno al siguiente tripulante que siga en la nave (y no sea el capitán). Si no queda nadie, revela. */
function pasarTurno(f, conf) {
  const nv = f.nave, orden = nv.orden;
  const candidatos = orden.filter((id) => !nv.bajados?.[id] && !nv.confian?.[id] && id !== nv.capitan);
  if (!candidatos.length) return revelar(f, conf);
  const desde = Math.max(0, orden.indexOf(nv.turnoDe));
  for (let k = 1; k <= orden.length; k++) {
    const id = orden[(desde + k) % orden.length];
    if (candidatos.includes(id)) { nv.turnoDe = id; return; }
  }
}

export function revelar(f, conf) {
  const nv = f.nave, pts = { ...PUNTOS_NAVE, ...(conf.puntos || {}) };
  const R = Number(nv.respuesta), V = nv.valor;
  const explota = V !== null && R < V;
  const delta = {};
  if (V !== null) {
    for (const id of nv.orden) {
      const bajo = !!nv.bajados?.[id];
      if (explota) { if (bajo) delta[id] = pts.salvarse; }
      else if (!bajo) delta[id] = pts.enNave + (id === nv.capitan ? pts.capitan : 0);
    }
  }
  for (const [id, d] of Object.entries(delta)) nv.puntos[id] = (nv.puntos[id] || 0) + d;
  nv.ultimo = { respuesta: R, valor: V, capitan: nv.capitan, explota, delta };
  nv.fase = 'reveal'; nv.turnoDe = null;
  nv.historial = [...(nv.historial || []), { pregunta: nv.pregunta, alien: nv.alien, respuesta: R, valor: V, explota }];
}

const numero = (x) => { const n = Number(x); return Number.isFinite(n) && n >= 0 && n <= 1e9 ? Math.floor(n) : null; };

export function crearServicioNave({ cambiar, conf, evento, nombre }) {
  const avisar = async (codigo, r) => {
    if (r.ok && r.f?.nave?.fase === 'reveal' && r.f.nave.ultimo) {
      const u = r.f.nave.ultimo;
      await evento(codigo, u.valor === null ? `🛸 Nadie se subió a la nave. La respuesta era ${u.respuesta}`
        : u.explota ? `💥 ¡LA NAVE EXPLOTÓ! La respuesta era ${u.respuesta} y el capitán ${nombre(u.capitan)} había dicho ${u.valor}`
          : `🚀 ¡La nave llegó! La respuesta era ${u.respuesta} y el capitán ${nombre(u.capitan)} había dicho ${u.valor}`, 'nave');
    }
    return r;
  };
  return {
    /** El Alien escribe la respuesta real. */
    responderAlien: (codigo, id, valor) => cambiar(codigo, (f) => {
      const nv = f.nave, n = numero(valor);
      if (nv?.fase !== 'alien' || nv.alien !== id || n === null) return false;
      nv.respuesta = n; nv.fase = 'turnos'; nv.turnoDe = nv.orden[0];
    }),
    /** Un tripulante dice un número mayor al actual y pasa a ser el capitán. */
    subir: async (codigo, id, valor) => avisar(codigo, await cambiar(codigo, (f) => {
      const nv = f.nave, n = numero(valor);
      if (nv?.fase !== 'turnos' || nv.turnoDe !== id || n === null || (nv.valor !== null && n <= nv.valor)) return false;
      nv.valor = n; nv.capitan = id; nv.confian = {}; nv.apuestas = [...(nv.apuestas || []), { id, n }];
      pasarTurno(f, conf(f));
    })),
    /** Un tripulante se baja de la nave (no se puede bajar el primero: nadie ha dicho un número aún). */
    bajarse: async (codigo, id, { admin = false } = {}) => avisar(codigo, await cambiar(codigo, (f) => {
      const nv = f.nave;
      if (nv?.fase !== 'turnos' || nv.turnoDe !== id || (nv.capitan === null && !admin)) return false;
      nv.bajados = { ...(nv.bajados || {}), [id]: true };
      pasarTurno(f, conf(f));
    })),
    /** Un tripulante confía en el capitán actual: se queda en la nave sin subir el número.
     *  La ronda termina cuando todos los de la nave (menos el capitán) se bajaron o confían en él. */
    confiar: async (codigo, id) => avisar(codigo, await cambiar(codigo, (f) => {
      const nv = f.nave;
      if (nv?.fase !== 'turnos' || nv.turnoDe !== id || nv.capitan === null) return false;
      nv.confian = { ...(nv.confian || {}), [id]: true };
      pasarTurno(f, conf(f));
    })),
    /** Admin: pasa a la siguiente pregunta (desde la tabla). */
    siguientePregunta: (codigo) => cambiar(codigo, (f) => {
      if (f.nave?.fase !== 'reveal') return false;
      return nuevaPregunta(f, conf(f)) ? undefined : false;
    }),
    /** Admin: descarta la pregunta actual (si el Alien no responde o algo falló) y pone otra. */
    saltarPregunta: (codigo) => cambiar(codigo, (f) => {
      if (!['alien', 'turnos'].includes(f.nave?.fase)) return false;
      const keep = f.nave;
      f.nave = { ...keep, fase: 'reveal', ultimo: null };
      return nuevaPregunta(f, conf(f)) ? undefined : (f.nave = { ...keep, fase: 'reveal', ultimo: null, saltada: true }, undefined);
    }),
  };
}
