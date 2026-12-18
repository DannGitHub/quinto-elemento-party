// SERVICIO DE FLUJO DE MINIJUEGOS
// Pasos reutilizables para minijuegos que los necesiten (se activan con `flujo` en el minijuego):
//   reglas → votacion (¿equipos al azar o elegidos?) → armado → confirmar → bracket → resultados
//
// Estado en la base de datos:  partidas/{CODIGO}/flujo
//   { ronda, paso, jugadores: [ids], listos: {id:true}, votos: {id:'azar'|'elegir'}, modo,
//     equipos: { eX: [ids] }, bracket: { R, partidos: { 'r-m': { r, m, a, b, g } } }, historial: [claves] }
import { minijuegoPorId } from '../../minijuegos/index.js';
import { nuevaPartida, crearServicioImpostor } from './impostor.js';
import { iniciarPresentaciones, crearServicioPresentaciones } from './presentaciones.js';

const mezclar = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const limpio = (o) => JSON.parse(JSON.stringify(o)); // Firebase no acepta `undefined`
const nuevaClave = () => 'e' + Math.random().toString(36).slice(2, 7);

// ---------- equipos ----------
export function equipoDe(f, id) {
  return Object.entries(f?.equipos || {}).find(([, miembros]) => miembros.includes(id))?.[0] || null;
}
export const libres = (f) => (f.jugadores || []).filter((id) => !equipoDe(f, id));

/** Equipos al azar de `tam` personas. Los que sobren se reparten en equipos al azar (ej. un trío). */
export function armarAzar(ids, tam = 2) {
  const t = mezclar(ids);
  const nEquipos = Math.max(1, Math.floor(t.length / tam));
  const grupos = Array.from({ length: nEquipos }, (_, k) => t.slice(k * tam, k * tam + tam));
  const sobran = t.slice(nEquipos * tam);
  mezclar(grupos.map((_, k) => k)).slice(0, sobran.length).forEach((k, i) => grupos[k].push(sobran[i]));
  return Object.fromEntries(grupos.filter((g) => g.length).map((g) => [nuevaClave(), g]));
}

// ---------- bracket de eliminación directa ----------
/** Si los equipos no son potencia de 2, algunos (al azar) pasan directo a la siguiente ronda. */
export function generarBracket(claves) {
  const T = mezclar(claves);
  let size = 2;
  while (size < T.length) size *= 2;
  const R = Math.log2(size);
  const byes = size - T.length;
  const partidos = {};
  let k = 0;
  for (let m = 0; m < size / 2; m++) {
    partidos[`0-${m}`] = m < byes ? { r: 0, m, a: T[k++], b: 'BYE' } : { r: 0, m, a: T[k++], b: T[k++] };
  }
  for (let r = 1; r < R; r++) for (let m = 0; m < size / 2 ** (r + 1); m++) partidos[`${r}-${m}`] = { r, m };
  return propagar({ R, partidos });
}

/** Recalcula quién juega en cada ronda según los ganadores y resuelve los pases directos. */
export function propagar(br) {
  const P = br.partidos;
  for (let r = 0; r < br.R; r++) {
    for (let m = 0; P[`${r}-${m}`]; m++) {
      const p = P[`${r}-${m}`];
      if (r > 0) {
        const a = P[`${r - 1}-${2 * m}`]?.g, b = P[`${r - 1}-${2 * m + 1}`]?.g;
        if (p.a !== a || p.b !== b) { p.a = a; p.b = b; delete p.g; }
      }
      if (p.a && p.b === 'BYE') p.g = p.a;
      else if (p.b && p.a === 'BYE') p.g = p.b;
    }
  }
  return br;
}

/** El partido que toca ahora: el primero con ambos equipos listos y sin ganador. */
export function partidoActual(br) {
  if (!br) return null;
  const pend = Object.entries(br.partidos).filter(([, p]) => p.a && p.b && p.a !== 'BYE' && p.b !== 'BYE' && !p.g);
  pend.sort(([, x], [, y]) => x.r - y.r || x.m - y.m);
  return pend[0] ? { clave: pend[0][0], ...pend[0][1] } : null;
}

export const campeon = (br) => br?.partidos[`${br.R - 1}-0`]?.g || null;

/** Lugar de cada equipo: 1 campeón, 2 finalista, 3 semifinal, 5 cuartos, 9 octavos... */
export function lugares(br) {
  const out = {};
  for (const p of Object.values(br.partidos)) {
    if (!p.g || p.a === 'BYE' || p.b === 'BYE' || !p.a || !p.b) continue;
    const perdedor = p.g === p.a ? p.b : p.a;
    out[perdedor] = 2 ** (br.R - 1 - p.r) + 1;
  }
  const c = campeon(br);
  if (c) out[c] = 1;
  return out;
}

export const nombreRonda = (r, R) => ({ 0: 'FINAL', 1: 'SEMIFINAL', 2: 'CUARTOS', 3: 'OCTAVOS' }[R - 1 - r] || `RONDA ${r + 1}`);

