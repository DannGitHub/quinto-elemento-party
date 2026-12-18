// =====================================================================
//  EL QUINTO ELEMENTO · PARTY — interfaz (jugador, admin y modo TV)
// =====================================================================
import { cargarBackend } from './backend/index.js';
import { equipoDe, libres, partidoActual, lugares, campeon, nombreRonda } from './game/flujo.js';
import { LETRAS_BASTA } from './game/basta.js';
import { crearMotor, ranking, coordenada, ladoDe, costoEstrella, pasiva, puedeUsarObjeto } from './game/motor.js';
import { PERSONAJES, personajePorId } from '../personajes/index.js';
import { spriteBase } from '../personajes/_base.js';
import { MINIJUEGOS, minijuegoPorId } from '../minijuegos/index.js';
import { REGLAS, TIPOS_CASILLA } from './config.js';
import { VERSION } from './version.js';
import { spriteURL, spriteImg, ESTRELLA } from './ui/pixel.js';
import { OBJETOS, objetoPorId, MAX_INVENTARIO, TEXTO_CUANDO } from '../objetos/index.js';
import { sonar, desbloquear, alternarSilencio, estaSilenciado } from './ui/sonido.js';

const $app = document.getElementById('app');
const $modal = document.getElementById('modal');
const $toasts = document.getElementById('toasts');
const params = new URLSearchParams(location.search);

const S = {
  db: null, motor: null, sesion: {}, partida: null, pantalla: null, tab: 'tablero',
  tablero: null, unsub: null, ediciones: {}, edicionesDe: null, ultimoEvento: null,
  ruletaVista: null, online: true, colaTV: [], mostrandoTV: false, finVisto: false, dbg: {}, dbgAbierto: false, rankOrden: null, rankDe: null,
};

// ---------- utilidades ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pj = (id) => personajePorId(id) || { id, nombre: id, sprite: spriteBase(), habilidad: {} };
// Si el personaje tiene retrato PNG se usa ese; si no, su sprite pixel art
const imagenURL = (id) => pj(id).retrato || spriteURL(pj(id).sprite);
const img = (id, clase = 'sprite') => `<img class="${clase}" src="${imagenURL(id)}" alt="">`;
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const info = () => S.partida?.info || {};
const jugadores = () => S.partida?.jugadores || {};
const yo = () => jugadores()[S.sesion.yo];
const totalRondas = () => Math.max(1, MINIJUEGOS.length);
const urlUnirse = (c) => `${location.origin}${location.pathname}?p=${c}${S.db?.nombre === 'local' ? '&local' : ''}`;

const almacen = () => (S.db?.nombre === 'local' ? sessionStorage : localStorage); // local: cada pestaña = un jugador
const guardarSesion = () => almacen().setItem('qe-sesion', JSON.stringify(S.sesion));
const leerSesion = () => { try { return JSON.parse(almacen().getItem('qe-sesion')) || {}; } catch { return {}; } };

function qrSVG(texto) {
  if (!window.qrcode) return '';
  const q = window.qrcode(0, 'M'); q.addData(texto); q.make();
  return q.createSvgTag(4, 0);
}

/** Pinta HTML en un elemento solo si cambió, sin romper un campo que se está escribiendo. */
function pintar(el, html) {
  if (!el || el._html === html) return;
  const foco = document.activeElement;
  if (foco && el.contains(foco) && /INPUT|SELECT/.test(foco.tagName)) {
    el._pend = html;
    if (!el._esperando) {
      el._esperando = true;
      foco.addEventListener('blur', () => setTimeout(() => {
        el._esperando = false; const h = el._pend; el._pend = null; if (h) { el._html = null; pintar(el, h); }
      }, 300), { once: true });
    }
    return;
  }
  el._html = html; el.innerHTML = html;
}

function toast(texto, ms = 3500) {
  const d = document.createElement('div');
  d.className = 'toast'; d.textContent = texto;
  $toasts.appendChild(d);
  setTimeout(() => d.remove(), ms);
}

function abrirModal(html) { $modal.innerHTML = `<div class="caja">${html}</div>`; }
function cerrarModal() { $modal.innerHTML = ''; }
$modal.addEventListener('click', (e) => { if (e.target === $modal && !$modal.dataset.fijo) cerrarModal(); });

// ---------- arranque ----------
async function iniciar() {
  window.__S = S;
  S.db = await cargarBackend();
  S.motor = crearMotor(S.db);
  S.sesion = leerSesion();
  S.db.onConexion((ok) => { S.online = ok; if (S.pantalla === 'juego') renderJuego(); });

  if (params.get('tv')) S.sesion = { codigo: params.get('tv').toUpperCase(), tv: true };
  const pCodigo = params.get('p')?.toUpperCase();
  if (pCodigo && pCodigo !== S.sesion.codigo) S.sesion = { codigo: pCodigo };

  if (S.sesion.codigo && (await S.motor.existe(S.sesion.codigo))) conectar(S.sesion.codigo);
  else { if (S.sesion.codigo && !pCodigo) S.sesion = {}; pantallaInicio(pCodigo); }
}

function conectar(codigo) {
  S.sesion.codigo = codigo; guardarSesion();
  S.unsub?.();
  S.ultimoEvento = null;
  S.unsub = S.db.subscribe(`partidas/${codigo}`, (p) => { S.partida = p; render(); });
  if (S.sesion.yo) S.db.presence(`partidas/${codigo}/online/${S.sesion.yo}`);
}

function salir() {
  S.unsub?.(); S.unsub = null; S.partida = null; S.sesion = {}; guardarSesion();
  S.tablero = null; history.replaceState(null, '', location.pathname + (S.db.nombre === 'local' ? '?local' : ''));
  pantallaInicio();
}

function render() {
  if (!S.partida?.info) { toast('Esa partida ya no existe'); return salir(); }
  procesarEventos();
  revisarRuleta();
  if (S.sesion.tv) return renderTV();
  if (!S.sesion.yo || !yo()) {
    if (S.sesion.yo && !yo()) { S.sesion.yo = null; guardarSesion(); }
    return renderPersonajes();
  }
  renderJuego();
}

// ---------- eventos (toasts y TV) ----------
function procesarEventos() {
  const evs = Object.values(S.partida.eventos || {}).sort((a, b) => a.t - b.t);
  const max = evs.length ? evs.at(-1).t : 0;
  if (S.ultimoEvento === null) { S.ultimoEvento = max; return; }
  const nuevos = evs.filter((e) => e.t > S.ultimoEvento);
  S.ultimoEvento = Math.max(S.ultimoEvento, max);
  for (const e of nuevos) {
    if (e.tipo === 'turno') {
      if (!S.sesion.tv && e.jugador === S.sesion.yo) { toast('🎲 ¡ES TU TURNO!', 4000); sonar('minijuego'); navigator.vibrate?.(200); }
      continue;
    }
    if (e.tipo === 'estrella') sonar('estrella');
    if (S.sesion.tv) {
      if (e.tipo === 'carta') sonar('carta');
      if (e.tipo === 'trampa') sonar('perder');
      if (e.tipo === 'partido') sonar('moneda');
      if (e.tipo === 'impostor') sonar('carta');
      if (e.tipo === 'copa' || e.tipo === 'copaTurno') sonar('magia');
      if (e.tipo === 'nave' || e.tipo === 'monos') sonar('moneda');
      if (['carta', 'estrella', 'habilidad', 'objeto', 'trampa', 'partido', 'impostor', 'copa', 'copaTurno', 'nave', 'monos'].includes(e.tipo)) { S.colaTV.push(e); siguienteTV(); }
    } else if (e.jugador !== S.sesion.yo || e.tipo === 'admin') {
      if (e.tipo === 'copaTurno') { sonar('magia'); mostrarCopaTurno(e, 14000); } else toast(e.texto);
    }
  }
}

// ---------- ruleta de minijuego ----------
function revisarRuleta() {
  const m = info().minijuego;
  if (!m || S.ruletaVista === m.inicio) return;
  S.ruletaVista = m.inicio;
  if (Date.now() - m.inicio > 15000) return;
  mostrarRuleta(minijuegoPorId(m.id), m.azar);
}

async function mostrarRuleta(mj, girar) {
  if (!mj) return;
  const enTV = !!S.sesion.tv;
  const cont = document.createElement('div');
  cont.className = enTV ? 'tv-overlay' : '';
  const html = `<div class="ruleta"><h2>🎮 ¡HORA DEL MINIJUEGO!</h2><div class="ic-r">❔</div><div class="nombre-r">...</div></div>`;
  let raiz;
  if (enTV) { cont.innerHTML = `<div class="caja">${html}</div>`; document.body.appendChild(cont); raiz = cont; }
  else { $modal.dataset.fijo = '1'; abrirModal(html); raiz = $modal; }
  const ic = raiz.querySelector('.ic-r'), nm = raiz.querySelector('.nombre-r');
  if (girar && MINIJUEGOS.length > 1) {
    let espera = 60;
    for (let k = 0; k < 22; k++) {
      const x = MINIJUEGOS[k % MINIJUEGOS.length];
      ic.textContent = x.icono; nm.textContent = x.nombre;
      await dormir(espera); espera *= 1.12;
    }
  }
  ic.textContent = mj.icono; nm.textContent = mj.nombre;
  nm.style.color = 'var(--rosa)';
  sonar('minijuego');
  await dormir(enTV ? 3500 : 2200);
  if (enTV) cont.remove();
  else { delete $modal.dataset.fijo; cerrarModal(); S.tab = 'minijuego'; renderJuego(); }
}

// =====================================================================
//  PANTALLA DE INICIO / CREAR
// =====================================================================
const logoHTML = () => `<div class="logo"><img src="${spriteURL(ESTRELLA)}" alt=""><h1>EL QUINTO<br>ELEMENTO</h1><div class="sub">· PARTY ·</div></div>`;

function pantallaInicio(codigo = '') {
  S.pantalla = 'inicio'; $app.className = '';
  $app.innerHTML = `${logoHTML()}
    <div class="caja">
      <h2>ENTRAR A LA PARTIDA</h2>
      <input id="in-codigo" maxlength="4" placeholder="CÓDIGO" autocapitalize="characters" autocomplete="off" value="${esc(codigo)}" style="text-align:center;letter-spacing:8px">
      <div class="error" id="err"></div>
      <button class="grande" data-a="entrar">▶ ENTRAR</button>
      <button class="grande cian" data-a="entrarTV">📺 MODO TV</button>
    </div>
    <div class="caja"><h3>¿ERES EL ADMIN?</h3><button class="ancho rosa" data-a="irCrear">CREAR PARTIDA NUEVA</button></div>
    ${S.db.nombre === 'local' ? '<p class="tenue pixel" style="font-size:8px;text-align:center">MODO LOCAL DE PRUEBAS</p>' : ''}
    <p class="tenue pixel" style="font-size:8px;text-align:center">VERSIÓN ${esc(VERSION)}</p>`;
}

function pantallaCrear() {
  S.pantalla = 'crear';
  $app.innerHTML = `${logoHTML()}
    <div class="caja">
      <h2>NUEVA PARTIDA</h2>
      <p>Crea tu <b>PIN de admin</b> (4 números). Con él podrás aprobar resultados y corregir monedas desde cualquier teléfono.</p>
      <input id="in-pin-admin" class="pin" inputmode="numeric" maxlength="4" placeholder="••••" type="password">
      <div class="error" id="err"></div>
      <button class="grande rosa" data-a="crear">CREAR</button>
      <button class="ancho gris" data-a="inicio">← VOLVER</button>
    </div>`;
}

// =====================================================================
//  SELECCIÓN DE PERSONAJE
// =====================================================================
function renderPersonajes() {
  if (S.pantalla !== 'personajes') {
    S.pantalla = 'personajes'; $app.className = ''; S.tablero = null;
    $app.innerHTML = `${logoHTML()}
      <div class="caja" id="pj-cab"></div>
      <h2 style="text-align:center">ESCOGE TU PERSONAJE</h2>
      <div class="personajes" id="pj-grid"></div>
      <p></p>
      <button class="ancho cian" data-a="volverTV">📺 VER COMO TV</button>
      <button class="ancho gris" data-a="salir">← SALIR</button>`;
  }
  const c = S.sesion.codigo;
  pintar(document.getElementById('pj-cab'), `<div class="fila"><div class="crece"><h3>PARTIDA</h3><div class="codigo" style="text-align:left">${esc(c)}</div></div>
    ${S.sesion.admin ? '<span class="etiqueta">ERES ADMIN</span>' : ''}</div>
    <p class="tenue">Si ya tenías personaje y se te apagó el teléfono, tócalo e ingresa tu PIN.</p>`);
  const js = jugadores();
  pintar(document.getElementById('pj-grid'), PERSONAJES.map((p) => `
    <div class="pj ${js[p.id] ? 'ocupado' : ''}" data-a="elegirPj" data-id="${p.id}">
      ${img(p.id)}<div class="n">${esc(p.nombre)}</div><div class="h">${esc(p.habilidad?.nombre || '')}</div>
    </div>`).join(''));
}

function modalPersonaje(id) {
  const p = pj(id), ocupado = !!jugadores()[id], h = p.habilidad || {};
  abrirModal(`<div style="text-align:center">${img(id)}</div>
    <style>#modal .sprite{width:96px;height:96px}</style>
    <h2 style="text-align:center">${esc(p.nombre)}</h2>
    <p class="tenue" style="text-align:center">${esc(p.lema || '')}</p>
    <div class="hab"><div class="etq">HABILIDAD ${h.tipo === 'activa' ? 'ACTIVA · 1 USO HASTA RECARGAR' : 'PASIVA'}</div><b>${esc(h.nombre)}</b><br>${esc(h.descripcion)}</div>
    ${ocupado
      ? `<p><b>Este personaje ya está en juego.</b> Si eres tú, ingresa tu PIN:</p>`
      : `<p>Crea un <b>PIN de 4 números</b>. Lo usarás para volver a entrar si se te apaga el teléfono.</p>`}
    <input id="in-pin" class="pin" inputmode="numeric" maxlength="4" placeholder="••••" type="password">
    <div class="error" id="err-m"></div>
    <button class="grande ${ocupado ? 'cian' : ''}" data-a="${ocupado ? 'reconectar' : 'unirse'}" data-id="${id}">${ocupado ? 'SOY YO, ENTRAR' : '¡ESCOGER!'}</button>
    <button class="ancho gris" data-a="cerrarModal">CANCELAR</button>`);
}

// =====================================================================
//  TABLERO (se reutiliza en jugador y TV)
// =====================================================================
class Tablero {
  constructor(tipos) {
    this.n = tipos.length;
    const lado = ladoDe(this.n);
    this.el = document.createElement('div');
    this.el.className = 'tablero';
    this.el.style.gridTemplateColumns = `repeat(${lado}, 1fr)`;
    this.el.style.gridTemplateRows = `repeat(${lado}, 1fr)`;
    this.casillas = tipos.map((t, i) => {
      const [f, c] = coordenada(i, lado);
      const d = document.createElement('div');
      d.className = `casilla ${t}`;
      d.style.gridRow = f + 1; d.style.gridColumn = c + 1;
      const tc = TIPOS_CASILLA[t] || TIPOS_CASILLA.azul;
      d.style.background = tc.color;
      d.innerHTML = `<span class="icono">${tc.icono}</span><div class="fichas"></div>`;
      this.el.appendChild(d);
      return d.querySelector('.fichas');
    });
    this.centro = document.createElement('div');
    this.centro.className = 'centro';
    this.centro.style.gridRow = `2 / ${lado}`; this.centro.style.gridColumn = `2 / ${lado}`;
    this.el.appendChild(this.centro);
    this.fichas = {}; this.mostrado = {}; this.objetivo = {}; this.timers = {}; this.tVisto = {}; this.dir = {};
  }
  actualizar(js, idYo, centroHTML, trampas = {}) {
    pintar(this.centro, centroHTML);
    this.casillas.forEach((f, k) => {
      const casilla = f.parentElement;
      let t = casilla.querySelector('.trampa');
      if (trampas?.[k] && !t) { t = document.createElement('span'); t.className = 'trampa'; casilla.appendChild(t); }
      if (t) { if (trampas?.[k]) t.textContent = trampas[k].icono || '💥'; else t.remove(); }
    });
    for (const id of Object.keys(this.fichas)) if (!js[id]) { this.fichas[id].remove(); delete this.fichas[id]; }
    for (const [id, j] of Object.entries(js)) {
      this.objetivo[id] = j.pos || 0;
      const t = j.ultimoDado?.t || 0;
      if (!this.fichas[id]) {
        const f = new Image();
        f.src = imagenURL(id); f.className = 'ficha' + (id === idYo ? ' yo' : '');
        this.fichas[id] = f; this.mostrado[id] = this.objetivo[id]; this.colocar(id);
      } else if (this.mostrado[id] !== this.objetivo[id] && !this.timers[id]) {
        // tirada nueva → camina casilla por casilla (hacia atrás si fue en reversa); si no (portal, etc.) → salta
        if (t !== this.tVisto[id]) { this.dir[id] = j.ultimoDado?.dir || 1; this.animar(id); }
        else { this.mostrado[id] = this.objetivo[id]; this.colocar(id); }
      }
      this.tVisto[id] = t;
    }
  }
  animar(id) {
    this.timers[id] = setInterval(() => {
      if (this.mostrado[id] === this.objetivo[id] || !this.fichas[id]) { clearInterval(this.timers[id]); delete this.timers[id]; return; }
      this.mostrado[id] = (this.mostrado[id] + (this.dir[id] || 1) + this.n) % this.n;
      this.colocar(id);
    }, 230);
  }
  colocar(id) {
    const destino = this.casillas[this.mostrado[id]];
    destino.appendChild(this.fichas[id]);
    for (const c of this.casillas) c.classList.toggle('muchas', c.children.length > 4);
  }
}

function centroHTML() {
  const i = info();
  const fase = { lobby: 'ESPERANDO JUGADORES', jugando: '¡TIREN DADOS!', minijuego: 'MINIJUEGO', fin: '¡FIN!' }[i.estado] || '';
  return `<img src="${spriteURL(ESTRELLA)}" alt=""><div class="t1">EL QUINTO<br>ELEMENTO</div>
    <div class="t2">${i.estado === 'lobby' ? '' : `RONDA ${Math.min(i.ronda, totalRondas())}/${totalRondas()}<br>`}${fase}</div>`;
}

function leyendaHTML() {
  const presentes = new Set(info().tablero || []);
  return `<div class="leyenda">${Object.entries(TIPOS_CASILLA).filter(([t]) => presentes.has(t)).map(([, c]) =>
    `<div class="ley"><span class="mues" style="background:${c.color}">${c.icono}</span><span>${esc(c.nombre)}<br><b>${esc(c.efecto)}</b></span></div>`).join('')}</div>`;
}

function asegurarTablero(contenedor) {
  const tipos = info().tablero || [];
  if (!S.tablero || S.tablero.n !== tipos.length || !contenedor.contains(S.tablero.el)) {
    S.tablero = new Tablero(tipos);
    contenedor.innerHTML = '';
    contenedor.appendChild(S.tablero.el);
  }
  S.tablero.actualizar(jugadores(), S.sesion.yo, centroHTML(), info().trampas || {});
}

