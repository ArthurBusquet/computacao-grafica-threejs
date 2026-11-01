# `collisionSystem.js` — explicação linha a linha

Arquivo: [`T2/js/systems/collisionSystem.js`](../js/systems/collisionSystem.js)

`CollisionSystem` é o único lugar do projeto responsável por toda consulta de colisão do jogo: o jogador deslizar ao longo de paredes, subir escadas como se fossem uma rampa, cair suavemente para um nível mais baixo, pular (um arco de gravidade que ainda assim pousa nesse mesmo chão), e projéteis desaparecerem ao acertar algo. Tudo é feito com _bounding boxes_ (`THREE.Box3` + `intersectsBox`), na mesma linha do padrão usado em `examples/exampleCollision.js`.

---

## Imports e vetores reutilizáveis (linhas 1-8)

```js
import * as THREE from "three";
import { PLAYER, WEAPON } from "../config.js";

// Reused every query so no garbage is created per frame.
const PLAYER_BOX = new THREE.Box3();
const PROJECTILE_BOX = new THREE.Box3();
const PROJECTILE_SIZE = new THREE.Vector3();
const ALLOWED_MOVEMENT = new THREE.Vector3();
```

- `THREE`: usado aqui para `Box3` (caixa alinhada aos eixos, "AABB") e `Vector3`.
- `PLAYER`, `WEAPON`: constantes de [`config.js`](../js/config.js) — dimensões/velocidades do jogador e o raio do projétil.
- As quatro constantes `PLAYER_BOX`, `PROJECTILE_BOX`, `PROJECTILE_SIZE` e `ALLOWED_MOVEMENT` são criadas **uma única vez**, no nível do módulo (fora da classe), e reaproveitadas a cada chamada dos métodos abaixo. Isso evita alocar objetos novos a cada frame (potencialmente dezenas de vezes por frame, já que cada checagem de colisão testa uma caixa contra a lista inteira de sólidos) — o mesmo padrão de otimização usado em `PointerLockControls.js` (`_vector`/`_euler`) e em `weaponSystem.js` (`MUZZLE_WORLD_POSITION`/`FIRE_DIRECTION`).

## Comentário da classe (linhas 10-18)

Resume o papel da classe e a técnica usada (bounding boxes) e explica uma decisão de desempenho importante: como o castelo é estático (nada dele se move), a caixa de cada mesh é calculada **uma vez**, no momento do registro — só as portas (que giram) precisam ter sua caixa recalculada a cada frame.

## Construtor (linhas 19-41)

```js
export class CollisionSystem {
   /** @param {THREE.Scene} scene */
   constructor(scene) {
      this.scene = scene;

      this.solids = [];

      this.solidMeshes = [];

      this.movingSolids = [];
   }
```

- `this.scene`: guardado, mas hoje não é usado por nenhum método da classe (fica disponível para uso futuro, ex.: se algum dia for preciso adicionar algo diretamente à cena a partir daqui).
- `this.solids`: lista principal — cada item é `{ mesh, box }`, ou seja, um mesh registrado junto com sua `Box3` já calculada. Paredes, chão e degraus entram todos aqui, sem distinção de tipo; o comentário da própria classe explica por quê: uma caixa bloqueia horizontalmente e sustenta verticalmente do mesmo jeito — o que diferencia um "degrau" de uma "parede" é só a altura da caixa, tratada por `PLAYER.stepHeight` (não por uma flag de tipo).
- `this.solidMeshes`: lista paralela contendo só os meshes (sem a caixa), usada para checagens rápidas de "esse mesh já foi registrado?" via `includes`/`indexOf`, sem precisar percorrer `solids` comparando `.mesh`.
- `this.movingSolids`: subconjunto de `solids` cujos meshes se movem (as portas). É sobre esses que `update()` vai recalcular a caixa a cada frame.

## `update()` (linhas 43-50)

