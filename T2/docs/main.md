# `main.js` — explicação linha a linha

Arquivo: [`T2/js/main.js`](../js/main.js)

Ponto de entrada do jogo. Não implementa nenhuma regra de jogo por conta própria — só cria a cena e cada sistema, conecta uns aos outros (via _dependency injection_ pelo construtor ou por callbacks) e conduz o _loop_ de renderização. Toda a lógica de fato mora nos módulos importados.

A iluminação (sol, lua, céu e o time-lapse da tecla H) está em [`dayNightSystem.md`](dayNightSystem.md). A escotilha, os pedestais e o brilho das chaves estão em [`portalSystem.md`](portalSystem.md).

---

## Imports (linhas 1-16)

```js
import * as THREE from 'three';
import { onWindowResize, InfoBox } from '../../libs/util/util.js';
import { createScene } from './core/sceneSetup.js';
import { CameraManager } from './systems/cameraManager.js';
import { InputManager } from './systems/inputManager.js';
import { WeaponSystem } from './systems/weaponSystem.js';
import { ProjectileManager } from './systems/projectileManager.js';
import { CollisionSystem } from './systems/collisionSystem.js';
import { DoorSystem } from './systems/doorSystem.js';
import { EnemyManager } from './systems/enemyManager.js';
import { KeyManager } from './systems/keyManager.js';
import { PortalSystem } from './systems/portalSystem.js';
import { DayNightSystem } from './systems/dayNightSystem.js';
import { buildCastle } from './world/castle.js';
import { buildEnvironment, rescuePlayerFromMoat } from './world/environment.js';
import { CAMERA, MOUSE_BUTTONS, KEY_BINDINGS } from './config.js';
```

`THREE`: usado aqui só para `THREE.Timer()` (o relógio do loop). `onWindowResize`/`InfoBox`: utilitários de `libs/util/util.js`, os mesmos usados nos exemplos do curso — o primeiro reajusta a câmera/renderer quando a janela muda de tamanho, o segundo cria a caixinha de texto persistente no canto com as instruções de comando. As demais importações trazem cada sistema do jogo, a função que monta o castelo e a que monta o entorno (fosso, calçada, grama). `KEY_BINDINGS` traz as teclas H e K, lidas no `keyup` mais abaixo.

## Bootstrap da cena e dos sistemas (linhas 28-57)

```js
const { scene, renderer, groundPlane } = createScene();

const collisionSystem = new CollisionSystem(scene);

const cameraManager = new CameraManager(renderer.domElement, CAMERA.initialPosition, collisionSystem);
scene.add(cameraManager.camera);
```

`createScene()` (de [`core/sceneSetup.js`](../js/core/sceneSetup.js)) monta cena, renderer (com o mapa de sombra ligado) e o plano de chão. As luzes não nascem aqui: quem as cria é o `DayNightSystem`, logo abaixo. `CollisionSystem` é criado **antes** de `CameraManager` de propósito: `CameraManager` recebe o `collisionSystem` já pronto no construtor (ver [`cameraManager.md`](cameraManager.md)), para poder resolver colisão do jogador a cada frame. `scene.add(cameraManager.camera)`: a câmera só é considerada parte da cena depois de explicitamente adicionada — `CameraManager` cria a câmera, mas não a insere na cena sozinho.

```js
const inputManager = new InputManager();
const doorSystem = new DoorSystem();
const enemyManager = new EnemyManager(scene);
const dayNightSystem = new DayNightSystem(scene, enemyManager);
const keyManager = new KeyManager(scene, collisionSystem);
const projectileManager = new ProjectileManager(scene, collisionSystem, enemyManager);
const weaponSystem = new WeaponSystem(cameraManager.camera, projectileManager);
```

Cada sistema recebe só o que precisa:

- `DoorSystem` ainda não tem portas; `buildCastle` as registra nele durante a construção.
- `EnemyManager` entra na cena já, mas de dia fica invisível. O fator da noite chega depois, por `DayNightSystem`.
- `DayNightSystem` recebe a cena (para pendurar sol, hemisférica, fill e o céu) e o `enemyManager` (para `setNightFactor`). Por isso ele nasce **depois** dos inimigos.
- `KeyManager` precisa da cena (esferas no chão) e da colisão (a esfera caída vira um sólido pequeno).
- `ProjectileManager` precisa da cena, da colisão e dos inimigos (um dardo que acerta um inimigo visível o derruba).
- `WeaponSystem` precisa da câmera (de onde mirar) e do `projectileManager` (para quem entregar cada tiro).

```js
enemyManager.onEnemyDefeated = (position) => keyManager.spawnKeyAt(position);
cameraManager.setEnemyManager(enemyManager);
```

