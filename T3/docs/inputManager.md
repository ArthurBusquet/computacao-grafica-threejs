# `inputManager.js` — explicação linha a linha

Arquivo: [`T2/js/systems/inputManager.js`](../js/systems/inputManager.js)

`InputManager` centraliza a leitura contínua do teclado para o movimento do jogador (e para sprint/pulo, que andam na mesma "trilha" de polling), traduzindo nomes de tecla crus em perguntas de alto nível ("o jogador está tentando andar para frente?"). Ele embrulha `KeyboardState` (de [`libs/util/KeyboardState.js`](../../libs/util/KeyboardState.js)), a mesma classe usada nos exemplos do curso, mas nunca expõe essa dependência para quem o consome.

---

## Imports e comentário da classe (linhas 1-15)

```js
import KeyboardState from '../../../libs/util/KeyboardState.js';
import { KEY_BINDINGS } from '../config.js';

/**
 * InputManager centralizes keyboard reading for continuous player
 * movement (and sprint/jump, which ride the same polling loop), so the
 * rest of the game asks simple questions ("is the player trying to move
 * forward?") instead of knowing about raw key names.
 *
 * Toggles that must act from inside the original browser event - to
 * reliably request the pointer lock - are wired directly where they are
 * consumed instead of being polled here: firing happens on the DOM
 * 'mousedown' event (main.js), and toggling the orbital camera happens on
 * the 'keyup' event for 'C' (CameraManager).
 */
```

- `KeyboardState`: a classe utilitária do curso que escuta `keydown`/`keyup` no `document` e mantém internamente o estado de cada tecla, expondo `.pressed(name)` (true enquanto a tecla está segurada), `.down(name)` (true só no primeiro ciclo de `update()` após a tecla ser pressionada) e `.update()` (precisa ser chamado uma vez por frame para essas transições funcionarem).
- `KEY_BINDINGS`: o objeto de [`config.js`](../js/config.js) que mapeia cada ação do jogo (`moveForward`, `sprint`, `jump`, etc.) para o nome de tecla (ou lista de nomes) que a dispara — ver abaixo.
- O comentário da classe já deixa explícito o motivo de **não** existir aqui nenhum método para disparar o tiro ou alternar a câmera orbital: esses dois comportamentos só podem ser resolvidos corretamente dentro do handler de evento original do navegador (`mousedown`/`keyup`), não por polling a cada frame — disparo é tratado em `main.js`, e o toggle da câmera orbital em `CameraManager`. Manter o polling e os event handlers sincronizados seria redundante; `InputManager` cuida só do que precisa de leitura contínua.

## Bloco `KEY_BINDINGS` relevante em `config.js`

```js
export const KEY_BINDINGS = {
  moveForward: ['W', 'up'],
  moveBackward: ['S', 'down'],
  moveLeft: ['A', 'left'],
  moveRight: ['D', 'right'],
  toggleOrbitCamera: 'C',
  // Held to move at PLAYER.sprintMultiplier instead of PLAYER.walkSpeed.
  sprint: 'shift',
  // Edge-triggered (checked with keyboard.down, not .pressed) so one press
  // starts exactly one jump, instead of continuously requesting new jumps
  // for as long as the key is held.
  jump: 'space',
  ...
};
```

Cada ação de movimento (`moveForward`, `moveBackward`, `moveLeft`, `moveRight`) mapeia para um **array** de duas teclas — a letra WASD e a seta direcional equivalente — porque o jogo aceita qualquer uma das duas convenções ao mesmo tempo. `sprint` e `jump` mapeiam para uma única string cada, já que não têm tecla alternativa. O comentário ao lado de `jump` já explica por que ele precisa ser lido com `.down()` em vez de `.pressed()` (ver `isJumpRequested()` abaixo); `toggleOrbitCamera` não é usado por este arquivo — é lido diretamente por `CameraManager` no evento `keyup`.

## Construtor (linhas 16-19)

```js
export class InputManager {
   constructor() {
      this.keyboard = new KeyboardState();
   }
```

Cria uma única instância de `KeyboardState`, guardada em `this.keyboard`. Como o construtor de `KeyboardState` registra seus próprios listeners de `keydown`/`keyup` no `document`, basta existir uma instância de `InputManager` para o teclado inteiro do jogo começar a ser monitorado.

