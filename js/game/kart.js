// MARIO KART TÁNDEM — se monta sobre el servicio de flujo (equipos de 2 → paso 'carrera').
//
// Una sola carrera con todos los equipos a la vez. En cada pareja uno maneja SOLO la palanca y el otro
// todo el resto del control. En un equipo de 3, la palanca la lleva uno y los otros dos comparten el resto.
// Al terminar, el admin ordena a los equipos por su llegada y eso se convierte en el lugar de cada jugador.
//
// Estado: flujo.carrera = { roles: {id: 'palanca'|'botones'}, orden: [claves de equipo, de 1º a último] }

const mezclar = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function iniciarCarrera(f) {
  const roles = {};
  for (const miembros of Object.values(f.equipos || {})) {
    mezclar(miembros).forEach((id, i) => { roles[id] = i === 0 ? 'palanca' : 'botones'; });
  }
  f.carrera = { roles, orden: mezclar(Object.keys(f.equipos || {})) };
}

export function crearServicioKart({ db, P, cambiar, evento }) {
  return {
    /** Admin: sube o baja a un equipo en la tabla de llegada. */
    mover: (codigo, equipo, dir) => cambiar(codigo, (f) => {
      const o = f.carrera?.orden;
      const i = o?.indexOf(equipo);
      const j = i + dir;
      if (f.paso !== 'carrera' || i < 0 || j < 0 || j >= o.length) return false;
      [o[i], o[j]] = [o[j], o[i]];
    }),
    /** Admin: vuelve a repartir quién lleva la palanca. */
    sortearRoles: (codigo) => cambiar(codigo, (f) => {
      if (f.paso !== 'carrera') return false;
      const orden = f.carrera.orden;
      iniciarCarrera(f);
      f.carrera.orden = orden;
    }),
    /** Admin: cierra la carrera y manda los lugares a la revisión final. */
    terminar: async (codigo) => {
      const r = await cambiar(codigo, (f) => {
        if (f.paso !== 'carrera') return false;
        f.paso = 'resultados';
      });
      if (r.ok) {
        const lugares = {};
        r.f.carrera.orden.forEach((eq, i) => { for (const id of r.f.equipos[eq] || []) lugares[id] = i + 1; });
        await db.set(`${P(codigo)}/resultados/${r.f.ronda}`, lugares);
        await evento(codigo, '🏁 ¡Terminó la carrera! Revisen los premios', 'minijuego');
      }
      return r;
    },
  };
}
