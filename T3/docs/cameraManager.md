# `cameraManager.js` — explicação linha a linha

Arquivo: [`T2/js/systems/cameraManager.js`](../js/systems/cameraManager.js)

`CameraManager` concentra tudo relacionado à câmera do jogo: o controle de primeira pessoa (`PointerLockControls`, incluindo corrida com Shift e salto com Espaço) e o controle orbital de inspeção (`OrbitControls`), que compartilham a mesma câmera e nunca ficam ativos ao mesmo tempo.

---

## Imports (linhas 1-4)

```js
import * as THREE from "three";
import { PointerLockControls } from "../../../build/jsm/controls/PointerLockControls.js";
import { OrbitControls } from "../../../build/jsm/controls/OrbitControls.js";
import { CAMERA, PLAYER, KEY_BINDINGS } from "../config.js";
```

- `THREE`: para `Vector3`, `Quaternion`, `PerspectiveCamera`.
- `PointerLockControls`: controle de primeira pessoa (mouse trava no centro da tela, olhar livre, `moveForward`/`moveRight` para translação).
- `OrbitControls`: controle orbital (arrastar/zoom com o mouse visível), usado no modo de inspeção do ambiente.
- `CAMERA`, `PLAYER`, `KEY_BINDINGS`: constantes de [`config.js`](../js/config.js) — ajustes de câmera (FOV, posições, limites de órbita), velocidade de caminhada do jogador, e qual tecla alterna o modo órbita.

## Comentário da classe (linhas 6-21)

Explica o papel da classe: gerenciar tanto o controle de primeira pessoa quanto o orbital, que compartilham a mesma câmera, e que trocar de modo preserva a posição/orientação do jogador para restaurar depois.

## Construtor (linhas 22-79)

```js
export class CameraManager {
   /**
    * @param {HTMLElement} domElement element PointerLockControls/OrbitControls should listen on (the renderer's canvas)
    * @param {THREE.Vector3} [initialPosition] starting position of the first-person camera
    * @param {import('./collisionSystem.js').CollisionSystem} [collisionSystem] resolves movement against the world; without it the player walks through everything
    */
   constructor(domElement, initialPosition = CAMERA.initialPosition, collisionSystem = null) {
      this.domElement = domElement;
      this.collisionSystem = collisionSystem;

      this.previousPosition = new THREE.Vector3();
      this.desiredMovement = new THREE.Vector3();
```

Recebe o elemento DOM do renderer (para os controles escutarem eventos de mouse), a posição inicial (com padrão vindo do config) e, opcionalmente, o `collisionSystem` — se não for passado, o jogador atravessa tudo, como o próprio JSDoc documenta. `previousPosition` e `desiredMovement` são dois `Vector3` **pré-alocados** uma única vez aqui, reutilizados a cada frame dentro de `update()` — evita criar vetores novos 60 vezes por segundo (o mesmo padrão usado em `collisionSystem.js` e `weaponSystem.js`).

```js
// Jump state: while isJumping is true, update() advances an active
// gravity arc (CollisionSystem.resolveJump) instead of the passive
// climb/fall snapping (CollisionSystem.resolveFalling) used the rest
// of the time. See jump().
this.isJumping = false;
this.verticalVelocity = 0;
```

Estado do salto, guardado aqui (não em `CollisionSystem`) porque é informação sobre **o jogador**, não sobre o mundo — `isJumping` é a flag que `update()` consulta para decidir qual dos dois métodos de `CollisionSystem` chamar a cada frame (`resolveJump` ou `resolveFalling`, nunca os dois), e `verticalVelocity` é a velocidade vertical atual (m/s, positiva para cima), que `resolveJump` lê e devolve atualizada (ver `jump()` e a seção de `update()` abaixo).

```js
this.camera = new THREE.PerspectiveCamera(
  CAMERA.fov,
  window.innerWidth / window.innerHeight,
  CAMERA.near,
  CAMERA.far,
);
this.camera.position.copy(initialPosition);
```