```js
   /** Call once per frame, before the player and projectiles are updated. */
   update() {
      for (let i = 0; i < this.movingSolids.length; i++) {
         const solid = this.movingSolids[i];
         solid.mesh.updateWorldMatrix(true, true, true);
         solid.box.setFromObject(solid.mesh);
      }
   }
```

Chamado uma vez por frame, **antes** de mover o jogador ou os projéteis (ver a ordem em [`main.js`](../js/main.js): `doorSystem.update(...)` → `collisionSystem.update()` → `cameraManager.update(...)` → `projectileManager.update(...)`), para garantir que as caixas das portas já estejam atualizadas com o ângulo de abertura mais recente antes de qualquer teste de colisão naquele frame.

Para cada porta:

- `solid.mesh.updateWorldMatrix(true, true, true)`: força o recálculo da matriz de transformação mundial do mesh (e da sua hierarquia acima/abaixo, pelos três parâmetros `true`), já que a porta gira ao redor de uma dobradiça (um `THREE.Group` pai) e sua posição/rotação no mundo mudou desde o frame anterior.
- `solid.box.setFromObject(solid.mesh)`: recalcula a `Box3` a partir da geometria do mesh já transformada, substituindo a caixa antiga pela caixa correta para o ângulo atual da porta.

As paredes, chão e escadas — que nunca se movem — **não** passam por esse recálculo; a caixa calculada uma vez no registro continua válida para sempre, economizando um recálculo caro (`setFromObject` percorre todos os vértices da geometria) que seria desperdiçado em objetos estáticos.

---

## Registro de mundo (linhas 52-109)

### `registerSolid(mesh)` (linhas 56-67)

```js
   registerSolid(mesh) {
      if (!mesh || this.solidMeshes.includes(mesh)) return;

      mesh.updateWorldMatrix(true, true, true);
      this.solids.push({ mesh, box: new THREE.Box3().setFromObject(mesh) });
      this.solidMeshes.push(mesh);
   }
```

Registra um mesh estático (parede, piso, degrau, etc.):

- `if (!mesh || this.solidMeshes.includes(mesh)) return;`: guarda contra `mesh` nulo/indefinido e contra registro duplicado (se o mesmo mesh já está na lista, não faz nada).
- `mesh.updateWorldMatrix(true, true, true)`: garante que a matriz mundial do mesh esteja atualizada antes de medir sua caixa (importante para meshes recém-criados/adicionados, cuja matriz pode não ter sido recalculada ainda).
- `new THREE.Box3().setFromObject(mesh)`: cria a _bounding box_ do mesh no espaço do mundo, calculada **uma única vez** aqui.
- Adiciona o par `{ mesh, box }` em `solids` e o mesh isolado em `solidMeshes` (a lista paralela usada para a checagem de duplicidade acima).

### `registerMovingSolid(mesh)` (linhas 69-74)

```js
   registerMovingSolid(mesh) {
      if (!mesh || this.solidMeshes.includes(mesh)) return;

      this.registerSolid(mesh);
      this.movingSolids.push(this.solids[this.solids.length - 1]);
   }
```

Mesma checagem de guarda, depois delega para `registerSolid` (que já faz push em `solids`/`solidMeshes`), e por fim pega **o último item adicionado** (`this.solids[this.solids.length - 1]`, que é exatamente o par recém-criado) e também o coloca em `movingSolids`, para que `update()` passe a recalcular sua caixa todo frame.

### `registerGroup(group)` (linhas 76-85)

```js
   registerGroup(group) {
      if (!group) return;

      group.updateWorldMatrix(true, true, true);
      group.traverse((child) => {
         if (!child.isMesh || child.userData.noCollision) return;
         if (child.userData.isDoor) this.registerMovingSolid(child);
         else this.registerSolid(child);
      });
   }
```

Forma prática de registrar o castelo inteiro de uma vez (usado em `main.js` como `collisionSystem.registerGroup(castle)`):

