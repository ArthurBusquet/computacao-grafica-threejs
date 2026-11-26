# `main.js` — explicação linha a linha

Arquivo: [`T2/js/main.js`](../js/main.js)

Ponto de entrada do jogo. Não implementa nenhuma regra de jogo por conta própria — só cria a cena e cada sistema, conecta uns aos outros (via _dependency injection_ pelo construtor ou por callbacks) e conduz o _loop_ de renderização. Toda a lógica de fato mora nos módulos importados.

---

## Imports (linhas 1-11)

```js
import * as THREE from "three";
import { onWindowResize, InfoBox } from "../../libs/util/util.js";
import { createScene } from "./core/sceneSetup.js";
import { CameraManager } from "./systems/cameraManager.js";
import { InputManager } from "./systems/inputManager.js";
import { WeaponSystem } from "./systems/weaponSystem.js";
import { ProjectileManager } from "./systems/projectileManager.js";
import { CollisionSystem } from "./systems/collisionSystem.js";
import { DoorSystem } from "./systems/doorSystem.js";
import { buildCastle } from "./world/castle.js";
import { CAMERA, MOUSE_BUTTONS } from "./config.js";
```

`THREE`: usado aqui só para `THREE.Timer()` (o relógio do loop). `onWindowResize`/`InfoBox`: utilitários de `libs/util/util.js`, os mesmos usados nos exemplos do curso — o primeiro reajusta a câmera/renderer quando a janela muda de tamanho, o segundo cria a caixinha de texto persistente no canto com as instruções de comando. As demais importações trazem cada sistema do jogo e a função que monta o castelo inteiro.

## Bootstrap da cena e dos sistemas (linhas 20-40)

```js
const { scene, renderer, groundPlane } = createScene();

const collisionSystem = new CollisionSystem(scene);

const cameraManager = new CameraManager(
  renderer.domElement,
  CAMERA.initialPosition,
  collisionSystem,
);
scene.add(cameraManager.camera);
```

`createScene()` (de [`core/sceneSetup.js`](../js/core/sceneSetup.js)) monta o básico: cena, renderer, luz padrão, material padrão e o plano de chão — devolvendo os três que este arquivo precisa manter referência (`scene`, `renderer`, `groundPlane`). `CollisionSystem` é criado **antes** de `CameraManager` de propósito: `CameraManager` recebe o `collisionSystem` já pronto no construtor (ver [`docs/cameraManager.md`](cameraManager.md)), para poder resolver colisão do jogador a cada frame. `scene.add(cameraManager.camera)`: a câmera só é desenhada/considerada parte da cena depois de explicitamente adicionada — `CameraManager` cria a câmera, mas não a insere na cena sozinho.

```js
const inputManager = new InputManager();
const projectileManager = new ProjectileManager(scene, collisionSystem);
const weaponSystem = new WeaponSystem(cameraManager.camera, projectileManager);
const doorSystem = new DoorSystem();
```

Cria os sistemas restantes, cada um recebendo exatamente as dependências de que precisa: `ProjectileManager` precisa da cena (para adicionar/remover esferas) e do `collisionSystem` (para saber quando um tiro acertou algo); `WeaponSystem` precisa da câmera (de onde mirar) e do `projectileManager` (para quem entregar cada tiro); `DoorSystem` não depende de nada externo ainda (as portas são registradas nele depois, por `buildCastle`).

```js
const castle = buildCastle(scene, collisionSystem, doorSystem);

collisionSystem.registerFloor(groundPlane);
collisionSystem.registerGroup(castle);

weaponSystem.createGunMesh();
```

`buildCastle` (agregando `buildCastleExterior`/`buildCastleInterior`, ver [`docs/castleExterior.md`](castleExterior.md) e [`docs/castleInterior.md`](castleInterior.md)) constrói toda a geometria do castelo, registrando cada porta encontrada diretamente no `doorSystem` durante a construção, e devolve o `Group` raiz do castelo inteiro. Só **depois** disso, `collisionSystem.registerFloor(groundPlane)` registra o plano de chão como sólido, e `collisionSystem.registerGroup(castle)` percorre recursivamente todo o castelo, registrando cada mesh como sólido estático ou móvel (detectando portas pela flag `userData.isDoor`) — a ordem importa: o castelo precisa existir por completo antes de ser varrido para registro. `weaponSystem.createGunMesh()`: só agora a geometria do cilindro-arma é de fato criada e anexada à câmera.