Cria a única câmera usada nos dois modos: FOV, proporção largura/altura da janela, planos near/far, todos do config. Posiciona-a no ponto inicial.

```js
// First-person look/move control: mouse look is handled internally
// once locked, WASD/arrow translation is applied in update().
this.firstPersonControls = new PointerLockControls(this.camera, domElement);
```

Cria o controle de primeira pessoa, já vinculado à câmera e ao elemento DOM. O construtor de `PointerLockControls` já registra os listeners de `mousemove`/`pointerlockchange` nesse elemento — o olhar com o mouse já funciona a partir daqui; só falta a translação (WASD/setas), aplicada depois em `update()`.

```js
// Free inspection control, only enabled while orbit mode is active.
this.orbitControls = new OrbitControls(this.camera, domElement);
this.orbitControls.enabled = false;
this.orbitControls.enableDamping = false;
this.orbitControls.enablePan = true;
this.orbitControls.minDistance = CAMERA.orbitMinDistance;
this.orbitControls.maxDistance = CAMERA.orbitMaxDistance;
this.orbitControls.maxPolarAngle = Math.PI / 2;
this.orbitControls.target.copy(CAMERA.orbitTarget);
```

Cria o controle orbital na **mesma câmera**. `enabled = false`: começa desligado (só ativa ao entrar no modo órbita). `enableDamping = false`: desativa a inércia suave (resposta direta ao mouse). `enablePan = true`: permite arrastar lateralmente. `minDistance`/`maxDistance`: limitam o zoom in/out. `maxPolarAngle = Math.PI / 2` (90°): impede a câmera de descer abaixo do plano horizontal do alvo — não deixa "olhar de baixo do chão" enquanto orbita. `target`: o ponto ao redor do qual a câmera orbita, inicializado com o valor do config.

```js
// OrbitControls.update() runs in its constructor and would otherwise
// leave the FPS camera looking at the orbit target.
this.camera.position.copy(initialPosition);
this.camera.quaternion.identity();
this.camera.up.set(0, 1, 0);
```

Correção de um efeito colateral: o construtor do `OrbitControls` já chama `update()` internamente, o que reorienta a câmera para olhar em direção a `target` — desfazendo a orientação de primeira pessoa recém-configurada. Estas três linhas desfazem esse efeito: recolocam a posição inicial, resetam a rotação para "identidade" (que, por convenção do three.js, faz a câmera olhar ao longo do seu -Z local) e garantem que o vetor "para cima" da câmera seja +Y.

```js
// Snapshot of the first-person transform, used to restore the
// player's exact position/orientation when leaving orbit mode.
this.savedFirstPersonState = {
  position: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
};

this.isOrbitMode = false;
```

Cria o "cofre" onde a posição e rotação exatas do jogador serão guardadas toda vez que ele entrar no modo órbita, para restaurá-las depois. `isOrbitMode`: a flag de estado que diz em qual dos dois modos a câmera está — começa em primeira pessoa (`false`).

```js
      // The 'c' key is handled here (instead of through InputManager's
      // per-frame polling) so the pointer-lock request triggered when
      // returning to first-person happens synchronously inside the actual
      // key event, which browsers require for the Pointer Lock API.
      window.addEventListener('keyup', (event) => {
         if (event.key.toUpperCase() === KEY_BINDINGS.toggleOrbitCamera) this.toggleOrbitMode();
      });
   }
```

Registra um listener global de `keyup`. Quando a tecla solta corresponde a `KEY_BINDINGS.toggleOrbitCamera` (`'C'`), chama `toggleOrbitMode()`. O comentário explica por que isso não é feito por _polling_ a cada frame (como o `InputManager` faz para WASD): a API de Pointer Lock do navegador só aceita `requestPointerLock()` chamado de dentro do tratamento **síncrono** de um evento de entrada do usuário — se o pedido de lock fosse feito de dentro do loop de renderização (um frame depois do evento real), o navegador poderia recusar.

## `getActiveCamera()` (linhas 81-84)

```js
   getActiveCamera() {
      return this.camera;
   }
```