- Atualiza a matriz mundial do grupo inteiro primeiro.
- `group.traverse(...)`: percorre recursivamente **todos** os descendentes do grupo (inclui grupos aninhados, como as dobradiças das portas).
- `if (!child.isMesh || child.userData.noCollision) return;`: ignora qualquer nó que não seja um `Mesh` (ex.: os `Group` das dobradiças em si) e qualquer mesh marcado explicitamente com `userData.noCollision` (uma forma de opt-out para peças puramente decorativas, caso surjam).
- `if (child.userData.isDoor) this.registerMovingSolid(child); else this.registerSolid(child);`: decide automaticamente se cada mesh é estático ou móvel checando a flag `userData.isDoor` — que é justamente a mesma flag definida em `castleHelpers.js`, em `createDoors()`, nas folhas da porta (`leftLeaf.userData.isDoor = true` / `rightLeaf.userData.isDoor = true`). Assim, o autor da geometria só precisa marcar "isso é uma porta" uma vez, na criação, e o sistema de colisão já sabe tratá-la como móvel sem nenhuma lista manual.

### `unregisterSolid(mesh)` (linhas 87-97)

```js
   /** Removes a mesh from the system entirely. */
   unregisterSolid(mesh) {
      const index = this.solidMeshes.indexOf(mesh);
      if (index === -1) return;

      const [solid] = this.solids.splice(index, 1);
      this.solidMeshes.splice(index, 1);

      const movingIndex = this.movingSolids.indexOf(solid);
      if (movingIndex !== -1) this.movingSolids.splice(movingIndex, 1);
   }
```

Remove um mesh das três listas:

- Acha o índice em `solidMeshes`; se não existir (`-1`), não faz nada.
- `this.solids.splice(index, 1)`: remove o par `{mesh, box}` de `solids` nesse mesmo índice (as duas listas são mantidas sempre na mesma ordem/posição) — `splice` devolve um array com o item removido, e `const [solid] = ...` desestrutura para pegar esse item diretamente.
- Remove também de `solidMeshes`, no mesmo índice.
- Por fim, se esse `solid` também estava em `movingSolids` (era uma porta), remove de lá também.

Não há nenhum código no projeto que chame `unregisterSolid` hoje — é uma peça de API pronta para um uso futuro (por exemplo, destruir um objeto do cenário).

### Apelidos semânticos (linhas 99-109)

```js
   registerWall(mesh) {
      this.registerSolid(mesh);
   }

   registerFloor(mesh) {
      this.registerSolid(mesh);
   }

   registerStairs(mesh) {
      this.registerSolid(mesh);
   }
```

Três métodos que **não fazem nada de diferente** de `registerSolid` — são só nomes mais descritivos para quem está chamando (`registerFloor(groundPlane)` em `main.js`, por exemplo, é mais legível que `registerSolid(groundPlane)`). Tecnicamente redundantes, mas documentam a intenção de quem registra cada mesh, já que — como o comentário da classe explica — para o sistema de colisão parede/piso/degrau são todos, internamente, a mesma coisa: uma caixa.

---

## Colisão do jogador (linhas 111-170)

### `_updatePlayerBox(position, offsetX, offsetZ)` (linhas 115-131)

```js
   _updatePlayerBox(position, offsetX = 0, offsetZ = 0) {
      const x = position.x + offsetX;
      const z = position.z + offsetZ;
      const feetY = position.y - PLAYER.height;

      PLAYER_BOX.min.set(x - PLAYER.radius, feetY + PLAYER.stepHeight, z - PLAYER.radius);
      PLAYER_BOX.max.set(x + PLAYER.radius, position.y, z + PLAYER.radius);
   }
```

Recalcula (no lugar, mutando `PLAYER_BOX`) a caixa que representa o jogador **testado numa posição hipotética**: a posição real da câmera (`position`, que é o ponto dos olhos) deslocada por `offsetX`/`offsetZ` — usado para testar "e se eu me mover só em X?" sem de fato mover a câmera.

