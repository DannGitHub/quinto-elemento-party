// JUEGO DEL IMPOSTOR — se monta sobre el servicio de flujo (paso 'impostor').
//
// Una "partida" = una palabra secreta y un impostor. Cada partida tiene rondas:
//   pistas (en la vida real) → votación → resultado → ... hasta que sacan al impostor o él gana.
// Entre partidas se muestra la tabla de puntos; el admin decide si sigue o termina.
//
// Estado: flujo.imp = { partida, palabra, impostor, vivos, ronda, fase, orden, votos, ultimo,
//                       puntos, usadas, vecesImpostor, historial }
//   fase: 'pistas' | 'votacion' | 'resultado' | 'adivinar' | 'tabla'

const azar = (arr) => arr[Math.floor(Math.random() * arr.length)];
const mezclar = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Puntos (se reparten al terminar cada partida; nadie pierde puntos):
//  - Impostor: +porRonda por cada ronda que sobrevive, y +impostorGana extra si gana (adivina la palabra o queda de último).
//  - Grupo (si gana): (jugadores − 1) − rondas que sobrevivió el impostor, y +grupoPrimeraRonda si lo sacan en la primera ronda.
//  - Si el impostor gana, el grupo suma 0.
export const PUNTOS_DEFECTO = { porRonda: 2, impostorGana: 2, grupoPrimeraRonda: 2 };

export const quedanPalabras = (f, conf) => conf.palabras.some((_, i) => !f.imp?.usadas?.[i]);

/** Empieza una partida nueva: palabra sin usar y un impostor (prioriza a quien lo ha sido menos). */
export function nuevaPartida(f, conf) {
  const imp = f.imp || {};
  const disp = conf.palabras.map((_, i) => i).filter((i) => !imp.usadas?.[i]);
  if (!disp.length || f.jugadores.length < 3) return false;
  const palabra = azar(disp);
  const veces = imp.vecesImpostor || {};
  const min = Math.min(...f.jugadores.map((id) => veces[id] || 0));
  const impostor = azar(f.jugadores.filter((id) => (veces[id] || 0) === min));
  f.imp = {
    usadas: { ...(imp.usadas || {}), [palabra]: true },
    vecesImpostor: { ...veces, [impostor]: (veces[impostor] || 0) + 1 },
    puntos: Object.fromEntries(f.jugadores.map((id) => [id, imp.puntos?.[id] || 0])),
    historial: imp.historial || [],
    partida: (imp.partida || 0) + 1,
    palabra, impostor, vivos: [...f.jugadores], ronda: 1, fase: 'pistas', orden: mezclar(f.jugadores),
  };
  return true;
}

function cerrarPartida(f, ganador) {
  const imp = f.imp;
  imp.ganador = ganador;
  imp.fase = 'tabla';
  imp.historial = [...(imp.historial || []), { palabra: imp.palabra, impostor: imp.impostor, ganador, rondas: imp.ronda }];
}

/** Reparte los puntos de la partida. `sobrevividas` = rondas que el impostor logró pasar. */
export function puntuar(f, conf, { gana, sobrevividas }) {
  const imp = f.imp, pts = { ...PUNTOS_DEFECTO, ...(conf.puntos || {}) };
  const N = f.jugadores.length;
  imp.puntos[imp.impostor] += pts.porRonda * sobrevividas + (gana ? pts.impostorGana : 0);
  if (!gana) {
    const grupo = Math.max(0, (N - 1) - sobrevividas) + (sobrevividas === 0 ? pts.grupoPrimeraRonda : 0);
    f.jugadores.filter((id) => id !== imp.impostor).forEach((id) => { imp.puntos[id] += grupo; });
  }
}

