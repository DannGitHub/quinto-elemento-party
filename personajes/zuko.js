import { personaje } from './_base.js';

export default personaje({
  id: 'zuko',
  nombre: 'Zuko',
  lema: 'OwO',
  color: '#ffd23b',
  retrato: 'personajes/img/zuko.png',
  habilidad: {
    tipo: 'activa', nombre: 'Pokebola', pide: 'jugador',
    descripcion: 'Capturas a un jugador: pierde su siguiente turno.',
    usar({ objetivo, api }) { api.perderTurno(objetivo.id); return 'lo capturó y pierde su siguiente turno'; },
  },
});
