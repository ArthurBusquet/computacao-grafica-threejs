# `castleHelpers.js` — explicação linha a linha

Arquivo: [`T2/js/world/castleHelpers.js`](../js/world/castleHelpers.js)

Este arquivo não modela nada do castelo diretamente — ele só fabrica **funções de conveniência** para criar primitivas (caixas, cilindros, cones, planos, escadas e portas), todas já configuradas para adicionar o mesh criado ao grupo certo. Quem de fato desenha o castelo são [`castleExterior.js`](../js/world/castleExterior.js) e [`castleInterior.js`](../js/world/castleInterior.js), que chamam essas funções repetidamente.

Toda primitiva passa por `addMesh` (linhas 165-170) antes de entrar no grupo. Essa função liga `castShadow` e `receiveShadow`. A direcional que lê essas duas flags — sol às 10:00, lua às 18:00 — está em [`dayNightSystem.md`](dayNightSystem.md).

---

## Imports e JSDoc do módulo (linhas 1-11)

```js
import * as THREE from 'three';
import { STAIR, DOOR } from '../config.js';

/**
 * Reusable primitive helpers for the castle blockout. All geometry is
 * created from THREE primitives and parented to the given group (typically
 * the castle root), which is already in the scene.
 *
 * @param {THREE.Object3D} parent
 */
export function createHelpers(parent) {
```

- `THREE`: para todas as geometrias primitivas (`BoxGeometry`, `CylinderGeometry`, `ConeGeometry`, `PlaneGeometry`) e para `Group`/`Vector3`.
- `STAIR`, `DOOR`: constantes de [`config.js`](../js/config.js) (proporção padrão de degraus e configuração das portas).
- `createHelpers(parent)` **não é uma classe** — é uma _factory function_ que recebe o grupo pai (`parent`, normalmente o grupo raiz do castelo) e devolve um objeto com várias funções internas. Essa é a razão de ser do arquivo: em vez de cada função de criação precisar receber `parent` como argumento toda vez que é chamada, ela é capturada uma única vez por _closure_ (fecho léxico) — todas as funções internas "lembram" do `parent` recebido aqui, sem precisar repeti-lo em cada chamada de `helpers.createBlock(...)`.

## `createBlock` (linhas 16-20)

```js
function createBlock(width, height, depth, x, y, z, material) {
   const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
   mesh.position.set(x, y, z);
   return addMesh(mesh);
}
```

A primitiva mais usada em todo o castelo. Cria uma caixa (`BoxGeometry`) com as dimensões dadas, posiciona seu **centro** em `(x, y, z)` e a entrega a `addMesh`, que liga a sombra e a pendura no `parent`. Devolve o `mesh`, para quem chamou poder ajustá-lo depois — por exemplo `segment.rotation.y` nos trechos do parapeito redondo, em `castleExterior.js`. A laje dos prédios internos é um bloco plano; não há rotação de telhado de duas águas.

O comentário acima (linha 13) documenta uma convenção usada em **todo** o resto do código: como `y` é o centro, um bloco "sentado no chão" precisa de `y = height / 2` (para sua base tocar `y = 0`) — quem chama `createBlock` é sempre responsável por fazer essa conta.

## `createCylinder` (linhas 26-33)

```js
function createCylinder(radius, height, x, z, material, radialSegments = 20) {
   const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height, radialSegments),
      material,
   );
   mesh.position.set(x, height / 2, z);
   return addMesh(mesh);
}
```

Cria um cilindro **vertical** (usado nas torres e nos pisos circulares). `CylinderGeometry(radius, radius, height, radialSegments)` — os dois primeiros parâmetros são o raio do topo e o raio da base; sendo os dois iguais, o cilindro tem paredes retas (não é um tronco de cone). Diferente de `createBlock`, aqui a função já assume que o cilindro deve "sentar no chão": o `y` do centro é calculado internamente como `height / 2` (não é um parâmetro) — quem chama só passa `x`/`z`, nunca `y`. `radialSegments` (quantos lados o polígono que aproxima o círculo tem) tem padrão 20. O parapeito redondo das torres não é um cilindro: são 16 caixas (`createBlock`), cada uma com `rotation.y`.