// =====================================================================
//  PANTALLA DEL JUGADOR
// =====================================================================
function renderJuego() {
  if (S.pantalla !== 'juego') {
    S.pantalla = 'juego'; $app.className = ''; S.tablero = null;
    $app.innerHTML = `
      <div class="barra caja" id="barra"></div>
      <div class="pane" id="p-tablero"><div id="copa"></div><div id="tab-wrap"></div><div id="leyenda"></div><div id="acciones"></div><div id="tienda"></div><div id="inventario"></div><div id="habilidad"></div></div>
      <div class="pane" id="p-ranking"></div>
      <div class="pane" id="p-minijuego"></div>
      <div class="pane" id="p-admin"></div>
      <div class="tabs" id="tabs"></div>`;
  }
  const i = info(), j = yo(), p = pj(S.sesion.yo);
  if (!j) return;

  if (i.estado === 'fin' && !S.finVisto) { S.finVisto = true; S.tab = 'ranking'; }
  if (i.estado !== 'fin') S.finVisto = false;

  pintar(document.getElementById('barra'), `${img(p.id)}
    <div><div class="nombre">${esc(p.nombre)}</div><div class="stats"><span>🪙 ${j.monedas || 0}</span><span>⭐ ${j.estrellas || 0}</span></div></div>
    <div class="ronda"><span class="punto ${S.online ? '' : 'off'}"></span>${esc(S.sesion.codigo)}<br><br>${i.estado === 'lobby' ? 'LOBBY' : `RONDA ${Math.min(i.ronda, totalRondas())}/${totalRondas()}`}
    <br><br><span data-a="menu" style="cursor:pointer">☰ MENÚ</span></div>`);

  const tabs = [['tablero', '🎲 TABLERO'], ['ranking', '🏆 RANKING'], ['minijuego', '🎮 MINIJUEGO']];
  if (S.sesion.admin) tabs.push(['admin', '🛠 ADMIN']);
  const avisoMj = i.estado === 'minijuego' && S.tab !== 'minijuego';
  pintar(document.getElementById('tabs'), tabs.map(([k, t]) =>
    `<button class="${S.tab === k ? 'activa' : ''}" data-a="tab" data-tab="${k}">${t}${k === 'minijuego' && avisoMj ? '<span class="aviso"></span>' : ''}</button>`).join(''));
  for (const [k] of [['tablero'], ['ranking'], ['minijuego'], ['admin']]) document.getElementById(`p-${k}`).classList.toggle('activa', S.tab === k);

  if (S.tab === 'tablero') {
    pintar(document.getElementById('copa'), copaHTML());
    asegurarTablero(document.getElementById('tab-wrap'));
    pintar(document.getElementById('leyenda'), leyendaHTML());
    pintar(document.getElementById('acciones'), accionesHTML());
    pintar(document.getElementById('tienda'), tiendaHTML());
    pintar(document.getElementById('inventario'), inventarioHTML());
    pintar(document.getElementById('habilidad'), habilidadHTML());
  }
  if (S.tab === 'ranking') pintar(document.getElementById('p-ranking'), rankingPaneHTML());
  if (S.tab === 'minijuego') pintar(document.getElementById('p-minijuego'), minijuegoPaneHTML());
  if (S.tab === 'admin') pintar(document.getElementById('p-admin'), adminHTML());
}

// ---------- turnos ----------
const turnoInfo = () => {
  const t = info().turnos;
  if (!t) return null;
  return { orden: t.orden, actual: t.actual, de: t.orden[t.actual] || null, fin: t.actual >= t.orden.length };
};
const miTurno = () => { const t = turnoInfo(); return !t || t.de === S.sesion.yo; };
function ordenTurnosHTML(t) {
  return `<div class="orden-turnos">${t.orden.map((id, k) => `<span class="ficha-turno ${k < t.actual ? 'hecho' : k === t.actual ? 'ahora' : ''}">${img(id, 'mini-pj')}<b>${k + 1}</b></span>`).join('')}</div>`;
}

function accionesHTML() {
  const i = info(), j = yo();
  const js = jugadores();
  if (i.estado === 'lobby') {
    return `<div class="caja"><h2>SALA DE ESPERA</h2><p>Esperando a que el admin empiece la partida...</p>
      <div class="fila">${Object.keys(js).map((id) => img(id, 'sprite') ).join('')}</div>
      <style>#acciones .fila img{width:36px;height:36px}</style></div>`;
  }
  if (i.estado === 'fin') return `<div class="caja"><h2>🏆 ¡SE ACABÓ!</h2><p>Revisa el ranking final.</p><button class="ancho" data-a="tab" data-tab="ranking">VER RANKING</button></div>`;
  if (i.estado === 'minijuego') {
    const mj = minijuegoPorId(i.minijuego?.id);
    return `<div class="caja"><h2>🎮 ¡HORA DEL MINIJUEGO!</h2><p>${esc(mj?.icono)} ${esc(mj?.nombre)}</p><button class="grande rosa" data-a="tab" data-tab="minijuego">VER MINIJUEGO</button></div>`;
  }
  // jugando
  if (j.pendiente?.tipo === 'tienda') return tiendaObjetosHTML(j);
  if (j.pendiente) {
    const tipo = j.pendiente.tipo, c = REGLAS.casillas[tipo];
    const titulo = { negra: '🥃 SHOT', amarilla: '❓ VERDAD', verde: '❗ RETO' }[tipo];
    return `<div class="caja carta ${tipo}"><div class="tipo">${titulo}</div><div class="texto">${esc(j.pendiente.texto)}</div>
      <div class="fila"><button class="crece verde" data-a="carta" data-ok="1">CUMPLÍ (+${c.cumplir})</button>
      <button class="crece rojo" data-a="carta" data-ok="0">ME RAJÉ (${c.rajarse})</button></div></div>`;
  }
  const t = turnoInfo();
  if (t && t.fin) return `<div class="caja" style="text-align:center">${ordenTurnosHTML(t)}<h2>✅ TODOS TIRARON</h2><p>¡Se viene el minijuego! El admin lo inicia.</p></div>`;
  if (t && t.de !== S.sesion.yo) {
    const ya = (j.tiroRonda || 0) >= i.ronda;
    return `<div class="caja" style="text-align:center">${ordenTurnosHTML(t)}<h2>👉 TURNO DE ${esc(pj(t.de).nombre.toUpperCase())}</h2>${img(t.de, 'grande')}
      <p class="tenue">${ya ? 'Ya tiraste esta ronda.' : `Tu turno es el ${t.orden.indexOf(S.sesion.yo) + 1}º de ${t.orden.length}.`} Esperando...</p></div>`;
  }
  const orden = t ? ordenTurnosHTML(t) : '';
  if ((j.tiroRonda || 0) < i.ronda) {
    const ef = j.efectos || {};
    if (ef.pierdeTurno > 0) {
      return `<div class="caja" style="text-align:center"><h2>😵 PIERDES ESTE TURNO</h2><p>Te capturaron, te aplastaron o te fuiste al baño.</p>
        <button class="grande gris" data-a="tirar">OK, ME LO SALTO</button></div>`;
    }
    const extras = [ef.dadosExtra && `🎲 +${ef.dadosExtra} dado`, ef.sumaDado && `+${ef.sumaDado} al dado`, ef.dadoFijo && `🔮 sacarás ${ef.dadoFijo}`,
      ef.caras && `🎲 dado del 1 al ${ef.caras}`, ef.dadoPequeno && '🔹 dado del 1 al 3', ef.reversa && '⏪ en reversa', ef.escudo && '🛡️ escudo activo'].filter(Boolean).join(' · ');
    return `<div class="caja" style="text-align:center">${orden}<h2>¡TE TOCA!</h2>${extras ? `<p class="tenue">${esc(extras)}</p>` : ''}
      <button class="grande" data-a="tirar" style="font-size:18px;padding:24px">🎲 TIRAR DADO</button></div>`;
  }
  if (t) return `<div class="caja" style="text-align:center">${orden}<h2>YA TIRASTE ${j.ultimoDado ? `(${j.ultimoDado.valor})` : ''}</h2>
    <p class="tenue">Antes de pasar puedes usar tu habilidad u objetos, o comprar una estrella.</p><button class="grande verde" data-a="terminarTurno">✓ TERMINAR TURNO</button></div>`;
  const faltan = Object.values(js).filter((x) => (x.tiroRonda || 0) < i.ronda || x.pendiente);
  return `<div class="caja"><h2>YA TIRASTE ${j.ultimoDado ? `(${j.ultimoDado.valor})` : ''}</h2>
    ${faltan.length ? `<p>Faltan: ${faltan.map((x) => esc(pj(x.id).nombre)).join(', ')}</p>` : '<p>Todos tiraron. ¡Se viene el minijuego!</p>'}</div>`;
}

function tiendaObjetosHTML(j) {
  const inv = j.inventario || [];
  const lleno = inv.length >= MAX_INVENTARIO;
  return `<div class="caja tienda-caja"><h2>🛒 TIENDA</h2>
    <p>Tienes 🪙 ${j.monedas || 0} · Inventario ${inv.length}/${MAX_INVENTARIO}</p>
    ${OBJETOS.map((o) => `<div class="obj"><span class="ic">${o.icono}</span><div class="crece"><b>${esc(o.nombre)}</b> · ${o.precio} 🪙<br><span class="tenue">${esc(o.descripcion)}</span></div>
      <button class="mini" data-a="comprarObj" data-id="${o.id}" ${lleno || (j.monedas || 0) < o.precio ? 'disabled' : ''}>COMPRAR</button></div>`).join('')}
    ${lleno ? '<p class="error">Inventario lleno</p>' : ''}
    <button class="grande cian" data-a="salirTienda">SALIR DE LA TIENDA</button></div>`;
}

function inventarioHTML() {
  const j = yo(), i = info(), inv = j.inventario || [];
  if (!inv.length) return '';
  return `<div class="caja"><h3>🎒 TUS OBJETOS (${inv.length}/${MAX_INVENTARIO})</h3>
    ${inv.map((oid, k) => {
      const o = objetoPorId(oid);
      if (!o) return '';
      const puede = puedeUsarObjeto(o, j, i, jugadores());
      const pista = !puede && (o.bloqueado?.(j) ? o.textoBloqueo : TEXTO_CUANDO[o.cuando]) ? `<br><span class="pixel" style="font-size:7px;color:var(--cian)">${esc(o.bloqueado?.(j) ? o.textoBloqueo : TEXTO_CUANDO[o.cuando])}</span>` : '';
      return `<div class="obj"><span class="ic">${o.icono}</span><div class="crece"><b>${esc(o.nombre)}</b><br><span class="tenue">${esc(o.descripcion)}</span>${pista}</div>
        <button class="mini cian" data-a="usarObj" data-k="${k}" ${puede ? '' : 'disabled'}>USAR</button></div>`;
    }).join('')}</div>`;
}

function tiendaHTML() {
  const i = info(), j = yo();
  if (i.estado === 'lobby' || i.estado === 'fin') return '';
  const costo = costoEstrella(S.sesion.yo);
  const alcanza = (j.monedas || 0) >= costo;
  return `<div class="caja fila"><div class="crece"><h3>⭐ ESTRELLA</h3>Cuesta ${costo} 🪙 ${alcanza ? '— ¡te alcanza!' : `— te faltan ${costo - (j.monedas || 0)}`}</div>
    <button data-a="estrella" ${alcanza && miTurno() ? '' : 'disabled'}>COMPRAR</button></div>`;
}

function habilidadHTML() {
  const h = pj(S.sesion.yo).habilidad || {}, j = yo(), i = info();
  if (!h.nombre) return '';
  let boton = '';
  if (h.tipo === 'activa') {
    boton = j.habilidadUsada ? '<p class="tenue pixel" style="font-size:8px">YA LA USASTE</p>'
      : `<button class="ancho cian" data-a="habilidad" ${i.estado !== 'jugando' || j.pendiente || !miTurno() ? 'disabled' : ''}>✨ USAR HABILIDAD</button>
         ${i.estado !== 'jugando' || j.pendiente || !miTurno() ? '<p class="tenue pixel" style="font-size:7px">SE USA EN TU TURNO, SIN NADA PENDIENTE</p>' : ''}`;
  }
  return `<div class="caja"><h3>TU HABILIDAD · ${h.tipo === 'activa' ? 'ACTIVA · 1 USO HASTA RECARGAR' : 'PASIVA'}</h3><b>${esc(h.nombre)}</b><p>${esc(h.descripcion)}</p>${boton}</div>`;
}

function filaRanking(j, pos, idYo) {
  return `<div class="rank ${j.id === idYo ? 'yo' : ''}"><div class="pos">${pos}</div>${img(j.id)}
    <div class="n">${esc(pj(j.id).nombre)}${S.partida.online?.[j.id] === false ? ' <span class="punto off"></span>' : ''}</div>
    <div class="v">⭐ ${j.estrellas || 0}<br><span class="tenue">🪙 ${j.monedas || 0}</span></div></div>`;
}

function rankingPaneHTML() {
  const r = ranking(jugadores());
  return `${info().estado === 'fin' ? finalHTML() : ''}
    <div class="caja"><h2>RANKING</h2>${r.map((j, k) => filaRanking(j, k + 1, S.sesion.yo)).join('') || '<p>Nadie aún</p>'}
    <p class="tenue">Gana quien tenga más estrellas; si empatan, más monedas.</p></div>
    ${S.sesion.admin ? '' : '<button class="ancho gris" data-a="desbloquearAdmin">🔒 SOY ADMIN</button>'}`;
}

// ---------- minijuegos ----------
function participantesMj() {
  const m = info().minijuego, js = jugadores();
  if (S.partida.flujo?.jugadores && minijuegoPorId(m?.id)?.flujo) return S.partida.flujo.jugadores.filter((id) => js[id]);
  if (m?.participantes) return Object.keys(m.participantes).filter((id) => js[id]);
  return Object.keys(js);
}
function numOpciones(mj) {
  const m = info().minijuego;
  if (mj.modo === 'equipos' && !mj.flujo) return mj.equipos || 2;
  return participantesMj().length;
}
const MODOS = { individual: 'TODOS VS TODOS', equipos: 'POR EQUIPOS', vs: 'DUELO' };

function textoValor(mj, v) {
  if (v === undefined || v === null || v === '') return '—';
  if (mj.entrada === 'posicion') return `${v}º`;
  if (mj.entrada === 'gano_perdio') return v === true || v === 'si' ? 'GANÓ' : 'PERDIÓ';
  return String(v);
}

function minijuegoPaneHTML() {
  const i = info();
  const extra = (i.estado === 'minijuego' && S.sesion.admin && minijuegoPorId(i.minijuego?.id)) ? saltarHTML() : '';
  return copaHTML() + minijuegoCuerpoHTML() + extra;
}
function minijuegoCuerpoHTML() {
  const i = info();
  const mjF = minijuegoPorId(i.minijuego?.id);
  if (i.estado === 'minijuego' && mjF?.flujo && S.partida.flujo) return flujoHTML(mjF, false);
  if (i.estado !== 'minijuego' || !minijuegoPorId(i.minijuego?.id)) {
    const jugados = i.jugados || {};
    return `<div class="caja"><h2>MINIJUEGOS (${Object.keys(jugados).length}/${MINIJUEGOS.length})</h2>
      <p class="tenue">Al final de cada ronda se juega uno. Hay tantas rondas como minijuegos.</p>
      <div class="lista-mj">${MINIJUEGOS.map((m) => `<div class="item ${jugados[m.id] ? 'hecho' : ''}"><span class="ic">${m.icono}</span>
        <span class="n">${esc(m.nombre)}<br><span class="etiqueta">${MODOS[m.modo] || m.modo}</span></span>${jugados[m.id] ? '✓' : ''}</div>`).join('')}</div></div>`;
  }
  const m = i.minijuego, mj = minijuegoPorId(m.id);
  if (!mj) return '<div class="caja">Minijuego desconocido</div>';
  const res = S.partida.resultados?.[i.ronda] || {};
  const parts = participantesMj();
  const juego = parts.includes(S.sesion.yo);
  let equiposHTML = '';
  if (m.equipos) {
    const n = mj.equipos || 2;
    equiposHTML = Array.from({ length: n }, (_, k) => `<div class="equipo"><h3>EQUIPO ${k + 1}</h3>${Object.entries(m.equipos).filter(([id, e]) => e === k + 1 && jugadores()[id]).map(([id]) => `${img(id)} ${esc(pj(id).nombre)}`).join('<br>')}</div>`).join('');
  }
  if (m.participantes) equiposHTML = `<div class="equipo"><h3>JUEGAN</h3>${parts.map((id) => `${img(id)} ${esc(pj(id).nombre)}`).join('<br>')}</div>`;

  const mio = res[S.sesion.yo];
  let entrada = '';
  if (juego) {
    const lbl = m.equipos ? 'MI EQUIPO' : 'YO';
    if (mj.entrada === 'posicion') {
      entrada = `<h3>¿EN QUÉ LUGAR QUEDÓ ${lbl}?</h3><div class="opciones">${Array.from({ length: numOpciones(mj) }, (_, k) =>
        `<button class="${mio === k + 1 ? 'sel' : ''}" data-a="resultado" data-v="${k + 1}">${k + 1}º</button>`).join('')}</div>`;
    } else if (mj.entrada === 'gano_perdio') {
      entrada = `<h3>¿${m.equipos ? 'GANÓ TU EQUIPO' : 'GANASTE'}?</h3><div class="fila">
        <button class="crece verde ${mio === true ? 'sel' : ''}" data-a="resultado" data-v="si">${mio === true ? '▶ ' : ''}SÍ, GANÉ</button>
        <button class="crece rojo ${mio === false ? 'sel' : ''}" data-a="resultado" data-v="no">${mio === false ? '▶ ' : ''}PERDÍ</button></div>`;
    } else {
      entrada = `<h3>¿CUÁNTOS PUNTOS?</h3><div class="fila"><input id="in-puntos" class="crece" inputmode="numeric" type="number" value="${mio ?? ''}"><button data-a="resultadoPuntos">ENVIAR</button></div>`;
    }
    entrada += `<p class="pixel" style="font-size:9px;margin-top:10px">${mio !== undefined ? `✓ ENVIASTE: ${esc(textoValor(mj, mio))} · el admin lo confirmará` : 'Aún no envías tu resultado'}</p>`;
  } else entrada = '<p>Esta vez te toca ver 👀</p>';

  const enviados = parts.filter((id) => res[id] !== undefined).length;
  return `<div class="caja"><div class="mj-titulo"><span class="ic">${mj.icono}</span><div><h2>${esc(mj.nombre)}</h2><span class="etiqueta">${MODOS[mj.modo] || mj.modo}</span></div></div>
      <p>${esc(mj.descripcion)}</p><ol class="reglas">${mj.reglas.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>${equiposHTML}</div>
    <div class="caja">${entrada}<p class="tenue">Enviados: ${enviados}/${parts.length}</p></div>
    ${S.sesion.admin ? revisarHTML(mj, res, parts) : ''}`;
}

// valores que el admin va a confirmar (edición del admin > lo que mandó el jugador)
function normalizar(mj, v) {
  if (v === undefined || v === null || v === '') return undefined;
  if (mj.entrada === 'gano_perdio') return v === true || v === 'si';
  const n = Number(v); return Number.isFinite(n) ? n : undefined;
}
function valoresFinales(mj, res, parts) {
  const m = info().minijuego;
  if (S.edicionesDe !== m.inicio) { S.ediciones = {}; S.edicionesDe = m.inicio; }
  const out = {};
  for (const id of parts) {
    let v = S.ediciones[id];
    if (m.equipos && S.ediciones['eq' + m.equipos[id]] !== undefined) v = S.ediciones['eq' + m.equipos[id]];
    out[id] = normalizar(mj, v ?? res[id]);
  }
  return out;
}