Devolve a câmera. Como é a mesma instância nos dois modos, não há "qual câmera" para decidir — só existe uma.

## `get isLocked()` (linhas 86-89)

```js
   get isLocked() {
      return this.firstPersonControls.isLocked;
   }
```

Um _getter_ (usado como propriedade — `cameraManager.isLocked`, sem parênteses) que expõe se o ponteiro está travado no momento, delegando para a flag interna do `PointerLockControls`.

## `isFirstPersonActive()` (linhas 91-94)

```js
   isFirstPersonActive() {
      return !this.isOrbitMode && this.firstPersonControls.isLocked;
   }
```

Diferente do getter acima: verifica as **duas** condições — não estar em órbita **e** estar travado. Usado, por exemplo, em `main.js` para decidir se um clique deve disparar um tiro.

## `lock()` (linhas 96-100)

```js
   lock() {
      if (this.isOrbitMode) return;
      this.firstPersonControls.lock();
   }
```

Pede o Pointer Lock, mas só se não estiver em modo órbita — evita travar o ponteiro enquanto o usuário está arrastando a câmera orbital.

## `jump()`

```js
   jump() {
      if (!this.isFirstPersonActive() || this.isJumping || !this.collisionSystem) return;
      if (!this.collisionSystem.isGrounded(this.camera.position)) return;

      this.verticalVelocity = PLAYER.jumpSpeed;
      this.isJumping = true;
   }
```

Chamado a cada frame por `update()` quando `inputManager.isJumpRequested()` é verdadeiro (tecla `KEY_BINDINGS.jump`, Espaço, pressionada naquele frame). Três guardas, todas motivos para **não** pular:

- `!this.isFirstPersonActive()`: não pula se estiver orbitando ou se o ponteiro não estiver travado (jogo ainda não começou/pausado).
- `this.isJumping`: já está no meio de um salto — impede o chamado "pulo duplo" (apertar Espaço de novo no ar não acumula um segundo impulso).
- `!this.collisionSystem`: sem sistema de colisão não há como saber se o jogador está no chão, então por segurança não pula.
- `!this.collisionSystem.isGrounded(this.camera.position)`: pergunta ao `CollisionSystem` (ver [`docs/collisionSystem.md`](collisionSystem.md)) se o jogador está realmente apoiado no chão agora — se estiver caindo de uma borda (via `resolveFalling`), por exemplo, esse método devolve `false` e o salto é recusado.

Se passar todas as guardas, define a velocidade vertical inicial (`PLAYER.jumpSpeed`, config) e liga a flag `isJumping` — a partir do próximo frame, `update()` (ver abaixo) passa a chamar `resolveJump()` em vez de `resolveFalling()` para essa câmera, até o salto terminar (pousar).

## `onOrbitModeChange(callback)` (linhas 102-111)

```js
   onOrbitModeChange(callback) {
      this._orbitModeChangeCallback = callback;
   }
```

Guarda uma função de callback fornecida externamente (por `main.js`) num campo interno — não é um sistema de múltiplos ouvintes (array), só um único callback, suficiente para o caso de uso atual (esconder a arma ao entrar em órbita).

## `toggleOrbitMode()` (linhas 113-127)

```js
   toggleOrbitMode() {
      this.isOrbitMode = !this.isOrbitMode;

      if (this.isOrbitMode) {
         this._enterOrbitMode();
      } else {
         this._exitOrbitMode();
      }

      if (this._orbitModeChangeCallback) this._orbitModeChangeCallback(this.isOrbitMode);
   }
```

Inverte a flag primeiro, depois decide qual método privado chamar com base no **novo** valor. Por fim, se algum callback foi registrado via `onOrbitModeChange`, ele é chamado, avisando o novo estado.

## `_enterOrbitMode()` (linhas 129-150)

```js
   _enterOrbitMode() {
      this.savedFirstPersonState.position.copy(this.camera.position);
      this.savedFirstPersonState.quaternion.copy(this.camera.quaternion);
```

Salva a posição e rotação atuais da câmera (onde o jogador estava e para onde olhava) no "cofre".