- `x`/`z`: a posição candidata horizontal.
- `feetY = position.y - PLAYER.height`: como `position` é a altura dos **olhos**, subtrai a altura do jogador (`PLAYER.height`) para achar a altura dos **pés**.
- `PLAYER_BOX.min`: canto inferior da caixa. Repare que a altura mínima **não** é `feetY`, e sim `feetY + PLAYER.stepHeight` — ou seja, a caixa de colisão horizontal começa um pouco **acima** dos pés (na altura de um degrau, `PLAYER.stepHeight`). Isso é proposital e está documentado no comentário do método: qualquer obstáculo mais baixo que um degrau passa "por baixo" dessa caixa e não bloqueia o movimento horizontal — subir nele é responsabilidade de `resolveFalling`/`_findSupportY`, não desta função. Nos eixos X/Z, a caixa vai de `x - PLAYER.radius` até `x + PLAYER.radius` (o "corpo" cilíndrico do jogador, aproximado por uma caixa quadrada de lado `2 * PLAYER.radius`).
- `PLAYER_BOX.max`: canto superior — mesma extensão em X/Z, e em Y vai até `position.y` (a altura dos olhos, o topo do jogador).

### `_collidesAt(position, offsetX, offsetZ)` (linhas 133-141)

```js
   _collidesAt(position, offsetX, offsetZ) {
      this._updatePlayerBox(position, offsetX, offsetZ);

      for (let i = 0; i < this.solids.length; i++) {
         if (this.solids[i].box.intersectsBox(PLAYER_BOX)) return true;
      }
      return false;
   }
```

Pergunta booleana: "a caixa do jogador, deslocada por `offsetX`/`offsetZ`, encosta em algum sólido registrado?" Primeiro atualiza `PLAYER_BOX` para essa posição hipotética, depois percorre `this.solids` chamando `intersectsBox` (método nativo do `THREE.Box3` que testa sobreposição de duas caixas alinhadas aos eixos) em cada um. Retorna assim que achar a primeira colisão (`return true` sai do loop imediatamente); se percorrer tudo sem achar nada, retorna `false`.

### `resolvePlayerMovement(player, desiredMovement)` (linhas 143-170)

```js
   resolvePlayerMovement(player, desiredMovement) {
      ALLOWED_MOVEMENT.set(0, 0, 0);

      if (desiredMovement.x !== 0 && !this._collidesAt(player.position, desiredMovement.x, 0)) {
         ALLOWED_MOVEMENT.x = desiredMovement.x;
      }

      if (
         desiredMovement.z !== 0 &&
         !this._collidesAt(player.position, ALLOWED_MOVEMENT.x, desiredMovement.z)
      ) {
         ALLOWED_MOVEMENT.z = desiredMovement.z;
      }

      return ALLOWED_MOVEMENT;
   }
```

É o método público chamado pelo `CameraManager` a cada frame (`this.collisionSystem.resolvePlayerMovement(this.camera, this.desiredMovement)`) para descobrir quanto do movimento que o jogador _tentou_ fazer é realmente permitido. A técnica — testar X e Z **separadamente** — é o que faz o jogador "deslizar" ao longo de uma parede em vez de travar/parar de repente:

1. `ALLOWED_MOVEMENT.set(0, 0, 0)`: zera o vetor de resultado (reaproveitado do módulo) antes de calcular.
2. **Teste do eixo X**: se o jogador tentou se mover em X (`desiredMovement.x !== 0`) e a caixa dele, deslocada só nesse eixo (`offsetX = desiredMovement.x, offsetZ = 0`), **não** colide com nada, então esse movimento em X é aprovado (`ALLOWED_MOVEMENT.x = desiredMovement.x`). Se colidisse, `ALLOWED_MOVEMENT.x` permanece `0` (o movimento em X é simplesmente descartado).
3. **Teste do eixo Z**: mesma lógica, mas testando a caixa deslocada por `(ALLOWED_MOVEMENT.x, desiredMovement.z)` — ou seja, **já considerando o X aprovado no passo anterior**, não o X original. O comentário do método explica por quê: se testasse Z isoladamente a partir da posição original (ignorando o X já aprovado), o jogador poderia atravessar um canto — por exemplo, X aprovado o levaria para dentro de uma quina, e testar Z "a partir de fora" não veria essa quina. Testar com o X já aplicado garante que a checagem de Z aconteça a partir de onde o jogador _realmente_ vai estar depois do X.
4. Retorna `ALLOWED_MOVEMENT`, que pode ter só o X, só o Z, os dois, ou nenhum dos dois preenchidos — é exatamente esse vetor que o `CameraManager` soma de volta à posição da câmera (depois de tê-la restaurado para antes do movimento "livre").

---

## Subir/descer suavemente (linhas 172-237)

### `_findSupportY(position)` (linhas 172-207)

```js
   _findSupportY(position) {
      const feetY = position.y - PLAYER.height;
      const highestReachableY = feetY + PLAYER.stepHeight;
      const r = PLAYER.supportRadius;
      const minX = position.x - r;
      const maxX = position.x + r;
      const minZ = position.z - r;
      const maxZ = position.z + r;

      let supportY = null;

      for (let i = 0; i < this.solids.length; i++) {
         const box = this.solids[i].box;

         if (box.max.y > highestReachableY) continue;
         if (box.max.x < minX || box.min.x > maxX) continue;
         if (box.max.z < minZ || box.min.z > maxZ) continue;

         if (supportY === null || box.max.y > supportY) supportY = box.max.y;
      }

      return supportY;
   }
```

Responde: "qual é a altura do chão/degrau bem debaixo dos pés do jogador agora?" — devolvendo `null` se não houver nada sob os pés dentro do alcance permitido (ex.: o jogador andou para fora de uma borda).

- `feetY`/`highestReachableY`: altura dos pés e, a partir dela, a altura máxima que ainda conta como "alcançável num passo" (pés + `PLAYER.stepHeight`) — qualquer superfície mais alta que isso não pode ser "subida" automaticamente (seria uma parede de verdade, não um degrau).
- `r = PLAYER.supportRadius` e `minX`/`maxX`/`minZ`/`maxZ`: define um pequeno quadrado horizontal centrado nos pés do jogador (menor que o raio de colisão do corpo, `PLAYER.radius`, usado só para achar o que está "embaixo dos pés", não para bloquear andar) usado para saber se uma caixa está sob esse quadrado.
- O laço percorre **todos** os sólidos registrados e usa três `continue` (guard clauses) para descartar rapidamente os que não servem:
  - `box.max.y > highestReachableY`: o topo dessa caixa é mais alto do que o jogador conseguiria alcançar de onde está — não é candidata a apoio agora (é um obstáculo, não um degrau alcançável).
  - `box.max.x < minX || box.min.x > maxX`: a caixa não se sobrepõe ao quadrado dos pés no eixo X.
  - `box.max.z < minZ || box.min.z > maxZ`: idem para Z.
- Se a caixa sobreviveu aos três `continue`, ela é uma candidata válida de apoio; `if (supportY === null || box.max.y > supportY) supportY = box.max.y;` mantém sempre a **mais alta** entre todas as candidatas (o topo de uma caixa mais baixa, por baixo de outra mais alta e alcançável, não deveria "vencer" — o jogador fica de pé na superfície mais alta que consegue alcançar).
- Devolve `supportY` (um número) ou `null` se nenhuma caixa qualificou.

