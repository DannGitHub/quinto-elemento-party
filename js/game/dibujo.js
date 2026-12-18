// DIBUJO GEOMÉTRICO — se monta sobre el servicio de flujo (equipos de 2 → paso 'dibujo').
//
// En cada equipo uno DESCRIBE y el otro DIBUJA (en papel). Solo el que describe ve la imagen y solo puede
// usar formas geométricas ("un círculo", "una nariz ovalada"...). El que dibuja, al adivinar, dice el nombre en
// voz alta y el que describe toca ¡ADIVINÓ!. El primer equipo en lograrlo gana la ronda. Todos ven la misma imagen.
// Los roles rotan solos cada ronda. En equipos de 3, uno describe y los otros dos dibujan.
//
// Estado: flujo.dibujo = { ronda, imagen (índice), fase: 'roles'|'listo'|'jugando'|'tabla', describe: {equipo: id},
//   ganador, puntos, base, usadas, historial }

const azar = (arr) => arr[Math.floor(Math.random() * arr.length)];

export const PUNTOS_DIBUJO = { gana: 1 };
export const quedanImagenes = (f, conf) => conf.imagenes.some((_, i) => !f.dibujo?.usadas?.[i]);

export function iniciarDibujo(f) {
  f.dibujo = {
    ronda: 0, fase: 'roles', describe: {}, ganador: null, usadas: {}, historial: [],
    puntos: Object.fromEntries(f.jugadores.map((id) => [id, 0])), base: Object.fromEntries(f.jugadores.map((id) => [id, 0])),
  };
}

/** Pone una imagen nueva sin repetir. Devuelve false si ya no quedan. */
export function nuevaImagen(f, conf) {
  const d = f.dibujo;
  const disp = conf.imagenes.map((_, i) => i).filter((i) => !d.usadas?.[i]);
  if (!disp.length) return false;
  const imagen = azar(disp);
  const puntos = Object.fromEntries(f.jugadores.map((id) => [id, d.puntos?.[id] || 0]));
  Object.assign(d, { ronda: (d.ronda || 0) + 1, imagen, fase: 'listo', ganador: null, usadas: { ...(d.usadas || {}), [imagen]: true }, puntos, base: { ...puntos } });
  return true;
}

function fijarGanador(f, conf, equipo) {
  const d = f.dibujo, pts = { ...PUNTOS_DIBUJO, ...(conf.puntos || {}) };
  d.puntos = { ...d.base };
  for (const id of f.equipos[equipo] || []) d.puntos[id] = (d.puntos[id] || 0) + pts.gana;
  d.ganador = equipo; d.fase = 'tabla';
  d.historial = [...(d.historial || []).filter((h) => h.ronda !== d.ronda), { ronda: d.ronda, imagen: d.imagen, ganador: equipo }];
}

const faltanRoles = (f) => Object.keys(f.equipos).some((e) => !f.dibujo.describe?.[e]);

export function crearServicioDibujo({ cambiar, conf, evento, nombreEquipo }) {
  const eqDe = (f, id) => Object.entries(f.equipos || {}).find(([, m]) => m.includes(id))?.[0];
  return {
    /** Alguien del equipo dice "yo describo". Se puede cambiar hasta que empiece la ronda. */
    elegirDescriptor: (codigo, id) => cambiar(codigo, (f) => {
      const d = f.dibujo, eq = eqDe(f, id);
      if (!d || !eq || !['roles', 'listo'].includes(d.fase)) return false;
      d.describe = { ...(d.describe || {}), [eq]: id };
      if (d.fase === 'roles' && !faltanRoles(f)) nuevaImagen(f, conf(f));
    }),
    /** Admin: asigna al azar el descriptor de los equipos que no han escogido. */
    completarRoles: (codigo) => cambiar(codigo, (f) => {
      const d = f.dibujo;
      if (d?.fase !== 'roles') return false;
      for (const [e, m] of Object.entries(f.equipos)) if (!d.describe?.[e]) d.describe = { ...(d.describe || {}), [e]: azar(m) };
      nuevaImagen(f, conf(f));
    }),
    /** Admin: da la señal de salida (hasta entonces nadie ve la imagen). */
    empezar: (codigo) => cambiar(codigo, (f) => { if (f.dibujo?.fase !== 'listo') return false; f.dibujo.fase = 'jugando'; }),
    /** El que describe avisa que su pareja dijo el nombre correcto. */
    adivino: async (codigo, id) => {
      const r = await cambiar(codigo, (f) => {
        const d = f.dibujo, eq = eqDe(f, id);
        if (d?.fase !== 'jugando' || !eq || d.describe?.[eq] !== id) return false;
        fijarGanador(f, conf(f), eq);
        return eq;
      });
      if (r.ok) await evento(codigo, `✏️ ¡${nombreEquipo(r.f, r.extra)} adivinaron en la ronda ${r.f.dibujo.ronda}!`, 'monos');
      return r;
    },
    adminGanador: async (codigo, equipo) => {
      const r = await cambiar(codigo, (f) => {
        if (!f.dibujo || !f.equipos?.[equipo] || !['jugando', 'tabla'].includes(f.dibujo.fase)) return false;
        fijarGanador(f, conf(f), equipo);
      });
      if (r.ok) await evento(codigo, `✏️ El admin dio la ronda a ${nombreEquipo(r.f, equipo)}`, 'monos');
      return r;
    },
    /** Admin: nueva ronda; los roles rotan dentro de cada equipo. */
    siguiente: (codigo) => cambiar(codigo, (f) => {
      const d = f.dibujo;
      if (d?.fase !== 'tabla') return false;
      const prev = d.describe;
      if (!nuevaImagen(f, conf(f))) return false;
      f.dibujo.describe = Object.fromEntries(Object.entries(f.equipos).map(([e, m]) => [e, m[(Math.max(0, m.indexOf(prev?.[e])) + 1) % m.length]]));
    }),
    /** Admin: descarta la imagen actual (sin puntos) y pone otra. */
    saltar: (codigo) => cambiar(codigo, (f) => {
      const d = f.dibujo;
      if (!['listo', 'jugando'].includes(d?.fase)) return false;
      return nuevaImagen(f, conf(f)) ? undefined : false;
    }),
  };
}