## `_isAnyKeyPressed(keyNames)` (linhas 21-23)

```js
   _isAnyKeyPressed(keyNames) {
      return keyNames.some((keyName) => this.keyboard.pressed(keyName));
   }
```

Método auxiliar privado (prefixo `_` por convenção, já que `#private` nativo não é usado neste projeto) que recebe um array de nomes de tecla e devolve `true` se **qualquer uma** delas estiver pressionada no momento — é exatamente o que as quatro teclas de movimento (WASD **ou** setas) precisam: `.some(...)` para a cada elemento perguntar a `this.keyboard.pressed(keyName)` e parar no primeiro `true` encontrado. É usado pelos quatro métodos `isMoving*` abaixo, já que `KEY_BINDINGS.moveForward` etc. são sempre arrays de duas teclas.

## `update()` (linhas 25-28)

```js
   /** Must be called once per rendered frame, before reading any key/mouse state below. */
   update() {
      this.keyboard.update();
   }
```

Repassa a chamada para `this.keyboard.update()`. Esse `update()` interno de `KeyboardState` é o que avança as transições de borda (`down`/`up`) de um ciclo para o próximo — sem chamá-lo a cada frame, `isJumpRequested()` nunca voltaria a `false` depois de ficar `true` uma vez. O comentário JSDoc avisa explicitamente a ordem exigida: `main.js` chama `inputManager.update()` como o primeiro passo do loop de renderização, antes de qualquer sistema consultar `isMovingForward()`, `isSprinting()` ou `isJumpRequested()`.

## `isMovingForward()`, `isMovingBackward()`, `isMovingLeft()`, `isMovingRight()` (linhas 30-44)

```js
   isMovingForward() {
      return this._isAnyKeyPressed(KEY_BINDINGS.moveForward);
   }

   isMovingBackward() {
      return this._isAnyKeyPressed(KEY_BINDINGS.moveBackward);
   }

   isMovingLeft() {
      return this._isAnyKeyPressed(KEY_BINDINGS.moveLeft);
   }

   isMovingRight() {
      return this._isAnyKeyPressed(KEY_BINDINGS.moveRight);
   }
```

Quatro métodos simétricos, cada um só repassando a lista de teclas correspondente (`['W', 'up']`, `['S', 'down']`, etc.) para `_isAnyKeyPressed`. São consultados a cada frame por `CameraManager.update(delta, inputManager)` para decidir a direção de movimento do jogador em primeira pessoa.

## `isSprinting()` (linhas 46-49)

```js
   /** True for as long as the sprint key is held. */
   isSprinting() {
      return this.keyboard.pressed(KEY_BINDINGS.sprint);
   }
```

Diferente dos métodos de movimento, consulta `this.keyboard.pressed(...)` diretamente (sem passar por `_isAnyKeyPressed`), porque `KEY_BINDINGS.sprint` é uma única string (`'shift'`), não um array. Usa `.pressed()` — e não `.down()` — porque o sprint deve durar **enquanto** a tecla Shift estiver segurada, multiplicando a velocidade a cada frame que isso for verdade (ver `PLAYER.sprintMultiplier` em `config.js`), e não disparar uma única vez.

## `isJumpRequested()` (linhas 51-54)

```js
   /** True for exactly one frame right after the jump key is pressed, not while held. */
   isJumpRequested() {
      return this.keyboard.down(KEY_BINDINGS.jump);
   }
```

Aqui a escolha é o oposto: usa `.down(...)` em vez de `.pressed(...)`. `.down()` só retorna `true` no primeiro ciclo de `update()` depois que a tecla foi pressionada, voltando a `false` nos ciclos seguintes mesmo que a tecla continue segurada — esse é o comportamento *edge-triggered* (borda de subida) que o comentário em `config.js` já menciona: segurar Espaço deve pedir **um** pulo, não continuar empurrando novos pulos a cada frame enquanto a tecla estiver pressionada (o que faria o jogador pular repetidamente no instante em que tocasse o chão de novo, sem precisar soltar e apertar Espaço outra vez).
