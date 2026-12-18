// MOTOR DEL JUEGO — toda la lógica que cambia el estado de la partida.
// Estructura en la base de datos:  partidas/{CODIGO}/
//   info        → estado, ronda, tablero, minijuego actual, minijuegos jugados, PIN admin
//   jugadores/  → un nodo por personaje (monedas, estrellas, posición, etc.)
//   resultados/ → lo que reporta cada jugador en el minijuego de cada ronda
//   eventos/    → feed de lo que va pasando (lo muestra la TV)
//   online/     → quién tiene la app abierta
import { REGLAS } from '../config.js';
import { personajePorId } from '../../personajes/index.js';
import { MINIJUEGOS, minijuegoPorId } from '../../minijuegos/index.js';
import { SHOTS, RETOS } from '../contenido/cartas.js';
import { objetoPorId, MAX_INVENTARIO } from '../../objetos/index.js';
import { sha256 } from './sha256.js';
import { crearServicioFlujo } from './flujo.js';

const azar = (arr) => arr[Math.floor(Math.random() * arr.length)];
const mezclar = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export async function hashPin(codigo, pin) {
  // SHA-256 en JS puro: funciona también al probar por wifi local (http://192.168...)
  return sha256(`qe:${codigo}:${pin}`);
}

// ---------- Tablero ----------
export function generarTablero() {
  const { lado, especiales, rojas } = REGLAS.tablero;
  const total = (lado - 1) * 4;
  const tipos = new Array(total).fill(null);
  tipos[0] = 'inicio';
  const listaEsp = mezclar(Object.entries(especiales).flatMap(([t, n]) => Array(n).fill(t)));
  // repartir especiales espaciadas uniformemente
  const paso = total / listaEsp.length;
  listaEsp.forEach((t, i) => { tipos[Math.round(paso / 2 + i * paso) % total || 1] = t; });
  const libres = tipos.map((t, i) => (t ? null : i)).filter((i) => i !== null);
  const relleno = mezclar([...Array(rojas).fill('roja'), ...Array(libres.length - rojas).fill('azul')]);
  libres.forEach((i, k) => { tipos[i] = relleno[k]; });
  return tipos;
}

/** Lado del cuadrado según cuántas casillas tiene el tablero. */
export const ladoDe = (total) => total / 4 + 1;

/** Coordenadas (fila, columna) de la casilla i en el perímetro, en sentido horario desde arriba-izquierda. */
export function coordenada(i, lado = REGLAS.tablero.lado) {
  const n = lado - 1;
  if (i < n) return [0, i];
  if (i < 2 * n) return [i - n, n];
  if (i < 3 * n) return [n, n - (i - 2 * n)];
  return [n - (i - 3 * n), 0];
}

// ---------- Utilidades de habilidad ----------
export function pasiva(idPersonaje, hook, ...args) {
  const h = personajePorId(idPersonaje)?.habilidad;
  if (h?.tipo === 'pasiva' && typeof h[hook] === 'function') return h[hook](...args);
  return args[args.length - 1];
}
export const costoEstrella = (id) => pasiva(id, 'modCostoEstrella', REGLAS.costoEstrella);

/** ¿Se puede usar este objeto ahorita? */
export function puedeUsarObjeto(obj, j, info, jugadores) {
  if (!obj || !j || info?.estado !== 'jugando') return false;
  if (info.turnos && info.turnos.orden[info.turnos.actual] !== j.id) return false; // solo en tu turno
  if (obj.bloqueado?.(j)) return false;
  switch (obj.cuando || 'turno') {
    case 'carta': return ['negra', 'verde', 'amarilla'].includes(j.pendiente?.tipo);
    case 'todosTiraron': return !j.pendiente && Object.values(jugadores || {}).every((x) => x.id === j.id || (x.tiroRonda || 0) >= info.ronda);
    case 'habilidadUsada': return !j.pendiente && personajePorId(j.id)?.habilidad?.tipo === 'activa' && !!j.habilidadUsada;
    default: return !j.pendiente;
  }
}

