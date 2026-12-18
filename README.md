# El Quinto Elemento · Party

Mini "Mario Party" web para el convivio. Cada quien juega desde su teléfono, la TV muestra el tablero y el ranking en tiempo real, y los minijuegos se juegan en la vida real.

## Cómo se juega
1. El admin abre la página → **Crear partida nueva** → elige su PIN de admin → recibe un código de 4 letras.
2. Los demás entran con el código (o escaneando el QR de la TV), escogen su personaje y crean un PIN de 4 números.
3. La TV entra con **Modo TV** y el mismo código.
4. Cada ronda: todos tiran dado → casillas (azul +3, roja −3, shot, verdad, reto, tienda 🛒) → el admin lanza el minijuego → cada quien reporta su resultado → el admin revisa, corrige y confirma → se reparten monedas.
5. Una estrella cuesta 40 monedas y se puede comprar en cualquier momento. Gana quien tenga más estrellas; si hay empate, gana quien tenga más monedas.
6. Hay tantas rondas como minijuegos registrados.

Si alguien cierra la página o cambia de teléfono, entra con el código, toca su personaje y pone su PIN. Quien llegue tarde se puede unir en cualquier momento y empieza con 10 monedas.

## Tienda
Al caer en 🛒 se abre la tienda. Cada jugador puede cargar hasta 3 objetos y usarlos antes de tirar (el Pase VIP se usa cuando te toca una carta). Los objetos están en `objetos/index.js`.

## Estructura
```
index.html, css/style.css
js/app.js               Interfaz: jugador, admin y TV
js/game/motor.js        Lógica del juego (dados, casillas, estrellas, minijuegos)
js/config.js            Reglas y números (monedas, costo de estrella, tablero)
js/contenido/cartas.js  Textos de shots, verdades y retos
js/backend/             Firebase (real) o local (pruebas con ?local)
js/firebase-config.js   Configuración de Firebase
personajes/             Un archivo por personaje + index.js (registro); retratos en personajes/img/
objetos/index.js        Objetos de la tienda
js/ui/sonido.js         Efectos de sonido (se silencian desde ☰ MENÚ)
minijuegos/             Un archivo por minijuego + index.js (registro)
```

## Agregar un minijuego
1. Copia `minijuegos/_plantilla.js` → `minijuegos/mi-juego.js` y llénalo.
2. En `minijuegos/index.js`: `import miJuego from './mi-juego.js';` y agrégalo a `MINIJUEGOS`.

## Editar un personaje
Edita `personajes/jX.js`: nombre, lema, colores o un sprite 16×16 dibujado a mano, y su habilidad (las opciones están en `personajes/_base.js`).

## Probar en tu computadora
Los módulos de JavaScript no cargan si abres `index.html` con doble clic, así que necesitas un servidor local:

```bash
git clone https://github.com/DannGitHub/quinto-elemento-party.git
cd quinto-elemento-party
python -m http.server 8000        # o: npx serve -l 8000
```

- `http://localhost:8000/?local` → **modo local**: no usa Firebase y cada pestaña es un jugador distinto.
- `http://localhost:8000/` → usa el Firebase real, igual que la versión publicada.
- Desde un teléfono en el mismo wifi: `http://IP-DE-TU-LAPTOP:8000/`. Este caso usa Firebase, porque el modo local solo funciona dentro de un mismo navegador.

Para traer los cambios nuevos: `git pull` y recarga la página con Ctrl+Shift+R.

## Minijuegos actuales
Smash a ciegas, El impostor, Concurso de presentaciones, Torneo de suéter y globo, **Paren la nave** y **Tres monos sabios**.
Las preguntas de la nave y las palabras de los monos están en `minijuegos/paren-la-nave.js` y `minijuegos/tres-monos-sabios.js`.

## Vaso mágico 🧪
Al confirmar (o saltar) un minijuego, el que más monedas ganó añade un ingrediente al vaso (si hay empate, al azar) y el que menos
monedas ganó elige entre un shot del vaso o un shot de alcohol (no puede rajar). Al terminar la partida, el último lugar bebe lo que quede.