## `createCone` (linhas 39-43)

```js
function createCone(radius, height, x, y, z, material, radialSegments = 16) {
   const mesh = new THREE.Mesh(new THREE.ConeGeometry(radius, height, radialSegments), material);
   mesh.position.set(x, y, z);
   return addMesh(mesh);
}
```

Semelhante a `createBlock`, mas para cones: `y` aqui **é** um parâmetro explícito (diferente de `createCylinder`), porque o centro geométrico de um `ConeGeometry` não é sua base — é o meio da sua altura. Isso está documentado no comentário (linha 38): "Tip points +Y" (a ponta aponta para +Y, a partir do centro). Hoje nenhuma das duas funções de castelo (`castleExterior.js`/`castleInterior.js`) chama `createCone` — ela existe pronta na "caixa de ferramentas" de primitivas, mas não está em uso.

## `createPlane` (linhas 49-54)

```js
function createPlane(width, depth, x, y, z, material) {
   const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
   mesh.rotation.x = -Math.PI / 2;
   mesh.position.set(x, y, z);
   return addMesh(mesh);
}
```

Cria um plano **horizontal** (usado para o piso do pátio). Um `PlaneGeometry` por padrão fica no plano XY, de pé (como uma parede olhando para +Z); `mesh.rotation.x = -Math.PI / 2` (-90°) o deita para ficar no plano XZ (o chão), virado para cima (+Y). É essa rotação que faz a diferença entre "plano deitado" e "plano de pé".

## `createSimpleStairs` (linhas 59-87)

```js
function createSimpleStairs({
  x,
  y = 0,
  z,
  stepWidth,
  stepRise,
  stepRun,
  steps,
  material,
  axis = "z",
  sign = 1,
}) {
  const meshes = [];
  for (let i = 0; i < steps; i++) {
    const height = (i + 1) * stepRise;
    const along = (i * stepRun + stepRun / 2) * sign;
    const cx = axis === "x" ? x + along : x;
    const cz = axis === "z" ? z + along : z;
    const sizeX = axis === "x" ? stepRun : stepWidth;
    const sizeZ = axis === "z" ? stepRun : stepWidth;
    meshes.push(
      createBlock(sizeX, height, sizeZ, cx, y + height / 2, cz, material),
    );
  }
  return meshes;
}
```

A função de baixo nível que constrói o "perfil" de uma escada, empilhando blocos cada vez mais altos. Cada iteração `i` cria um bloco **maciço do chão até o topo daquele degrau** (não um degrau fininho isolado): o degrau 0 vai até `1 * stepRise`, o degrau 1 vai até `2 * stepRise`, e assim por diante — cada bloco é mais alto que o anterior por exatamente `stepRise`.

- `height = (i + 1) * stepRise`: a altura (e o topo) do degrau `i`.
- `along = (i * stepRun + stepRun / 2) * sign`: a distância do início da escada até o **centro** do degrau `i`, ao longo do eixo de avanço. `i * stepRun` pula os `i` degraus anteriores (cada um ocupa `stepRun`), e `+ stepRun / 2` chega ao centro do degrau atual; `sign` (+1/-1) permite a escada subir em qualquer sentido desse eixo.
- `cx`/`cz`: aplica esse deslocamento só no eixo escolhido (`axis`); o outro eixo fica fixo em `x`/`z` — por isso toda escada do jogo é reta, alinhada a X ou a Z.
- `sizeX`/`sizeZ`: a "pegada" do degrau — `stepRun` no eixo de avanço (a profundidade do próprio degrau), `stepWidth` no eixo perpendicular (a largura para andar de lado).
- `createBlock(sizeX, height, sizeZ, cx, y + height / 2, cz, material)`: como `createBlock` centra verticalmente em `y`, somar `height / 2` faz a base do bloco ficar em `y` (o piso de onde a escada começa) e o topo em `y + height` — a altura real daquele degrau.
- `meshes.push(...)` acumula cada mesh criado num array, devolvido no final (embora nenhum chamador use esse retorno hoje).