A chave só existe depois que o inimigo que a carregava some: o callback entrega a posição da morte ao `KeyManager`. `setEnemyManager` faz o corpo do inimigo barrar o jogador do mesmo jeito que uma muralha, mas só quando o inimigo está visível (de noite).

```js
const castle = buildCastle(scene, collisionSystem, doorSystem);
const environment = buildEnvironment(scene, groundPlane);
const portalSystem = new PortalSystem(castle);

collisionSystem.registerFloor(groundPlane);
collisionSystem.registerGroup(castle);
collisionSystem.registerGroup(environment);

weaponSystem.createWeaponMesh();
```

`buildCastle` (agregando `buildCastleExterior`/`buildCastleInterior`, ver [`castleExterior.md`](castleExterior.md) e [`castleInterior.md`](castleInterior.md)) constrói a geometria do castelo, registrando cada porta no `doorSystem`, e devolve o `Group` raiz. `buildEnvironment` acrescenta o fosso e o terreno ao redor, usando o `groundPlane` como referência de chão.

`new PortalSystem(castle)` vem **antes** de `registerGroup(castle)`. O portal é filho do grupo do castelo; a varredura da colisão só vê o que já está na hierarquia. Construir o portal depois do registro deixaria os pedestais sem caixa — o jogador atravessaria a pedra. Tampa, aro e disco do poço marcam `userData.noCollision` e são pulados nessa varredura (ver [`portalSystem.md`](portalSystem.md)).

`registerFloor` trata o plano do chão como sólido. `registerGroup(environment)` faz o mesmo com o que for mesh sólido no entorno. `createWeaponMesh()` só agora monta a besta e a pendura na câmera. A besta não projeta sombra; o dardo projeta depois que sai dela.

## Instruções (linhas 67-79)

```js
const instructions = new InfoBox();
instructions.addParagraph();
instructions.add('Mover: WASD ou setas direcionais');
instructions.add('Correr: Shift');
instructions.add('Pular: Espaco');
instructions.add('Olhar: Mouse');
instructions.add('Atirar: botao esquerdo ou direito do mouse');
instructions.add('Camera orbital: tecla C');
instructions.add('Chaves (debug): tecla K');
instructions.add('Dia/noite: tecla H (10:00 e 18:00)');
instructions.add('Portal: aproxime uma chave de cada pedestal');
instructions.add('Pressione qualquer tecla ou clique para comecar');
instructions.show();
```

Cria a caixa de instruções (`InfoBox`, de `libs/util/util.js`) e adiciona cada linha de texto (`.add(...)` insere um nó de texto seguido de uma quebra de linha; `.addParagraph()` sozinho só insere uma linha em branco). `.show()` anexa a caixa ao `<body>`. As três últimas linhas de comando são as deste trabalho: **K** enche (ou devolve) o inventário de cores, **H** dispara o time-lapse entre 10:00 e 18:00, e a linha do portal lembra que cada pedestal pede uma aproximação.

## Pointer lock via teclado (linhas 87-89)

```js
window.addEventListener('keydown', () => {
   if (!cameraManager.isLocked) cameraManager.lock();
});
```

Qualquer tecla pressionada tenta travar o ponteiro — mas só se ainda **não** estiver travado (`!cameraManager.isLocked`), evitando chamar `requestPointerLock()` a cada tecla durante o jogo. `cameraManager.lock()` já recusa o modo órbita (ver [`cameraManager.md`](cameraManager.md)).

## Esconder a arma durante a órbita (linha 94)

```js
cameraManager.onOrbitModeChange((isOrbitMode) => weaponSystem.setVisible(!isOrbitMode));
```

Sempre que o modo órbita mudar, a besta fica visível exatamente quando **não** se está orbitando. A mira some só por CSS (`css/T1.css`). Nem `CameraManager` nem `WeaponSystem` se conhecem além dessa linha.

## Disparo e pointer lock via mouse (linhas 104-116)

```js
renderer.domElement.addEventListener('mousedown', (event) => {
   if (!cameraManager.isLocked) {
      cameraManager.lock();
      return;
   }

   const isFireButton = event.button === MOUSE_BUTTONS.left || event.button === MOUSE_BUTTONS.right;
   if (isFireButton && cameraManager.isFirstPersonActive()) weaponSystem.fire();
});

renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());
```

Um único `mousedown` no canvas cobre dois comportamentos:

- **Se ainda não estiver travado**: o clique só inicia o jogo (`cameraManager.lock()`) e retorna sem atirar. `requestPointerLock()` é assíncrono — `isFirstPersonActive()` só fica verdadeiro num evento futuro, depois que o navegador confirma o lock.
- **Se já estiver travado**: botão esquerdo ou direito (`MOUSE_BUTTONS`) dispara, e só em primeira pessoa (não na órbita).