// ---------- API del motor ----------
export function crearMotor(db) {
  const P = (codigo) => `partidas/${codigo}`;

  async function evento(codigo, texto, tipo = 'info', extra = {}) {
    await db.push(`${P(codigo)}/eventos`, { t: Date.now(), texto, tipo, ...extra });
  }

  /** Suma a una estadística oculta del jugador (se revela en la premiación final). */
  async function sumarStat(codigo, id, clave, n = 1) {
    if (!n) return;
    await db.transaction(`${P(codigo)}/stats/${id}/${clave}`, (v) => (v || 0) + n);
  }

  async function cambiarMonedas(codigo, id, delta, { contar = true } = {}) {
    let aplicado = 0;
    await db.transaction(`${P(codigo)}/jugadores/${id}/monedas`, (m) => {
      const antes = m || 0;
      const despues = Math.max(0, antes + delta);
      aplicado = despues - antes;
      return despues;
    });
    if (contar && aplicado > 0) await sumarStat(codigo, id, 'monedas', aplicado);
    return aplicado;
  }

  const nombre = (id) => personajePorId(id)?.nombre || id;

  // ---------- Turnos ----------
  // info.turnos = { orden: [ids], actual: índice }. Si no existe (partidas viejas) todos pueden tirar a la vez.
  const esSuTurno = (info, id) => !info?.turnos || info.turnos.orden[info.turnos.actual] === id;

  /** Orden al azar para una ronda nueva (se guarda junto con el resto de `info`). */
  const ordenNuevo = async (codigo) => ({ orden: mezclar(Object.keys((await db.get(`${P(codigo)}/jugadores`)) || {})), actual: 0 });

  async function anunciarOrden(codigo, ronda, t) {
    if (!t.orden.length) return;
    await evento(codigo, `🎲 Orden de la ronda ${ronda}: ${t.orden.map(nombre).join(' → ')}`, 'sistema');
    await evento(codigo, `👉 Turno de ${nombre(t.orden[0])}`, 'turno', { jugador: t.orden[0] });
  }

  /** Pasa al siguiente turno, pero solo si `id` es de verdad el jugador en turno. */
  async function avanzarTurno(codigo, id) {
    let siguiente, fin = false, hubo = false;
    const ronda = (await db.get(`${P(codigo)}/info/ronda`)) || 1;
    const js = (await db.get(`${P(codigo)}/jugadores`)) || {};
    await db.transaction(`${P(codigo)}/info/turnos`, (t) => {
      if (!t || t.orden[t.actual] !== id) return undefined;
      let a = t.actual + 1;
      while (t.orden[a] && (js[t.orden[a]]?.tiroRonda || 0) >= ronda) a++; // ya tiró (p. ej. lo saltó el admin)
      hubo = true; siguiente = t.orden[a] || null; fin = !siguiente;
      return { ...t, actual: a };
    });
    if (!hubo) return false;
    if (siguiente) await evento(codigo, `👉 Turno de ${nombre(siguiente)}`, 'turno', { jugador: siguiente });
    else if (fin) await evento(codigo, '✅ ¡Todos tiraron! El admin puede iniciar el minijuego', 'sistema');
    return true;
  }


  /** Gana quien tenga más ⭐ y luego más 🪙; el último lugar bebe el vaso mágico. */
  async function cerrarPartida(codigo, extraEvento = true) {
    const infoAct = await db.get(`${P(codigo)}/info`);
    if (infoAct?.estado === 'fin' && infoAct.final) return; // ya se premió
    // premiación al estilo Mario Party con las estadísticas ocultas
    const antes = (await db.get(`${P(codigo)}/jugadores`)) || {};
    const stats = (await db.get(`${P(codigo)}/stats`)) || {};
    const premios = calcularPremiosFinales(stats, Object.keys(antes));
    const ajustes = {};
    for (const p of premios) for (const id of p.ids) {
      let aplicado = 0;
      await db.transaction(`${P(codigo)}/jugadores/${id}/estrellas`, (e) => { const n = Math.max(0, (e || 0) + p.estrellas); aplicado = n - (e || 0); return n; });
      ajustes[id] = (ajustes[id] || 0) + aplicado;
    }
    const r = ranking(await db.get(`${P(codigo)}/jugadores`));
    const fin = {
      ganador: r[0]?.id || null, ultimo: null, podio: r.slice(0, 3).map((j) => j.id), premios, ajustes,
      estrellasAntes: Object.fromEntries(Object.entries(antes).map(([id, j]) => [id, j.estrellas || 0])),
      stats: Object.fromEntries(Object.keys(antes).map((id) => [id, { juegos: 0, monedas: 0, shots: 0, rajadas: 0, ...(stats[id] || {}) }])),
    };
    if (r.length >= 2) {
      const ult = r.at(-1);
      const empatados = r.filter((j) => (j.estrellas || 0) === (ult.estrellas || 0) && (j.monedas || 0) === (ult.monedas || 0));
      fin.ultimo = azar(empatados).id;
    }
    await db.update(`${P(codigo)}/info`, { estado: 'fin', minijuego: null, final: fin });
    if (extraEvento) await evento(codigo, '🏆 ¡Se acabó la partida!', 'sistema');
    for (const p of premios.filter((x) => x.ids.length)) await evento(codigo, `${p.icono} ${p.titulo}: ${p.ids.map(nombre).join(' y ')} (${p.valor} ${p.unidad}) ${p.estrellas > 0 ? '+1' : '−1'} ⭐`, 'sistema');
    if (fin.ganador) await evento(codigo, `🏆 ¡${nombre(fin.ganador)} GANÓ LA PARTIDA!`, 'copa', { jugador: fin.ganador });
    if (fin.ultimo) await evento(codigo, `🧪 ${nombre(fin.ultimo)} quedó en último lugar: ¡se toma lo que quede en el VASO MÁGICO!`, 'copa', { jugador: fin.ultimo });
  }

  /** Reparte premios, guarda historial, abre el turno del vaso mágico y avanza la ronda. */
  async function cerrarMinijuego(codigo, info, mj, base, valores, conPasivas) {
    const premios = {};
    for (const [id, m] of Object.entries(base)) {
      premios[id] = conPasivas ? pasiva(id, 'modPremioMinijuego', m) : m;
      if (premios[id]) await cambiarMonedas(codigo, id, premios[id]);
    }
    await flujo.borrar(codigo);
    const jugados = { ...(info.jugados || {}), [mj.id]: true };
    const fin = MINIJUEGOS.every((m) => jugados[m.id]);
    await db.set(`${P(codigo)}/historial/${info.ronda}`, { minijuego: mj.id, valores: valores || null, premios, saltado: !valores });
    const resumen = Object.entries(premios).sort((a, b) => b[1] - a[1]).filter(([, m]) => m)
      .map(([id, m]) => `${nombre(id)} ${m > 0 ? '+' : ''}${m}`).join(', ');
    await evento(codigo, `${valores ? '🏁 Resultados' : '⏭️ Minijuego saltado por el admin'} de ${mj.nombre}: ${resumen || 'nadie ganó monedas'}`, 'resultado');
    // vaso mágico: ganador(es) = más monedas ganadas; perdedor(es) = menos (empates al azar)
    const vals = Object.entries(base).map(([id, m]) => [id, Number(m) || 0]);
    if (vals.length >= 2) {
      const max = Math.max(...vals.map((v) => v[1])), min = Math.min(...vals.map((v) => v[1]));
      if (max !== min) {
        for (const [id, v] of vals) if (v === max) await sumarStat(codigo, id, 'juegos'); // empatados en 1º: todos cuentan
        const ganador = azar(vals.filter((v) => v[1] === max))[0], perdedor = azar(vals.filter((v) => v[1] === min))[0];
        await db.set(`${P(codigo)}/copa/r${info.ronda}`, { ronda: info.ronda, minijuego: mj.id, ganador, perdedor, ingredienteHecho: false, ingrediente: '', eleccion: null });
        await evento(codigo, `🧪 VASO MÁGICO: ${nombre(ganador)} añade un ingrediente y ${nombre(perdedor)} tiene que tomar (del vaso o de alcohol)`, 'copaTurno', { ganador, perdedor, mj: mj.nombre });
      }
    }
    if (fin) {
      await db.update(`${P(codigo)}/info`, { jugados });
      await cerrarPartida(codigo);
    } else {
      const turnos = await ordenNuevo(codigo);
      await db.update(`${P(codigo)}/info`, { estado: 'jugando', minijuego: null, jugados, ronda: info.ronda + 1, turnos });
      await evento(codigo, `Ronda ${info.ronda + 1} — ¡a tirar dados!`, 'sistema');
      await anunciarOrden(codigo, info.ronda + 1, turnos);
    }
    return { ok: true, premios };
  }

  /** Mueve al jugador a `destino` (se ajusta a la vuelta) y aplica la casilla. Pura: no escribe nada. */
  function aplicarLlegada(j, destino, info, ef = j.efectos || {}) {
    const total = info.tablero.length;
    const pos = ((destino % total) + total) % total;
    const tipo = info.tablero[pos];
    let delta = 0;
    let estrellas = j.estrellas || 0;
    let pendiente = null;
    let recarga = false;
    const efectos = { ...(j.efectos || {}) };
    if (tipo === 'azul' || tipo === 'roja') {
      delta = REGLAS.casillas[tipo].monedas;
      delta = pasiva(j.id, 'modCasilla', tipo, delta);
      if (tipo === 'roja' && ef.escudo) { delta = 0; delete efectos.escudo; }
    } else if (tipo === 'dorada' || tipo === 'maldita') {
      delta = REGLAS.casillas[tipo].monedas;
      if (tipo === 'maldita' && ef.escudo) { delta = 0; delete efectos.escudo; }
    }
    else if (tipo === 'estrella') estrellas += REGLAS.casillas.estrella.estrellas;
    else if (tipo === 'recarga') recarga = true;
    // shots y retos: se escogen al azar y NO se sacan de la lista (pueden repetirse)
    else if (tipo === 'negra') pendiente = { tipo, texto: azar(SHOTS) };
    else if (tipo === 'verde') pendiente = { tipo, texto: azar(RETOS) };
    else if (tipo === 'tienda') pendiente = { tipo, texto: 'tienda' };
    const trampa = info.trampas?.[pos] || null;
    if (trampa) delta += trampa.monedas || 0;
    const monedas = Math.max(0, (j.monedas || 0) + delta);
    return {
      j: { ...j, pos, monedas, estrellas, pendiente, efectos, ...(recarga ? { habilidadUsada: false } : {}) },
      r: { pos, tipo, delta: monedas - (j.monedas || 0), pendiente, trampa },
    };
  }

  async function narrarLlegada(codigo, id, r, inicio) {
    const n = nombre(id);
    const { tipo, pendiente, trampa } = r;
    const d = r.delta - (trampa?.monedas || 0);
    let txt = inicio;
    if (tipo === 'azul') txt += ` y cayó en azul (+${d} 🪙)`;
    else if (tipo === 'roja') txt += ` y cayó en roja (${d} 🪙)`;
    else if (tipo === 'inicio') txt += ' y cayó en Inicio';
    else if (tipo === 'tienda') txt += ' y entró a la 🛒 TIENDA';
    else if (tipo === 'dorada') txt += ` y cayó en la casilla DORADA (+${d} 🪙)`;
    else if (tipo === 'maldita') txt += ` y cayó en la casilla MALDITA (${d} 🪙)`;
    else if (tipo === 'estrella') txt += ' y cayó en la casilla ESTRELLA';
    else if (tipo === 'recarga') txt += ' y cayó en la casilla RECARGA 🔋 (¡habilidad recargada!)';
    await evento(codigo, txt, 'dado', { jugador: id });
    if (r.delta > 0) await sumarStat(codigo, id, 'monedas', r.delta);
    if (trampa) {
      await db.set(`${P(codigo)}/info/trampas/${r.pos}`, null);
      await evento(codigo, `${trampa.icono || '💥'} ¡${n} cayó en la trampa de ${nombre(trampa.de)}! (${trampa.monedas} 🪙)`, 'trampa', { jugador: id });
    }
    if (tipo === 'estrella') await evento(codigo, `⭐ ¡${n} ganó una ESTRELLA gratis!`, 'estrella', { jugador: id });
    if (tipo === 'estrella') {
      // la estrella se mueve: intercambia lugar con otra casilla al azar (nunca Inicio)
      let destino = null;
      await db.transaction(`${P(codigo)}/info/tablero`, (t) => {
        if (!Array.isArray(t) || t[r.pos] !== 'estrella') return undefined;
        const otras = t.map((_, i) => i).filter((i) => i !== r.pos && t[i] !== 'inicio' && t[i] !== 'estrella');
        if (!otras.length) return undefined;
        destino = azar(otras);
        const nt = [...t];
        [nt[r.pos], nt[destino]] = [nt[destino], nt[r.pos]];
        return nt;
      });
      if (destino !== null) await evento(codigo, `🌠 ¡La ESTRELLA cambió de lugar! Ahora está en otra casilla del tablero`, 'estrella');
    }
    if (pendiente && tipo !== 'tienda') {
      const titulo = { negra: '🥃 SHOT', amarilla: '❓ VERDAD', verde: '❗ RETO' }[tipo];
      await evento(codigo, `${titulo} para ${n}: ${pendiente.texto}`, 'carta', { jugador: id, carta: tipo, cartaTexto: pendiente.texto });
    }
  }

  /** Herramientas que reciben las habilidades y los objetos. Las acciones se encolan en `ops`. */
  function crearApi(codigo, jugadores, info, ops) {
    const J = (jid) => `${P(codigo)}/jugadores/${jid}`;
    return {
      monedas: (jid, n) => ops.push(() => cambiarMonedas(codigo, jid, n)),
      efecto: (jid, clave, valor) => ops.push(() => db.set(`${J(jid)}/efectos/${clave}`, valor)),
      perderTurno: (jid) => ops.push(() => db.transaction(`${J(jid)}/efectos/pierdeTurno`, (n) => (n || 0) + 1)),
      intercambiarPosicion: (a, b) => ops.push(() => db.update(`${P(codigo)}/jugadores`, { [`${a}/pos`]: jugadores[b].pos || 0, [`${b}/pos`]: jugadores[a].pos || 0 })),
      perdonarCarta: (jid) => ops.push(() => db.set(`${J(jid)}/pendiente`, null)),
      recargarHabilidad: (jid) => ops.push(() => db.set(`${J(jid)}/habilidadUsada`, false)),
      darObjeto: (jid, idObjeto) => ops.push(() => db.transaction(`${J(jid)}/inventario`, (inv) => [...(inv || []), idObjeto])),
      trampa: (pos, datos) => ops.push(() => db.set(`${P(codigo)}/info/trampas/${pos}`, datos)),
      // mueve `pasos` casillas (negativo = atrás) y aplica la casilla donde cae
      mover: (jid, pasos) => ops.push(async () => {
        let r = null;
        const infoAct = await db.get(`${P(codigo)}/info`);
        await db.transaction(J(jid), (j) => {
          if (!j) return undefined;
          const l = aplicarLlegada(j, j.pos + pasos, infoAct);
          r = l.r;
          return { ...l.j, ultimoDado: { dados: [], valor: Math.abs(pasos), dir: pasos < 0 ? -1 : 1, t: Date.now() } };
        });
        if (r) await narrarLlegada(codigo, jid, r, `${nombre(jid)} avanzó ${pasos}`);
      }),
    };
  }

  const flujo = crearServicioFlujo({ db, P, evento, nombre });

  /** Distancia más corta entre dos casillas del circuito. */
  const distancia = (a, b, total) => { const d = Math.abs(a - b) % total; return Math.min(d, total - d); };

  return {
    flujo,
    async crearPartida(pinAdmin) {
      let codigo;
      for (let k = 0; k < 10; k++) {
        codigo = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join('');
        if (!(await db.get(`${P(codigo)}/info`))) break;
      }
      await db.set(`${P(codigo)}/info`, {
        creada: Date.now(),
        pinAdmin: await hashPin(codigo, pinAdmin),
        estado: 'lobby',
        ronda: 1,
        tablero: generarTablero(),
      });
      await evento(codigo, '¡Se creó la partida de El Quinto Elemento!', 'sistema');
      return codigo;
    },

    async existe(codigo) { return !!(await db.get(`${P(codigo)}/info`)); },

    async verificarAdmin(codigo, pin) {
      const info = await db.get(`${P(codigo)}/info`);
      return !!info && info.pinAdmin === (await hashPin(codigo, pin));
    },

    /** Reclama un personaje. Devuelve {ok, error}. */
    async unirse(codigo, idPersonaje, pin) {
      const info = await db.get(`${P(codigo)}/info`);
      if (!info) return { ok: false, error: 'La partida no existe' };
      const pinHash = await hashPin(codigo, pin);
      const tarde = info.estado !== 'lobby';
      const res = await db.transaction(`${P(codigo)}/jugadores/${idPersonaje}`, (actual) => {
        if (actual) return undefined; // ya ocupado
        return {
          id: idPersonaje, pin: pinHash,
          monedas: REGLAS.monedasIniciales, estrellas: 0, pos: 0,
          tiroRonda: info.ronda - 1, habilidadUsada: false, unido: Date.now(),
        };
      });
      if (!res.committed) return { ok: false, error: 'Ese personaje ya está ocupado' };
      if (tarde) await db.transaction(`${P(codigo)}/info/turnos`, (t) => (t && !t.orden.includes(idPersonaje) ? { ...t, orden: [...t.orden, idPersonaje] } : undefined));
      await evento(codigo, tarde ? `${nombre(idPersonaje)} llegó tarde y se unió a la partida` : `${nombre(idPersonaje)} se unió`, 'union', { jugador: idPersonaje });
      return { ok: true };
    },

    async reconectar(codigo, idPersonaje, pin) {
      const j = await db.get(`${P(codigo)}/jugadores/${idPersonaje}`);
      if (!j) return { ok: false, error: 'Ese personaje no está en la partida' };
      if (j.pin !== (await hashPin(codigo, pin))) return { ok: false, error: 'PIN incorrecto' };
      return { ok: true };
    },

    async empezar(codigo) {
      const turnos = await ordenNuevo(codigo);
      await db.update(`${P(codigo)}/info`, { estado: 'jugando', ronda: 1, turnos });
      await evento(codigo, '¡Comienza la partida! Ronda 1', 'sistema');
      await anunciarOrden(codigo, 1, turnos);
    },

    /** `admin: true` → el admin tira por el jugador (sin importar de quién es el turno). */
    async tirarDado(codigo, id, { admin = false } = {}) {
      const info = await db.get(`${P(codigo)}/info`);
      if (info?.estado !== 'jugando') return { ok: false, error: 'Ahorita no se puede tirar' };
      if (!admin && !esSuTurno(info, id)) return { ok: false, error: `Todavía no es tu turno: le toca a ${nombre(info.turnos.orden[info.turnos.actual])}` };
      let resultado = null;
      await db.transaction(`${P(codigo)}/jugadores/${id}`, (j) => {
        if (!j || j.tiroRonda >= info.ronda || j.pendiente) return undefined;
        const ef = j.efectos || {};
        // turno perdido (Pokebola, Panzazo, etc.)
        if (ef.pierdeTurno > 0) {
          const efectos = { ...ef, pierdeTurno: ef.pierdeTurno - 1 || null };
          resultado = { perdio: true };
          return { ...j, tiroRonda: info.ronda, efectos };
        }
        const dados = [];
        const caras = ef.caras || (ef.dadoPequeno ? 3 : REGLAS.dadoCaras);
        for (let k = 0; k < 1 + (ef.dadosExtra || 0); k++) dados.push(1 + Math.floor(Math.random() * caras));
        if (ef.dadoFijo) dados.splice(0, 1, Number(ef.dadoFijo));
        let valor = dados.reduce((a, b) => a + b, 0) + (ef.sumaDado || 0);
        valor = pasiva(id, 'modDado', valor);
        const dir = ef.reversa ? -1 : 1;
        const llegada = aplicarLlegada(j, j.pos + dir * valor, info, ef);
        const efectos = { ...llegada.j.efectos };
        for (const k of ['dadosExtra', 'sumaDado', 'dadoFijo', 'dadoPequeno', 'reversa', 'caras']) delete efectos[k];
        resultado = { dados, valor, dir, ...llegada.r };
        return { ...llegada.j, efectos, tiroRonda: info.ronda, ultimoDado: { dados, valor, dir, t: Date.now() } };
      });
      if (!resultado) return { ok: false, error: 'Ya tiraste en esta ronda' };
      if (resultado.perdio) {
        await evento(codigo, `😵 ${nombre(id)} pierde este turno`, 'info', { jugador: id });
        await avanzarTurno(codigo, id);
        return { ok: true, perdio: true };
      }
      await narrarLlegada(codigo, id, resultado, `${nombre(id)} sacó ${resultado.valor}${resultado.dir < 0 ? ' (en reversa ⏪)' : ''}`);
      return { ok: true, ...resultado };
    },

    /** El jugador en turno termina: ya tiró y no tiene cartas ni tienda pendientes. */
    async terminarTurno(codigo, id) {
      const info = await db.get(`${P(codigo)}/info`);
      if (!info?.turnos) return { ok: false, error: 'No hay turnos en esta partida' };
      if (!esSuTurno(info, id)) return { ok: false, error: 'No es tu turno' };
      const j = await db.get(`${P(codigo)}/jugadores/${id}`);
      if ((j?.tiroRonda || 0) < info.ronda) return { ok: false, error: 'Primero tira el dado' };
      if (j.pendiente) return { ok: false, error: 'Resuelve tu carta o sal de la tienda primero' };
      return { ok: await avanzarTurno(codigo, id) };
    },

    async resolverCarta(codigo, id, cumplio) {
      let tipo;
      await db.transaction(`${P(codigo)}/jugadores/${id}`, (j) => {
        if (!j?.pendiente || j.pendiente.tipo === 'tienda') return undefined;
        tipo = j.pendiente.tipo;
        const delta = REGLAS.casillas[tipo][cumplio ? 'cumplir' : 'rajarse'];
        return { ...j, pendiente: null, monedas: Math.max(0, (j.monedas || 0) + delta) };
      });
      if (!tipo) return;
      const d = REGLAS.casillas[tipo][cumplio ? 'cumplir' : 'rajarse'];
      if (!cumplio) await sumarStat(codigo, id, 'rajadas');
      else {
        if (tipo === 'negra') await sumarStat(codigo, id, 'shots');
        if (d > 0) await sumarStat(codigo, id, 'monedas', d);
      }
      await evento(codigo, cumplio ? `${nombre(id)} cumplió 💪 (${d >= 0 ? '+' : ''}${d} 🪙)` : `${nombre(id)} se rajó 🐔 (${d} 🪙)`, 'info', { jugador: id });
    },

    // ---------- Tienda ----------
    async comprarObjeto(codigo, id, idObjeto) {
      const obj = objetoPorId(idObjeto);
      if (!obj) return { ok: false, error: 'Ese objeto no existe' };
      let error = null;
      await db.transaction(`${P(codigo)}/jugadores/${id}`, (j) => {
        if (!j) return undefined;
        if (j.pendiente?.tipo !== 'tienda') { error = 'Solo puedes comprar en la tienda'; return undefined; }
        const inv = j.inventario || [];
        if (inv.length >= MAX_INVENTARIO) { error = `Solo puedes cargar ${MAX_INVENTARIO} objetos`; return undefined; }
        if ((j.monedas || 0) < obj.precio) { error = 'No te alcanza'; return undefined; }
        error = null;
        return { ...j, monedas: j.monedas - obj.precio, inventario: [...inv, idObjeto] };
      });
      if (error) return { ok: false, error };
      await evento(codigo, `🛒 ${nombre(id)} compró ${obj.icono} ${obj.nombre}`, 'tienda', { jugador: id });
      return { ok: true };
    },

    async salirTienda(codigo, id) {
      await db.transaction(`${P(codigo)}/jugadores/${id}`, (j) => (j?.pendiente?.tipo === 'tienda' ? { ...j, pendiente: null } : undefined));
    },

    async usarObjeto(codigo, id, indice, { objetivo: idObjetivo = null, numero = null } = {}) {
      const info = await db.get(`${P(codigo)}/info`);
      let idObjeto = null;
      // se comprueba y se gasta en un solo paso (evita gastar dos pases o dos escudos con doble toque)
      await db.transaction(`${P(codigo)}/jugadores/${id}`, (j) => {
        const o = objetoPorId(j?.inventario?.[indice]);
        if (!puedeUsarObjeto(o, j, info, {})) return undefined;
        idObjeto = o.id;
        const inv = j.inventario.filter((_, k) => k !== indice);
        return { ...j, ...(o.reclamar?.(j) || {}), inventario: inv.length ? inv : null };
      });
      if (!idObjeto) return { ok: false, error: 'Ahorita no puedes usar ese objeto' };
      const obj = objetoPorId(idObjeto);
      if (!obj) return { ok: false, error: 'No tienes ese objeto' };
      const jugadores = (await db.get(`${P(codigo)}/jugadores`)) || {};
      const ops = [];
      const api = crearApi(codigo, jugadores, info, ops);
      const detalle = obj.usar({ yo: jugadores[id], objetivo: idObjetivo ? jugadores[idObjetivo] : null, numero, api, jugadores });
      for (const op of ops) await op();
      await evento(codigo, `${obj.icono} ${nombre(id)} usó ${obj.nombre}${idObjetivo ? ` contra ${nombre(idObjetivo)}` : ''}${typeof detalle === 'string' ? ` y ${detalle}` : ''}`, 'objeto', { jugador: id });
      return { ok: true };
    },

    async comprarEstrella(codigo, id) {
      const info = await db.get(`${P(codigo)}/info`);
      if (info?.estado !== 'jugando' || !esSuTurno(info, id)) return false;
      const costo = costoEstrella(id);
      let ok = false;
      await db.transaction(`${P(codigo)}/jugadores/${id}`, (j) => {
        if (!j || (j.monedas || 0) < costo) return undefined;
        ok = true;
        return { ...j, monedas: j.monedas - costo, estrellas: (j.estrellas || 0) + 1 };
      });
      if (ok) await evento(codigo, `⭐ ${nombre(id)} compró una ESTRELLA`, 'estrella', { jugador: id });
      return ok;
    },

    /** opciones: { objetivo: id, objetivos: [ids] } */
    async usarHabilidad(codigo, id, { objetivo: idObjetivo = null, objetivos = [] } = {}) {
      const hab = personajePorId(id)?.habilidad;
      if (hab?.tipo !== 'activa') return { ok: false, error: 'No tienes habilidad activa' };
      const info = await db.get(`${P(codigo)}/info`);
      const yo0 = await db.get(`${P(codigo)}/jugadores/${id}`);
      if (info?.estado !== 'jugando' || yo0?.pendiente) return { ok: false, error: 'Ahorita no puedes usar tu habilidad' };
      if (!esSuTurno(info, id)) return { ok: false, error: 'Solo puedes usar tu habilidad en tu turno' };
      const res = await db.transaction(`${P(codigo)}/jugadores/${id}/habilidadUsada`, (u) => (u ? undefined : true));
      if (!res.committed) return { ok: false, error: 'Ya usaste tu habilidad' };
      const jugadores = (await db.get(`${P(codigo)}/jugadores`)) || {};
      const ops = [];
      const api = crearApi(codigo, jugadores, info, ops);
      const ctx = {
        yo: jugadores[id], objetivo: idObjetivo ? jugadores[idObjetivo] : null,
        objetivos: objetivos.map((x) => jugadores[x]).filter(Boolean),
        otros: Object.values(jugadores).filter((j) => j.id !== id),
        jugadores, tablero: info.tablero, api,
        distancia: (a, b) => distancia(a, b, info.tablero.length),
      };
      const detalle = hab.usar(ctx);
      await evento(codigo, `✨ ${nombre(id)} usó ${hab.nombre}${idObjetivo ? ` contra ${nombre(idObjetivo)}` : ''}${typeof detalle === 'string' ? `: ${detalle}` : ''}`, 'habilidad', { jugador: id });
      for (const op of ops) await op();
      return { ok: true, detalle };
    },

    // ---------- Herramientas de prueba (solo admin) ----------
    debug: {
      async mover(codigo, id, pos, aplicarCasilla) {
        if (!aplicarCasilla) return db.set(`${P(codigo)}/jugadores/${id}/pos`, pos);
        const info = await db.get(`${P(codigo)}/info`);
        let r = null;
        await db.transaction(`${P(codigo)}/jugadores/${id}`, (j) => { if (!j) return undefined; const l = aplicarLlegada(j, pos, info); r = l.r; return l.j; });
        if (r) await narrarLlegada(codigo, id, r, `🧪 ${nombre(id)} fue puesto en la casilla ${pos}`);
      },
      efecto: (codigo, id, clave, valor) => db.set(`${P(codigo)}/jugadores/${id}/efectos/${clave}`, valor),
      limpiarEfectos: (codigo, id) => db.set(`${P(codigo)}/jugadores/${id}/efectos`, null),
      darObjeto: (codigo, id, idObjeto) => db.transaction(`${P(codigo)}/jugadores/${id}/inventario`, (inv) => [...(inv || []), idObjeto]),
      vaciarInventario: (codigo, id) => db.set(`${P(codigo)}/jugadores/${id}/inventario`, null),
      async carta(codigo, id, tipo) {
        const texto = tipo === 'negra' ? azar(SHOTS) : tipo === 'verde' ? azar(RETOS) : 'tienda';
        await db.set(`${P(codigo)}/jugadores/${id}/pendiente`, { tipo, texto });
        if (tipo !== 'tienda') await evento(codigo, `🧪 ${{ negra: '🥃 SHOT', verde: '❗ RETO' }[tipo]} para ${nombre(id)}: ${texto}`, 'carta', { jugador: id, carta: tipo, cartaTexto: texto });
      },
      quitarPendiente: (codigo, id) => db.set(`${P(codigo)}/jugadores/${id}/pendiente`, null),
      async tirarOtraVez(codigo, id = null) {
        const info = await db.get(`${P(codigo)}/info`);
        const ids = id ? [id] : Object.keys((await db.get(`${P(codigo)}/jugadores`)) || {});
        await db.update(`${P(codigo)}/jugadores`, Object.fromEntries(ids.map((x) => [`${x}/tiroRonda`, info.ronda - 1])));
      },
      recargarHabilidad: (codigo, id) => db.set(`${P(codigo)}/jugadores/${id}/habilidadUsada`, false),
      limpiarTrampas: (codigo) => db.set(`${P(codigo)}/info/trampas`, null),
    },

    // ---------- Minijuegos ----------
    async iniciarMinijuego(codigo, idMinijuego = null) {
      const info = await db.get(`${P(codigo)}/info`);
      const jugados = info.jugados || {};
      const disponibles = MINIJUEGOS.filter((m) => !jugados[m.id]);
      if (!disponibles.length) return { ok: false, error: 'Ya no quedan minijuegos' };
      const mj = idMinijuego ? minijuegoPorId(idMinijuego) : azar(disponibles);
      const ids = Object.keys((await db.get(`${P(codigo)}/jugadores`)) || {});
      const extra = {};
      if (mj.modo === 'equipos' && !mj.flujo) {
        const n = mj.equipos || 2;
        extra.equipos = Object.fromEntries(mezclar(ids).map((jid, i) => [jid, (i % n) + 1]));
      }
      if (mj.modo === 'vs' && mj.participantes) {
        extra.participantes = Object.fromEntries(mezclar(ids).slice(0, mj.participantes).map((jid) => [jid, true]));
      }
      await db.set(`${P(codigo)}/resultados/${info.ronda}`, null);
      if (mj.flujo) await flujo.iniciar(codigo, info.ronda, mj.id, ids); else await flujo.borrar(codigo);
      await db.update(`${P(codigo)}/info`, { estado: 'minijuego', minijuego: { id: mj.id, inicio: Date.now(), azar: !idMinijuego, ...extra } });
      await evento(codigo, `🎮 Minijuego de la ronda ${info.ronda}: ${mj.nombre}`, 'minijuego');
      return { ok: true };
    },

    async enviarResultado(codigo, ronda, id, valor) {
      await db.set(`${P(codigo)}/resultados/${ronda}/${id}`, valor);
    },

    async cancelarMinijuego(codigo) {
      await flujo.borrar(codigo);
      await db.update(`${P(codigo)}/info`, { estado: 'jugando', minijuego: null });
    },

    /** El admin confirma los resultados finales → se reparten monedas y avanza la ronda. */
    async confirmarResultados(codigo, valores) {
      const info = await db.get(`${P(codigo)}/info`);
      const mj = minijuegoPorId(info.minijuego?.id);
      if (!mj) return { ok: false };
      const limpios = Object.fromEntries(Object.entries(valores).filter(([, v]) => v !== null && v !== undefined && v !== ''));
      const base = mj.premios(limpios, info.minijuego);
      return cerrarMinijuego(codigo, info, mj, base, limpios, true);
    },

    /** Admin: salta el minijuego (porque no funcionó) y reparte las monedas que él escriba a mano. */
    async saltarMinijuego(codigo, premiosManuales) {
      const info = await db.get(`${P(codigo)}/info`);
      const mj = minijuegoPorId(info.minijuego?.id);
      if (!mj) return { ok: false };
      const base = Object.fromEntries(Object.entries(premiosManuales || {}).map(([id, v]) => [id, Math.round(Number(v) || 0)]));
      return cerrarMinijuego(codigo, info, mj, base, null, false);
    },

    // ---------- Vaso mágico ----------
    /** El ganador del minijuego añade un ingrediente (el texto es opcional). */
    async copaIngrediente(codigo, ronda, id, texto = '') {
      const r = await db.transaction(`${P(codigo)}/copa/r${ronda}`, (c) => {
        if (!c || c.ganador !== id || c.ingredienteHecho) return undefined;
        return { ...c, ingredienteHecho: true, ingrediente: String(texto || '').slice(0, 40) };
      });
      if (r.committed) await evento(codigo, `🧪 ${nombre(id)} añadió un ingrediente al VASO MÁGICO`, 'copa', { jugador: id });
      return { ok: r.committed };
    },
    /** El perdedor elige: shot del vaso mágico o shot de alcohol. No puede rajar. */
    async copaBeber(codigo, ronda, id, eleccion) {
      if (!['vaso', 'alcohol'].includes(eleccion)) return { ok: false };
      const r = await db.transaction(`${P(codigo)}/copa/r${ronda}`, (c) => {
        if (!c || c.perdedor !== id || !c.ingredienteHecho || c.eleccion) return undefined;
        return { ...c, eleccion };
      });
      if (r.committed) {
        await sumarStat(codigo, id, 'shots');
        const n = Object.values((await db.get(`${P(codigo)}/copa`)) || {}).filter((c) => c.ingredienteHecho).length;
        await evento(codigo, eleccion === 'vaso' ? `🧪 ${nombre(id)} se toma un shot del VASO MÁGICO (${n} ingrediente${n === 1 ? '' : 's'})`
          : `🥃 ${nombre(id)} prefirió un shot de ALCOHOL`, 'copa', { jugador: id });
      }
      return { ok: r.committed };
    },
    /** Admin: da por resuelto un turno del vaso (si alguien no responde). */
    copaResolver: (codigo, ronda) => db.transaction(`${P(codigo)}/copa/r${ronda}`, (c) => c ? { ...c, ingredienteHecho: true, eleccion: c.eleccion || 'admin' } : undefined),

    // ---------- Herramientas de admin ----------
    async ajustar(codigo, id, { monedas = 0, estrellas = 0 }) {
      if (monedas) await cambiarMonedas(codigo, id, monedas, { contar: false });
      if (estrellas) await db.transaction(`${P(codigo)}/jugadores/${id}/estrellas`, (e) => Math.max(0, (e || 0) + estrellas));
      await evento(codigo, `🛠️ Admin ajustó a ${nombre(id)}: ${monedas ? `${monedas > 0 ? '+' : ''}${monedas} 🪙 ` : ''}${estrellas ? `${estrellas > 0 ? '+' : ''}${estrellas} ⭐` : ''}`, 'admin');
    },
    async saltarTurno(codigo, id) {
      const info = await db.get(`${P(codigo)}/info`);
      await db.update(`${P(codigo)}/jugadores/${id}`, { tiroRonda: info.ronda, pendiente: null });
      await avanzarTurno(codigo, id);
    },
    /** Admin: le da el turno a alguien (por si hay que corregir el orden). */
    async darTurno(codigo, id) {
      let ok = false;
      await db.transaction(`${P(codigo)}/info/turnos`, (t) => {
        const k = t?.orden.indexOf(id);
        if (k === undefined || k < 0) return undefined;
        ok = true; return { ...t, actual: k };
      });
      if (ok) await evento(codigo, `👉 Turno de ${nombre(id)}`, 'turno', { jugador: id });
    },
    async reiniciarPin(codigo, id, pin) {
      await db.set(`${P(codigo)}/jugadores/${id}/pin`, await hashPin(codigo, pin));
    },
    async expulsar(codigo, id) {
      await db.set(`${P(codigo)}/jugadores/${id}`, null);
      let sigue = null;
      await db.transaction(`${P(codigo)}/info/turnos`, (t) => {
        const k = t?.orden.indexOf(id);
        if (k === undefined || k < 0) return undefined;
        const orden = t.orden.filter((x) => x !== id);
        const actual = k < t.actual ? t.actual - 1 : t.actual;
        if (k === t.actual) sigue = orden[actual] || null;
        return { orden, actual };
      });
      await evento(codigo, `${nombre(id)} salió de la partida`, 'admin');
      if (sigue) await evento(codigo, `👉 Turno de ${nombre(sigue)}`, 'turno', { jugador: sigue });
    },
    async terminar(codigo) {
      await flujo.borrar(codigo);
      await cerrarPartida(codigo);
    },
    async reanudar(codigo) {
      const info = await db.get(`${P(codigo)}/info`);
      // deshace las estrellas de la premiación (se recalcularán al terminar otra vez)
      for (const [id, d] of Object.entries(info?.final?.ajustes || {})) {
        if (d) await db.transaction(`${P(codigo)}/jugadores/${id}/estrellas`, (e) => (e === null || e === undefined ? undefined : Math.max(0, e - d)));
      }
      await db.update(`${P(codigo)}/info`, { estado: 'jugando', final: null, ...(info?.turnos ? {} : { turnos: await ordenNuevo(codigo) }) });
    },
  };
}