Essa forma "maciça" (e não "degraus ocos") é o que faz o sistema de colisão (`CollisionSystem._findSupportY`) funcionar corretamente: como cada topo de degrau é só `STAIR.rise` (0.25m) mais alto que o anterior — bem menos que `PLAYER.stepHeight` (1.05m) — o jogador sempre consegue "subir" um degrau de cada vez sem travar.

## `createStairsToHeight` (linhas 88-116)

```js
function createStairsToHeight({
  x,
  y = 0,
  z,
  targetHeight,
  material,
  axis = "z",
  sign = 1,
  width = STAIR.width,
}) {
  const steps = Math.max(1, Math.round(targetHeight / STAIR.rise));
  return createSimpleStairs({
    x,
    y,
    z,
    stepWidth: width,
    stepRise: STAIR.rise,
    stepRun: STAIR.run,
    steps,
    material,
    axis,
    sign,
  });
}
```

A versão de alto nível usada por **todo** o resto do código (`castleExterior.js` e `castleInterior.js` nunca chamam `createSimpleStairs` diretamente). Em vez de o chamador calcular quantos degraus cabem, ele só diz **até que altura** precisa chegar (`targetHeight`); a função calcula `steps = round(targetHeight / STAIR.rise)` e delega para `createSimpleStairs`, sempre usando a proporção `STAIR.rise`/`STAIR.run` compartilhada do config (0.25m/0.45m ≈ 29°). Isso garante que toda escada do castelo tenha a mesma inclinação, mudando só a quantidade de degraus.

## `createDoors` (linhas 117-165)

```js
function createDoors({ x, z, width, height, thickness = DOOR.leafThickness, facing, material }) {
   const yaw = {
      south: 0,
      west: -Math.PI / 2,
      north: Math.PI,
      east: Math.PI / 2,
   }[facing];

   const group = new THREE.Group();
   group.position.set(x, 0, z);
   group.rotation.y = yaw;
   parent.add(group);
```

Cria uma porta de duas folhas. Primeiro, `yaw` traduz a palavra `facing` (`'south'`/`'west'`/`'north'`/`'east'`) num ângulo de rotação em Y usando um objeto como tabela de consulta (_lookup table_) — uma alternativa mais legível a uma cadeia de `if/else`. Depois cria um `Group` vazio (o "pivô" da porta inteira), posicionado em `(x, 0, z)` e já rotacionado por `yaw`: **todo o resto da porta é filho desse grupo**, então basta girar o grupo para orientar a porta inteira para qualquer um dos quatro lados, sem duplicar lógica geométrica para cada direção. O comentário da função (linhas 120-121) documenta a convenção: "local +Z do grupo é a direção de aproximação (fora)" — ou seja, a porta é sempre modelada como se estivesse virada para o sul (`yaw = 0`), e a rotação do grupo é o que a reorienta para os outros lados.

```js
const leafWidth = width / 2 - 0.015;
const openAngle = DOOR.openAngle;

const leftHinge = new THREE.Group();
leftHinge.position.set(-width / 2, 0, 0);
group.add(leftHinge);
const leftLeaf = new THREE.Mesh(
  new THREE.BoxGeometry(leafWidth, height, thickness),
  material,
);
leftLeaf.position.set(leafWidth / 2, height / 2, 0);
leftLeaf.userData.isDoor = true;
addMesh(leftLeaf);
leftHinge.add(leftLeaf);
```

- `leafWidth = width / 2 - 0.015`: cada folha ocupa metade da largura total do vão, menos uma folguinha de 1.5cm (para as duas folhas não se sobreporem/colidirem visualmente no meio quando fechadas).
- `leftHinge`: um `Group` posicionado na borda **esquerda** do vão (`-width / 2`, relativo ao `group` pai) — é esse ponto que funciona como o **eixo da dobradiça** esquerda.
- `leftLeaf`: a folha em si (uma caixa fina), mas posicionada com `leafWidth / 2` **em relação ao `leftHinge`**, não ao centro do vão — ou seja, a folha fica toda para a **direita** de sua própria dobradiga (esticando-se para o centro do vão). É essa combinação — dobradiça na borda, folha deslocada a partir dela — que faz girar `leftHinge.rotation.y` girar a folha em torno da borda esquerda (como uma porta de verdade), em vez de girar em torno do seu próprio centro.
- `leftLeaf.userData.isDoor = true`: a flag lida por `CollisionSystem.registerGroup()` para decidir que esse mesh específico deve ser tratado como um "sólido móvel" (caixa de colisão recalculada a cada frame), e não como sólido estático.
- `addMesh(leftLeaf)` liga sombra e, por um instante, pendura a folha no grupo do castelo. `leftHinge.add(leftLeaf)` em seguida **reparenta**: no three.js, `add` tira o objeto do pai anterior. A folha termina filha da dobradiça, com `castShadow` e `receiveShadow` já verdadeiros. Girar a dobradiça gira a folha junto.