function controlValor(mj, clave, actual) {
  const n = numOpciones(mj);
  if (mj.entrada === 'posicion') {
    return `<select class="mini" data-edit="${clave}"><option value="">—</option>${Array.from({ length: n }, (_, k) =>
      `<option value="${k + 1}" ${actual === k + 1 ? 'selected' : ''}>${k + 1}º</option>`).join('')}</select>`;
  }
  if (mj.entrada === 'gano_perdio') {
    return `<select class="mini" data-edit="${clave}"><option value="">—</option><option value="si" ${actual === true ? 'selected' : ''}>GANÓ</option><option value="no" ${actual === false ? 'selected' : ''}>PERDIÓ</option></select>`;
  }
  return `<input class="mini" type="number" inputmode="numeric" data-edit="${clave}" value="${actual ?? ''}" style="width:80px">`;
}

function revisarHTML(mj, res, parts) {
  const m = info().minijuego;
  const vals = valoresFinales(mj, res, parts);
  const limpios = Object.fromEntries(Object.entries(vals).filter(([, v]) => v !== undefined));
  let premios = {};
  try { premios = mj.premios(limpios, m); } catch (e) { console.error(e); }
  const fila = (id) => {
    const p = premios[id] !== undefined ? pasiva(id, 'modPremioMinijuego', premios[id]) : 0;
    return `<div class="r">${img(id)}<span class="n">${esc(pj(id).nombre)}<br><span class="tenue">mandó: ${esc(textoValor(mj, res[id]))}</span></span>
      ${m.equipos ? `<b class="pixel" style="font-size:9px">${esc(textoValor(mj, vals[id]))}</b>` : controlValor(mj, id, vals[id])}
      <span class="p ${vals[id] === undefined ? 'falta' : ''}">${vals[id] === undefined ? 'FALTA' : `${p >= 0 ? '+' : ''}${p}🪙`}</span></div>`;
  };
  let cuerpo;
  if (m.equipos) {
    const n = mj.equipos || 2;
    cuerpo = Array.from({ length: n }, (_, k) => {
      const miembros = parts.filter((id) => m.equipos[id] === k + 1);
      const v = S.ediciones['eq' + (k + 1)] !== undefined ? normalizar(mj, S.ediciones['eq' + (k + 1)]) : undefined;
      return `<div class="equipo"><div class="fila"><h3 class="crece" style="margin:0">EQUIPO ${k + 1}</h3>${controlValor(mj, 'eq' + (k + 1), v)}</div>${miembros.map(fila).join('')}</div>`;
    }).join('');
  } else cuerpo = parts.map(fila).join('');
  const faltan = parts.filter((id) => vals[id] === undefined).length;
  return `<div class="caja revisar" style="border-color:var(--rosa)"><h2>🛠 REVISAR Y CONFIRMAR</h2>
    <p class="tenue">Corrige lo que haga falta. Nada cuenta hasta que confirmes.${m.equipos ? ' En equipos, escoge el resultado de cada equipo.' : ''}</p>
    ${cuerpo}
    ${faltan ? `<p class="error">Faltan ${faltan} resultado(s): recibirán 0 monedas.</p>` : ''}
    <button class="grande rosa" data-a="confirmar">✓ CONFIRMAR Y ENVIAR AL SCOREBOARD</button>
    <button class="ancho gris" data-a="cancelarMj">CANCELAR MINIJUEGO</button></div>`;
}

// =====================================================================
//  FLUJO DE MINIJUEGO (reglas → votación → equipos → bracket → resultados)
// =====================================================================
const PASOS = [['reglas', 'REGLAS'], ['votacion', 'VOTO'], ['armado', 'EQUIPOS'], ['bracket', 'TORNEO'], ['impostor', 'JUEGO'], ['nave', 'JUEGO'], ['monos', 'JUEGO'], ['totito', 'JUEGO'], ['basta', 'JUEGO'], ['roles', 'ROLES'], ['dibujo', 'JUEGO'], ['carrera', 'CARRERA'], ['presentaciones', 'CONCURSO'], ['resultados', 'PREMIOS']];
const ORDEN_PASO = { reglas: 0, votacion: 1, armado: 2, confirmar: 2, bracket: 3, impostor: 3, nave: 3, monos: 3, totito: 3, basta: 3, roles: 2.5, dibujo: 3, carrera: 3, presentaciones: 3, resultados: 4 };

function miniEquipo(f, e, conNombres = true) {
  if (!e || e === 'BYE') return `<span class="tenue">${e === 'BYE' ? 'pase directo' : '¿?'}</span>`;
  return (f.equipos?.[e] || []).map((id) => `${img(id, 'mini-pj')}${conNombres ? ` ${esc(pj(id).nombre)}` : ''}`).join(conNombres ? ' · ' : '');
}
const nombreEq = (f, e) => (f.equipos?.[e] || []).map((id) => pj(id).nombre).join(' & ');

function bracketHTML(f) {
  const br = f.bracket;
  const actual = partidoActual(br);
  const cols = [];
  for (let r = 0; r < br.R; r++) {
    const ps = Object.values(br.partidos).filter((p) => p.r === r).sort((a, b) => a.m - b.m);
    cols.push(`<div class="br-col"><h3>${nombreRonda(r, br.R)}</h3>${ps.map((p) => {
      const lado = (e) => `<div class="br-eq ${p.g && p.g === e ? 'gana' : p.g ? 'pierde' : ''}">${e && e !== 'BYE' ? `${miniEquipo(f, e, false)}<span>${esc(nombreEq(f, e))}</span>` : `<span class="tenue">${e === 'BYE' ? '<i>pase directo</i>' : '—'}</span>`}</div>`;
      return `<div class="br-p ${actual && actual.r === p.r && actual.m === p.m ? 'actual' : ''}">${lado(p.a)}${lado(p.b)}</div>`;
    }).join('')}</div>`);
  }
  return `<div class="bracket">${cols.join('')}</div>`;
}

function flujoHTML(mj, tv) {
  const f = S.partida.flujo, yoId = S.sesion.yo, admin = S.sesion.admin && !tv;
  const total = f.jugadores.length;
  const idx = f.paso === 'dibujo' && f.dibujo?.fase === 'roles' ? ORDEN_PASO.roles : ORDEN_PASO[f.paso];
  const pasos = PASOS.filter(([k]) => (k !== 'votacion' || mj.flujo.equipos?.votacion) && (k !== 'armado' || mj.flujo.equipos)
    && (k !== 'bracket' || mj.flujo.bracket) && (k !== 'impostor' || mj.flujo.juego === 'impostor') && (k !== 'nave' || mj.flujo.juego === 'nave') && (k !== 'monos' || mj.flujo.juego === 'monos') && (k !== 'totito' || mj.flujo.juego === 'totito') && (k !== 'basta' || mj.flujo.juego === 'basta') && (k !== 'roles' || mj.flujo.juego === 'dibujo') && (k !== 'dibujo' || mj.flujo.juego === 'dibujo') && (k !== 'carrera' || mj.flujo.juego === 'kart') && (k !== 'presentaciones' || mj.flujo.juego === 'presentaciones'));
  let html = `<div class="caja"><div class="mj-titulo"><span class="ic">${mj.icono}</span><div><h2>${esc(mj.nombre)}</h2>
    <div class="pasos">${pasos.map(([k, t]) => { const n = ORDEN_PASO[k]; return `<span class="${n === idx ? 'on' : n < idx ? 'hecho' : ''}">${t}</span>`; }).join('')}</div></div></div></div>`;
  const yoJuega = f.jugadores.includes(yoId) && !tv;
  const individual = mj.flujo.equipos?.tamano === 1;
  const tam = mj.flujo.equipos?.tamano || 2;

  if (f.paso === 'reglas') {
    const listos = f.listos || {};
    html += `<div class="caja"><p>${esc(mj.descripcion)}</p><ol class="reglas">${mj.reglas.map((r) => `<li>${esc(r)}</li>`).join('')}</ol></div>
      <div class="caja">${yoJuega ? (listos[yoId] ? '<p class="pixel" style="font-size:10px">✓ LISTO. ESPERANDO A LOS DEMÁS...</p>' : '<button class="grande verde" data-a="fListo">✓ YA LEÍ LAS REGLAS</button>') : ''}
        <p>Listos: ${Object.keys(listos).length}/${total}</p><div class="fila">${f.jugadores.map((id) => `<span class="ficha-est ${listos[id] ? '' : 'falta'}">${img(id, 'mini-pj')}</span>`).join('')}</div>
        ${admin ? '<button class="ancho gris" data-a="fSaltarReglas">ADMIN: SEGUIR SIN ESPERAR</button>' : ''}</div>`;
  } else if (f.paso === 'votacion') {
    const v = f.votos || {}, mio = v[yoId];
    const n = (op) => Object.values(v).filter((x) => x === op).length;
    html += `<div class="caja" style="text-align:center"><h2>¿CÓMO ARMAMOS LOS EQUIPOS?</h2>
      ${yoJuega ? `<div class="fila"><button class="crece ${mio === 'azar' ? 'rosa' : ''}" data-a="fVotar" data-op="azar">🎲 AL AZAR</button><button class="crece ${mio === 'elegir' ? 'rosa' : ''}" data-a="fVotar" data-op="elegir">🤝 ELEGIR</button></div>` : ''}
      <div class="votos"><div><span class="pixel">🎲 AZAR</span><b>${n('azar')}</b></div><div><span class="pixel">🤝 ELEGIR</span><b>${n('elegir')}</b></div></div>
      <p class="tenue">Votaron ${Object.keys(v).length}/${total}${yoJuega && mio ? ' · puedes cambiar tu voto' : ''}. Si hay empate, se decide al azar.</p>
      ${admin ? '<button class="ancho gris" data-a="fCerrarVoto">ADMIN: CERRAR VOTACIÓN</button>' : ''}</div>`;
  } else if (f.paso === 'armado' || f.paso === 'confirmar') {
    const eqs = Object.entries(f.equipos || {});
    const sueltos = libres(f);
    const miEq = equipoDe(f, yoId);
    let accion = '';
    if (yoJuega && f.paso === 'armado') {
      if (!miEq && sueltos.length > 1) accion = `<h3>ESCOGE A TU PAREJA</h3>${sueltos.filter((id) => id !== yoId).map((id) => `<button class="ancho gris btn-pj" data-a="fFormar" data-id="${id}">${img(id, 'mini-pj')} ${esc(pj(id).nombre)}</button>`).join('')}`;
      else if (!miEq && sueltos.length === 1) accion = `<h3>SOBRAS TÚ: ÚNETE A UN EQUIPO</h3>${eqs.map(([k]) => `<button class="ancho gris btn-pj" data-a="fUnirse" data-eq="${k}">${miniEquipo(f, k)}</button>`).join('')}`;
      if (tam >= 3 && !miEq) {
        const abiertos = eqs.filter(([, m]) => m.length < tam + 1);
        accion = `<h3>ARMA TU EQUIPO DE ${tam}</h3>${sueltos.length > 1 ? `<p class="tenue">Empieza un equipo con alguien:</p>${sueltos.filter((id) => id !== yoId).map((id) => `<button class="ancho gris btn-pj" data-a="fFormar" data-id="${id}">${img(id, 'mini-pj')} ${esc(pj(id).nombre)}</button>`).join('')}` : ''}
          ${abiertos.length ? `<p class="tenue">O únete a un equipo que ya existe:</p>${abiertos.map(([k, m]) => `<button class="ancho gris btn-pj" data-a="fUnirse" data-eq="${k}">${miniEquipo(f, k)}${m.length < tam ? ` <span class="tenue">(faltan ${tam - m.length})</span>` : ''}</button>`).join('')}` : ''}`;
      }
    }
    if (yoJuega && miEq && f.modo === 'elegir') accion += `<button class="ancho gris" data-a="fSalir">DESHACER MI EQUIPO</button>`;
    html += `<div class="caja"><h2>${f.paso === 'confirmar' ? 'EQUIPOS LISTOS' : '🤝 ARMEN SUS EQUIPOS'}</h2>
      ${individual ? `<p class="tenue">Torneo individual: ${total} jugadores.</p><div class="equipo">${eqs.map(([k]) => miniEquipo(f, k)).join(' · ')}</div>` : `
      <p class="tenue">${f.modo === 'azar' ? 'Se sortearon al azar.' : 'Cada quien escoge a su pareja.'}${tam >= 3 ? ` Equipos de ${tam}; si sobran jugadores, algunos equipos serán de ${tam + 1}.` : total % 2 ? ' Como son impares, un equipo será de 3.' : ''}</p>
      ${eqs.map(([k], n) => `<div class="equipo ${k === miEq ? 'mio' : ''}"><h3>EQUIPO ${n + 1}</h3>${miniEquipo(f, k)}</div>`).join('')}`}
      ${sueltos.length ? `<div class="equipo"><h3>SIN EQUIPO</h3>${sueltos.map((id) => `${img(id, 'mini-pj')} ${esc(pj(id).nombre)}`).join(' · ')}</div>` : ''}
      ${accion}
      ${admin && f.paso === 'armado' ? '<button class="ancho" data-a="fCompletar">ADMIN: ARMAR EL RESTO AL AZAR</button>' : ''}
      ${admin && f.paso === 'confirmar' ? `<button class="grande verde" data-a="fConfirmarEq">${mj.flujo.bracket ? '✓ CONFIRMAR Y SORTEAR BRACKET' : '✓ CONFIRMAR EQUIPOS'}</button>
        <button class="ancho gris" data-a="fRehacer">${f.modo === 'azar' ? '🎲 VOLVER A SORTEAR' : 'VOLVER A ELEGIR'}</button>` : ''}
      ${!admin && f.paso === 'confirmar' ? '<p class="pixel" style="font-size:9px">ESPERANDO A QUE EL ADMIN CONFIRME...</p>' : ''}</div>`;
  } else if (f.paso === 'impostor') {
    html += impostorHTML(mj, f, tv);
  } else if (f.paso === 'nave') {
    html += naveHTML(mj, f, tv);
  } else if (f.paso === 'monos') {
    html += monosHTML(mj, f, tv);
  } else if (f.paso === 'totito') {
    html += totitoHTML(mj, f, tv);
  } else if (f.paso === 'basta') {
    html += bastaHTML(mj, f, tv);
  } else if (f.paso === 'dibujo') {
    html += dibujoHTML(mj, f, tv);
  } else if (f.paso === 'carrera') {
    html += carreraHTML(mj, f, tv);
  } else if (f.paso === 'resultados' && f.carrera) {
    html += carreraTablaHTML(f, mj);
    if (admin) html += revisarHTML(mj, S.partida.resultados?.[info().ronda] || {}, participantesMj());
    else html += '<p class="pixel" style="font-size:9px;text-align:center">EL ADMIN CONFIRMA LOS PREMIOS...</p>';
  } else if (f.paso === 'presentaciones') {
    html += presentacionesHTML(mj, f, tv);
  } else if (f.paso === 'resultados' && f.pres) {
    const pr = f.pres;
    const res = S.partida.resultados?.[info().ronda] || {};
    const prem = mj.premios(Object.fromEntries(Object.entries(pr.lugares).flatMap(([e, l]) => (f.equipos[e] || []).map((id) => [id, l]))));
    html += `<div class="caja"><h2>🏆 RESULTADOS DEL CONCURSO</h2><p class="tenue">Promedio del lugar que le dieron las demás parejas (menor = mejor).</p>
      ${Object.entries(pr.lugares).sort((a, b) => a[1] - b[1]).map(([e, l]) => `<div class="rank"><div class="pos">${l}º</div><div class="n">${miniEquipo(f, e)}</div>
        <div class="v">${pr.promedios[e] >= 99 ? 'sin votos' : pr.promedios[e].toFixed(2)}<br><span class="tenue">+${prem[f.equipos[e][0]] ?? 0} 🪙 c/u</span></div></div>`).join('')}
      ${tv || !admin ? '<p class="pixel" style="font-size:9px">EL ADMIN CONFIRMA LOS PREMIOS...</p>' : ''}</div>`;
    if (admin) html += revisarHTML(mj, res, participantesMj());
  } else if (f.paso === 'resultados' && !f.bracket) {
    const pts = S.partida.resultados?.[info().ronda] || f.imp?.puntos || {};
    const prem = mj.premios(pts);
    html += `<div class="caja"><h2>🏁 PUNTOS FINALES</h2>${Object.entries(pts).sort((a, b) => b[1] - a[1]).map(([id, p], k) =>
      `<div class="rank"><div class="pos">${k + 1}</div>${img(id)}<div class="n">${esc(pj(id).nombre)}</div><div class="v">${p} pts<br><span class="tenue">+${prem[id] ?? 0} 🪙</span></div></div>`).join('')}
      ${tv || !admin ? '<p class="pixel" style="font-size:9px">EL ADMIN CONFIRMA LOS PREMIOS...</p>' : ''}</div>`;
    if (admin) html += revisarHTML(mj, S.partida.resultados?.[info().ronda] || {}, participantesMj());
  } else if (f.paso === 'bracket' || f.paso === 'resultados') {
    const p = partidoActual(f.bracket);
    if (p) {
      const miEq = equipoDe(f, yoId);
      const juego = yoJuega && (miEq === p.a || miEq === p.b);
      html += `<div class="caja actual-caja"><h3>AHORA JUEGAN · ${nombreRonda(p.r, f.bracket.R)}</h3>
        <div class="vs"><div>${miniEquipo(f, p.a)}</div><b>VS</b><div>${miniEquipo(f, p.b)}</div></div>
        ${juego ? `<div class="fila"><button class="crece verde" data-a="fReportar" data-gano="1">🏆 ${individual ? 'GANÉ' : 'GANAMOS'}</button><button class="crece rojo" data-a="fReportar" data-gano="0">💀 ${individual ? 'PERDÍ' : 'PERDIMOS'}</button></div>
          <p class="tenue">Con que ${individual ? 'uno de los dos' : 'una de las dos parejas'} lo reporte es suficiente.</p>` : ''}
        ${admin ? `<div class="fila"><button class="crece mini" data-a="fAdminGana" data-k="${p.clave}" data-eq="${p.a}">ADMIN: GANÓ ${esc(nombreEq(f, p.a))}</button>
          <button class="crece mini" data-a="fAdminGana" data-k="${p.clave}" data-eq="${p.b}">ADMIN: GANÓ ${esc(nombreEq(f, p.b))}</button></div>` : ''}</div>`;
    } else {
      const c = campeon(f.bracket);
      html += `<div class="caja" style="text-align:center"><h2>🏆 ¡CAMPEONES!</h2><div class="campeones">${(f.equipos[c] || []).map((id) => `<div>${img(id, 'grande')}<div class="pixel">${esc(pj(id).nombre)}</div></div>`).join('')}</div></div>`;
    }
    html += `<div class="caja"><h2>BRACKET</h2>${bracketHTML(f)}${admin && (f.historial || []).length ? '<button class="ancho gris" data-a="fDeshacer">ADMIN: DESHACER ÚLTIMO RESULTADO</button>' : ''}</div>`;
    if (f.paso === 'resultados') {
      const lug = lugares(f.bracket);
      const prem = mj.premios(Object.fromEntries(Object.entries(lug).flatMap(([e, l]) => (f.equipos[e] || []).map((id) => [id, l]))));
      html += `<div class="caja"><h2>POSICIONES</h2>${Object.entries(lug).sort((a, b) => a[1] - b[1]).map(([e, l]) =>
        `<div class="rank"><div class="pos">${l}º</div><div class="n">${miniEquipo(f, e)}</div><div class="v">+${prem[f.equipos[e][0]] ?? 0} 🪙 c/u</div></div>`).join('')}
        ${tv || !admin ? '<p class="pixel" style="font-size:9px">EL ADMIN CONFIRMA LOS PREMIOS...</p>' : ''}</div>`;
      if (admin) {
        const res = S.partida.resultados?.[info().ronda] || {};
        html += revisarHTML(mj, res, participantesMj());
      }
    }
  }
  return html;
}

