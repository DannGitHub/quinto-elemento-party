// TRES MONOS SABIOS — se monta sobre el servicio de flujo (equipos de 3 → paso 'monos').
//
// Cada ronda hay una palabra. En cada equipo uno es MUDO (ve la palabra y la actúa con mímica), otro SORDO
// (describe lo que ve con sonidos, sin palabras) y otro CIEGO (adivina escuchando). Si el equipo es de más
// de 3, los sobrantes esperan esa ronda y los roles rotan cada ronda.
// Gana la ronda el primer equipo cuyo mudo oye al ciego decir la palabra. Todos los equipos juegan a la vez.
//
// Estado: flujo.monos = { ronda, palabra, roles: {id: rol}, fase: 'jugando'|'tabla', ganador (clave de equipo),
//                         puntos, base, usadas, historial }

const azar = (arr) => arr[Math.floor(Math.random() * arr.length)];

export const PUNTOS_MONOS = { gana: 1 };
export const ROLES = ['mudo', 'sordo', 'ciego'];

export const quedanPalabrasMonos = (f, conf) => conf.palabras.some((_, i) => !f.monos?.usadas?.[i]);

/** Reparte los roles dentro de cada equipo; rotan cada ronda y los de más de 3 esperan por turnos. */
export function asignarRoles(equipos, ronda) {
  const roles = {};
  for (const miembros of Object.values(equipos || {})) {
    const lista = [...ROLES, ...Array(Math.max(0, miembros.length - 3)).fill('espera')].slice(0, miembros.length);
    miembros.forEach((id, i) => { roles[id] = lista[(i + ronda) % lista.length]; });
  }
  return roles;
}

export function nuevaPalabraMonos(f, conf) {
  const m = f.monos || {};
  const disp = conf.palabras.map((_, i) => i).filter((i) => !m.usadas?.[i]);
  if (!disp.length) return false;
  const palabra = azar(disp);
  const ronda = (m.ronda || 0) + 1;
  const puntos = Object.fromEntries(f.jugadores.map((id) => [id, m.puntos?.[id] || 0]));
  f.monos = {
    usadas: { ...(m.usadas || {}), [palabra]: true },
    historial: m.historial || [],
    ronda, palabra, roles: asignarRoles(f.equipos, ronda),
    puntos, base: { ...puntos }, fase: 'jugando', ganador: null,
  };
  return true;
}

function fijarGanador(f, conf, equipo) {
  const mo = f.monos, pts = { ...PUNTOS_MONOS, ...(conf.puntos || {}) };
  mo.puntos = { ...mo.base };
  for (const id of f.equipos[equipo] || []) mo.puntos[id] = (mo.puntos[id] || 0) + pts.gana;
  mo.ganador = equipo; mo.fase = 'tabla';
  mo.historial = [...(mo.historial || []).filter((h) => h.ronda !== mo.ronda), { ronda: mo.ronda, palabra: mo.palabra, ganador: equipo }];
}

export function crearServicioMonos({ cambiar, conf, evento, nombreEquipo }) {
  return {
    /** Un integrante avisa que su equipo ganó (el primero en avisar se lleva la ronda). */
    ganamos: async (codigo, id) => {
      const r = await cambiar(codigo, (f) => {
        const mo = f.monos;
        const eq = Object.entries(f.equipos || {}).find(([, m]) => m.includes(id))?.[0];
        if (mo?.fase !== 'jugando' || !eq) return false;
        fijarGanador(f, conf(f), eq);
        return eq;
      });
      if (r.ok) await evento(codigo, `🐒 ¡${nombreEquipo(r.f, r.extra)} ganaron la ronda ${r.f.monos.ronda}!`, 'monos');
      return r;
    },
    /** Admin: corrige quién ganó (también sirve para deshacer un aviso equivocado). */
    adminGanador: async (codigo, equipo) => {
      const r = await cambiar(codigo, (f) => {
        if (!f.monos || !f.equipos?.[equipo] || !['jugando', 'tabla'].includes(f.monos.fase)) return false;
        fijarGanador(f, conf(f), equipo);
      });
      if (r.ok) await evento(codigo, `🐒 El admin dio la ronda a ${nombreEquipo(r.f, equipo)}`, 'monos');
      return r;
    },
    siguiente: (codigo) => cambiar(codigo, (f) => {
      if (f.monos?.fase !== 'tabla') return false;
      return nuevaPalabraMonos(f, conf(f)) ? undefined : false;
    }),
    /** Admin: descarta la palabra actual (sin puntos) y pone otra. */
    saltarPalabra: (codigo) => cambiar(codigo, (f) => {
      if (f.monos?.fase !== 'jugando') return false;
      const keep = f.monos;
      f.monos = { ...keep, fase: 'tabla', ganador: null, puntos: { ...keep.base } };
      if (!nuevaPalabraMonos(f, conf(f))) return undefined;
    }),
  };
}
