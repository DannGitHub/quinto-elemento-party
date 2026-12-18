// BASTA — se monta sobre el servicio de flujo (individual, paso 'basta').
//
// Cada ronda sale una letra y 7 categorías. Todos escriben en papel. Quien termina toca ¡BASTA! en la app:
// las categorías se ocultan y cada jugador ingresa cuántas respuestas VÁLIDAS tiene (el grupo decide cuáles
// valen). Esas respuestas son sus puntos de la ronda. Entre rondas se ve la tabla. Se sigue hasta que el admin
// termine o se acaben las letras.
//
// Estado: flujo.basta = { ronda, letra, categorias:[..], fase: 'escribiendo'|'conteo'|'tabla', quien (id de quien
//   dijo basta), conteos:{id:n}, puntos, base, letrasUsadas:{L:true}, historial:[{ronda, letra}] }

const azar = (arr) => arr[Math.floor(Math.random() * arr.length)];
const mezclar = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Sin letras difíciles (K, Q, W, X, Y, Z, Ñ)
export const LETRAS_BASTA = 'ABCDEFGHIJLMNOPRSTUV'.split('');
export const CATEGORIAS_POR_RONDA = 7;

export const quedanLetras = (f) => LETRAS_BASTA.some((l) => !f.basta?.letrasUsadas?.[l]);

export function nuevaRondaBasta(f, conf) {
  const b = f.basta || {};
  const disp = LETRAS_BASTA.filter((l) => !b.letrasUsadas?.[l]);
  if (!disp.length) return false;
  const letra = azar(disp);
  const puntos = Object.fromEntries(f.jugadores.map((id) => [id, b.puntos?.[id] || 0]));
  f.basta = {
    ronda: (b.ronda || 0) + 1, letra,
    categorias: mezclar(conf.categorias).slice(0, conf.porRonda || CATEGORIAS_POR_RONDA),
    fase: 'escribiendo', quien: null, conteos: {},
    puntos, base: { ...puntos },
    letrasUsadas: { ...(b.letrasUsadas || {}), [letra]: true },
    historial: b.historial || [],
  };
  return true;
}

/** Suma los conteos a la base. Los que no ingresaron cuentan 0. */
function cerrarConteo(f) {
  const b = f.basta;
  b.puntos = { ...b.base };
  for (const id of f.jugadores) b.puntos[id] = (b.puntos[id] || 0) + (b.conteos?.[id] || 0);
  b.fase = 'tabla';
  b.historial = [...(b.historial || []).filter((h) => h.ronda !== b.ronda), { ronda: b.ronda, letra: b.letra }];
}

export function crearServicioBasta({ cambiar, conf, evento, nombre }) {
  return {
    /** Cualquier jugador: ¡BASTA! Oculta las categorías y abre el conteo. */
    basta: async (codigo, id) => {
      const r = await cambiar(codigo, (f) => {
        if (f.basta?.fase !== 'escribiendo' || !f.jugadores.includes(id)) return false;
        f.basta.fase = 'conteo'; f.basta.quien = id;
      });
      if (r.ok) await evento(codigo, `✋ ¡BASTA! dijo ${nombre(r.f.basta.quien)} (letra ${r.f.basta.letra})`, 'monos');
      return r;
    },
    /** Cada jugador ingresa cuántas respuestas válidas tiene (puede cambiarlo hasta que cierre el conteo). */
    contar: (codigo, id, n) => cambiar(codigo, (f) => {
      const max = f.basta?.categorias?.length || 0;
      const v = Math.floor(Number(n));
      if (f.basta?.fase !== 'conteo' || !f.jugadores.includes(id) || !(v >= 0 && v <= max)) return false;
      f.basta.conteos = { ...(f.basta.conteos || {}), [id]: v };
      if (f.jugadores.every((j) => f.basta.conteos[j] !== undefined)) cerrarConteo(f);
    }),
    /** Admin: cierra el conteo aunque falte gente (los que faltan suman 0). */
    cerrarConteo: (codigo) => cambiar(codigo, (f) => { if (f.basta?.fase !== 'conteo') return false; cerrarConteo(f); }),
    /** Admin: reabre el conteo para corregir (se conservan los números ya ingresados). */
    reabrir: (codigo) => cambiar(codigo, (f) => {
      if (f.basta?.fase !== 'tabla') return false;
      f.basta.fase = 'conteo'; f.basta.puntos = { ...f.basta.base };
    }),
    /** Admin: siguiente ronda con otra letra. */
    siguiente: (codigo) => cambiar(codigo, (f) => {
      if (f.basta?.fase !== 'tabla') return false;
      return nuevaRondaBasta(f, conf(f)) ? undefined : false;
    }),
    /** Admin: cambia las categorías y la letra de la ronda (solo mientras escriben). */
    resortear: (codigo) => cambiar(codigo, (f) => {
      if (f.basta?.fase !== 'escribiendo') return false;
      const b = f.basta, c = conf(f);
      b.categorias = mezclar(c.categorias).slice(0, c.porRonda || CATEGORIAS_POR_RONDA);
    }),
  };
}