```js
// Pointer lock and orbit dragging can't be active at the same time.
if (this.firstPersonControls.isLocked) this.firstPersonControls.unlock();
this.firstPersonControls.enabled = false;
```

Libera o ponteiro se estava travado (senão o cursor continuaria invisível/preso, impedindo o arraste do `OrbitControls`), e desativa o controle de primeira pessoa (`enabled = false` faz `moveForward`/`moveRight` virarem no-op, e o olhar pelo mouse também para de responder).

```js
// Jump to a wide overview vantage point so the whole modeled castle
// is visible while inspecting it, instead of orbiting tightly around
// wherever the player happened to be standing/looking.
this.camera.position.copy(CAMERA.orbitPosition);
this.orbitControls.target.copy(CAMERA.orbitTarget);
```

Em vez de orbitar ao redor de onde o jogador estava, a câmera "teleporta" para um ponto de vista panorâmico fixo (definido no config), olhando para um alvo também fixo — dando uma visão ampla do castelo inteiro ao inspecionar.

```js
// Orbiting is driven by dragging the visible mouse cursor, unlike
// first-person mode where it stays hidden (see css/T2.css).
document.body.classList.add("orbit-mode");
```

Adiciona a classe CSS `orbit-mode` no `<body>`, que (em [`T2.css`](../css/T2.css)) faz o cursor do mouse voltar a aparecer e a mira sumir — sem `CameraManager` precisar manipular estilos diretamente, só alternar uma classe.

```js
      this.orbitControls.enabled = true;
      this.orbitControls.update();
   }
```

Liga o `OrbitControls` e chama `update()` imediatamente, para ele recalcular sua órbita interna a partir da nova posição/alvo, sem esperar o próximo frame.

## `_exitOrbitMode()` (linhas 152-163)

```js
   _exitOrbitMode() {
      this.orbitControls.enabled = false;
      document.body.classList.remove('orbit-mode');

      this.camera.position.copy(this.savedFirstPersonState.position);
      this.camera.quaternion.copy(this.savedFirstPersonState.quaternion);
      this.camera.updateMatrixWorld();

      this.firstPersonControls.enabled = true;
      this.firstPersonControls.lock();
   }
```

Desliga o controle orbital e remove a classe CSS (cursor volta a sumir, mira volta a aparecer). Restaura exatamente a posição e rotação salvas em `_enterOrbitMode()`. `updateMatrixWorld()` força o recálculo imediato da matriz de transformação mundial da câmera, garantindo que qualquer código que leia a posição/direção da câmera logo em seguida (como `WeaponSystem.fire()`, se o jogador atirar assim que voltar) já veja os valores corretos, sem esperar o próximo `renderer.render()`. Por fim, reativa o controle de primeira pessoa e pede o Pointer Lock de volta — chamada que só funciona de forma confiável porque `toggleOrbitMode()` foi, no fim das contas, disparado a partir do listener de `keyup` síncrono do construtor.

## `update(delta, inputManager)` — chamado uma vez por frame

```js
   update(delta, inputManager) {
      if (this.isOrbitMode) {
         this.orbitControls.update();
         return;
      }
```

Se estiver em modo órbita, só avança o `OrbitControls` (necessário para suavização/autorrotação, se algum dia forem ligadas) e sai — nada do resto do método roda.

```js
if (!this.firstPersonControls.isLocked) return;

if (inputManager.isJumpRequested()) this.jump();
```

Se não estiver travado (jogo ainda não começou, ou o jogador saiu com Esc), não processa movimento. Em seguida, antes de mais nada, checa se Espaço foi pressionado neste frame (`isJumpRequested()`, edge-triggered — ver [`inputManager.js`](../js/systems/inputManager.js)) e, se sim, chama `this.jump()` (ver acima), que decide se o salto de fato começa.

```js
const speed = PLAYER.walkSpeed * (inputManager.isSprinting() ? PLAYER.sprintMultiplier : 1);
const moveDistance = speed * delta;

this.previousPosition.copy(this.camera.position);
```

