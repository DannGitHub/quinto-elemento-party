// CONCURSO DE PRESENTACIONES — se monta sobre el servicio de flujo (paso 'presentaciones').
//   prep (cuenta regresiva) → presentando (una pareja a la vez, en orden al azar) → ranking → resultados
//
// Estado: flujo.pres = { fase, fin, orden: [equipos], actual, rankings: { equipo: [equipos de mejor a peor] },
//                        promedios, lugares }
import { equipoDe } from './flujo.js';

const mezclar = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function iniciarPresentaciones(f, conf) {
  f.paso = 'presentaciones';
  f.pres = { fase: 'prep', fin: Date.now() + (conf.prepMinutos || 10) * 60000, orden: mezclar(Object.keys(f.equipos)), actual: 0 };
}

/** Promedio del lugar que le dieron a cada equipo los demás equipos (menor = mejor). */
export function calcularLugares(f) {
  const equipos = Object.keys(f.equipos);
  const votos = Object.fromEntries(equipos.map((e) => [e, []]));
  for (const lista of Object.values(f.pres.rankings || {})) lista.forEach((e, i) => votos[e]?.push(i + 1));
  const promedios = Object.fromEntries(equipos.map((e) => [e, votos[e].length ? votos[e].reduce((a, b) => a + b, 0) / votos[e].length : 99]));
  const lugares = Object.fromEntries(equipos.map((e) => [e, 1 + equipos.filter((o) => promedios[o] < promedios[e]).length]));
  return { promedios, lugares };
}

export function crearServicioPresentaciones({ db, P, cambiar, evento, nombreEquipo }) {
  function cerrar(f) {
    const { promedios, lugares } = calcularLugares(f);
    f.pres.promedios = promedios; f.pres.lugares = lugares; f.pres.fase = 'fin';
    f.paso = 'resultados';
  }
  async function alTerminar(codigo, r) {
    if (!r.ok || r.f.paso !== 'resultados') return r;
    const porJugador = {};
    for (const [e, l] of Object.entries(r.f.pres.lugares)) for (const id of r.f.equipos[e] || []) porJugador[id] = l;
    await db.set(`${P(codigo)}/resultados/${r.f.ronda}`, porJugador);
    const gan = Object.entries(r.f.pres.lugares).filter(([, l]) => l === 1).map(([e]) => nombreEquipo(r.f, e)).join(' y ');
    await evento(codigo, `🎤 ¡Ganaron el concurso: ${gan}!`, 'partido');
    return r;
  }
  return {
    masTiempo: (codigo, min) => cambiar(codigo, (f) => {
      if (f.pres?.fase !== 'prep') return false;
      f.pres.fin = Math.max(f.pres.fin, Date.now()) + min * 60000;
    }),
    async empezar(codigo) {
      const r = await cambiar(codigo, (f) => { if (f.pres?.fase !== 'prep') return false; f.pres.fase = 'presentando'; f.pres.actual = 0; });
      if (r.ok) await evento(codigo, `🎤 ¡Se acabó el tiempo! Presenta primero: ${nombreEquipo(r.f, r.f.pres.orden[0])}`, 'partido');
      return r;
    },
    /** La pareja que presenta (o el admin) indica que terminó. */
    async siguiente(codigo, id, esAdmin) {
      const r = await cambiar(codigo, (f) => {
        const pr = f.pres;
        if (pr?.fase !== 'presentando' || (!esAdmin && equipoDe(f, id) !== pr.orden[pr.actual])) return false;
        pr.actual += 1;
        if (pr.actual >= pr.orden.length) pr.fase = 'ranking';
        if (pr.fase === 'ranking' && Object.keys(f.equipos).length < 2) cerrar(f);
      });
      if (r.ok && r.f.pres.fase === 'presentando') await evento(codigo, `🎤 Sigue: ${nombreEquipo(r.f, r.f.pres.orden[r.f.pres.actual])}`, 'partido');
      if (r.ok && r.f.pres.fase === 'ranking') await evento(codigo, '🗳️ ¡A votar! Cada pareja ordena las demás presentaciones', 'minijuego');
      return alTerminar(codigo, r);
    },
    /** Cualquier integrante manda el ranking de su equipo (el último que mande es el que cuenta). */
    async rankear(codigo, id, lista) {
      const r = await cambiar(codigo, (f) => {
        const e = equipoDe(f, id);
        const otros = Object.keys(f.equipos).filter((x) => x !== e);
        if (f.pres?.fase !== 'ranking' || !e || lista.length !== otros.length || !otros.every((x) => lista.includes(x))) return false;
        f.pres.rankings = { ...(f.pres.rankings || {}), [e]: lista };
        if (Object.keys(f.equipos).every((x) => f.pres.rankings[x])) cerrar(f);
      });
      return alTerminar(codigo, r);
    },
    async cerrarRanking(codigo) {
      const r = await cambiar(codigo, (f) => { if (f.pres?.fase !== 'ranking') return false; cerrar(f); });
      return alTerminar(codigo, r);
    },
  };
}
