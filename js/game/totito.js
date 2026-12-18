// TOTITO EN RALLY — se monta sobre el servicio de flujo (paso 'totito').
//
// En cada ronda los jugadores se parten en dos grupos parejos (❌ y ⭕), distintos en cada ronda.
// Compiten corriendo en fila hacia un Totito gigante; gana el primer equipo en hacer línea.
// No hay límite de rondas: el admin decide cuándo terminar. Quien gana la ronda suma puntos.
//
// Estado: flujo.totito = { ronda, fase: 'jugando'|'tabla', ganador (clave de equipo), puntos, base, historial }
// Los equipos de la ronda viven en flujo.equipos (así se reutilizan los helpers de equipos).

const mezclar = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export const PUNTOS_TOTITO = { gana: 1 };
export const EQUIPOS_TOTITO = { eX: { ficha: '❌', nombre: 'EQUIPO ❌' }, eO: { ficha: '⭕', nombre: 'EQUIPO ⭕' } };

/** Parte a los jugadores en dos grupos parejos (si son impares, el grupo con uno más se elige al azar). */
export function partirEnDos(ids) {
  const t = mezclar(ids);
  const mitad = t.length / 2;
  const nX = Number.isInteger(mitad) ? mitad : (Math.random() < 0.5 ? Math.ceil(mitad) : Math.floor(mitad));
  return { eX: t.slice(0, nX), eO: t.slice(nX) };
}

export function nuevaRondaTotito(f) {
  const t = f.totito || {};
  const ronda = (t.ronda || 0) + 1;
  const puntos = Object.fromEntries(f.jugadores.map((id) => [id, t.puntos?.[id] || 0]));
  f.equipos = partirEnDos(f.jugadores);
  f.totito = { ronda, fase: 'jugando', ganador: null, puntos, base: { ...puntos }, historial: t.historial || [] };
}

function fijarGanador(f, conf, equipo) {
  const t = f.totito, pts = { ...PUNTOS_TOTITO, ...(conf.puntos || {}) };
  t.puntos = { ...t.base };
  for (const id of f.equipos[equipo] || []) t.puntos[id] = (t.puntos[id] || 0) + pts.gana;
  t.ganador = equipo; t.fase = 'tabla';
  t.historial = [...(t.historial || []).filter((h) => h.ronda !== t.ronda), { ronda: t.ronda, ganador: equipo }];
}

export function crearServicioTotito({ cambiar, conf, evento, nombreEquipo }) {
  return {
    /** Un integrante avisa que su equipo hizo Totito (el primero en avisar se lleva la ronda). */
    hicimos: async (codigo, id) => {
      const r = await cambiar(codigo, (f) => {
        const eq = Object.entries(f.equipos || {}).find(([, m]) => m.includes(id))?.[0];
        if (f.totito?.fase !== 'jugando' || !eq) return false;
        fijarGanador(f, conf(f), eq);
        return eq;
      });
      if (r.ok) await evento(codigo, `⭕ ¡${EQUIPOS_TOTITO[r.extra].nombre} hizo Totito en la ronda ${r.f.totito.ronda}!`, 'monos');
      return r;
    },
    /** Admin: corrige quién ganó (o lo decide si nadie avisó). */
    adminGanador: async (codigo, equipo) => {
      const r = await cambiar(codigo, (f) => {
        if (!f.totito || !f.equipos?.[equipo] || !['jugando', 'tabla'].includes(f.totito.fase)) return false;
        fijarGanador(f, conf(f), equipo);
      });
      if (r.ok) await evento(codigo, `⭕ El admin dio la ronda al ${EQUIPOS_TOTITO[equipo].nombre}`, 'monos');
      return r;
    },
    /** Admin: nueva ronda con equipos sorteados otra vez. */
    siguiente: (codigo) => cambiar(codigo, (f) => {
      if (f.totito?.fase !== 'tabla') return false;
      nuevaRondaTotito(f);
    }),
    /** Admin: vuelve a sortear los equipos de esta ronda (si todavía no hay ganador). */
    resortear: (codigo) => cambiar(codigo, (f) => {
      if (f.totito?.fase !== 'jugando') return false;
      f.equipos = partirEnDos(f.jugadores);
    }),
  };
}