O comentário do método (linhas 172-181 no código-fonte) explica uma decisão de design importante: em vez de lançar um raio para baixo (a abordagem "óbvia"), reaproveita-se o mesmo tipo de teste por caixas do bloqueio horizontal. Isso evita uma contradição sutil entre os dois sistemas — uma caixa baixa o suficiente para servir de apoio (degrau) também precisa ser baixa o suficiente para **não** bloquear horizontalmente, e vice-versa; com um raio único, a costura entre dois degraus vizinhos poderia deixar o raio "escapar" entre eles e derrubar o jogador.

### `resolveFalling(player, delta)` (linhas 209-237)

```js
   resolveFalling(player, delta) {
      const supportY = this._findSupportY(player.position);
      if (supportY === null) return;

      const targetY = supportY + PLAYER.height;
      const difference = targetY - player.position.y;

      // Already resting: snap exactly, so it doesn't jitter around the target.
      if (Math.abs(difference) < 0.001) {
         player.position.y = targetY;
         return;
      }

      const speed = difference > 0 ? PLAYER.climbSpeed : PLAYER.fallSpeed;
      const stepAmount = speed * delta;

      if (Math.abs(difference) <= stepAmount) player.position.y = targetY;
      else player.position.y += Math.sign(difference) * stepAmount;
   }
```

Chamado a cada frame pelo `CameraManager`, **depois** de resolver o movimento horizontal — ajusta a altura (Y) da câmera na direção do chão/degrau que está por baixo dela, mas nunca de uma vez só, o que é o que dá a sensação de subir escadas como rampa e cair suavemente de uma borda, em vez de teleportar.

- `supportY = this._findSupportY(player.position)`: pergunta onde está o apoio agora.
- `if (supportY === null) return;`: se não há absolutamente nada sob os pés (situação rara, já que normalmente há sempre o chão base), não faz nada nesse frame.
- `targetY = supportY + PLAYER.height`: a altura dos **olhos** que corresponderia a estar em pé exatamente sobre esse apoio (soma de volta a altura do jogador, já que `supportY` é a altura do _topo do degrau/chão_, não a dos olhos).
- `difference = targetY - player.position.y`: quanto falta subir (positivo) ou descer (negativo) para chegar lá.
- **Caso já esteja no lugar** (`Math.abs(difference) < 0.001`): "encaixa" a posição exatamente em `targetY` e sai. O comentário explica o motivo: sem esse encaixe exato, o jogador ficaria oscilando (_jitter_) para cima e para baixo em torno do alvo indefinidamente, porque o passo de movimento abaixo nunca chegaria a zero exatamente.
- **Caso contrário**, decide a velocidade: `climbSpeed` (subir) se `difference > 0` (o alvo está acima — precisa subir), ou `fallSpeed` (descer) se está abaixo — dois valores diferentes em `config.js` (`climbSpeed: 9`, `fallSpeed: 12`), permitindo que cair seja mais rápido que subir, por exemplo.
- `stepAmount = speed * delta`: quanto essa velocidade permite avançar neste frame específico (independente do framerate, graças ao `delta`).
- **Última decisão**: se o passo calculado (`stepAmount`) já é maior ou igual à distância que falta (`Math.abs(difference) <= stepAmount`), chegar no alvo de uma vez é seguro (não faria sentido "ultrapassar" o alvo e ficar oscilando) — encaixa exatamente em `targetY`. Caso contrário, avança só uma fração: `player.position.y += Math.sign(difference) * stepAmount` — `Math.sign(difference)` dá a direção (+1 subindo, -1 descendo) e `stepAmount` a magnitude, exatamente o comportamento de interpolação gradual pedido pelo enunciado do trabalho (nem sumir de um bloco alto e reaparecer embaixo, nem sobressaltos ao subir escadas).

A versão atual do método também guarda contra subir a cabeça contra um teto baixo ao escalar um degrau (`if (difference > 0 && this._headBlockedAt(player.position, nextY)) return;`, logo antes de aplicar `nextY`) — o mesmo `_headBlockedAt` reaproveitado por `resolveJump()` abaixo, para o mesmo tipo de situação durante a subida de um salto.

