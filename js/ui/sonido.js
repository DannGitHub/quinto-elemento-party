// Efectos de sonido chiptune generados al momento (sin archivos, sin música de fondo).
// Volumen bajo a propósito. Se pueden silenciar desde el menú.
let ctx = null;
let silencio = localStorage.getItem('qe-silencio') === '1';
const VOLUMEN = 0.06;

export const estaSilenciado = () => silencio;
export function alternarSilencio() { silencio = !silencio; localStorage.setItem('qe-silencio', silencio ? '1' : '0'); return silencio; }

// Los navegadores solo permiten sonido después de que el usuario toca algo
export function desbloquear() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } }
  if (ctx.state === 'suspended') ctx.resume();
}

function nota(freq, inicio, dur, tipo = 'square', vol = 1, deslizar = null) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  const t = ctx.currentTime + inicio;
  o.type = tipo; o.frequency.setValueAtTime(freq, t);
  if (deslizar) o.frequency.exponentialRampToValueAtTime(deslizar, t + dur);
  g.gain.setValueAtTime(VOLUMEN * vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

const SONIDOS = {
  clic:      () => nota(880, 0, 0.04, 'square', 0.5),
  dado:      () => { for (let k = 0; k < 6; k++) nota(300 + Math.random() * 400, k * 0.07, 0.04, 'square', 0.5); },
  moneda:    () => { nota(988, 0, 0.07); nota(1319, 0.07, 0.18); },
  perder:    () => { nota(440, 0, 0.12, 'square', 0.8); nota(330, 0.12, 0.25, 'square', 0.8, 200); },
  estrella:  () => [523, 659, 784, 1047, 1319].forEach((f, k) => nota(f, k * 0.07, 0.15)),
  carta:     () => { nota(220, 0, 0.1, 'triangle', 1.4); nota(330, 0.1, 0.1, 'triangle', 1.4); nota(440, 0.2, 0.25, 'triangle', 1.4); },
  tienda:    () => { nota(659, 0, 0.08, 'triangle', 1.3); nota(880, 0.09, 0.08, 'triangle', 1.3); nota(1175, 0.18, 0.2, 'triangle', 1.3); },
  minijuego: () => [392, 392, 523, 659, 784].forEach((f, k) => nota(f, k * 0.11, k === 4 ? 0.35 : 0.09)),
  magia:     () => nota(400, 0, 0.35, 'sine', 1.5, 1600),
  error:     () => nota(160, 0, 0.18, 'sawtooth', 0.6),
};

export function sonar(nombre) {
  if (silencio || !ctx || ctx.state !== 'running') return;
  try { SONIDOS[nombre]?.(); } catch {}
}