/** Premios finales con las estadísticas ocultas. Los empatados en 1º lo reciben todos; con 0 nadie. */
export const PREMIOS_FINALES = [
  { clave: 'juegos', icono: '🎮', titulo: 'MAESTRO DE LOS JUEGOS', unidad: 'minijuegos ganados', estrellas: +1 },
  { clave: 'monedas', icono: '💰', titulo: 'REY DEL DINERO', unidad: 'monedas conseguidas', estrellas: +1 },
  { clave: 'shots', icono: '🥃', titulo: 'ESTÓMAGO DE ACERO', unidad: 'shots tomados', estrellas: +1 },
  { clave: 'rajadas', icono: '🐔', titulo: 'EL MÁS HUECO', unidad: 'veces que se rajó', estrellas: -1 },
];
export function calcularPremiosFinales(stats, ids) {
  return PREMIOS_FINALES.map((p) => {
    const valores = ids.map((id) => [id, Number(stats?.[id]?.[p.clave]) || 0]);
    const max = Math.max(0, ...valores.map((v) => v[1]));
    return { ...p, valor: max, ids: max > 0 ? valores.filter((v) => v[1] === max).map((v) => v[0]) : [] };
  });
}

/** Orden del ranking: estrellas, luego monedas. */
export function ranking(jugadores) {
  return Object.values(jugadores || {}).sort((a, b) => (b.estrellas || 0) - (a.estrellas || 0) || (b.monedas || 0) - (a.monedas || 0));
}