## Instruções (linhas 42-55)

```js
// ---------------------------------------------------------------------------
// Command instructions: a small persistent GUI panel (InfoBox, from
// libs/util/util.js) in the corner, the same pattern used across
// examples/basicScene.js and examples/keyboardExample.js, instead of a
// full-screen CSS overlay.
// ---------------------------------------------------------------------------
const instructions = new InfoBox();
instructions.addParagraph();
instructions.add("Mover: WASD ou setas direcionais");
instructions.add("Olhar: Mouse");
instructions.add("Atirar: botao esquerdo ou direito do mouse");
instructions.add("Camera orbital: tecla C");
instructions.add("Pressione qualquer tecla ou clique para comecar");
instructions.show();
```

Cria a caixa de instruções (`InfoBox`, de `libs/util/util.js`) e adiciona cada linha de texto (`.add(...)` insere um nó de texto seguido de uma quebra de linha; `.addParagraph()` sozinho só insere uma linha em branco). `.show()` de fato anexa a caixa ao `<body>` da página — sem essa chamada, nada apareceria na tela.

## Pointer lock via teclado (linhas 57-65)

```js
// ---------------------------------------------------------------------------
// Pointer lock UX: any key, or a click on the game itself, requests the
// pointer lock and starts/resumes first-person play. Guarded on not being
// locked already so it doesn't keep re-requesting it every keystroke
// during normal gameplay; lock() itself already guards against orbit mode.
// ---------------------------------------------------------------------------
window.addEventListener("keydown", () => {
  if (!cameraManager.isLocked) cameraManager.lock();
});
```

Qualquer tecla pressionada, em qualquer momento do jogo, tenta travar o ponteiro — mas só se ainda **não** estiver travado (`!cameraManager.isLocked`), evitando chamar `requestPointerLock()` repetidamente a cada tecla durante o jogo normal (o que seria inofensivo, mas desnecessário). `cameraManager.lock()` já tem sua própria proteção contra o modo órbita (ver `cameraManager.md`), então este listener não precisa checar isso de novo.

## Esconder a arma durante a órbita (linhas 67-70)

```js
// The gun (crosshair is hidden purely via CSS, see css/T2.css) only makes
// sense while actually playing in first-person, not while inspecting the
// scene from the orbital camera.
cameraManager.onOrbitModeChange((isOrbitMode) =>
  weaponSystem.setVisible(!isOrbitMode),
);
```

Conecta os dois sistemas por meio de um callback: sempre que o modo órbita mudar (em qualquer direção), a arma fica visível exatamente quando **não** se está orbitando (`!isOrbitMode`). Nem `CameraManager` nem `WeaponSystem` precisam se conhecer diretamente além dessa única linha de conexão.

## Disparo e pointer lock via mouse (linhas 72-88)

```js
// ---------------------------------------------------------------------------
// Shooting input: every left/right mouse click fires one shot, but only
// while actively playing in first-person (not while orbiting the scene or
// before the pointer is locked). The very first click instead starts the
// game, matching the keydown handler above - it does not also fire, since
// isFirstPersonActive() only turns true once the async lock actually
// engages, on a later event.
// ---------------------------------------------------------------------------
renderer.domElement.addEventListener("mousedown", (event) => {
  if (!cameraManager.isLocked) {
    cameraManager.lock();
    return;
  }

  const isFireButton =
    event.button === MOUSE_BUTTONS.left || event.button === MOUSE_BUTTONS.right;
  if (isFireButton && cameraManager.isFirstPersonActive()) weaponSystem.fire();
});
```

Um único listener de `mousedown` no canvas cobre dois comportamentos, decididos pelo estado atual:

- **Se ainda não estiver travado**: o clique serve só para iniciar/retomar o jogo (`cameraManager.lock()`), e a função retorna imediatamente (`return`) sem tentar atirar. Isso é seguro mesmo que o botão pressionado seja o de atirar, porque `requestPointerLock()` é assíncrono — `cameraManager.isFirstPersonActive()` (usado logo abaixo) só se tornaria `true` num evento **futuro**, depois que o navegador efetivamente confirmar o lock, nunca dentro deste mesmo `mousedown` síncrono.
- **Se já estiver travado**: checa se o botão pressionado é o esquerdo ou o direito (`MOUSE_BUTTONS.left`/`.right`, ambos válidos para atirar, por igual, conforme o enunciado) e, se for, e o jogador estiver realmente jogando em primeira pessoa (não orbitando), chama `weaponSystem.fire()`.

```js
// The right mouse button also fires, so its default context menu must not
// pop up while playing.
renderer.domElement.addEventListener("contextmenu", (event) =>
  event.preventDefault(),
);
```

Sem isso, clicar com o botão direito abriria o menu de contexto do navegador por cima do jogo — `preventDefault()` cancela esse comportamento padrão, liberando o botão direito para servir só como gatilho.

## Redimensionamento da janela (linhas 90-95)

```js
// Listen window size changes
window.addEventListener("resize", () =>
  onWindowResize(cameraManager.getActiveCamera(), renderer),
);
```

Sempre que a janela do navegador mudar de tamanho, `onWindowResize` (utilitário do curso) reajusta a proporção (_aspect ratio_) da câmera ativa e o tamanho do canvas do `renderer`, para a imagem nunca ficar distorcida ou cortada. `cameraManager.getActiveCamera()` é chamado **de novo a cada resize** (não uma vez só, guardado numa variável) — embora hoje a câmera ativa seja sempre a mesma instância nos dois modos (ver `cameraManager.md`), chamar o método garante que o código continue correto mesmo que isso mude no futuro.

## Loop de renderização (linhas 97-118)

```js
// ---------------------------------------------------------------------------
// Render loop
// ---------------------------------------------------------------------------
const clock = new THREE.Timer();

render();
function render() {
   requestAnimationFrame(render);

   clock.update();
   const delta = clock.getDelta();
```

`THREE.Timer()`: o relógio usado para medir quanto tempo passou entre um frame e outro. `render()` é chamado uma vez para começar; dentro dela, `requestAnimationFrame(render)` já agenda a **próxima** chamada antes de fazer qualquer trabalho deste frame — é assim que o loop se mantém rodando indefinidamente, um frame de cada vez, sincronizado com a taxa de atualização do monitor. `clock.update()` + `clock.getDelta()`: atualiza o relógio interno e lê quantos segundos se passaram desde a última chamada — o `delta` usado por praticamente todos os sistemas para tornar seus movimentos independentes do framerate.

```js
   inputManager.update();

   doorSystem.update(cameraManager.camera.position, delta);
   collisionSystem.update();

   cameraManager.update(delta, inputManager);
   projectileManager.update(delta);

   renderer.render(scene, cameraManager.getActiveCamera());
}
```

A ordem de chamada dentro de cada frame **não é arbitrária** — é o que garante que cada sistema veja dados já atualizados dos sistemas que rodaram antes dele neste mesmo frame:

1. `inputManager.update()`: lê o estado atual do teclado (deve rodar antes de qualquer coisa que consulte `inputManager.isMovingForward()` etc., como `cameraManager.update()` logo abaixo).
2. `doorSystem.update(...)`: decide se cada porta deve abrir/fechar e escreve o novo ângulo de rotação nas dobradiças, com base na posição do jogador **do frame anterior** (a câmera ainda não se moveu neste frame).
3. `collisionSystem.update()`: recalcula as caixas de colisão das portas (que acabaram de girar no passo 2) — precisa rodar **depois** de `doorSystem.update()` e **antes** de `cameraManager.update()`, senão a colisão do jogador testaria contra o ângulo antigo da porta (ver a explicação detalhada em [`docs/collisionSystem.md`](collisionSystem.md)).
4. `cameraManager.update(delta, inputManager)`: aplica o movimento do jogador e resolve colisão contra as caixas (já atualizadas no passo 3).
5. `projectileManager.update(delta)`: avança cada projétil ativo e remove os que colidiram ou excederam o alcance.
6. `renderer.render(scene, cameraManager.getActiveCamera())`: só ao final, desenha o frame inteiro na tela, usando a câmera ativa no momento (primeira pessoa ou orbital).