`contextmenu` + `preventDefault()` impede o menu do botão direito de cobrir o jogo. Esse botão também é gatilho.

## Atalhos H e K (linhas 125-129)

```js
window.addEventListener('keyup', (event) => {
   const key = event.key.toUpperCase();
   if (key === KEY_BINDINGS.toggleDebugKeys) keyManager.toggleDebugKeys();
   if (key === KEY_BINDINGS.toggleDayNight) dayNightSystem.toggle();
});
```

Mesmo caminho da tecla C da órbita: um `keyup` cru, não o `InputManager`. Segurar a tecla não repetiria o efeito a cada frame. `toUpperCase()` aceita h/H e k/K. K chama `toggleDebugKeys` (as quatro cores, ou o inventário de antes). H chama `dayNightSystem.toggle()`, que só inverte o destino do time-lapse — a animação em si acontece no loop.

## Redimensionamento da janela (linha 132)

```js
window.addEventListener('resize', () => onWindowResize(cameraManager.getActiveCamera(), renderer));
```

Quando a janela muda de tamanho, `onWindowResize` reajusta a proporção da câmera ativa e o tamanho do canvas. `getActiveCamera()` é chamado **de novo a cada resize**, não uma vez só guardado numa variável.

## Loop de renderização (linhas 137-161)

```js
const clock = new THREE.Timer();

render();
function render() {
   requestAnimationFrame(render);

   clock.update();
   const delta = clock.getDelta();
```

`THREE.Timer()` mede o tempo entre frames. `render()` começa o ciclo; `requestAnimationFrame(render)` agenda a próxima chamada antes do trabalho deste frame, sincronizado com o monitor. `clock.update()` + `getDelta()` devolvem os segundos desde a última chamada — o `delta` que deixa o movimento independente do framerate. O time-lapse de 4 segundos e a abertura da escotilha (2,2 s) usam esse mesmo `delta`.

```js
   inputManager.update();

   doorSystem.update(cameraManager.camera.position, delta);
   collisionSystem.update();

   cameraManager.update(delta, inputManager);
   rescuePlayerFromMoat(cameraManager);
   weaponSystem.update();
   projectileManager.update(delta);
   enemyManager.update(delta, cameraManager.camera);
   keyManager.update(delta, cameraManager.camera.position);
   portalSystem.update(delta, cameraManager.camera.position, keyManager);
   dayNightSystem.update(delta);

   renderer.render(scene, cameraManager.getActiveCamera());
}
```

A ordem dentro do frame faz cada sistema ver o que os anteriores já escreveram:

1. `inputManager.update()`: lê o teclado antes de quem consulta `isMovingForward()` e afins.
2. `doorSystem.update(...)`: decide abrir/fechar e escreve o ângulo nas dobradiças, com a posição do jogador **do frame anterior** (a câmera ainda não andou).
3. `collisionSystem.update()`: recalcula as caixas das portas que acabaram de girar. Precisa vir **depois** da porta e **antes** da câmera, senão o jogador testaria o ângulo antigo (ver [`collisionSystem.md`](collisionSystem.md)).
4. `cameraManager.update(delta, inputManager)`: move o jogador e resolve colisão contra essas caixas, contra os pedestais e contra os inimigos visíveis.
5. `rescuePlayerFromMoat(cameraManager)`: se o passo anterior deixou o jogador na água, devolve-o à calçada. Roda depois do movimento, com a posição já resolvida.
6. `weaponSystem.update()`: recuo e pose da besta, já com a câmera no lugar.
7. `projectileManager.update(delta)`: avança cada dardo e remove os que bateram ou passaram do alcance. Um acerto chama `onEnemyDefeated` ainda neste frame.
8. `enemyManager.update(...)`: animação, barra de vida e o fade. A opacidade que ele grava ainda usa o `nightFactor` do frame anterior.
9. `keyManager.update(...)`: aproxima o jogador das esferas no chão e recolhe a que estiver a até `KEY.pickupDistance`.
10. `portalSystem.update(...)`: com a posição nova e o inventário já atualizado, tenta pousar uma chave no pedestal mais perto e anima tampa, coluna e o pulso do contorno.
11. `dayNightSystem.update(delta)`: se H mudou o destino, avança `t` e chama `setNightFactor`. Fica **depois** dos inimigos de propósito: o fator escrito aqui é o que `checkHit` e o fade do próximo frame vão ler, e a opacidade da noite não é sobrescrita por um `update` de inimigo que ainda não viu o `t` novo. No mesmo frame em que o céu escurece, o próximo desenho já usa o fator certo, porque o `render` vem em seguida e o inimigo só volta a escrever opacidade no frame que vem.
12. `renderer.render(...)`: desenha com a câmera ativa (primeira pessoa ou orbital).