// ---------- concurso de presentaciones ----------
const mmss = (ms) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const RELOJES_SONADOS = new Set();
// actualiza cada segundo los relojes en pantalla (elementos con data-fin) y suena al llegar a 0
setInterval(() => {
  document.querySelectorAll('[data-fin]').forEach((el) => {
    const resta = Number(el.dataset.fin) - Date.now();
    el.textContent = resta > 0 ? mmss(resta) : '¡TIEMPO!';
    el.classList.toggle('urgente', resta < 60000);
    if (resta <= 0 && resta > -3000 && !RELOJES_SONADOS.has(el.dataset.fin)) { RELOJES_SONADOS.add(el.dataset.fin); sonar('minijuego'); }
  });
}, 1000);

function presentacionesHTML(mj, f, tv) {
  const pr = f.pres, yoId = S.sesion.yo, admin = S.sesion.admin && !tv;
  const miEq = tv ? null : equipoDe(f, yoId);
  const E = Object.keys(f.equipos);
  if (pr.fase === 'prep') {
    return `<div class="caja" style="text-align:center"><h2>⏳ PREPAREN SU PRESENTACIÓN</h2>
      <div class="reloj" data-fin="${pr.fin}">${mmss(pr.fin - Date.now())}</div>
      <p>Tema libre. Cuando acabe el tiempo, la app dirá quién pasa primero.</p>
      ${miEq ? `<div class="equipo mio"><h3>TU PAREJA</h3>${miniEquipo(f, miEq)}</div>` : ''}
      ${admin ? `<div class="fila"><button class="crece mini gris" data-a="pMasTiempo" data-min="2">+2 MIN</button><button class="crece mini gris" data-a="pMasTiempo" data-min="5">+5 MIN</button></div>
        <button class="grande rosa" data-a="pEmpezar">🎤 EMPEZAR PRESENTACIONES</button>` : '<p class="pixel" style="font-size:8px">EL ADMIN DA LA SEÑAL PARA EMPEZAR</p>'}</div>`;
  }
  if (pr.fase === 'presentando') {
    const actual = pr.orden[pr.actual];
    const presento = miEq === actual;
    return `<div class="caja actual-caja" style="text-align:center"><h3>PRESENTA AHORA (${pr.actual + 1}/${pr.orden.length})</h3>
        <div class="campeones">${f.equipos[actual].map((id) => `<div>${img(id, 'grande')}<div class="pixel">${esc(pj(id).nombre)}</div></div>`).join('')}</div>
        ${presento || admin ? `<button class="grande verde" data-a="pSiguiente">✓ ${presento ? 'TERMINAMOS' : 'ADMIN: SIGUIENTE'}</button>` : ''}</div>
      <div class="caja"><h2>ORDEN</h2><ol class="orden">${pr.orden.map((e, k) => `<li class="${k < pr.actual ? 'hecho' : k === pr.actual ? 'ahora' : ''}">${miniEquipo(f, e)}</li>`).join('')}</ol></div>`;
  }
  if (pr.fase === 'ranking') {
    const enviados = pr.rankings || {};
    let mio = '';
    if (miEq) {
      if (S.rankDe !== f.ronda) { S.rankDe = f.ronda; S.rankOrden = null; }
      const otros = E.filter((e) => e !== miEq);
      const orden = (S.rankOrden || enviados[miEq] || otros).filter((e) => otros.includes(e));
      otros.forEach((e) => { if (!orden.includes(e)) orden.push(e); });
      S.rankOrden = orden;
      mio = `<h3>ORDENEN LAS PRESENTACIONES</h3><p class="tenue">1º = la que MÁS les gustó, la última = la que menos. Acomódenlas con ▲ ▼ y envíen. (Tu propia pareja no aparece.)</p>
        ${orden.map((e, k) => `<div class="fila orden-fila"><b class="num">${k + 1}º</b><div class="crece">${miniEquipo(f, e)}</div>
          <button class="mini gris" data-a="pMover" data-eq="${e}" data-d="-1" ${k === 0 ? 'disabled' : ''}>▲</button>
          <button class="mini gris" data-a="pMover" data-eq="${e}" data-d="1" ${k === orden.length - 1 ? 'disabled' : ''}>▼</button></div>`).join('')}
        <button class="grande verde" data-a="pEnviar">✓ ENVIAR RANKING</button>
        ${enviados[miEq] ? `<p class="pixel" style="font-size:8px">✓ TU PAREJA YA ENVIÓ: ${enviados[miEq].map((e, k) => `${k + 1}º ${esc(nombreEq(f, e))}`).join(' · ')} (pueden reenviar)</p>` : ''}`;
    }
    return `<div class="caja"><h2>🗳️ VOTACIÓN</h2>${mio}
      <p>Parejas que ya votaron: ${Object.keys(enviados).length}/${E.length}</p>
      ${E.map((e) => `<div class="equipo ${enviados[e] ? '' : 'falta-voto'}">${enviados[e] ? '✓' : '⏳'} ${miniEquipo(f, e)}</div>`).join('')}
      ${admin ? '<button class="ancho gris" data-a="pCerrar">ADMIN: CERRAR VOTACIÓN</button>' : ''}</div>`;
  }
  return '';
}

// ---------- juego del impostor ----------
function tablaImpostorHTML(f) { return tablaPuntosHTML(f.imp.puntos || {}, 'IMPOSTOR'); }
function tablaPuntosHTML(pts, titulo) {
  return `<div class="caja"><h2>📊 PUNTOS${titulo ? ' · ' + titulo : ''}</h2>${Object.entries(pts).sort((a, b) => b[1] - a[1]).map(([id, p], k) =>
    `<div class="rank ${id === S.sesion.yo ? 'yo' : ''}"><div class="pos">${k + 1}</div>${img(id)}<div class="n">${esc(pj(id).nombre)}</div><div class="v">${p} pts</div></div>`).join('')}</div>`;
}