---

## Pular

Diferente de `resolveFalling` (passivo: sempre tenta "encaixar" a altura no apoio mais próximo), um salto é uma ação **ativa** que o jogador inicia e que precisa, por um tempo, ignorar esse encaixe - senão a tentativa de subir seria imediatamente cancelada pela própria lógica de "cair/subir suave" tentando trazer o jogador de volta ao chão. Por isso o salto vive num par de métodos deliberadamente separado de `resolveFalling`, e `CameraManager.update()` chama exatamente um dos dois por frame, nunca os dois (ver [`docs/cameraManager.md`](cameraManager.md)).

### `isGrounded(position)`

```js
   isGrounded(position) {
      const supportY = this._findSupportY(position);
      if (supportY === null) return false;

      return Math.abs(position.y - (supportY + PLAYER.height)) < 0.05;
   }
```

Pergunta booleana: "o jogador está parado em cima de um apoio agora?" — a condição que `CameraManager.jump()` checa antes de permitir um salto (sem ela, seria possível pular no meio de uma queda, ou pular de novo no ar). Reaproveita exatamente a mesma consulta de apoio que `resolveFalling` usa (`_findSupportY`): se não há apoio nenhum (`supportY === null`), não está no chão; se há, compara a altura dos olhos atual com a altura "de descanso" sobre esse apoio (`supportY + PLAYER.height`) - uma tolerância de `0.05` m absorve o pequeno resíduo que `resolveFalling` deixa enquanto ainda está se encaixando suavemente (ver o "já está no lugar" de `resolveFalling`, que usa uma tolerância ainda menor, `0.001`, para o próprio encaixe).

### `resolveJump(player, verticalVelocity, delta)`

```js
   resolveJump(player, verticalVelocity, delta) {
      const velocity = verticalVelocity - PLAYER.gravity * delta;
      const nextY = player.position.y + velocity * delta;

      // Rising into a ceiling: stop the ascent here, same guard
      // resolveFalling() uses when climbing a step into one.
      if (velocity > 0 && this._headBlockedAt(player.position, nextY)) {
         return { verticalVelocity: 0, landed: false };
      }

      player.position.y = nextY;

      // Only test for landing on the way down - while still rising there is
      // nothing to land on yet (the player just left whatever they jumped
      // from, which would otherwise immediately "catch" them at liftoff).
      if (velocity <= 0) {
         const groundY = this.findGroundY(player.position.x, player.position.z, player.position.y);
         const feetY = player.position.y - PLAYER.height;

         if (groundY !== null && feetY <= groundY) {
            player.position.y = groundY + PLAYER.height;
            return { verticalVelocity: 0, landed: true };
         }
      }

      return { verticalVelocity: velocity, landed: false };
   }
```

Chamado a cada frame por `CameraManager.update()` **enquanto** `isJumping` estiver ligado, em vez de `resolveFalling`. Avança um arco de física simples (não as mesmas constantes de "subir como rampa"):

