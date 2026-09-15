# `doorSystem.js` — explicação linha a linha

Arquivo: [`T1/js/systems/doorSystem.js`](../js/systems/doorSystem.js)

`DoorSystem` decide quando cada porta registrada (o portão principal e as duas portas internas) deve abrir ou fechar, com base na distância até o jogador, e anima suavemente o ângulo das dobradiças até o valor alvo. Ele não sabe nada sobre colisão — a caixa de colisão de cada folha é responsabilidade do `CollisionSystem` (ver [`docs/collisionSystem.md`](collisionSystem.md)), conectado só pela flag `userData.isDoor` marcada em `castleHelpers.js`.

---

## Import e comentário da classe (linhas 1-11)

```js
import { DOOR } from '../config.js';

/**
 * Opens each registered French doorway when the player is close enough
 * (`isNear`) and closes it again when they walk away. Each leaf rotates
 * around its hinge in a quarter-circle (semicircular arc) toward the
 * interior of the structure.
 *
 * Collision boxes of the leaves are refreshed by CollisionSystem because
 * those meshes are tagged `userData.isDoor` and registered as moving solids.
 */
```

`DOOR`: constantes de [`config.js`](../js/config.js) — a distância padrão de gatilho, a velocidade de abertura e o ângulo máximo de abertura. O comentário já resume o comportamento (abre perto, fecha longe) e deixa explícita a divisão de responsabilidades com `CollisionSystem`.

## Construtor (linhas 12-23)

```js
export class DoorSystem {
   constructor() {
      /** @type {Array<{
       *   triggerPoint: THREE.Vector3,
       *   triggerDistance: number,
       *   isNear: boolean,
       *   isOpen: boolean,
       *   openAmount: number,
       *   leaves: Array<{hinge: THREE.Object3D, openAngle: number}>
       * }>} */
      this.doors = [];
   }
```

Uma única lista, `this.doors`, guarda o estado de **cada** porta registrada. O comentário JSDoc acima documenta a forma exata de cada item (mesmo sem TypeScript, isso ajuda o editor/IDE a autocompletar e a quem lê entender a estrutura sem precisar procurar em `registerDoor`):
- `triggerPoint`: onde medir a distância até o jogador.
- `triggerDistance`: o raio dentro do qual a porta deve abrir.
- `isNear`/`isOpen`: dois booleanos de estado (hoje sempre iguais entre si — ver `update()` abaixo).
- `openAmount`: um número entre 0 (fechada) e 1 (totalmente aberta), usado para animar suavemente.
- `leaves`: as dobradiças da porta e o ângulo de abertura de cada uma.

## `registerDoor` (linhas 25-41)

```js
   /**
    * @param {{
    *   triggerPoint: THREE.Vector3,
    *   triggerDistance?: number,
    *   leaves: Array<{hinge: THREE.Object3D, openAngle: number}>
    * }} doorway
    */
   registerDoor(doorway) {
      this.doors.push({
         triggerPoint: doorway.triggerPoint,
         triggerDistance: doorway.triggerDistance ?? DOOR.triggerDistance,
         leaves: doorway.leaves,
         isNear: false,
         isOpen: false,
         openAmount: 0,
      });
   }
```

Recebe o objeto devolvido por `helpers.createDoors(...)` (de `castleHelpers.js`) mais, opcionalmente, uma `triggerDistance` customizada — e monta o item completo que vai para `this.doors`. `doorway.triggerDistance ?? DOOR.triggerDistance`: o operador `??` (nullish coalescing) usa `doorway.triggerDistance` se ele foi passado (não é `null`/`undefined`), senão cai no valor padrão do config. É assim que o portão principal (que passa `triggerDistance: DOOR.gateTriggerDistance` explicitamente, em `castleExterior.js`) consegue ter uma distância diferente das portas internas (que não passam nada, em `castleInterior.js`, e por isso caem no padrão `DOOR.triggerDistance`). Os campos de estado (`isNear`, `isOpen`, `openAmount`) sempre começam zerados/falsos — toda porta nasce fechada.

## `update(playerPosition, delta)` (linhas 43-67)

```js
   /**
    * `isNear` is the boolean that decides whether the player is on the way
    * to (or standing at) this doorway.
    *
    * @param {THREE.Vector3} playerPosition
    * @param {number} delta
    */
   update(playerPosition, delta = 1 / 60) {
```

Chamado uma vez por frame a partir de [`main.js`](../js/main.js) (`doorSystem.update(cameraManager.camera.position, delta)`). O parâmetro `delta` tem um valor padrão (`1/60`, ou seja, "assuma 60 FPS") só como rede de segurança, caso a função seja chamada sem esse argumento em algum outro contexto — na prática, `main.js` sempre passa o `delta` real do relógio.