Calcula a velocidade deste frame: `PLAYER.walkSpeed` normalmente, ou `PLAYER.walkSpeed * PLAYER.sprintMultiplier` enquanto Shift estiver pressionado (`isSprinting()`, contínuo — ao contrário do salto, correr não é edge-triggered, então usa `.pressed()` por trás, não `.down()`). `moveDistance` é essa velocidade × tempo decorrido, independente do framerate. Por fim guarda a posição atual da câmera **antes** de mover — necessário para descobrir quanto a câmera efetivamente se deslocou.

```js
if (inputManager.isMovingForward())
  this.firstPersonControls.moveForward(moveDistance);
if (inputManager.isMovingBackward())
  this.firstPersonControls.moveForward(-moveDistance);
if (inputManager.isMovingRight())
  this.firstPersonControls.moveRight(moveDistance);
if (inputManager.isMovingLeft())
  this.firstPersonControls.moveRight(-moveDistance);
```

Consulta o `InputManager` (reflete o estado das teclas WASD/setas) e, para cada direção pressionada, chama o método correspondente do `PointerLockControls`, que translada a câmera no plano horizontal na direção em que ela está olhando, usando a `moveDistance` já calculada (sprint incluído). Isso move a câmera **livremente**, sem checar paredes ainda.

```js
      if (this.collisionSystem) {
         this.desiredMovement.subVectors(this.camera.position, this.previousPosition);
         this.camera.position.copy(this.previousPosition);

         let allowedMovement = this.collisionSystem.resolvePlayerMovement(this.camera, this.desiredMovement);
         if (this.enemyManager) {
            allowedMovement = this.enemyManager.resolvePlayerMovement(this.camera.position, allowedMovement);
         }
         this.camera.position.add(allowedMovement);

         if (this.isJumping) {
            const result = this.collisionSystem.resolveJump(this.camera, this.verticalVelocity, delta);
            this.verticalVelocity = result.verticalVelocity;
            this.isJumping = !result.landed;
         } else {
            this.collisionSystem.resolveFalling(this.camera, delta);
         }
      }
   }
}
```

Só executa se um `CollisionSystem` foi passado no construtor:

1. `desiredMovement = posição atual - posição anterior`: descobre exatamente o vetor de deslocamento que os quatro `if`s acima acabaram de aplicar livremente.
2. `camera.position.copy(previousPosition)`: **desfaz** esse movimento, voltando a câmera para onde estava.
3. `resolvePlayerMovement(...)`: pede ao sistema de colisão quanto desse deslocamento é realmente permitido contra paredes (X e Z testados separadamente, permitindo "deslizar"). Se houver um `enemyManager` (ver [`docs/collisionSystem.md`](collisionSystem.md) para o porquê da ordem), uma segunda passada da mesma lógica é aplicada contra os inimigos, sobre o que as paredes já permitiram. Só então o resultado final é somado de volta a `camera.position`.
4. **Decisão entre pulo e queda/escada**: se `this.isJumping` estiver ligado (um salto foi iniciado por `jump()` e ainda não terminou), chama `resolveJump(camera, verticalVelocity, delta)` em vez de `resolveFalling` — é essa troca que faz a altura da câmera, durante um salto, seguir um arco de gravidade (pode subir bem mais que um degrau) em vez do "encaixe suave no apoio" normal. O resultado devolvido (`{ verticalVelocity, landed }`) é guardado de volta em `this.verticalVelocity` (para o próximo frame continuar o mesmo arco), e `landed` desliga `isJumping` assim que o jogador pousa, voltando a usar `resolveFalling` a partir do frame seguinte. Fora de um salto (`isJumping` falso, o caso comum), `resolveFalling(...)` ajusta a altura (Y) da câmera suavemente em direção ao chão/degrau logo abaixo, como sempre — é isso que dá a sensação de subir escadas como rampa e cair suavemente de uma borda.

Detalhes completos de `resolvePlayerMovement`/`resolveFalling`/`resolveJump`/`isGrounded` estão em [`docs/collisionSystem.md`](collisionSystem.md).