## Admin: saltar un minijuego
En la pestaña MINIJUEGO, el botón "⏭ SALTAR ESTE MINIJUEGO" permite repartir las monedas a mano si algo no funcionó.

## Turnos 🎲
Cada ronda se sortea un orden de turnos. Solo el jugador en turno puede tirar el dado, usar su habilidad u objetos y comprar la estrella;
cuando termina toca "TERMINAR TURNO" y pasa el siguiente (la pantalla y la TV muestran de quién es el turno).
Quien se une tarde entra al final del orden. El admin puede saltar un turno o dar el turno a alguien desde la pestaña ADMIN.
Las partidas creadas antes de esta versión siguen sin turnos.

## Ajustes de reglas (v4)
- Shots y retos: cumplir/tomar **+5**, rajarse **−7**. Casillas: 4 shots, 4 retos, 3 tiendas, 2 doradas, 2 recargas, 1 estrella, 1 maldita.
- Escudo: protege de la próxima roja o maldita (no de shots ni retos); solo uno activo a la vez. Pase VIP (3 🪙) se gasta al instante.
- Mano de mono roba de 5 a 15. El Portal se puede usar en cualquier momento de tu turno.
- El impostor: nadie pierde puntos (ver reglas dentro del minijuego). El admin puede tirar el dado por un jugador (🎲 TIRAR en la lista de turnos).

## Minijuegos nuevos (v5)
- **Mario Kart Tándem** (`minijuegos/mario-kart-tandem.js`, `js/game/kart.js`): reglas → voto → equipos (parejas; tríos si sobran) → carrera. Cada equipo recibe rol (🕹️ palanca / 🎮 resto del control). Al terminar, el admin ordena la llegada con ▲▼ y todos los de un equipo toman el mismo lugar (15/11/8/6/4/3 🪙).
- **Totito en rally** (`minijuegos/totito-en-rally.js`, `js/game/totito.js`): reglas → rondas sin límite. Cada ronda se sortean dos equipos parejos (❌ y ⭕); quien hace Totito toca el botón y su equipo suma 1 punto. El admin decide cuándo terminar; las monedas salen del ranking.

## Basta y balance (v6)
- **Basta** (`minijuegos/basta.js`, `js/game/basta.js`): cada ronda sortea una letra (sin K, Q, W, X, Y, Z, Ñ) y 7 de las 10 categorías. Al tocar ¡BASTA! se ocultan; cada jugador ingresa sus respuestas válidas (1 punto c/u). Tabla entre rondas; termina el admin o al acabarse las letras.
- La estrella cuesta **40** monedas. Los premios de cada minijuego están en la línea `premios:` de su archivo en `minijuegos/`.

## Dibujo geométrico (v7)
`minijuegos/dibujo-geometrico.js` + `js/game/dibujo.js`. Parejas (voto azar/elegir) → cada pareja decide quién describe → el admin da la señal → solo los que describen ven la imagen (`assets/dibujos/`, el nombre de cada una está en la lista `imagenes` del minijuego) → el que describe toca ¡ADIVINÓ! cuando su pareja dice el nombre. Los roles rotan cada ronda. Para añadir imágenes: súbelas a `assets/dibujos/` y agrégalas a la lista.

## V 0.8 Final Beta: premiación final
La app lleva estadísticas ocultas por jugador (`partidas/{CODIGO}/stats/{id}`): minijuegos ganados, monedas conseguidas (acumuladas, sin contar ajustes del admin), shots tomados (casillas de shot cumplidas + shots del vaso mágico) y veces que se rajó (shots y retos). Al terminar la partida: +1 ⭐ a quien más minijuegos ganó, más monedas consiguió y más shots tomó; −1 ⭐ (mínimo 0) al más hueco. Los empatados en 1º reciben todos; con 0 nadie. Luego se muestran premios, podio, ganador, último lugar (vaso mágico) y la tabla de estadísticas. Si el admin reanuda la partida, las estrellas de la premiación se revierten y se recalculan al terminar otra vez.