```js
      for (let i = 0; i < this.doors.length; i++) {
         const door = this.doors[i];
         const dx = playerPosition.x - door.triggerPoint.x;
         const dz = playerPosition.z - door.triggerPoint.z;
         door.isNear = dx * dx + dz * dz <= door.triggerDistance * door.triggerDistance;
         door.isOpen = door.isNear;
```

Para cada porta registrada:
- `dx`/`dz`: a diferença de posição entre o jogador e o ponto de gatilho da porta, **só em X e Z** (a altura/Y é ignorada de propósito — não importa se o jogador está no andar de cima ou embaixo, só a distância horizontal conta).
- `dx * dx + dz * dz <= door.triggerDistance * door.triggerDistance`: compara o **quadrado** da distância com o quadrado do raio de gatilho, em vez de tirar a raiz quadrada (`Math.sqrt`) para comparar as distâncias diretamente. Matematicamente equivalente (para números não-negativos, `a² ≤ b² ⟺ a ≤ b`), mas evita uma operação de raiz quadrada — desnecessária aqui, já que só o resultado booleano (dentro/fora do raio) importa, nunca a distância exata.
- `door.isOpen = door.isNear`: hoje esses dois campos são sempre sincronizados (não há nenhum atraso ou lógica extra entre "estar perto" e "estar aberta") — são mantidos como campos separados no estado por clareza semântica (um representa a causa, o outro o efeito), mesmo sendo redundantes no comportamento atual.

```js
         const target = door.isNear ? 1 : 0;
         const t = 1 - Math.exp(-DOOR.openSpeed * delta);
         door.openAmount += (target - door.openAmount) * t;
```

Esta é a parte que faz a porta abrir/fechar **suavemente**, em vez de pular instantaneamente entre 0 e 1:
- `target`: o valor para onde `openAmount` deveria estar indo — `1` (aberta) se perto, `0` (fechada) se longe.
- `t = 1 - Math.exp(-DOOR.openSpeed * delta)`: a fração do caminho até o alvo que será percorrida **neste frame**. Essa é a fórmula clássica de interpolação exponencial (*exponential smoothing/lerp*, também chamada de "frame-rate independent damping"): `Math.exp(-k * delta)` decai de 1 (quando `delta = 0`) até 0 (conforme `delta` cresce), então `1 - exp(...)` cresce de 0 até 1 — quanto maior `DOOR.openSpeed` (a constante `k`), mais rápido `t` se aproxima de 1, e mais rápido a porta reage. O `delta` (tempo real decorrido) garante que a velocidade de abertura seja a mesma independente do framerate do computador — sem ele, um PC mais rápido (mais frames por segundo, `delta` menor a cada chamada) faria a porta abrir mais devagar em tempo real que um PC mais lento, se `t` fosse uma fração fixa por frame em vez de calculada assim.
- `door.openAmount += (target - door.openAmount) * t`: a fórmula de interpolação em si — anda uma fração `t` da distância que falta (`target - openAmount`) na direção do alvo. Isso produz o efeito característico de "desacelerar conforme se aproxima do alvo" (quanto mais perto de `target`, menor `target - openAmount`, menor o passo) — nunca chega **exatamente** a 0 ou 1 em tempo finito (matematicamente, uma exponencial só se aproxima assintoticamente), mas na prática, após poucos frames, a diferença fica imperceptivelmente pequena.

```js
         for (let j = 0; j < door.leaves.length; j++) {
            const leaf = door.leaves[j];
            leaf.hinge.rotation.y = leaf.openAngle * door.openAmount;
         }
      }
   }
}
```

Por fim, aplica esse `openAmount` (um número entre ~0 e ~1) ao ângulo real de cada dobradiça: `leaf.openAngle` é o ângulo máximo de abertura daquela folha especificamente (lembrando de `createDoors`, em `castleHelpers.js`: a folha esquerda tem `openAngle` positivo, a direita tem o mesmo valor **negativo**, para abrirem em sentidos opostos) — multiplicado por `openAmount`, o resultado vai suavemente de `0` (fechada, ângulo zero) até `leaf.openAngle` (totalmente aberta). Isso é repetido para cada folha da porta (duas, no caso das portas de batente duplo usadas aqui).

Note que esta função **só escreve** `hinge.rotation.y` — ela não recalcula nenhuma matriz de transformação (`updateMatrixWorld`) nem sabe que existe uma caixa de colisão associada. É exatamente essa separação de responsabilidades que motivou a explicação em [`docs/collisionSystem.md`](collisionSystem.md) sobre por que `CollisionSystem.update()` precisa chamar `updateWorldMatrix` manualmente antes de medir a caixa da porta a cada frame.