/** Cuenta los votos. Empate o sin votos = nadie sale (el impostor sobrevive la ronda). */
export function resolverVotacion(f, conf) {
  const imp = f.imp;
  const conteo = {};
  Object.values(imp.votos || {}).forEach((t) => { conteo[t] = (conteo[t] || 0) + 1; });
  const max = Math.max(0, ...Object.values(conteo));
  const top = Object.keys(conteo).filter((k) => conteo[k] === max);
  const eliminado = max > 0 && top.length === 1 ? top[0] : null;
  imp.ultimo = { conteo, eliminado, eraImpostor: eliminado === imp.impostor, ronda: imp.ronda };
  if (eliminado === imp.impostor) { imp.fase = 'adivinar'; return; }
  if (eliminado) imp.vivos = imp.vivos.filter((x) => x !== eliminado);
  if (imp.vivos.length <= 2) {
    puntuar(f, conf, { gana: true, sobrevividas: imp.ronda });
    cerrarPartida(f, 'impostor');
  } else imp.fase = 'resultado';
}

export function crearServicioImpostor({ cambiar, conf, evento, nombre, palabraDe }) {
  return {
    irAVotar: (codigo) => cambiar(codigo, (f) => {
      if (f.imp?.fase !== 'pistas') return false;
      f.imp.fase = 'votacion'; f.imp.votos = null;
    }),
    votar: (codigo, id, objetivo) => cambiar(codigo, (f) => {
      const imp = f.imp;
      if (imp?.fase !== 'votacion' || !imp.vivos.includes(id) || !imp.vivos.includes(objetivo) || id === objetivo) return false;
      imp.votos = { ...(imp.votos || {}), [id]: objetivo };
      if (imp.vivos.every((x) => imp.votos[x])) resolverVotacion(f, conf(f));
    }),
    cerrarVotacion: (codigo) => cambiar(codigo, (f) => {
      if (f.imp?.fase !== 'votacion') return false;
      resolverVotacion(f, conf(f));
    }),
    siguienteRonda: (codigo) => cambiar(codigo, (f) => {
      const imp = f.imp;
      if (imp?.fase !== 'resultado') return false;
      imp.ronda += 1; imp.fase = 'pistas'; imp.votos = null; imp.orden = mezclar(imp.vivos);
    }),
    /** El impostor expulsado dice su intento en voz alta; él (o el admin) marca si le atinó. */
    adivino: async (codigo, acerto) => {
      const r = await cambiar(codigo, (f) => {
        if (f.imp?.fase !== 'adivinar') return false;
        puntuar(f, conf(f), { gana: !!acerto, sobrevividas: f.imp.ronda - 1 });
        cerrarPartida(f, acerto ? 'impostor' : 'grupo');
      });
      if (r.ok) await evento(codigo, acerto ? `🕵️ ¡${nombre(r.f.imp.impostor)} adivinó la palabra y gana como impostor!` : `🎉 ¡El grupo gana! ${nombre(r.f.imp.impostor)} no adivinó la palabra`, 'impostor');
      return r;
    },
    siguientePartida: (codigo) => cambiar(codigo, (f) => {
      if (f.imp?.fase !== 'tabla') return false;
      return nuevaPartida(f, conf(f)) ? undefined : false;
    }),
    async avisarVotacion(codigo, f) {
      const u = f.imp?.ultimo;
      if (!u || !['resultado', 'adivinar', 'tabla'].includes(f.imp.fase)) return;
      if (!u.eliminado) return evento(codigo, '🗳️ Empate: nadie sale. El impostor sobrevive esta ronda.', 'impostor');
      if (u.eraImpostor) return evento(codigo, `🗳️ ¡Expulsaron a ${nombre(u.eliminado)} y SÍ era el impostor! Ahora tiene que adivinar la palabra.`, 'impostor');
      await evento(codigo, `🗳️ Expulsaron a ${nombre(u.eliminado)}... y NO era el impostor 😱`, 'impostor');
      if (f.imp.fase === 'tabla') await evento(codigo, `🕵️ ¡${nombre(f.imp.impostor)} era el impostor y ganó! La palabra era: ${palabraDe(f)}`, 'impostor');
    },
  };
}