// ---------- servicio ----------
export function crearServicioFlujo({ db, P, evento, nombre }) {
  const ruta = (c) => `${P(c)}/flujo`;
  const nombreEquipo = (f, e) => (f.equipos?.[e] || []).map(nombre).join(' & ');
  // configuración del flujo + datos del minijuego que usan los juegos (palabras, puntos...)
  const conf = (f) => { const mj = minijuegoPorId(f.minijuego) || {}; return { ...mj, ...(mj.flujo || {}) }; };

  /** Cambia el estado con una transacción; `fn` modifica una copia y puede devolver false para cancelar. */
  async function cambiar(codigo, fn) {
    let extra = null;
    const res = await db.transaction(ruta(codigo), (actual) => {
      if (!actual) return undefined;
      const f = limpio(actual);
      const r = fn(f);
      if (r === false) return undefined;
      extra = r;
      return limpio(f);
    });
    return { ok: res.committed, f: res.value, extra };
  }

  function despuesDeVotar(f) {
    const v = Object.values(f.votos || {});
    const azar = v.filter((x) => x === 'azar').length, elegir = v.length - azar;
    f.modo = azar === elegir ? (Math.random() < 0.5 ? 'azar' : 'elegir') : azar > elegir ? 'azar' : 'elegir';
    if (f.modo === 'azar') { f.equipos = armarAzar(f.jugadores, conf(f).equipos?.tamano || 2); f.paso = 'confirmar'; }
    else { f.equipos = {}; f.paso = 'armado'; }
  }

  function despuesDeReglas(f) {
    const c = conf(f);
    if (c.juego === 'impostor') { f.paso = 'impostor'; nuevaPartida(f, c); }
    else if (c.equipos?.votacion) f.paso = 'votacion';
    else if (c.equipos) { f.modo = 'azar'; f.equipos = armarAzar(f.jugadores, c.equipos.tamano || 2); f.paso = 'confirmar'; }
    else f.paso = 'resultados';
  }

  const todos = (f, mapa) => f.jugadores.every((id) => mapa?.[id]);

  async function terminarBracket(codigo, f) {
    const lug = lugares(f.bracket);
    const porJugador = {};
    for (const [e, l] of Object.entries(lug)) for (const id of f.equipos[e] || []) porJugador[id] = l;
    await db.set(`${P(codigo)}/resultados/${f.ronda}`, porJugador);
    await evento(codigo, `🏆 ¡${nombreEquipo(f, campeon(f.bracket))} ganaron el torneo!`, 'resultado');
  }

  const imp = crearServicioImpostor({ cambiar, conf, evento, nombre, palabraDe: (f) => conf(f).palabras[f.imp.palabra] });
  const conAviso = (fn) => async (...args) => {
    const r = await fn(...args);
    if (r.ok && r.f?.imp?.fase !== 'votacion') await imp.avisarVotacion(args[0], r.f);
    return r;
  };

  return {
    presentaciones: crearServicioPresentaciones({ db, P, cambiar, evento, nombreEquipo }),
    impostor: {
      ...imp,
      votar: conAviso(imp.votar),
      cerrarVotacion: conAviso(imp.cerrarVotacion),
      /** Admin: termina el minijuego y manda los puntos a la revisión final. */
      async terminar(codigo) {
        const r = await cambiar(codigo, (f) => {
          if (f.paso !== 'impostor' || !['tabla'].includes(f.imp?.fase)) return false;
          f.paso = 'resultados';
        });
        if (r.ok) await db.set(`${P(codigo)}/resultados/${r.f.ronda}`, r.f.imp.puntos);
        return r;
      },
    },
    async iniciar(codigo, ronda, idMinijuego, jugadores) {
      await db.set(ruta(codigo), { ronda, minijuego: idMinijuego, paso: 'reglas', jugadores });
    },
    borrar: (codigo) => db.set(ruta(codigo), null),

    listo: (codigo, id) => cambiar(codigo, (f) => {
      if (f.paso !== 'reglas') return false;
      f.listos = { ...(f.listos || {}), [id]: true };
      if (todos(f, f.listos)) despuesDeReglas(f);
    }),
    saltarReglas: (codigo) => cambiar(codigo, (f) => { if (f.paso !== 'reglas') return false; despuesDeReglas(f); }),

    votar: (codigo, id, opcion) => cambiar(codigo, (f) => {
      if (f.paso !== 'votacion') return false;
      f.votos = { ...(f.votos || {}), [id]: opcion };
      if (todos(f, f.votos)) despuesDeVotar(f);
    }),
    cerrarVotacion: (codigo) => cambiar(codigo, (f) => { if (f.paso !== 'votacion') return false; despuesDeVotar(f); }),

    /** Modo "elegir": forma equipo con otro jugador libre. */
    formar: (codigo, id, otro) => cambiar(codigo, (f) => {
      if (f.paso !== 'armado' || equipoDe(f, id) || equipoDe(f, otro) || id === otro) return false;
      f.equipos = { ...(f.equipos || {}), [nuevaClave()]: [id, otro] };
      if (!libres(f).length) f.paso = 'confirmar';
    }),
    /** Para el que sobra (impares): se une a un equipo existente. */
    unirse: (codigo, id, equipo) => cambiar(codigo, (f) => {
      if (f.paso !== 'armado' || equipoDe(f, id) || !f.equipos?.[equipo]) return false;
      f.equipos[equipo] = [...f.equipos[equipo], id];
      if (!libres(f).length) f.paso = 'confirmar';
    }),
    salir: (codigo, id) => cambiar(codigo, (f) => {
      if (f.modo !== 'elegir' || !['armado', 'confirmar'].includes(f.paso)) return false;
      const e = equipoDe(f, id);
      if (!e) return false;
      const resto = f.equipos[e].filter((x) => x !== id);
      if (resto.length >= 2) f.equipos[e] = resto; else delete f.equipos[e];
      f.paso = 'armado';
    }),
    /** Admin: arma al azar a los que faltan. */
    completarAzar: (codigo) => cambiar(codigo, (f) => {
      if (f.paso !== 'armado') return false;
      const sueltos = libres(f);
      const tam = conf(f).equipos?.tamano || 2;
      if (sueltos.length >= 2) Object.assign(f.equipos = f.equipos || {}, armarAzar(sueltos, tam));
      else if (sueltos.length === 1) {
        const ks = Object.keys(f.equipos || {});
        if (ks.length) { const k = ks[Math.floor(Math.random() * ks.length)]; f.equipos[k] = [...f.equipos[k], sueltos[0]]; }
        else f.equipos = { [nuevaClave()]: sueltos };
      }
      f.paso = 'confirmar';
    }),
    /** Admin: volver a sortear (azar) o volver a elegir (elegir). */
    rehacer: (codigo) => cambiar(codigo, (f) => {
      if (f.paso !== 'confirmar') return false;
      if (f.modo === 'azar') f.equipos = armarAzar(f.jugadores, conf(f).equipos?.tamano || 2);
      else { f.equipos = {}; f.paso = 'armado'; }
    }),

    async confirmarEquipos(codigo) {
      const r = await cambiar(codigo, (f) => {
        if (f.paso !== 'confirmar') return false;
        const c = conf(f);
        if (c.bracket) { f.bracket = generarBracket(Object.keys(f.equipos)); f.historial = []; f.paso = 'bracket'; }
        else if (c.juego === 'presentaciones') iniciarPresentaciones(f, c);
        else f.paso = 'resultados';
      });
      if (r.ok) await evento(codigo, r.f.bracket ? '🗂️ ¡Equipos confirmados! Se sorteó el bracket' : '🗂️ ¡Equipos confirmados!', 'minijuego');
      return r;
    },

    /** Un integrante de cualquiera de los dos equipos del partido actual reporta si ganó o perdió. */
    async reportar(codigo, id, gano) {
      const r = await cambiar(codigo, (f) => {
        const p = partidoActual(f.bracket);
        const e = equipoDe(f, id);
        if (f.paso !== 'bracket' || !p || (e !== p.a && e !== p.b)) return false;
        return fijarGanador(f, p.clave, gano ? e : e === p.a ? p.b : p.a);
      });
      return terminarSiToca(codigo, r);
    },
    async adminGanador(codigo, clave, equipo) {
      const r = await cambiar(codigo, (f) => {
        const p = f.bracket?.partidos[clave];
        if (!['bracket', 'resultados'].includes(f.paso) || !p || (equipo !== p.a && equipo !== p.b)) return false;
        return fijarGanador(f, clave, equipo);
      });
      return terminarSiToca(codigo, r);
    },
    /** Admin: deshace el último resultado. */
    deshacer: async (codigo) => {
      const r = await cambiar(codigo, (f) => {
      const h = f.historial || [];
      if (!h.length) return false;
      const clave = h.pop();
      f.historial = h;
      delete f.bracket.partidos[clave].g;
      propagar(f.bracket);
      f.paso = 'bracket';
      });
      if (r.ok) await db.set(`${P(codigo)}/resultados/${r.f.ronda}`, null);
      return r;
    },
  };

  function fijarGanador(f, clave, ganador) {
    const p = f.bracket.partidos[clave];
    const perdedor = ganador === p.a ? p.b : p.a;
    p.g = ganador;
    f.historial = [...(f.historial || []).filter((x) => x !== clave), clave];
    propagar(f.bracket);
    f.paso = campeon(f.bracket) ? 'resultados' : 'bracket';
    return { ganador, perdedor };
  }

  async function terminarSiToca(codigo, r) {
    if (!r.ok) return { ok: false, error: 'Ese resultado ya no aplica' };
    await evento(codigo, `🕹️ ${nombreEquipo(r.f, r.extra.ganador)} le ganaron a ${nombreEquipo(r.f, r.extra.perdedor)}`, 'partido');
    if (r.f.paso === 'resultados') await terminarBracket(codigo, r.f);
    return { ok: true };
  }
}