1. `velocity = verticalVelocity - PLAYER.gravity * delta`: integra a gravidade (`config.js`, `PLAYER.gravity`) na velocidade vertical recebida - a gravidade sempre reduz a velocidade (puxa para baixo), tanto durante a subida (desacelerando) quanto na queda (acelerando).
2. `nextY = player.position.y + velocity * delta`: a altura candidata para este frame, a partir dessa velocidade já atualizada (integração de Euler semi-implícita, o mesmo tipo de técnica usada em qualquer física simples baseada em passos discretos).
3. **Guarda de teto**: `if (velocity > 0 && this._headBlockedAt(...))` - só é relevante **subindo** (`velocity > 0`); se a cabeça bateria em algo ao subir até `nextY`, a subida é cancelada ali mesmo (`verticalVelocity: 0`, sem aplicar `nextY`), em vez de atravessar o teto. Reaproveita `_headBlockedAt`, o mesmo método privado usado por `resolveFalling` para o caso análogo ao escalar um degrau.
4. Se passou a guarda, `player.position.y = nextY` aplica de fato a nova altura.
5. **Teste de pouso, só na descida** (`if (velocity <= 0)`): a checagem de pouso só roda depois do ápice do salto (quando a velocidade já cruzou para zero/negativa). Isso é proposital - testar durante a subida encontraria imediatamente o próprio chão de onde o jogador acabou de saltar (`feetY <= groundY` já seria verdade no instante do impulso) e "pousaria" antes mesmo do salto decolar, cancelando-o no primeiro frame.
6. `groundY = this.findGroundY(x, z, maxY)`: reaproveita a consulta já usada para apoiar itens soltos (ver a seção "Dropped-item placement" abaixo) - diferente de `_findSupportY`, não é limitada a um degrau de altura, então funciona corretamente mesmo depois de uma subida bem maior que `PLAYER.stepHeight`. `maxY` é a altura dos olhos já atualizada neste frame, descartando qualquer superfície acima dela (que não poderia ser "o chão abaixo" de qualquer forma).
7. **Pousou**: se existe um `groundY` e os pés (`feetY = player.position.y - PLAYER.height`) já alcançaram ou passaram essa altura, encaixa a posição exatamente em cima dela (`groundY + PLAYER.height`, mesmo cálculo de `resolveFalling`) e devolve `landed: true` - é esse sinal que `CameraManager.update()` usa para desligar `isJumping` e voltar a usar `resolveFalling` no frame seguinte.
8. Caso nenhuma das duas condições de parada (teto ou pouso) se aplique, devolve só a velocidade atualizada (`landed: false`) para `CameraManager` guardar e passar de novo no próximo frame, continuando o mesmo arco.

---

## Colisão de projéteis (linhas 239-257)

### `checkProjectileCollision(projectileMesh)` (linhas 243-257)

```js
   checkProjectileCollision(projectileMesh) {
      const diameter = WEAPON.projectileRadius * 2;
      PROJECTILE_SIZE.set(diameter, diameter, diameter);
      PROJECTILE_BOX.setFromCenterAndSize(projectileMesh.position, PROJECTILE_SIZE);

      for (let i = 0; i < this.solids.length; i++) {
         if (this.solids[i].box.intersectsBox(PROJECTILE_BOX)) return true;
      }
      return false;
   }
```

Chamado pelo `ProjectileManager` a cada frame, para cada projétil ativo, para saber se ele deve ser removido por ter acertado algo:

- `diameter = WEAPON.projectileRadius * 2`: o projétil é uma esfera; para representá-la como uma caixa de colisão simples, usa-se um cubo cujo lado é o **diâmetro** da esfera (uma aproximação conservadora — mais simples e barata que testar esfera-contra-caixa de verdade).
- `PROJECTILE_SIZE.set(diameter, diameter, diameter)`: define esse cubo (mesmo tamanho nos três eixos).
- `PROJECTILE_BOX.setFromCenterAndSize(projectileMesh.position, PROJECTILE_SIZE)`: monta a caixa centrada na posição atual do projétil, com o tamanho calculado — diferente de `PLAYER_BOX` (que é montada manualmente via `min`/`max`), aqui é usado o método pronto `setFromCenterAndSize` do `Box3`, mais direto para esse caso (caixa simétrica ao redor de um ponto).
- O laço é idêntico em espírito ao de `_collidesAt`: percorre todos os sólidos e retorna `true` assim que achar uma sobreposição, ou `false` se nenhum sólido tocar o projétil.

O valor de retorno (`boolean`) é usado por `ProjectileManager.update()` (junto com a checagem de distância máxima) para decidir se aquele projétil deve ser removido da cena naquele frame.