```js
const rightHinge = new THREE.Group();
rightHinge.position.set(width / 2, 0, 0);
group.add(rightHinge);
const rightLeaf = new THREE.Mesh(
  new THREE.BoxGeometry(leafWidth, height, thickness),
  material,
);
rightLeaf.position.set(-leafWidth / 2, height / 2, 0);
rightLeaf.userData.isDoor = true;
addMesh(rightLeaf);
rightHinge.add(rightLeaf);
```

Espelho da folha esquerda: dobradiça na borda **direita** (`+width / 2`), folha deslocada `-leafWidth / 2` (para a **esquerda** dessa dobradiça, esticando-se para o centro do vão). O mesmo par `addMesh` + `rightHinge.add` liga a sombra e deixa a dobradiça como pai final.

```js
   return {
      group,
      triggerPoint: new THREE.Vector3(x, height / 2, z),
      leaves: [
         { hinge: leftHinge, openAngle: openAngle },
         { hinge: rightHinge, openAngle: -openAngle },
      ],
   };
}
```

Devolve tudo que quem chamou vai precisar:

- `group`: o grupo raiz da porta inteira (usado por quem precisar manipular a porta como um todo — hoje nenhum chamador usa este campo).
- `triggerPoint`: um ponto no meio do vão, na metade da altura — usado por `DoorSystem` para medir a distância até o jogador e decidir quando abrir.
- `leaves`: um array com as duas dobradiças e o ângulo que cada uma deve girar quando totalmente aberta. Repare que a folha direita recebe `-openAngle` (negativo) — as duas dobradiças giram em **sentidos opostos**, para as folhas se abrirem uma para cada lado (para dentro), em vez de girarem na mesma direção (o que as faria se cruzar).

## `addMesh` (linhas 165-170)

```js
function addMesh(mesh) {
   mesh.castShadow = true;
   mesh.receiveShadow = true;
   parent.add(mesh);
   return mesh;
}
```

Único lugar deste arquivo que insere um mesh no grupo do castelo. `castShadow` faz a peça entrar no mapa da direcional (sol ou lua). `receiveShadow` faz a sombra de outra peça aparecer na superfície dela. As duas flags não desenham nada sozinhas: o renderer precisa do `PCFShadowMap` (ligado em `createScene`) e de uma luz com `castShadow`, que é a `sun` de [`dayNightSystem.js`](../js/systems/dayNightSystem.js). Devolver o mesh deixa `createBlock` e as outras fábricas repassarem o mesmo objeto a quem chamou.

As folhas da porta chamam `addMesh` e, na linha seguinte, `hinge.add`. O segundo `add` tira a folha do `parent` e a coloca na dobradiça; as flags de sombra permanecem.

## O retorno de `createHelpers` (linhas 172-180)

```js
return {
   createBlock,
   createCylinder,
   createCone,
   createPlane,
   createSimpleStairs,
   createStairsToHeight,
   createDoors,
};
```

Empacota as funções internas num único objeto (`helpers`), devolvido para quem chamou `createHelpers(castle)` (feito em [`castle.js`](../js/world/castle.js)). É esse objeto que `castleExterior.js`/`castleInterior.js` recebem como parâmetro `helpers` e usam como `helpers.createBlock(...)`, `helpers.createDoors(...)`, etc. `addMesh` não entra nesse objeto: só as fábricas da closure a enxergam. Nenhuma dessas funções é exportada individualmente do módulo.