function impostorHTML(mj, f, tv) {
  const imp = f.imp, yoId = S.sesion.yo, admin = S.sesion.admin && !tv;
  if (!imp) {
    const n = f.jugadores.length;
    return `<div class="caja"><h2>🕵️ FALTAN JUGADORES</h2><p>El impostor necesita mínimo 3 jugadores en la partida y ahora hay ${n}. Los jugadores se fijan al iniciar el minijuego: que se unan los demás y el admin lo cancela (pestaña ADMIN) y lo inicia de nuevo.</p></div>`;
  }
  const juego = f.jugadores.includes(yoId) && !tv;
  const vivo = imp.vivos.includes(yoId);
  const soyImp = imp.impostor === yoId;
  if (S.rolPartida !== imp.partida) { S.rolPartida = imp.partida; S.verRol = false; }
  const restantes = mj.palabras.filter((_, i) => !imp.usadas?.[i]).length;
  const fila = (id) => `<span class="ficha-est ${imp.vivos.includes(id) ? '' : 'falta'}">${img(id, 'mini-pj')}</span>`;
  let html = `<div class="caja"><div class="fila"><h2 class="crece" style="margin:0">PARTIDA ${imp.partida} · RONDA ${imp.ronda}</h2>
    <span class="tenue">${restantes} palabra(s) más</span></div><div class="fila" style="margin-top:8px">${f.jugadores.map(fila).join('')}</div></div>`;

  // tarjeta secreta (solo en el teléfono de cada quien)
  if (juego && imp.fase !== 'tabla') {
    const contenido = soyImp ? '<div class="secreto imp">🕵️ ERES EL IMPOSTOR</div><p>No sabes la palabra. Escucha las pistas y disimula.</p>'
      : `<p class="tenue">La palabra secreta es:</p><div class="secreto">${esc(mj.palabras[imp.palabra])}</div>`;
    html += `<div class="caja rol" data-a="verRol">${S.verRol ? contenido + '<p class="tenue">Toca para ocultar</p>' : '<div class="secreto oculto">🔒 TOCA PARA VER TU PALABRA</div><p class="tenue">Que nadie vea tu pantalla 👀</p>'}
      ${!vivo ? '<p class="pixel" style="font-size:8px;color:var(--rosa)">TE EXPULSARON: AHORA SOLO OBSERVAS</p>' : ''}</div>`;
  }

  if (imp.fase === 'pistas') {
    html += `<div class="caja"><h2>🗣️ RONDA DE PISTAS</h2><p>Cada quien dice UNA palabra, en este orden:</p>
      <ol class="orden">${imp.orden.filter((id) => imp.vivos.includes(id)).map((id) => `<li>${img(id, 'mini-pj')} ${esc(pj(id).nombre)}</li>`).join('')}</ol>
      <p class="tenue">Pueden dar una o dos vueltas antes de votar.</p>
      ${admin ? '<button class="grande rosa" data-a="iVotacion">🗳️ IR A VOTACIÓN</button>' : '<p class="pixel" style="font-size:8px">EL ADMIN ABRE LA VOTACIÓN</p>'}</div>`;
  } else if (imp.fase === 'votacion') {
    const votos = imp.votos || {};
    html += `<div class="caja"><h2>🗳️ ¿QUIÉN ES EL IMPOSTOR?</h2>
      ${juego && vivo ? imp.vivos.filter((id) => id !== yoId).map((id) => `<button class="ancho btn-pj ${votos[yoId] === id ? 'rosa' : 'gris'}" data-a="iVotar" data-id="${id}">${img(id, 'mini-pj')} ${esc(pj(id).nombre)}${votos[yoId] === id ? ' ← TU VOTO' : ''}</button>`).join('')
        + '<p class="tenue">Puedes cambiar tu voto hasta que voten todos.</p>' : ''}
      <p>Votaron ${Object.keys(votos).length}/${imp.vivos.length}</p><div class="fila">${imp.vivos.map((id) => `<span class="ficha-est ${votos[id] ? '' : 'falta'}">${img(id, 'mini-pj')}</span>`).join('')}</div>
      ${admin ? '<button class="ancho gris" data-a="iCerrarVoto">ADMIN: CERRAR VOTACIÓN</button>' : ''}</div>`;
  } else if (imp.fase === 'resultado' || imp.fase === 'adivinar') {
    const u = imp.ultimo || {};
    const conteo = Object.entries(u.conteo || {}).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${img(id, 'mini-pj')} ${esc(pj(id).nombre)}: ${n}`).join(' · ');
    html += `<div class="caja" style="text-align:center"><h2>RESULTADO DE LA VOTACIÓN</h2><p>${conteo || 'Nadie votó'}</p>
      ${!u.eliminado ? '<div class="secreto">🤝 EMPATE: NADIE SALE</div>'
        : `${img(u.eliminado, 'grande')}<div class="secreto ${u.eraImpostor ? 'imp' : ''}">${esc(pj(u.eliminado).nombre)} ${u.eraImpostor ? 'ERA EL IMPOSTOR 🎯' : 'NO ERA EL IMPOSTOR 😱'}</div>`}</div>`;
    if (imp.fase === 'adivinar') {
      html += `<div class="caja" style="text-align:center"><h2>🕵️ ÚLTIMA OPORTUNIDAD</h2><p>${esc(pj(imp.impostor).nombre)}, di en voz alta cuál crees que es la palabra secreta.</p>
        ${soyImp && !tv || admin ? `<div class="fila"><button class="crece verde" data-a="iAdivino" data-ok="1">✓ ADIVINÉ</button><button class="crece rojo" data-a="iAdivino" data-ok="0">✗ NO ADIVINÉ</button></div>${admin && !soyImp ? '<p class="tenue">(Como admin también puedes marcarlo)</p>' : ''}` : ''}</div>`;
    } else {
      html += `<p class="tenue" style="text-align:center">Los puntos se muestran cuando termine la partida.</p>${admin ? '<button class="grande" data-a="iSiguienteRonda">▶ SIGUIENTE RONDA DE PISTAS</button>' : '<p class="pixel" style="font-size:8px;text-align:center">EL ADMIN INICIA LA SIGUIENTE RONDA</p>'}`;
    }
  } else if (imp.fase === 'tabla') {
    html += `<div class="caja" style="text-align:center"><h2>${imp.ganador === 'impostor' ? '🕵️ ¡GANÓ EL IMPOSTOR!' : '🎉 ¡GANÓ EL GRUPO!'}</h2>
      ${img(imp.impostor, 'grande')}<p>El impostor era <b>${esc(pj(imp.impostor).nombre)}</b></p>
      <p class="tenue">La palabra era:</p><div class="secreto">${esc(mj.palabras[imp.palabra])}</div></div>
      ${tablaImpostorHTML(f)}
      ${admin ? `${restantes ? '<button class="grande verde" data-a="iSiguientePartida">▶ SIGUIENTE PALABRA</button>' : '<p>Ya no quedan palabras.</p>'}
        <button class="ancho rosa" data-a="iTerminar">🏁 TERMINAR MINIJUEGO</button>` : '<p class="pixel" style="font-size:8px;text-align:center">EL ADMIN DECIDE SI SE JUEGA OTRA</p>'}`;
  }
  return html;
}

// ---------- admin ----------
function adminHTML() {
  const i = info(), js = jugadores(), c = S.sesion.codigo;
  const jugados = i.jugados || {};
  const disponibles = MINIJUEGOS.filter((m) => !jugados[m.id]);
  let control = '';
  if (i.estado === 'lobby') control = `<p>${Object.keys(js).length} jugador(es) conectados.</p><button class="grande verde" data-a="empezar">▶ EMPEZAR PARTIDA</button>`;
  if (i.estado === 'jugando') {
    const estado = (j) => j.pendiente ? (j.pendiente.tipo === 'tienda' ? '🛒 tienda' : '🃏 carta') : (j.tiroRonda || 0) >= i.ronda ? '✓ tiró' : '⏳ falta';
    const ti = turnoInfo();
    const listos = Object.values(js).every((j) => (j.tiroRonda || 0) >= i.ronda && !j.pendiente);
    control = `<h3>RONDA ${i.ronda}/${totalRondas()} · TURNOS</h3>
      ${(ti ? ti.orden.map((id) => js[id]).filter(Boolean) : Object.values(js)).map((j) => `<div class="adm-j ${ti?.de === j.id ? 'en-turno' : ''}">${img(j.id)}<span class="n">${ti?.de === j.id ? '👉 ' : ''}${esc(pj(j.id).nombre)}</span><span>${estado(j)}</span>
        ${estado(j) === '✓ tiró' ? '' : `<button class="mini cian" data-a="tirarPor" data-id="${j.id}">🎲 TIRAR</button><button class="mini gris" data-a="saltar" data-id="${j.id}">SALTAR</button>`}
        ${ti && ti.de !== j.id ? `<button class="mini gris" data-a="darTurno" data-id="${j.id}">DAR TURNO</button>` : ''}</div>`).join('')}
      <p class="${listos ? '' : 'tenue'}">${listos ? '✓ Todos listos.' : 'Puedes iniciar el minijuego aunque falte alguien.'}</p>
      ${disponibles.length ? `<button class="grande rosa" data-a="iniciarMj">🎲 MINIJUEGO AL AZAR</button>
      <div class="lista-mj">${disponibles.map((m) => `<div class="item"><span class="ic">${m.icono}</span><span class="n">${esc(m.nombre)}</span>
        <button class="mini" data-a="iniciarMj" data-id="${m.id}">JUGAR</button></div>`).join('')}</div>` : '<p>No quedan minijuegos.</p>'}`;
  }
  if (i.estado === 'minijuego') control = `<p>Minijuego en curso. Revisa y confirma en la pestaña MINIJUEGO.</p><button class="ancho rosa" data-a="tab" data-tab="minijuego">IR AL MINIJUEGO</button>`;
  if (i.estado === 'fin') control = `<p>La partida terminó.</p><button class="ancho" data-a="reanudar">REANUDAR PARTIDA</button>`;

  return `<div class="caja"><h2>🛠 PANEL DE ADMIN</h2>${control}</div>
    <div class="caja"><h2>JUGADORES</h2><p class="tenue">Ajusta monedas/estrellas, cambia PIN o saca a alguien.</p>
      ${ranking(js).map((j) => `<div class="adm-j">${img(j.id)}<span class="n">${esc(pj(j.id).nombre)}<br>🪙${j.monedas || 0} ⭐${j.estrellas || 0}</span>
        <div class="fila" style="gap:4px">
          <button class="mini rojo" data-a="ajustar" data-id="${j.id}" data-m="-5">-5</button>
          <button class="mini rojo" data-a="ajustar" data-id="${j.id}" data-m="-1">-1</button>
          <button class="mini verde" data-a="ajustar" data-id="${j.id}" data-m="1">+1</button>
          <button class="mini verde" data-a="ajustar" data-id="${j.id}" data-m="5">+5</button>
          <button class="mini" data-a="ajustar" data-id="${j.id}" data-e="-1">-⭐</button>
          <button class="mini" data-a="ajustar" data-id="${j.id}" data-e="1">+⭐</button>
          <button class="mini gris" data-a="nuevoPin" data-id="${j.id}">PIN</button>
          <button class="mini gris" data-a="expulsar" data-id="${j.id}">SACAR</button>
        </div></div>`).join('')}</div>
    <div class="caja" style="text-align:center"><h2>INVITAR</h2><div class="codigo">${esc(c)}</div><div class="qr">${qrSVG(urlUnirse(c))}</div>
      <button class="ancho cian" data-a="compartir">📤 COMPARTIR ENLACE</button></div>
    <div class="caja">
      ${i.estado !== 'fin' && i.estado !== 'lobby' ? '<button class="ancho rojo" data-a="terminar">TERMINAR PARTIDA</button>' : ''}
      <button class="ancho gris" data-a="soltarAdmin">CERRAR SESIÓN DE ADMIN</button></div>
    ${debugHTML()}`;
}

// ---------- panel de pruebas ----------
function dbgJ() {
  const js = jugadores();
  if (!js[S.dbg.j]) S.dbg.j = S.sesion.yo && js[S.sesion.yo] ? S.sesion.yo : Object.keys(js)[0];
  return S.dbg.j;
}
function debugHTML() {
  if (!S.dbgAbierto) return `<button class="ancho gris" data-a="dbgAbrir">🧪 MODO PRUEBAS</button>`;
  const js = jugadores(), sel = dbgJ(), tab = info().tablero || [];
  if (!sel) return '<div class="caja"><h2>🧪 MODO PRUEBAS</h2><p>No hay jugadores.</p></div>';
  const j = js[sel];
  const opt = (k, v, t) => `<option value="${esc(v)}" ${String(S.dbg[k] ?? '') === String(v) ? 'selected' : ''}>${esc(t)}</option>`;
  return `<div class="caja debug"><h2>🧪 MODO PRUEBAS</h2>
    <p class="tenue">Cambia el estado de la partida a mano. Úsalo solo para probar.</p>
    <h3>JUGADOR</h3>
    <select data-dbg="j">${Object.keys(js).map((id) => `<option value="${id}" ${id === sel ? 'selected' : ''}>${esc(pj(id).nombre)}</option>`).join('')}</select>
    <p class="tenue">casilla ${j.pos} (${esc(TIPOS_CASILLA[tab[j.pos]]?.nombre || '')}) · 🪙${j.monedas || 0} · ⭐${j.estrellas || 0} · tiró ronda ${j.tiroRonda || 0}
      ${j.efectos ? `<br>efectos: ${esc(JSON.stringify(j.efectos))}` : ''}${j.inventario ? `<br>objetos: ${esc(j.inventario.join(', '))}` : ''}${j.pendiente ? `<br>pendiente: ${esc(j.pendiente.tipo)}` : ''}</p>
    <button class="ancho rosa" data-a="dbgControlar">🎮 CONTROLAR A ESTE JUGADOR</button>
    <p class="tenue" style="font-size:16px">Cambia tu teléfono a ese personaje (sin PIN) para probar su habilidad. Sigues siendo admin.</p>
    <h3>CASILLA</h3>
    <select data-dbg="pos">${tab.map((t, k) => opt('pos', k, `${k} · ${TIPOS_CASILLA[t]?.nombre || t}${info().trampas?.[k] ? ' 💩' : ''}`)).join('')}</select>
    <div class="fila"><button class="crece mini" data-a="dbgPoner" data-efecto="0">PONER AHÍ</button><button class="crece mini cian" data-a="dbgPoner" data-efecto="1">CAER AHÍ (CON EFECTO)</button></div>
    <h3>SIGUIENTE DADO</h3>
    <div class="fila"><select class="crece" data-dbg="dado">${Array.from({ length: 12 }, (_, k) => opt('dado', k + 1, `${k + 1}`)).join('')}</select><button class="mini" data-a="dbgDado">FIJAR</button></div>
    <h3>OBJETOS</h3>
    <div class="fila"><select class="crece" data-dbg="obj">${OBJETOS.map((o) => opt('obj', o.id, `${o.icono} ${o.nombre}`)).join('')}</select><button class="mini" data-a="dbgObjeto">DAR</button></div>
    <button class="ancho mini gris" data-a="dbgVaciar">VACIAR INVENTARIO</button>
    <h3>CARTAS Y TIENDA</h3>
    <div class="fila"><button class="crece mini" data-a="dbgCarta" data-tipo="tienda">🛒 TIENDA</button><button class="crece mini" data-a="dbgCarta" data-tipo="negra">🥃 SHOT</button>
      <button class="crece mini" data-a="dbgCarta" data-tipo="verde">❗ RETO</button><button class="crece mini gris" data-a="dbgQuitarPendiente">QUITAR</button></div>
    <h3>TURNO Y HABILIDAD</h3>
    <div class="fila"><button class="crece mini" data-a="dbgOtraVez">TIRAR OTRA VEZ</button><button class="crece mini" data-a="dbgRecargar">RECARGAR HABILIDAD</button>
      <button class="crece mini gris" data-a="dbgEfectos">QUITAR EFECTOS</button></div>
    <h3>TODA LA PARTIDA</h3>
    <div class="fila"><button class="crece mini" data-a="dbgOtraVez" data-todos="1">TODOS TIRAN OTRA VEZ</button><button class="crece mini gris" data-a="dbgTrampas">QUITAR TRAMPAS</button></div>
    <button class="ancho gris" data-a="dbgAbrir" style="margin-top:10px">CERRAR MODO PRUEBAS</button></div>`;
}

// =====================================================================
//  MODO TV
// =====================================================================

// ---------- paren la nave ----------
function naveHTML(mj, f, tv) {
  const nv = f.nave, yoId = S.sesion.yo, admin = S.sesion.admin && !tv;
  if (!nv) return `<div class="caja"><h2>🛸 FALTAN JUGADORES</h2><p>Paren la nave necesita mínimo 3 jugadores y ahora hay ${f.jugadores.length}. Los jugadores se fijan al iniciar el minijuego: que se unan los demás y el admin lo cancela (pestaña ADMIN) y lo inicia de nuevo.</p></div>`;
  const juega = f.jugadores.includes(yoId) && !tv;
  const soyAlien = nv.alien === yoId && !tv;
  const restantes = mj.preguntas.filter((_, i) => !nv.usadas?.[i]).length;
  let html = `<div class="caja"><div class="fila"><h2 class="crece" style="margin:0">🛸 PREGUNTA ${nv.partida}</h2><span class="tenue">${restantes} más</span></div>
    <div class="secreto pregunta">${esc(mj.preguntas[nv.pregunta])}</div>
    <p class="fila" style="margin-top:8px">${img(nv.alien, 'mini-pj')} <span>👽 ALIEN: <b>${esc(pj(nv.alien).nombre)}</b> (no juega esta pregunta)</span></p></div>`;
  const quedan = nv.orden.filter((id) => !nv.bajados?.[id]);
  const fila = (id) => {
    const bajo = !!nv.bajados?.[id], cap = nv.capitan === id, turno = nv.turnoDe === id, confia = !!nv.confian?.[id];
    return `<div class="rank ${id === yoId ? 'yo' : ''} ${bajo ? 'bajo' : ''}">${img(id)}<div class="n">${esc(pj(id).nombre)}</div>
      <div class="v">${cap ? '🧑‍✈️ CAPITÁN' : bajo ? '🪂 SE BAJÓ' : turno ? '👉 TURNO' : confia ? '🤝 CONFÍA' : '🚀 EN NAVE'}</div></div>`;
  };
  if (nv.fase === 'alien') {
    html += `<div class="caja">${soyAlien ? `<h3>👽 ERES EL ALIEN</h3><p>Escribe tu respuesta REAL y honesta. Nadie más la verá hasta el final.</p>
        <div class="fila"><input id="in-nave-resp" class="crece" type="number" inputmode="numeric" min="0" placeholder="Tu respuesta"><button class="grande verde" data-a="nResponder">ENVIAR</button></div>`
      : `<p class="pixel" style="font-size:10px">👽 ${esc(pj(nv.alien).nombre)} ESTÁ ESCRIBIENDO SU RESPUESTA...</p><p class="tenue">Mientras, piensen qué número creen que será.</p>`}
      ${admin ? '<button class="ancho gris" data-a="nSaltar">ADMIN: SALTAR ESTA PREGUNTA</button>' : ''}</div>`;
  } else if (nv.fase === 'turnos') {
    const miTurno = nv.turnoDe === yoId && juega;
    html += `<div class="caja" style="text-align:center"><p class="tenue">NÚMERO ACTUAL</p><div class="secreto nave-num">${nv.valor === null ? '—' : nv.valor}</div>
      ${nv.capitan ? `<p>${img(nv.capitan, 'mini-pj')} Capitán: <b>${esc(pj(nv.capitan).nombre)}</b></p>` : '<p class="tenue">Aún no hay capitán</p>'}
      ${soyAlien ? `<p class="tenue">Tu respuesta secreta: <b>${esc(String(nv.respuesta))}</b></p>` : ''}</div>
      <div class="caja">${nv.orden.map(fila).join('')}
      ${miTurno ? `<div class="turno-yo"><h3>👉 ¡ES TU TURNO!</h3><div class="fila"><input id="in-nave-num" class="crece" type="number" inputmode="numeric" min="0" placeholder="${nv.valor === null ? 'Tu número' : `Mayor a ${nv.valor}`}"><button class="grande verde" data-a="nSubir">🚀 SUBIR</button></div>
        ${nv.capitan !== null ? '<button class="ancho verde" data-a="nConfiar">🤝 CONFÍO EN EL CAPITÁN</button><button class="ancho rojo" data-a="nBajar" data-id="' + yoId + '">🪂 ME BAJO DE LA NAVE</button>' : '<p class="tenue">Eres el primero: tienes que decir un número.</p>'}</div>`
        : `<p class="pixel" style="font-size:9px">TURNO DE ${esc(pj(nv.turnoDe).nombre)}${quedan.length ? '' : ''}</p>`}
      ${admin ? `<button class="ancho gris" data-a="nBajar" data-id="${nv.turnoDe}" data-admin="1">ADMIN: BAJAR A ${esc(pj(nv.turnoDe).nombre)}</button><button class="ancho gris" data-a="nSaltar">ADMIN: SALTAR ESTA PREGUNTA</button>` : ''}</div>`;
  } else if (nv.fase === 'reveal') {
    const u = nv.ultimo;
    if (!u) html += '<div class="caja"><p>Pregunta saltada por el admin.</p></div>';
    else html += `<div class="caja" style="text-align:center"><p class="tenue">LA RESPUESTA REAL ERA</p><div class="secreto nave-num">${esc(String(u.respuesta))}</div>
      ${u.valor === null ? '<p>Nadie se subió a la nave.</p>' : `<div class="secreto ${u.explota ? 'imp' : ''}">${u.explota ? '💥 ¡LA NAVE EXPLOTÓ!' : '🚀 ¡LA NAVE LLEGÓ!'}</div>
      <p>${img(u.capitan, 'mini-pj')} ${esc(pj(u.capitan).nombre)} había dicho <b>${esc(String(u.valor))}</b></p>`}
      ${Object.entries(u.delta || {}).map(([id, d]) => `<div class="rank">${img(id)}<div class="n">${esc(pj(id).nombre)}</div><div class="v">+${d}</div></div>`).join('')}</div>`;
    html += tablaPuntosHTML(nv.puntos || {}, 'PAREN LA NAVE');
    html += admin ? `${restantes ? '<button class="grande verde" data-a="nSiguiente">▶ SIGUIENTE PREGUNTA</button>' : '<p>Ya no quedan preguntas.</p>'}<button class="ancho rosa" data-a="nTerminar">🏁 TERMINAR MINIJUEGO</button>`
      : '<p class="pixel" style="font-size:8px;text-align:center">EL ADMIN DECIDE SI SE JUEGA OTRA</p>';
  }
  return html;
}

// ---------- mario kart tándem ----------
const KART_ROL = {
  palanca: ['🕹️', 'LA PALANCA', 'Tú controlas ÚNICAMENTE la palanca para moverte. No toques nada más del control.'],
  botones: ['🎮', 'EL RESTO DEL CONTROL', 'Tú controlas todo el control MENOS la palanca (acelerar, objetos, derrapar...). Si sois 3, lo comparten los dos.'],
};
function carreraTablaHTML(f, mj) {
  const prem = mj.premios(Object.fromEntries(f.carrera.orden.flatMap((eq, i) => (f.equipos[eq] || []).map((id) => [id, i + 1]))));
  return `<div class="caja"><h2>🏁 ORDEN DE LLEGADA</h2>${f.carrera.orden.map((eq, i) => `<div class="rank"><div class="pos">${i + 1}º</div><div class="n">${miniEquipo(f, eq)}</div>
    <div class="v"><span class="tenue">+${prem[f.equipos[eq][0]] ?? 0} 🪙 c/u</span></div></div>`).join('')}</div>`;
}
function carreraHTML(mj, f, tv) {
  const ca = f.carrera, yoId = S.sesion.yo, admin = S.sesion.admin && !tv;
  const rol = ca.roles?.[yoId], miEq = equipoDe(f, yoId);
  const n = (eq) => ca.orden.indexOf(eq);
  let html = '';
  if (!tv && rol) {
    const [ic, nom, txt] = KART_ROL[rol];
    const comp = (f.equipos[miEq] || []).filter((id) => id !== yoId);
    html += `<div class="caja rol fijo"><div class="secreto">${ic} MANEJAS ${nom}</div><p>${txt}</p>
      <p class="tenue">Tu equipo: ${comp.map((id) => `${img(id, 'mini-pj')} ${esc(pj(id).nombre)} (${ca.roles[id] === 'palanca' ? '🕹️' : '🎮'})`).join(' · ')}</p></div>`;
  }
  html += `<div class="caja"><h2>🏎️ ¡A CORRER!</h2><p class="tenue">Todos los equipos juegan a la vez. Cuando termine la carrera, el admin ingresa el orden de llegada.</p>
    ${Object.keys(f.equipos).map((k, i) => `<div class="equipo ${k === miEq ? 'mio' : ''}"><h3>EQUIPO ${i + 1}</h3>
      ${f.equipos[k].map((id) => `<div>${ca.roles[id] === 'palanca' ? '🕹️' : '🎮'} ${img(id, 'mini-pj')} ${esc(pj(id).nombre)} <span class="tenue">${ca.roles[id] === 'palanca' ? 'PALANCA' : 'RESTO DEL CONTROL'}</span></div>`).join('')}</div>`).join('')}
    ${admin ? '<button class="ancho gris" data-a="kRoles">ADMIN: SORTEAR ROLES OTRA VEZ</button>' : ''}</div>`;
  if (admin) {
    html += `<div class="caja"><h2>🏁 ORDEN DE LLEGADA</h2><p class="tenue">Pon a los equipos en el orden en que llegaron (1º arriba).</p>
      ${ca.orden.map((eq, i) => `<div class="rank"><div class="pos">${i + 1}º</div><div class="n">${miniEquipo(f, eq)}</div>
        <div class="v"><button class="mini gris" data-a="kMover" data-eq="${eq}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>▲</button><button class="mini gris" data-a="kMover" data-eq="${eq}" data-dir="1" ${i === ca.orden.length - 1 ? 'disabled' : ''}>▼</button></div></div>`).join('')}
      <button class="grande verde" data-a="kTerminar">✓ LISTO: REVISAR PREMIOS</button></div>`;
  } else html += '<p class="pixel" style="font-size:8px;text-align:center">EL ADMIN INGRESA EL ORDEN DE LLEGADA AL TERMINAR</p>';
  return html;
}

// ---------- dibujo geométrico ----------
function dibujoHTML(mj, f, tv) {
  const d = f.dibujo, yoId = S.sesion.yo, admin = S.sesion.admin && !tv;
  const juega = f.jugadores.includes(yoId) && !tv;
  const miEq = equipoDe(f, yoId), img_ = mj.imagenes[d.imagen];
  const describe = (e) => d.describe?.[e];
  const soyDesc = juega && miEq && describe(miEq) === yoId;
  if (S.dibRonda !== d.ronda) { S.dibRonda = d.ronda; S.verImagen = false; }
  const equiposHTML = (conRol) => Object.keys(f.equipos).map((k, n) => `<div class="equipo ${k === miEq ? 'mio' : ''} ${d.ganador === k ? 'gana' : ''}"><h3>EQUIPO ${n + 1}</h3>
    ${f.equipos[k].map((id) => `<div>${conRol ? (describe(k) === id ? '🗣️' : '✏️') : ''} ${img(id, 'mini-pj')} ${esc(pj(id).nombre)}${conRol && describe(k) ? ` <span class="tenue">${describe(k) === id ? 'DESCRIBE' : 'DIBUJA'}</span>` : ''}</div>`).join('')}</div>`).join('');
  if (d.fase === 'roles') {
    return `<div class="caja"><h2>🗣️ ¿QUIÉN DESCRIBE?</h2><p class="tenue">Decidan en cada pareja: el que describe ve la imagen y la explica con formas geométricas; el otro dibuja en papel. Quien describa, que toque el botón. (Luego los roles rotan solos.)</p>
      ${Object.keys(f.equipos).map((k, n) => `<div class="equipo ${k === miEq ? 'mio' : ''}"><h3>EQUIPO ${n + 1}</h3>
        ${f.equipos[k].map((id) => `<div>${img(id, 'mini-pj')} ${esc(pj(id).nombre)} ${describe(k) === id ? '<b>🗣️ DESCRIBE</b>' : describe(k) ? '<span class="tenue">✏️ dibuja</span>' : ''}</div>`).join('')}
        ${juega && k === miEq ? `<button class="ancho ${describe(k) === yoId ? 'rosa' : 'gris'}" data-a="dDescribo">🗣️ YO DESCRIBO</button>` : ''}</div>`).join('')}
      ${admin ? '<button class="ancho gris" data-a="dCompletar">ADMIN: ELEGIR AL AZAR LOS QUE FALTAN Y SEGUIR</button>' : ''}</div>`;
  }
  let html = `<div class="caja"><div class="fila"><h2 class="crece" style="margin:0">✏️ RONDA ${d.ronda}</h2><span class="tenue">${mj.imagenes.filter((_, i) => !d.usadas?.[i]).length} imagen(es) más</span></div></div>`;
  if (d.fase === 'listo' || d.fase === 'jugando') {
    if (juega && miEq) html += soyDesc
      ? `<div class="caja rol fijo"><div class="secreto">🗣️ TÚ DESCRIBES</div><p>Usa SOLO formas geométricas. Tu pareja dibuja sin mirar la pantalla.</p></div>`
      : `<div class="caja rol fijo"><div class="secreto">✏️ TÚ DIBUJAS</div><p>Ten papel y lápiz. No mires la pantalla de tu pareja. Cuando sepas qué es, ¡dilo en voz alta!</p></div>`;
    if (d.fase === 'listo') {
      html += `<div class="caja"><h2>PREPÁRENSE</h2><p class="tenue">Esperando la señal del admin. La imagen aparecerá solo a los que describen.</p>${equiposHTML(true)}
        ${juega && miEq ? `<button class="ancho gris" data-a="dDescribo">${soyDesc ? 'YA DESCRIBO YO' : '🗣️ MEJOR DESCRIBO YO'}</button>` : ''}
        ${admin ? '<button class="grande verde" data-a="dEmpezar">▶ ¡EMPEZAR RONDA!</button><button class="ancho gris" data-a="dSaltar">ADMIN: CAMBIAR DE IMAGEN</button>' : ''}</div>`;
    } else {
      if (soyDesc) html += `<div class="caja rol" data-a="verImagen">${S.verImagen ? `<img src="${esc(img_.archivo)}" alt="" style="max-width:100%;max-height:320px;image-rendering:auto;background:#fff"><div class="secreto">${esc(img_.nombre)}</div><p class="tenue">Toca para ocultar</p>` : '<div class="secreto oculto">🔒 TOCA PARA VER LA IMAGEN</div><p class="tenue">Que tu pareja no la vea 👀</p>'}</div>
        <button class="grande verde" data-a="dAdivino">🎉 ¡ADIVINÓ!</button>`;
      html += `<div class="caja"><h2>EQUIPOS</h2>${equiposHTML(true)}
        ${admin ? `<div class="fila">${Object.keys(f.equipos).map((k, n) => `<button class="mini gris" data-a="dAdminGana" data-eq="${k}">ADMIN: GANÓ EQUIPO ${n + 1}</button>`).join('')}</div><button class="ancho gris" data-a="dSaltar">ADMIN: SALTAR ESTA IMAGEN</button>` : ''}</div>`;
    }
  } else {
    html += d.ganador ? `<div class="caja" style="text-align:center"><h2>🏆 ¡GANÓ EL EQUIPO!</h2><div class="campeones">${(f.equipos[d.ganador] || []).map((id) => `<div>${img(id, 'grande')}<div class="pixel">${esc(pj(id).nombre)}</div></div>`).join('')}</div></div>` : '';
    html += `<div class="caja" style="text-align:center"><p class="tenue">Era:</p><img src="${esc(img_.archivo)}" alt="" style="max-width:100%;max-height:260px;image-rendering:auto;background:#fff"><div class="secreto">${esc(img_.nombre)}</div></div>`;
    html += tablaPuntosHTML(d.puntos || {}, 'DIBUJO');
    const quedan = mj.imagenes.some((_, i) => !d.usadas?.[i]);
    if (admin) html += `<div class="caja"><p class="tenue">¿Se equivocaron? Corrige el ganador:</p>${Object.keys(f.equipos).map((k, n) => `<button class="mini gris" data-a="dAdminGana" data-eq="${k}">EQUIPO ${n + 1}${k === d.ganador ? ' ✓' : ''}</button>`).join(' ')}</div>
      ${quedan ? '<button class="grande verde" data-a="dSiguiente">▶ SIGUIENTE RONDA (ROLES ROTAN)</button>' : '<p>Ya no quedan imágenes.</p>'}<button class="ancho rosa" data-a="dTerminar">🏁 TERMINAR MINIJUEGO</button>`;
    else html += '<p class="pixel" style="font-size:8px;text-align:center">EL ADMIN DECIDE SI SE JUEGA OTRA RONDA</p>';
  }
  return html;
}

// ---------- basta ----------
function bastaHTML(mj, f, tv) {
  const b = f.basta, yoId = S.sesion.yo, admin = S.sesion.admin && !tv;
  const juega = f.jugadores.includes(yoId) && !tv;
  const faltan = LETRAS_BASTA.filter((l) => !b.letrasUsadas?.[l]).length;
  let html = `<div class="caja"><div class="fila"><h2 class="crece" style="margin:0">✋ RONDA ${b.ronda}</h2><span class="tenue">${faltan} letra(s) más</span></div></div>`;
  if (b.fase === 'escribiendo') {
    html += `<div class="caja" style="text-align:center"><p class="tenue">LA LETRA ES</p><div class="secreto" style="font-size:64px">${esc(b.letra)}</div></div>
      <div class="caja"><h2>CATEGORÍAS</h2><ol class="reglas">${b.categorias.map((c) => `<li>${esc(c)}</li>`).join('')}</ol></div>`;
    if (juega) html += '<button class="grande rojo" data-a="bBasta">✋ ¡BASTA!</button>';
    if (admin) html += '<button class="ancho gris" data-a="bResortear">🎲 CAMBIAR CATEGORÍAS</button>';
  } else if (b.fase === 'conteo') {
    const hechos = Object.keys(b.conteos || {}).length, mio = b.conteos?.[yoId];
    html += `<div class="caja" style="text-align:center"><h2>✋ ¡BASTA! DIJO ${esc(pj(b.quien).nombre.toUpperCase())}</h2><p>Letra <b>${esc(b.letra)}</b>. Lean sus respuestas: el grupo decide cuáles son válidas.</p></div>`;
    if (juega) html += `<div class="caja"><h2>¿CUÁNTAS RESPUESTAS VÁLIDAS TIENES?</h2><div class="fila">${Array.from({ length: b.categorias.length + 1 }, (_, n) =>
      `<button class="crece ${mio === n ? 'rosa' : ''}" data-a="bContar" data-n="${n}">${n}</button>`).join('')}</div>
      <p class="tenue">${mio !== undefined ? 'Enviado. Puedes cambiarlo mientras falten los demás.' : 'Toca tu número.'}</p></div>`;
    html += `<div class="caja"><p>Ya ingresaron: ${hechos}/${f.jugadores.length}</p><div class="fila">${f.jugadores.map((id) => `<span class="ficha-est ${b.conteos?.[id] !== undefined ? '' : 'falta'}">${img(id, 'mini-pj')}</span>`).join('')}</div>
      ${admin ? '<button class="ancho gris" data-a="bCerrar">ADMIN: CERRAR CONTEO (LOS QUE FALTAN SUMAN 0)</button>' : ''}</div>`;
  } else {
    html += `<div class="caja"><h2>RONDA ${b.ronda} · LETRA ${esc(b.letra)}</h2>${Object.entries(b.conteos || {}).sort((x, y) => y[1] - x[1]).map(([id, n]) =>
      `<div class="rank">${img(id, 'mini-pj')}<div class="n">${esc(pj(id).nombre)}</div><div class="v">+${n}</div></div>`).join('')}</div>`;
    html += tablaPuntosHTML(b.puntos || {}, 'BASTA');
    html += admin ? `<button class="ancho gris" data-a="bReabrir">↩ CORREGIR NÚMEROS DE ESTA RONDA</button>
      ${faltan ? '<button class="grande verde" data-a="bSiguiente">▶ SIGUIENTE RONDA (OTRA LETRA)</button>' : '<p>Ya no quedan letras.</p>'}<button class="ancho rosa" data-a="bTerminar">🏁 TERMINAR MINIJUEGO</button>`
      : '<p class="pixel" style="font-size:8px;text-align:center">EL ADMIN DECIDE SI SE JUEGA OTRA RONDA</p>';
  }
  return html;
}

// ---------- totito en rally ----------
function totitoHTML(mj, f, tv) {
  const t = f.totito, yoId = S.sesion.yo, admin = S.sesion.admin && !tv;
  const juega = f.jugadores.includes(yoId) && !tv;
  const miEq = equipoDe(f, yoId);
  const ficha = (k) => EQ_TOTITO[k] || '';
  const bloque = (k) => `<div class="equipo ${k === miEq ? 'mio' : ''} ${t.ganador === k ? 'gana' : ''}"><h3>${ficha(k)} EQUIPO ${ficha(k)} · ${f.equipos[k].length} jugadores</h3>
    ${f.equipos[k].map((id) => `<div>${img(id, 'mini-pj')} ${esc(pj(id).nombre)}</div>`).join('')}</div>`;
  let html = `<div class="caja"><div class="fila"><h2 class="crece" style="margin:0">⭕ RONDA ${t.ronda}</h2></div></div>`;
  if (t.fase === 'jugando') {
    if (juega && miEq) html += `<div class="caja rol fijo"><div class="secreto">ERES DEL EQUIPO ${ficha(miEq)}</div><p>Hagan fila y corran a poner o mover UNA ficha propia por turno. ¡Primero en hacer línea gana!</p></div>
      <button class="grande verde" data-a="tGanamos">🎉 ¡HICIMOS TOTITO!</button>`;
    html += `<div class="caja"><h2>EQUIPOS</h2>${Object.keys(f.equipos).map(bloque).join('')}
      ${admin ? `<div class="fila">${Object.keys(f.equipos).map((k) => `<button class="crece mini gris" data-a="tAdminGana" data-eq="${k}">ADMIN: GANÓ ${ficha(k)}</button>`).join('')}</div>
      <button class="ancho gris" data-a="tResortear">🎲 VOLVER A SORTEAR EQUIPOS</button>` : ''}</div>`;
  } else {
    html += `<div class="caja" style="text-align:center"><h2>🏆 ¡GANÓ EL EQUIPO ${ficha(t.ganador)}!</h2><div class="campeones">${(f.equipos[t.ganador] || []).map((id) => `<div>${img(id, 'grande')}<div class="pixel">${esc(pj(id).nombre)}</div></div>`).join('')}</div></div>`;
    html += tablaPuntosHTML(t.puntos || {}, 'TOTITO EN RALLY');
    if (admin) html += `<div class="caja"><p class="tenue">¿Se equivocaron? Corrige el ganador:</p>${Object.keys(f.equipos).map((k) => `<button class="mini gris" data-a="tAdminGana" data-eq="${k}">${ficha(k)}${k === t.ganador ? ' ✓' : ''}</button>`).join(' ')}</div>
      <button class="grande verde" data-a="tSiguiente">▶ SIGUIENTE RONDA (SORTEA EQUIPOS)</button><button class="ancho rosa" data-a="tTerminar">🏁 TERMINAR MINIJUEGO</button>`;
    else html += '<p class="pixel" style="font-size:8px;text-align:center">EL ADMIN DECIDE SI SE JUEGA OTRA RONDA</p>';
  }
  return html;
}
const EQ_TOTITO = { eX: '❌', eO: '⭕' };

// ---------- tres monos sabios ----------
const ROL_INFO = {
  mudo: ['🤐', 'MUDO', 'Actúa la palabra con mímica, SIN hablar. Cuando oigas al ciego decirla, toca el botón.'],
  sordo: ['🙉', 'SORDO', 'Mira al mudo y descríbelo SOLO con sonidos y onomatopeyas. Nada de palabras.'],
  ciego: ['🙈', 'CIEGO', 'No mires. Escucha los sonidos del sordo y adivina la palabra.'],
  espera: ['⏳', 'ESPERA', 'Esta ronda no juegas. Observa y prepárate: la próxima rotas de rol.'],
};
function monosHTML(mj, f, tv) {
  const mo = f.monos, yoId = S.sesion.yo, admin = S.sesion.admin && !tv;
  const juega = f.jugadores.includes(yoId) && !tv;
  const restantes = mj.palabras.filter((_, i) => !mo.usadas?.[i]).length;
  const miEq = equipoDe(f, yoId), rol = mo.roles?.[yoId];
  if (S.palabraRonda !== mo.ronda) { S.palabraRonda = mo.ronda; S.verPalabra = false; }
  const eqs = Object.keys(f.equipos);
  let html = `<div class="caja"><div class="fila"><h2 class="crece" style="margin:0">🙈 RONDA ${mo.ronda}</h2><span class="tenue">${restantes} palabra(s) más</span></div></div>`;
  if (mo.fase === 'jugando') {
    if (juega && rol) {
      const [ic, nombreRol, texto] = ROL_INFO[rol];
      html += `<div class="caja rol ${rol === 'mudo' ? '' : 'fijo'}" ${rol === 'mudo' ? 'data-a="verPalabra"' : ''}><div class="secreto">${ic} ERES ${nombreRol}</div><p>${texto}</p>
        ${rol === 'mudo' ? (S.verPalabra ? `<p class="tenue">Tu palabra:</p><div class="secreto">${esc(mj.palabras[mo.palabra])}</div><p class="tenue">Toca para ocultar</p>` : '<div class="secreto oculto">🔒 TOCA PARA VER LA PALABRA</div><p class="tenue">Que no la vean el sordo ni el ciego 👀</p>') : ''}</div>`;
      if (rol === 'mudo') html += '<button class="grande verde" data-a="mGanamos">🎉 ¡ADIVINAMOS!</button>';
    }
    html += `<div class="caja"><h2>EQUIPOS</h2>${eqs.map((k, n) => `<div class="equipo ${k === miEq ? 'mio' : ''}"><h3>EQUIPO ${n + 1}</h3>
      ${f.equipos[k].map((id) => `<div>${ROL_INFO[mo.roles[id]][0]} ${img(id, 'mini-pj')} ${esc(pj(id).nombre)} <span class="tenue">${ROL_INFO[mo.roles[id]][1]}</span></div>`).join('')}
      ${admin ? `<button class="mini gris" data-a="mAdminGana" data-eq="${k}">ADMIN: GANÓ ESTE EQUIPO</button>` : ''}</div>`).join('')}
      ${admin ? '<button class="ancho gris" data-a="mSaltar">ADMIN: SALTAR ESTA PALABRA</button>' : ''}</div>`;
  } else {
    html += mo.ganador ? `<div class="caja" style="text-align:center"><h2>🏆 ¡GANÓ EL EQUIPO!</h2><div class="campeones">${(f.equipos[mo.ganador] || []).map((id) => `<div>${img(id, 'grande')}<div class="pixel">${esc(pj(id).nombre)}</div></div>`).join('')}</div>
      <p class="tenue">La palabra era:</p><div class="secreto">${esc(mj.palabras[mo.palabra])}</div></div>` : '<div class="caja"><p>Palabra saltada por el admin.</p></div>';
    html += tablaPuntosHTML(mo.puntos || {}, 'TRES MONOS');
    if (admin) html += `<div class="caja"><p class="tenue">¿Se equivocaron? Corrige el ganador:</p>${eqs.map((k, n) => `<button class="mini gris" data-a="mAdminGana" data-eq="${k}">EQUIPO ${n + 1}${k === mo.ganador ? ' ✓' : ''}</button>`).join(' ')}</div>`;
    html += admin ? `${restantes ? '<button class="grande verde" data-a="mSiguiente">▶ SIGUIENTE PALABRA</button>' : '<p>Ya no quedan palabras.</p>'}<button class="ancho rosa" data-a="mTerminar">🏁 TERMINAR MINIJUEGO</button>`
      : '<p class="pixel" style="font-size:8px;text-align:center">EL ADMIN DECIDE SI SE JUEGA OTRA</p>';
  }
  return html;
}


// ---------- anuncio del vaso mágico (pantalla completa al terminar un minijuego) ----------
function copaTurnoHTML(e) {
  return `<div class="caja copa"><h2>🧪 VASO MÁGICO</h2><p class="tenue">${esc(e.mj || 'El minijuego')} terminó</p>
    <div class="copa-duo"><div>${img(e.ganador, 'grande')}<div class="pixel">${esc(pj(e.ganador).nombre)}</div><div class="secreto">🧪 AÑADE UN INGREDIENTE AL VASO</div></div>
    <div>${img(e.perdedor, 'grande')}<div class="pixel">${esc(pj(e.perdedor).nombre)}</div><div class="secreto imp">🥃 TOMA UN SHOT: DEL VASO MÁGICO O DE ALCOHOL</div></div></div>
    <p class="tenue">Primero añade el ingrediente, después toma el shot.</p></div>`;
}
function mostrarCopaTurno(e, ms) {
  const d = document.createElement('div');
  d.className = 'tv-overlay';
  d.innerHTML = copaTurnoHTML(e) + '<p class="pixel" style="position:absolute;bottom:18px;font-size:9px">TOCA PARA CERRAR</p>';
  d.addEventListener('click', () => d.remove());
  document.body.appendChild(d);
  setTimeout(() => d.remove(), ms);
}

// ---------- vaso mágico ----------
function copaHTML(tv = false) {
  const turnos = Object.values(S.partida.copa || {}).sort((a, b) => a.ronda - b.ronda);
  if (!turnos.length) return '';
  const yoId = S.sesion.yo, admin = S.sesion.admin && !tv;
  const ingredientes = turnos.filter((c) => c.ingredienteHecho).length;
  const pend = turnos.filter((c) => !c.ingredienteHecho || !c.eleccion);
  let h = '';
  if (!tv) for (const c of pend) {
    const nom = minijuegoPorId(c.minijuego)?.nombre || 'el minijuego';
    if (c.ganador === yoId && !c.ingredienteHecho) {
      h += `<div class="caja copa"><h2>🧪 ¡GANASTE ${esc(nom.toUpperCase())}!</h2><p>Añade el ingrediente que quieras al VASO MÁGICO (en la vida real) y avisa aquí.</p>
        <div class="fila"><input id="in-ingr-${c.ronda}" class="crece" maxlength="40" placeholder="¿Qué le echaste? (opcional)"><button class="verde" data-a="copaIng" data-r="${c.ronda}">✓ LISTO</button></div></div>`;
    } else if (c.perdedor === yoId && !c.eleccion) {
      h += c.ingredienteHecho ? `<div class="caja copa"><h2>🥃 PERDISTE ${esc(nom.toUpperCase())}</h2><p>Tienes que tomar UNO de los dos. No puedes rajar:</p>
        <button class="ancho rosa" data-a="copaBeber" data-r="${c.ronda}" data-op="vaso">🧪 SHOT DEL VASO MÁGICO</button>
        <button class="ancho rojo" data-a="copaBeber" data-r="${c.ronda}" data-op="alcohol">🥃 SHOT DE ALCOHOL</button></div>`
        : `<div class="caja copa"><h2>🥃 PERDISTE ${esc(nom.toUpperCase())}</h2><p>Esperando a que <b>${esc(pj(c.ganador).nombre)}</b> añada su ingrediente al vaso...</p></div>`;
    }
  }
  const esperando = pend.map((c) => `${esc(pj(!c.ingredienteHecho ? c.ganador : c.perdedor).nombre)} ${!c.ingredienteHecho ? '(ingrediente)' : '(shot)'}`);
  h += `<div class="caja copa chico"><span class="pixel" style="font-size:9px">🧪 VASO MÁGICO: ${ingredientes} ingrediente${ingredientes === 1 ? '' : 's'}${esperando.length ? ' · esperando: ' + esperando.join(', ') : ''}</span>
    ${admin ? pend.map((c) => `<button class="mini gris" data-a="copaAdmin" data-r="${c.ronda}">ADMIN: DAR POR RESUELTO (RONDA ${c.ronda})</button>`).join('') : ''}</div>`;
  return h;
}

function finalHTML(tv = false) {
  const fin = info().final;
  if (info().estado !== 'fin' || !fin) return '';
  const yoId = S.sesion.yo;
  const ingr = Object.values(S.partida.copa || {}).filter((c) => c.ingredienteHecho).sort((a, b) => a.ronda - b.ronda);
  const premios = fin.premios || [];
  const antes = fin.estrellasAntes || {}, stats = fin.stats || {};
  const r = ranking(jugadores());
  let delay = 0;
  const rev = () => `style="animation-delay:${(delay += 0.7).toFixed(1)}s"`;
  const premiosHTML = `<div class="caja"><h2 style="text-align:center">🎖️ PREMIOS ESPECIALES</h2><p class="tenue" style="text-align:center">Con las estadísticas que llevamos en secreto...</p>
    ${premios.map((p) => { const ids = p.ids || []; return `<div class="premio-fin revela ${p.estrellas < 0 ? 'malo' : ''}" ${rev()}>
      <div class="pf-ic">${p.icono}</div><div class="pf-t"><div class="pixel" style="font-size:10px">${esc(p.titulo)}</div>
      ${ids.length ? `<div class="pf-n">${ids.map((id) => `${img(id, 'mini-pj')} ${esc(pj(id).nombre)}`).join(' · ')}</div><div class="tenue">${p.valor} ${esc(p.unidad)}</div>`
        : '<div class="tenue">Nadie lo consiguió</div>'}</div>
      <div class="pf-e">${ids.length ? (p.estrellas > 0 ? '+1 ⭐' : '−1 ⭐') : '—'}</div></div>`; }).join('')}</div>`;
  const lugar = (k, cls) => r[k] ? `<div class="esc ${cls}">${img(r[k].id)}<div class="n">${esc(pj(r[k].id).nombre)}</div><div class="tenue" style="font-size:10px;line-height:1.3">⭐${r[k].estrellas || 0}<br>🪙${r[k].monedas || 0}</div><div class="bloque">${k + 1}</div></div>` : '<div class="esc"></div>';
  const podio = `<div class="caja revela" ${rev()}><h2 style="text-align:center">🏆 PODIO FINAL</h2><div class="podio">${lugar(1, 'p2')}${lugar(0, 'p1')}${lugar(2, 'p3')}</div></div>`;
  const ganador = fin.ganador ? `<div class="caja copa revela" ${rev()} style="text-align:center"><h2>👑 ¡${esc(pj(fin.ganador).nombre)} GANÓ LA PARTIDA!</h2>${img(fin.ganador, 'grande')}
      ${!tv && fin.ganador === yoId ? '<div class="secreto">🎉 ¡GANASTE! 🎉</div>' : ''}</div>` : '';
  const ultimo = fin.ultimo ? `<div class="caja copa revela" ${rev()} style="text-align:center"><h2>🧪 ÚLTIMO LUGAR</h2>${img(fin.ultimo, 'grande')}
      <p><b>${esc(pj(fin.ultimo).nombre)}</b> se toma lo que quede en el VASO MÁGICO</p>
      ${!tv && fin.ultimo === yoId ? '<div class="secreto imp">🧪 ¡TE TOCA BEBER EL VASO!</div>' : ''}
      ${ingr.length ? `<p class="tenue">Ingredientes: ${ingr.map((c) => `${esc(pj(c.ganador).nombre)}: ${esc(c.ingrediente || 'secreto 🤫')}`).join(' · ')}</p>` : ''}</div>` : '';
  const tabla = `<div class="caja revela" ${rev()}><h2>📊 ESTADÍSTICAS</h2><div class="est-fila est-cab"><span></span><span>🎮</span><span>💰</span><span>🥃</span><span>🐔</span><span>⭐</span></div>
    ${r.map((j) => { const s = stats[j.id] || {}; const a = antes[j.id] || 0, d = j.estrellas || 0;
      return `<div class="est-fila ${j.id === yoId ? 'mio' : ''}"><span>${img(j.id, 'mini-pj')} ${esc(pj(j.id).nombre)}</span><span>${s.juegos || 0}</span><span>${s.monedas || 0}</span><span>${s.shots || 0}</span><span>${s.rajadas || 0}</span><span>${a === d ? d : `${a}→${d}`}</span></div>`; }).join('')}
    <p class="tenue">🎮 minijuegos ganados · 💰 monedas conseguidas · 🥃 shots tomados · 🐔 veces que se rajó · ⭐ estrellas (antes→después de los premios)</p></div>`;
  return `${premiosHTML}${podio}${ganador}${ultimo}${tabla}`;
}

// ---------- admin: saltar minijuego ----------
function saltarHTML() {
  const parts = participantesMj();
  const abierto = S.saltoAbierto;
  return `<div class="caja" style="border-color:var(--rojo)"><button class="ancho gris" data-a="toggleSalto">⏭ ADMIN: SALTAR ESTE MINIJUEGO ${abierto ? '▲' : '▼'}</button>
    ${abierto ? `<p class="tenue">Si el minijuego no funciona, sáltalo y escribe cuántas monedas gana cada quien. El que más gane es el ganador del vaso mágico y el que menos, el perdedor.</p>
      ${parts.map((id) => `<div class="r">${img(id)}<span class="n">${esc(pj(id).nombre)}</span><input class="mini" type="number" inputmode="numeric" data-dbg="sk-${id}" value="${S.dbg['sk-' + id] ?? 0}" style="width:80px"></div>`).join('')}
      <button class="ancho rojo" data-a="saltarMj">SALTAR Y REPARTIR ESTAS MONEDAS</button>` : ''}</div>`;
}

function renderTV() {
  if (S.pantalla !== 'tv') {
    S.pantalla = 'tv'; $app.className = 'tv'; S.tablero = null;
    $app.innerHTML = `<div class="tv-head" id="tv-head"></div>
      <div class="tv-grid"><div id="tv-leyenda"></div><div><div id="tv-mj"></div><div id="tv-tablero"></div></div><div><div id="tv-lateral"></div>
      <button class="mini gris" data-a="salir" style="margin-top:10px">SALIR DEL MODO TV</button></div></div>`;
  }
  const i = info(), c = S.sesion.codigo;
  pintar(document.getElementById('tv-head'), `<img class="estrella" src="${spriteURL(ESTRELLA)}" alt=""><h1>EL QUINTO ELEMENTO</h1>
    <div class="unete"><div class="qr">${qrSVG(urlUnirse(c))}</div><div>ÚNETE<div class="codigo">${esc(c)}</div></div></div>
    <div class="ronda">${i.estado === 'lobby' ? 'ESPERANDO<br>JUGADORES' : i.estado === 'fin' ? '¡FIN!' : `RONDA<br>${Math.min(i.ronda, totalRondas())}/${totalRondas()}`}</div>`);
  asegurarTablero(document.getElementById('tv-tablero'));
  pintar(document.getElementById('tv-leyenda'), leyendaHTML());
  const mjFlujo = i.estado === 'minijuego' && minijuegoPorId(i.minijuego?.id)?.flujo && S.partida.flujo ? minijuegoPorId(i.minijuego.id) : null;
  document.getElementById('tv-tablero').style.display = mjFlujo ? 'none' : '';
  document.getElementById('tv-leyenda').style.display = mjFlujo ? 'none' : '';
  $app.classList.toggle('con-mj', !!mjFlujo);
  const tt = turnoInfo();
  const turnoTV = !mjFlujo && i.estado === 'jugando' && tt
    ? `<div class="caja turno-tv">${ordenTurnosHTML(tt)}${tt.fin ? '<h2>✅ TODOS TIRARON</h2><p>Esperando que el admin inicie el minijuego</p>'
      : `<div class="fila" style="justify-content:center;gap:20px"><h2 style="margin:0">👉 TURNO DE</h2>${img(tt.de, 'grande')}<div class="pixel" style="font-size:22px">${esc(pj(tt.de).nombre)}</div></div>`}</div>` : '';
  pintar(document.getElementById('tv-mj'), mjFlujo ? flujoHTML(mjFlujo, true) : turnoTV);

  const r = ranking(jugadores());
  let lateral = '';
  if (i.estado === 'fin') lateral += finalHTML(true);
  lateral += copaHTML(true);
  if (i.estado === 'minijuego' && minijuegoPorId(i.minijuego?.id) && !mjFlujo) {
    const mj = minijuegoPorId(i.minijuego.id);
    const res = S.partida.resultados?.[i.ronda] || {};
    const parts = participantesMj();
    let eq = '';
    if (i.minijuego.equipos) eq = Array.from({ length: mj.equipos || 2 }, (_, k) => `<div class="equipo"><h3>EQUIPO ${k + 1}</h3>${Object.entries(i.minijuego.equipos).filter(([id, e]) => e === k + 1 && jugadores()[id]).map(([id]) => img(id)).join(' ')}</div>`).join('');
    if (i.minijuego.participantes) eq = `<div class="equipo"><h3>JUEGAN</h3>${parts.map((id) => `${img(id)} ${esc(pj(id).nombre)}`).join(' ')}</div>`;
    lateral += `<div class="caja"><div class="mj-titulo"><span class="ic">${mj.icono}</span><div><h2>${esc(mj.nombre)}</h2><span class="etiqueta">${MODOS[mj.modo] || ''}</span></div></div>
      <p>${esc(mj.descripcion)}</p><ol class="reglas">${mj.reglas.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>${eq}
      <p class="pixel" style="font-size:10px">RESULTADOS: ${parts.filter((id) => res[id] !== undefined).length}/${parts.length}</p></div>`;
  }
  lateral += `<div class="caja"><h2>RANKING</h2>${r.map((j, k) => filaRanking(j, k + 1)).join('') || '<p>Escanea el QR para unirte</p>'}</div>`;
  const evs = Object.values(S.partida.eventos || {}).sort((a, b) => b.t - a.t).slice(0, 7);
  lateral += `<div class="caja feed"><h2>QUÉ ESTÁ PASANDO</h2>${evs.map((e) => `<div class="ev">${esc(e.texto)}</div>`).join('')}</div>`;
  pintar(document.getElementById('tv-lateral'), lateral);
}

async function siguienteTV() {
  if (S.mostrandoTV || !S.colaTV.length) return;
  S.mostrandoTV = true;
  const e = S.colaTV.shift();
  const d = document.createElement('div');
  d.className = 'tv-overlay';
  if (e.tipo === 'copaTurno') {
    d.innerHTML = copaTurnoHTML(e);
  } else if (e.tipo === 'carta') {
    const titulo = { negra: '🥃 SHOT', amarilla: '❓ VERDAD', verde: '❗ RETO' }[e.carta];
    d.innerHTML = `<div class="caja carta ${e.carta}">${img(e.jugador, 'grande')}<div class="pixel">${esc(pj(e.jugador).nombre)}</div>
      <div class="tipo">${titulo}</div><div class="texto">${esc(e.cartaTexto)}</div></div>`;
  } else {
    d.innerHTML = `<div class="caja">${e.jugador ? img(e.jugador, 'grande') : ''}<div class="carta"><div class="texto">${esc(e.texto)}</div></div></div>`;
  }
  document.body.appendChild(d);
  await dormir(e.tipo === 'copaTurno' ? 12000 : e.tipo === 'carta' ? 9000 : 4000);
  d.remove();
  S.mostrandoTV = false;
  siguienteTV();
}

// =====================================================================
//  ACCIONES (botones con data-a="...")
// =====================================================================
const val = (id) => document.getElementById(id)?.value.trim() || '';
const error = (id, t) => { const e = document.getElementById(id); if (e) e.textContent = t; };
const pinValido = (p) => /^\d{4}$/.test(p);

const ACCIONES = {
  inicio: () => pantallaInicio(),
  irCrear: () => pantallaCrear(),
  async entrar() {
    const c = val('in-codigo').toUpperCase();
    if (!(await S.motor.existe(c))) return error('err', 'No existe esa partida');
    S.sesion = { codigo: c }; conectar(c);
  },
  async entrarTV() {
    const c = val('in-codigo').toUpperCase();
    if (!(await S.motor.existe(c))) return error('err', 'Escribe un código válido');
    S.sesion = { codigo: c, tv: true }; conectar(c);
  },
  async crear() {
    const pin = val('in-pin-admin');
    if (!pinValido(pin)) return error('err', 'El PIN debe ser de 4 números');
    const c = await S.motor.crearPartida(pin);
    S.sesion = { codigo: c, admin: true }; conectar(c);
  },
  volverTV() { S.sesion = { codigo: S.sesion.codigo, tv: true }; conectar(S.sesion.codigo); },
  salir() { if (confirm('¿Salir en este teléfono? Podrás volver a entrar con tu PIN.')) salir(); },
  cerrarModal,
  elegirPj: (d) => modalPersonaje(d.id),
  async unirse(d) {
    const pin = val('in-pin');
    if (!pinValido(pin)) return error('err-m', 'El PIN debe ser de 4 números');
    const r = await S.motor.unirse(S.sesion.codigo, d.id, pin);
    if (!r.ok) return error('err-m', r.error);
    cerrarModal(); S.sesion.yo = d.id; S.tab = 'tablero'; conectar(S.sesion.codigo);
  },
  async reconectar(d) {
    const r = await S.motor.reconectar(S.sesion.codigo, d.id, val('in-pin'));
    if (!r.ok) return error('err-m', r.error);
    cerrarModal(); S.sesion.yo = d.id; S.tab = 'tablero'; conectar(S.sesion.codigo);
  },
  tab(d) { S.tab = d.tab; renderJuego(); window.scrollTo(0, 0); },
  menu() {
    abrirModal(`<h2>MENÚ</h2><p class="tenue">versión ${VERSION}</p>
      <button class="ancho" data-a="sonido">${estaSilenciado() ? '🔇 SONIDO: APAGADO' : '🔊 SONIDO: ENCENDIDO'}</button>
      <button class="ancho cian" data-a="volverTVModal">📺 CAMBIAR A MODO TV</button>
      ${S.sesion.admin ? '' : '<button class="ancho gris" data-a="desbloquearAdmin">🔒 SOY ADMIN</button>'}
      <button class="ancho rojo" data-a="salir">SALIR EN ESTE TELÉFONO</button>
      <button class="ancho" data-a="cerrarModal">CERRAR</button>`);
  },
  volverTVModal() { cerrarModal(); ACCIONES.volverTV(); },

  async tirar() {
    $modal.dataset.fijo = '1';
    abrirModal(`<div style="text-align:center"><h2>🎲 TIRANDO...</h2><div class="dados"><div class="dado girando" id="dado-a">?</div></div><div id="dado-txt" style="min-height:60px"></div></div>`);
    const caja = document.getElementById('dado-a');
    sonar('dado');
    const anim = setInterval(() => { caja.textContent = 1 + Math.floor(Math.random() * 6); }, 70);
    const [r] = await Promise.all([S.motor.tirarDado(S.sesion.codigo, S.sesion.yo), dormir(1000)]);
    clearInterval(anim);
    if (!r.ok) { delete $modal.dataset.fijo; cerrarModal(); return toast(r.error); }
    if (r.perdio) { sonar('perder'); delete $modal.dataset.fijo; cerrarModal(); return toast('😵 Perdiste este turno'); }
    document.querySelector('#modal .dados').innerHTML = r.dados.map((v) => `<div class="dado">${v}</div>`).join('');
    const efecto = { azul: `¡Casilla azul! +${r.delta} 🪙`, roja: `Casilla roja... ${r.delta} 🪙`, negra: '🥃 ¡Casilla de SHOT!', verde: '❗ ¡Casilla de RETO!',
      inicio: 'Caíste en Inicio', tienda: '🛒 ¡Caíste en la TIENDA!', dorada: `💰 ¡Casilla DORADA! +${r.delta} 🪙`, maldita: `💀 Casilla MALDITA... ${r.delta} 🪙`, estrella: '⭐ ¡GANASTE UNA ESTRELLA!' }[r.tipo] || '';
    sonar({ azul: 'moneda', dorada: 'moneda', roja: 'perder', maldita: 'perder', tienda: 'tienda', negra: 'carta', verde: 'carta' }[r.tipo] || (r.tipo === 'estrella' ? null : 'clic'));
    const txtTrampa = r.trampa ? `<br><br>${r.trampa.icono || '💥'} ¡TRAMPA DE ${pj(r.trampa.de).nombre.toUpperCase()}! ${r.trampa.monedas} 🪙` : '';
    if (r.trampa) sonar('perder');
    document.getElementById('dado-txt').innerHTML = `<p class="pixel" style="font-size:12px;line-height:1.6">${r.dir < 0 ? 'RETROCEDES' : 'AVANZAS'} ${r.valor}<br><br>${esc(efecto)}${esc(txtTrampa)}</p><button class="ancho" data-a="cerrarDado">OK</button>`;
    S.tab = 'tablero';
    setTimeout(() => { if (document.getElementById('dado-txt')) ACCIONES.cerrarDado(); }, 3500);
  },
  cerrarDado() { delete $modal.dataset.fijo; cerrarModal(); },
  sonido() { alternarSilencio(); ACCIONES.menu(); },
  async comprarObj(d) {
    const o = objetoPorId(d.id);
    const r = await S.motor.comprarObjeto(S.sesion.codigo, S.sesion.yo, d.id);
    if (r.ok) { sonar('moneda'); toast(`${o.icono} Compraste ${o.nombre}`); } else { sonar('error'); toast(r.error); }
  },
  salirTienda: () => S.motor.salirTienda(S.sesion.codigo, S.sesion.yo),
  async terminarTurno() { const r = await S.motor.terminarTurno(S.sesion.codigo, S.sesion.yo); if (!r.ok) toast(r.error || 'No se pudo'); },
  darTurno: (d) => S.motor.darTurno(S.sesion.codigo, d.id),
  usarObj(d) {
    const k = Number(d.k), o = objetoPorId((yo().inventario || [])[k]);
    if (!o) return;
    if (o.pide === 'jugador') {
      const otros = Object.values(jugadores()).filter((j) => j.id !== S.sesion.yo);
      return abrirModal(`<h2>${o.icono} ${esc(o.nombre)}</h2><p>¿A quién?</p>
        ${otros.map((j) => `<button class="ancho gris" data-a="confirmarObj" data-k="${k}" data-objetivo="${j.id}" style="text-align:left">${esc(pj(j.id).nombre)} · 🪙${j.monedas || 0}</button>`).join('')}
        <button class="ancho" data-a="cerrarModal">CANCELAR</button>`);
    }
    if (o.pide === 'numero') {
      return abrirModal(`<h2>${o.icono} ${esc(o.nombre)}</h2><p>¿Cuánto quieres sacar?</p>
        <div class="opciones">${[1, 2, 3, 4, 5, 6].map((n) => `<button data-a="confirmarObj" data-k="${k}" data-numero="${n}">${n}</button>`).join('')}</div>
        <p></p><button class="ancho gris" data-a="cerrarModal">CANCELAR</button>`);
    }
    abrirModal(`<h2>${o.icono} ${esc(o.nombre)}</h2><p>${esc(o.descripcion)}</p>
      <button class="grande cian" data-a="confirmarObj" data-k="${k}">USAR</button><button class="ancho gris" data-a="cerrarModal">CANCELAR</button>`);
  },
  async confirmarObj(d) {
    cerrarModal();
    const r = await S.motor.usarObjeto(S.sesion.codigo, S.sesion.yo, Number(d.k), { objetivo: d.objetivo || null, numero: d.numero ? Number(d.numero) : null });
    if (r.ok) sonar('magia'); else { sonar('error'); toast(r.error); }
  },
  carta(d) { sonar(d.ok === '1' ? 'moneda' : 'perder'); return S.motor.resolverCarta(S.sesion.codigo, S.sesion.yo, d.ok === '1'); },
  async estrella() {
    const costo = costoEstrella(S.sesion.yo);
    if (!confirm(`¿Comprar una estrella por ${costo} monedas?`)) return;
    if (!(await S.motor.comprarEstrella(S.sesion.codigo, S.sesion.yo))) toast('No te alcanza');
  },
  async habilidad() {
    const h = pj(S.sesion.yo).habilidad;
    const otros = Object.values(jugadores()).filter((j) => j.id !== S.sesion.yo);
    if (h.pide === 'jugador' || h.objetivo) {
      return abrirModal(`<h2>✨ ${esc(h.nombre)}</h2><p>¿A quién?</p>
        ${otros.map((j) => `<button class="ancho gris" data-a="usarCon" data-id="${j.id}" style="text-align:left">${esc(pj(j.id).nombre)} · 🪙${j.monedas || 0}</button>`).join('')}
        <button class="ancho" data-a="cerrarModal">CANCELAR</button>`);
    }
    if (h.pide === 'jugadores') {
      return abrirModal(`<h2>✨ ${esc(h.nombre)}</h2><p>${esc(h.pideTexto || 'Escoge jugadores:')}</p>
        ${otros.map((j) => `<label class="check"><input type="checkbox" value="${j.id}"> ${img(j.id)} ${esc(pj(j.id).nombre)}</label>`).join('')}
        <button class="grande cian" data-a="usarConVarios">✓ CONFIRMAR</button><button class="ancho gris" data-a="cerrarModal">CANCELAR</button>`);
    }
    if (!confirm(`¿Usar "${h.nombre}"? Solo se puede usar una vez hasta recargar la habilidad.`)) return;
    const r = await S.motor.usarHabilidad(S.sesion.codigo, S.sesion.yo);
    if (r.ok) sonar('magia');
    toast(r.ok ? `✨ ${h.nombre}${r.detalle ? `: ${r.detalle}` : ''}` : r.error);
  },
  async usarCon(d) {
    if (!confirm(`¿Usar tu habilidad contra ${pj(d.id).nombre}?`)) return;
    cerrarModal();
    const r = await S.motor.usarHabilidad(S.sesion.codigo, S.sesion.yo, { objetivo: d.id });
    if (r.ok) sonar('magia');
    toast(r.ok ? `✨ ¡Habilidad usada!${r.detalle ? ` ${r.detalle}` : ''}` : r.error);
  },
  async usarConVarios() {
    const ids = [...document.querySelectorAll('#modal input[type=checkbox]:checked')].map((x) => x.value);
    cerrarModal();
    const r = await S.motor.usarHabilidad(S.sesion.codigo, S.sesion.yo, { objetivos: ids });
    if (r.ok) sonar('magia');
    toast(r.ok ? `✨ ${r.detalle || '¡Habilidad usada!'}` : r.error);
  },

  // ---------- presentaciones ----------
  pMasTiempo: (d) => S.motor.flujo.presentaciones.masTiempo(S.sesion.codigo, Number(d.min)),
  async pEmpezar() { if (confirm('¿Terminar la preparación y empezar a presentar?')) await S.motor.flujo.presentaciones.empezar(S.sesion.codigo); },
  async pSiguiente() { if (confirm('¿Terminó esta presentación?')) await S.motor.flujo.presentaciones.siguiente(S.sesion.codigo, S.sesion.yo, S.sesion.admin); },
  pMover(d) {
    const o = S.rankOrden || [], k = o.indexOf(d.eq), j = k + Number(d.d);
    if (k < 0 || j < 0 || j >= o.length) return;
    [o[k], o[j]] = [o[j], o[k]]; renderJuego();
  },
  async pEnviar() {
    const r = await S.motor.flujo.presentaciones.rankear(S.sesion.codigo, S.sesion.yo, S.rankOrden || []);
    if (r.ok) { sonar('moneda'); toast('✓ Ranking enviado'); } else toast('Ordena todas las presentaciones');
  },
  async pCerrar() { if (confirm('¿Cerrar la votación con los rankings que hay?')) await S.motor.flujo.presentaciones.cerrarRanking(S.sesion.codigo); },

  // ---------- impostor ----------
  verRol() { S.verRol = !S.verRol; renderJuego(); },
  async iVotacion() { if (confirm('¿Abrir la votación?')) await S.motor.flujo.impostor.irAVotar(S.sesion.codigo); },
  iVotar: (d) => S.motor.flujo.impostor.votar(S.sesion.codigo, S.sesion.yo, d.id),
  async iCerrarVoto() { if (confirm('¿Cerrar la votación con los votos que hay?')) await S.motor.flujo.impostor.cerrarVotacion(S.sesion.codigo); },
  iSiguienteRonda: () => S.motor.flujo.impostor.siguienteRonda(S.sesion.codigo),
  async iAdivino(d) { if (confirm(d.ok === '1' ? '¿Confirmas que ADIVINÓ la palabra?' : '¿Confirmas que NO la adivinó?')) await S.motor.flujo.impostor.adivino(S.sesion.codigo, d.ok === '1'); },
  iSiguientePartida: () => S.motor.flujo.impostor.siguientePartida(S.sesion.codigo),
  async iTerminar() { if (confirm('¿Terminar El impostor y pasar a repartir monedas?')) await S.motor.flujo.impostor.terminar(S.sesion.codigo); },

  // ---------- paren la nave ----------
  async nResponder() {
    const v = document.getElementById('in-nave-resp')?.value;
    if (v === undefined || v === '' || Number(v) < 0) return toast('Escribe un número');
    if (confirm(`¿Tu respuesta REAL es ${v}? No se puede cambiar.`)) { const r = await S.motor.flujo.nave.responderAlien(S.sesion.codigo, S.sesion.yo, v); if (!r.ok) toast('No se pudo enviar'); }
  },
  async nSubir() {
    const v = document.getElementById('in-nave-num')?.value;
    if (v === undefined || v === '') return toast('Escribe un número');
    const r = await S.motor.flujo.nave.subir(S.sesion.codigo, S.sesion.yo, v);
    if (!r.ok) toast('Tiene que ser un número MAYOR al actual'); else sonar('moneda');
  },
  async nConfiar() {
    const r = await S.motor.flujo.nave.confiar(S.sesion.codigo, S.sesion.yo);
    if (!r.ok) toast('No se pudo'); else sonar('moneda');
  },
  async nBajar(d) {
    if (d.admin !== '1' && !confirm('¿Seguro que te bajas de la nave?')) return;
    const r = await S.motor.flujo.nave.bajarse(S.sesion.codigo, d.id, { admin: d.admin === '1' });
    if (!r.ok) toast('No se pudo'); else sonar('perder');
  },
  nSiguiente: () => S.motor.flujo.nave.siguientePregunta(S.sesion.codigo),
  async nSaltar() { if (confirm('¿Saltar esta pregunta? No da puntos.')) await S.motor.flujo.nave.saltarPregunta(S.sesion.codigo); },
  async nTerminar() { if (confirm('¿Terminar Paren la nave y pasar a repartir monedas?')) await S.motor.flujo.nave.terminar(S.sesion.codigo); },
  // ---------- tres monos sabios ----------
  verPalabra() { S.verPalabra = !S.verPalabra; renderJuego(); },
  async mGanamos() {
    if (!confirm('¿Tu CIEGO dijo la palabra? Esto le da la ronda a tu equipo.')) return;
    const r = await S.motor.flujo.monos.ganamos(S.sesion.codigo, S.sesion.yo);
    if (r.ok) sonar('estrella'); else toast('Ya alguien ganó esta ronda');
  },
  async mAdminGana(d) { if (confirm(`¿Dar la ronda al equipo ${nombreEq(S.partida.flujo, d.eq)}?`)) await S.motor.flujo.monos.adminGanador(S.sesion.codigo, d.eq); },
  mSiguiente: () => S.motor.flujo.monos.siguiente(S.sesion.codigo),
  async mSaltar() { if (confirm('¿Saltar esta palabra? No da puntos.')) await S.motor.flujo.monos.saltarPalabra(S.sesion.codigo); },
  async mTerminar() { if (confirm('¿Terminar Tres monos sabios y pasar a repartir monedas?')) await S.motor.flujo.monos.terminar(S.sesion.codigo); },
  // ---------- mario kart tándem ----------
  kMover: (d) => S.motor.flujo.kart.mover(S.sesion.codigo, d.eq, Number(d.dir)),
  kRoles: () => S.motor.flujo.kart.sortearRoles(S.sesion.codigo),
  async kTerminar() { if (confirm('¿Ya está el orden de llegada? Pasarán a revisar los premios.')) await S.motor.flujo.kart.terminar(S.sesion.codigo); },
  // ---------- dibujo geométrico ----------
  dDescribo: () => S.motor.flujo.dibujo.elegirDescriptor(S.sesion.codigo, S.sesion.yo),
  dCompletar: () => S.motor.flujo.dibujo.completarRoles(S.sesion.codigo),
  dEmpezar: () => S.motor.flujo.dibujo.empezar(S.sesion.codigo),
  verImagen() { S.verImagen = !S.verImagen; renderJuego(); },
  async dAdivino() {
    if (!confirm('¿Tu pareja dijo el nombre correcto? Esto le da la ronda a tu equipo.')) return;
    const r = await S.motor.flujo.dibujo.adivino(S.sesion.codigo, S.sesion.yo);
    if (r.ok) sonar('estrella'); else toast('Ya alguien ganó esta ronda');
  },
  async dAdminGana(d) { if (confirm('¿Dar la ronda a ese equipo?')) await S.motor.flujo.dibujo.adminGanador(S.sesion.codigo, d.eq); },
  dSiguiente: () => S.motor.flujo.dibujo.siguiente(S.sesion.codigo),
  async dSaltar() { if (confirm('¿Cambiar esta imagen por otra? No da puntos.')) await S.motor.flujo.dibujo.saltar(S.sesion.codigo); },
  async dTerminar() { if (confirm('¿Terminar el minijuego y pasar a repartir monedas?')) await S.motor.flujo.dibujo.terminar(S.sesion.codigo); },
  // ---------- basta ----------
  async bBasta() { if (confirm('¿Dices ¡BASTA!? Se acaba el tiempo para todos.')) { const r = await S.motor.flujo.basta.basta(S.sesion.codigo, S.sesion.yo); if (!r.ok) toast('Ya alguien dijo basta'); } },
  bContar: (d) => S.motor.flujo.basta.contar(S.sesion.codigo, S.sesion.yo, Number(d.n)),
  async bCerrar() { if (confirm('¿Cerrar el conteo? Los que no ingresaron suman 0.')) await S.motor.flujo.basta.cerrarConteo(S.sesion.codigo); },
  bReabrir: () => S.motor.flujo.basta.reabrir(S.sesion.codigo),
  bSiguiente: () => S.motor.flujo.basta.siguiente(S.sesion.codigo),
  bResortear: () => S.motor.flujo.basta.resortear(S.sesion.codigo),
  async bTerminar() { if (confirm('¿Terminar Basta y pasar a repartir monedas?')) await S.motor.flujo.basta.terminar(S.sesion.codigo); },
  // ---------- totito en rally ----------
  async tGanamos() {
    if (!confirm('¿Su equipo hizo Totito? Esto le da la ronda a tu equipo.')) return;
    const r = await S.motor.flujo.totito.hicimos(S.sesion.codigo, S.sesion.yo);
    if (r.ok) sonar('estrella'); else toast('Ya alguien ganó esta ronda');
  },
  async tAdminGana(d) { if (confirm(`¿Dar la ronda al equipo ${EQ_TOTITO[d.eq]}?`)) await S.motor.flujo.totito.adminGanador(S.sesion.codigo, d.eq); },
  tSiguiente: () => S.motor.flujo.totito.siguiente(S.sesion.codigo),
  async tResortear() { if (confirm('¿Volver a sortear los equipos de esta ronda?')) await S.motor.flujo.totito.resortear(S.sesion.codigo); },
  async tTerminar() { if (confirm('¿Terminar Totito en rally y pasar a repartir monedas?')) await S.motor.flujo.totito.terminar(S.sesion.codigo); },
  // ---------- vaso mágico ----------
  async copaIng(d) {
    const t = document.getElementById(`in-ingr-${d.r}`)?.value || '';
    const r = await S.motor.copaIngrediente(S.sesion.codigo, Number(d.r), S.sesion.yo, t);
    if (r.ok) sonar('magia');
  },
  async copaBeber(d) {
    if (!confirm(d.op === 'vaso' ? '¿Tomas un shot del VASO MÁGICO?' : '¿Tomas un shot de ALCOHOL?')) return;
    const r = await S.motor.copaBeber(S.sesion.codigo, Number(d.r), S.sesion.yo, d.op);
    if (r.ok) sonar('perder');
  },
  copaAdmin: (d) => S.motor.copaResolver(S.sesion.codigo, Number(d.r)),
  // ---------- saltar minijuego (admin) ----------
  toggleSalto() { S.saltoAbierto = !S.saltoAbierto; renderJuego(); },
  async saltarMj() {
    const premios = Object.fromEntries(participantesMj().map((id) => [id, Math.round(Number(S.dbg['sk-' + id]) || 0)]));
    if (!confirm(`¿Saltar el minijuego y repartir: ${Object.entries(premios).map(([id, m]) => `${pj(id).nombre} ${m}`).join(', ')}?`)) return;
    await S.motor.saltarMinijuego(S.sesion.codigo, premios);
    Object.keys(S.dbg).filter((k) => k.startsWith('sk-')).forEach((k) => delete S.dbg[k]);
    S.saltoAbierto = false; S.tab = 'ranking'; renderJuego();
  },
  // ---------- flujo de minijuego ----------
  fListo: () => S.motor.flujo.listo(S.sesion.codigo, S.sesion.yo),
  fSaltarReglas: () => S.motor.flujo.saltarReglas(S.sesion.codigo),
  fVotar: (d) => S.motor.flujo.votar(S.sesion.codigo, S.sesion.yo, d.op),
  fCerrarVoto: () => S.motor.flujo.cerrarVotacion(S.sesion.codigo),
  async fFormar(d) { if (confirm(`¿Hacer equipo con ${pj(d.id).nombre}?`)) await S.motor.flujo.formar(S.sesion.codigo, S.sesion.yo, d.id); },
  fUnirse: (d) => S.motor.flujo.unirse(S.sesion.codigo, S.sesion.yo, d.eq),
  fSalir: () => S.motor.flujo.salir(S.sesion.codigo, S.sesion.yo),
  fCompletar: () => S.motor.flujo.completarAzar(S.sesion.codigo),
  fRehacer: () => S.motor.flujo.rehacer(S.sesion.codigo),
  async fConfirmarEq() { if (confirm('¿Confirmar los equipos?')) { const r = await S.motor.flujo.confirmarEquipos(S.sesion.codigo); if (!r.ok) toast('Hay equipos incompletos'); } },
  async fReportar(d) {
    const gano = d.gano === '1';
    if (!confirm(gano ? '¿Confirmas que GANARON esta partida?' : '¿Confirmas que PERDIERON esta partida?')) return;
    const r = await S.motor.flujo.reportar(S.sesion.codigo, S.sesion.yo, gano);
    if (r.ok) sonar(gano ? 'estrella' : 'perder'); else toast(r.error);
  },
  async fAdminGana(d) { if (confirm(`¿Ganó ${nombreEq(S.partida.flujo, d.eq)}?`)) await S.motor.flujo.adminGanador(S.sesion.codigo, d.k, d.eq); },
  async fDeshacer() { if (confirm('¿Deshacer el último resultado del bracket?')) await S.motor.flujo.deshacer(S.sesion.codigo); },

  // ---------- herramientas de prueba (admin) ----------
  dbgAbrir() { S.dbgAbierto = !S.dbgAbierto; renderJuego(); },
  dbgControlar() {
    const id = dbgJ(); if (!id) return;
    S.sesion.yo = id; guardarSesion(); S.tab = 'tablero'; S.tablero = null; S.pantalla = null;
    toast(`🧪 Ahora controlas a ${pj(id).nombre}`); render();
  },
  dbgPoner: (d) => S.motor.debug.mover(S.sesion.codigo, dbgJ(), Number(S.dbg.pos || 0), d.efecto === '1'),
  dbgDado: () => S.motor.debug.efecto(S.sesion.codigo, dbgJ(), 'dadoFijo', Number(S.dbg.dado || 1)),
  dbgObjeto: () => S.motor.debug.darObjeto(S.sesion.codigo, dbgJ(), S.dbg.obj || OBJETOS[0].id),
  dbgVaciar: () => S.motor.debug.vaciarInventario(S.sesion.codigo, dbgJ()),
  dbgCarta: (d) => S.motor.debug.carta(S.sesion.codigo, dbgJ(), d.tipo),
  dbgQuitarPendiente: () => S.motor.debug.quitarPendiente(S.sesion.codigo, dbgJ()),
  dbgRecargar: () => S.motor.debug.recargarHabilidad(S.sesion.codigo, dbgJ()),
  dbgEfectos: () => S.motor.debug.limpiarEfectos(S.sesion.codigo, dbgJ()),
  dbgOtraVez: (d) => S.motor.debug.tirarOtraVez(S.sesion.codigo, d.todos ? null : dbgJ()),
  dbgTrampas: () => S.motor.debug.limpiarTrampas(S.sesion.codigo),

  // minijuego (jugador)
  resultado(d) {
    const mj = minijuegoPorId(info().minijuego.id);
    const v = mj.entrada === 'gano_perdio' ? d.v === 'si' : Number(d.v);
    return S.motor.enviarResultado(S.sesion.codigo, info().ronda, S.sesion.yo, v);
  },
  resultadoPuntos() {
    const n = Number(val('in-puntos'));
    if (!Number.isFinite(n) || val('in-puntos') === '') return toast('Escribe un número');
    return S.motor.enviarResultado(S.sesion.codigo, info().ronda, S.sesion.yo, n);
  },

  // admin
  desbloquearAdmin() {
    abrirModal(`<h2>🔒 ADMIN</h2><p>PIN de admin de esta partida:</p>
      <input id="in-pin-adm" class="pin" inputmode="numeric" maxlength="4" type="password" placeholder="••••">
      <div class="error" id="err-a"></div><button class="grande rosa" data-a="verificarAdmin">ENTRAR</button>
      <button class="ancho gris" data-a="cerrarModal">CANCELAR</button>`);
  },
  async verificarAdmin() {
    if (!(await S.motor.verificarAdmin(S.sesion.codigo, val('in-pin-adm')))) return error('err-a', 'PIN incorrecto');
    S.sesion.admin = true; guardarSesion(); cerrarModal(); S.tab = 'admin'; renderJuego();
  },
  soltarAdmin() { S.sesion.admin = false; guardarSesion(); S.tab = 'tablero'; renderJuego(); },
  empezar: () => S.motor.empezar(S.sesion.codigo),
  saltar: (d) => S.motor.saltarTurno(S.sesion.codigo, d.id),
  async tirarPor(d) {
    const r = await S.motor.tirarDado(S.sesion.codigo, d.id, { admin: true });
    if (!r.ok) return toast(r.error || 'No se pudo tirar');
    toast(r.perdio ? `${pj(d.id).nombre} pierde el turno` : `🎲 ${pj(d.id).nombre} sacó ${r.valor}`);
  },
  async iniciarMj(d) {
    const faltan = Object.values(jugadores()).filter((j) => (j.tiroRonda || 0) < info().ronda || j.pendiente);
    if (faltan.length && !confirm(`Faltan por tirar/cumplir: ${faltan.map((j) => pj(j.id).nombre).join(', ')}. ¿Iniciar el minijuego de todos modos?`)) return;
    const r = await S.motor.iniciarMinijuego(S.sesion.codigo, d.id || null);
    if (!r.ok) toast(r.error);
  },
  async confirmar() {
    const i = info(), mj = minijuegoPorId(i.minijuego.id);
    const res = S.partida.resultados?.[i.ronda] || {};
    const parts = participantesMj();
    const vals = valoresFinales(mj, res, parts);
    const faltan = parts.filter((id) => vals[id] === undefined).length;
    if (!confirm(`¿Confirmar resultados${faltan ? ` (faltan ${faltan})` : ''}? Las monedas se reparten de inmediato.`)) return;
    await S.motor.confirmarResultados(S.sesion.codigo, vals);
    S.ediciones = {}; S.tab = 'ranking'; renderJuego();
  },
  async cancelarMj() { if (confirm('¿Cancelar este minijuego? No se reparte nada y vuelve a quedar disponible.')) await S.motor.cancelarMinijuego(S.sesion.codigo); },
  ajustar: (d) => S.motor.ajustar(S.sesion.codigo, d.id, { monedas: Number(d.m || 0), estrellas: Number(d.e || 0) }),
  async nuevoPin(d) {
    const p = prompt(`Nuevo PIN de 4 números para ${pj(d.id).nombre}:`);
    if (p === null) return;
    if (!pinValido(p)) return toast('PIN inválido');
    await S.motor.reiniciarPin(S.sesion.codigo, d.id, p); toast('PIN cambiado');
  },
  async expulsar(d) { if (confirm(`¿Sacar a ${pj(d.id).nombre}? Pierde sus monedas y el personaje queda libre.`)) await S.motor.expulsar(S.sesion.codigo, d.id); },
  async terminar() { if (confirm('¿Terminar la partida ahora?')) await S.motor.terminar(S.sesion.codigo); },
  reanudar: () => S.motor.reanudar(S.sesion.codigo),
  async compartir() {
    const url = urlUnirse(S.sesion.codigo);
    if (navigator.share) { try { await navigator.share({ title: 'El Quinto Elemento · Party', text: '¡Únete a la partida!', url }); } catch {} }
    else { await navigator.clipboard?.writeText(url); toast('Enlace copiado'); }
  },
};

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const accion = ACCIONES[b.dataset.a];
  if (!accion) return;
  e.preventDefault();
  desbloquear();
  if (!['tirar', 'comprarObj', 'confirmarObj', 'carta'].includes(b.dataset.a)) sonar('clic');
  if (b.tagName === 'BUTTON') b.disabled = true;
  try { await accion({ ...b.dataset }, b); }
  catch (err) { console.error(err); toast('⚠️ ' + (err.message || err)); }
  finally { if (b.isConnected && b.tagName === 'BUTTON') b.disabled = false; }
});
document.addEventListener('change', (e) => {
  const dbg = e.target.closest('[data-dbg]');
  if (dbg) { S.dbg[dbg.dataset.dbg] = dbg.value; return; }
  const el = e.target.closest('[data-edit]');
  if (!el) return;
  S.ediciones[el.dataset.edit] = el.value === '' ? undefined : el.value;
  el.blur();
  setTimeout(renderJuego, 0);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const b = document.querySelector('#modal button[data-a]:not(.gris)') || document.querySelector('#app button.grande');
  if (e.target.tagName === 'INPUT' && b) b.click();
});

iniciar().catch((e) => { console.error(e); $app.innerHTML = `<div class="caja">Error al cargar: ${esc(e.message)}</div>`; });
