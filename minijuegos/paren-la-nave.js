// Paren la nave: un Alien sabe la respuesta a una pregunta numérica; la tripulación se turna para subir la apuesta o bajarse.
import { minijuego, premiosPorRanking } from './_helpers.js';

export default minijuego({
  id: 'paren-la-nave',
  nombre: 'Paren la nave',
  icono: '🛸',
  modo: 'individual',
  descripcion: 'Un jugador es el Alien y conoce la respuesta real a una pregunta numérica. La tripulación apuesta números cada vez más altos... ¡y hay que bajarse antes de que la nave explote!',
  reglas: [
    'Un jugador es el ALIEN: la app le pregunta algo con respuesta numérica y él escribe su respuesta REAL (¡honesta!) sin que nadie la vea. Los demás son la tripulación.',
    'La tripulación se turna (en el orden que muestra la app). El primero dice un número: eso lo convierte en el CAPITÁN de la nave.',
    'En su turno, cada tripulante puede SUBIR (decir un número mayor al actual y quedar de nuevo capitán), CONFIAR en el capitán actual (se queda en la nave sin subir) o BAJARSE de la nave. Quien se baja ya no vuelve a subir.',
    'Si alguien sube el número, los que ya confiaban en el capitán anterior tienen que volver a decidir. La ronda termina cuando todos los que siguen en la nave (menos el capitán) confían en el capitán o se bajaron. Entonces el Alien revela su respuesta.',
    'Si la respuesta real es MENOR que el número del capitán: ¡la nave explota! Puntúan solo los que se bajaron (+3).',
    'Si la respuesta real es MAYOR O IGUAL: la nave llega. Puntúan los que seguían dentro (+2) y el capitán gana +2 extra.',
    'El Alien no puntúa esa ronda. Se juegan varias preguntas con otro Alien cada vez, hasta que se acaben o el admin termine. Las monedas se reparten según el ranking de puntos.',
  ],
  flujo: { juego: 'nave' },
  puntos: { salvarse: 3, enNave: 2, capitan: 2 },
  preguntas: [
    '¿Cuántos usuarios tenés bloqueados en IG?',
    '¿Cuántas veces dirías que te hiciste la paja ésta semana?',
    '¿Con cuántas personas dirías que has cogido en tu vida?',
    '¿Cuántas veces dirías que has llorado en éste año?',
    '¿A cuántas personas/grupos les has enviado un mensaje hoy en WhatsApp?',
    '¿Cuántos mensajes tenés sin responder (WhatsApp)?',
    '¿Por cuántos quetzales (mínimo) te raparías al 0?',
    '¿Cuántos niños de 5 años crees que podrías vencer simultáneamente en una pelea a muerte?',
    '¿Cuántos dientes crees que tiene un humano adulto?',
    '¿Cuántos metros creés que separan el punto de penalti de una portería, en un partido de fútbol?',
    '¿Cuántos Pokémon creés que había en la primera generación?',
    '¿Cuántas casillas creés que tiene un tablero de ajedrez?',
    '¿Cuántos campeones creés que hay en el LOL?',
  ],
  entrada: 'puntos',
  premios: premiosPorRanking([15, 11, 8, 6, 4, 3, 2, 1], 1),
});
