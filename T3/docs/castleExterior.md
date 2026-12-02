# `castleExterior.js` — explicação linha a linha

Arquivo: `[T2/js/world/castleExterior.js](../js/world/castleExterior.js)`

Constrói o exterior do castelo, inspirado no Castelo de Bodiam: as muralhas retangulares, seis torres (quatro redondas nos cantos e duas quadradas nos meios das laterais), o portão principal animado, a calçada de acesso (_causeway_) e a escada de acesso ao adarve (o passeio no topo das muralhas).

---

## Import (linha 1)

```js
import { CASTLE, STAIR, DOOR } from "../config.js";
```

`CASTLE`: quase todas as dimensões usadas neste arquivo. `STAIR`: proporção padrão de degraus (usada na escada de acesso ao muro). `DOOR`: usado só para `DOOR.gateTriggerDistance` (a distância de gatilho do portão principal).

## `buildCastleExterior` — ponto de entrada (linhas 3-17)

```js
export function buildCastleExterior(_parent, helpers, materials, doorSystem) {
  createWalls(helpers, materials);
  createTowers(helpers, materials);
  createMainGate(helpers, materials, doorSystem);
  createCauseway(helpers, materials);
  createWallTopAccess(helpers, materials);
}
```

Cinco chamadas, cada uma responsável por uma parte independente do exterior: as quatro muralhas, as seis torres, o portão (que também precisa do `doorSystem` para registrar sua animação), a calçada externa e a escada até o topo do muro. A ordem não importa espacialmente (cada função desenha sua própria parte sem depender do resultado das outras), só reflete a ordem lógica de leitura do código.

## `createWalls` (linhas 19-82)

```js
function createWalls(helpers, materials) {
  const { width, depth, wallHeight, wallThickness, gateWidth } = CASTLE;
  const halfW = width / 2;
  const halfD = depth / 2;
  const wallY = wallHeight / 2;
  const t = wallThickness;

  const sideLength = depth - 2 * t;
  const frontZ = halfD - t / 2;
  const backZ = -halfD + t / 2;
  const leftX = -halfW + t / 2;
  const rightX = halfW - t / 2;
  const sideWidth = (width - gateWidth) / 2;
```

Prepara todas as medidas antes de criar qualquer bloco: `halfW`/`halfD` convertem largura/profundidade totais em meia-largura/meia-profundidade (para posicionar em relação ao centro do castelo, que é a origem). `wallY`: centro vertical de qualquer parede de altura `wallHeight`. `sideLength`: comprimento das muralhas laterais (leste/oeste) — a profundidade total menos duas vezes a espessura da parede (`2 * t`), porque essas muralhas ficam **entre** as muralhas frontal e traseira, não se estendendo por baixo delas (evita sobreposição dupla nos quatro cantos). `frontZ`/`backZ`: a posição (em Z) da face frontal e traseira, recuadas por `t / 2` para a parede ficar centrada exatamente na borda do retângulo do castelo. `leftX`/`rightX`: o mesmo, mas em X, para as muralhas leste/oeste. `sideWidth`: a largura de cada metade da muralha frontal, à esquerda e à direita do vão do portão — a largura total menos o vão do portão (`gateWidth`), dividida por dois.

```js
helpers.createBlock(
  sideWidth,
  wallHeight,
  t,
  -gateWidth / 2 - sideWidth / 2,
  wallY,
  frontZ,
  materials.wall,
);
helpers.createBlock(
  sideWidth,
  wallHeight,
  t,
  gateWidth / 2 + sideWidth / 2,
  wallY,
  frontZ,
  materials.wall,
);
```

As duas metades da muralha frontal, uma de cada lado do vão do portão. O centro de cada uma fica a `gateWidth / 2 + sideWidth / 2` do centro do castelo (a metade do vão mais a metade do próprio bloco) — a técnica "moldura ao redor de um vão" que já apareceu em `castleInterior.js` (`addDoorOrSolidWall`), só que aqui só há duas peças laterais (a "verga" acima do portão é criada em separado, logo abaixo).

```js
const lintelHeight = wallHeight - CASTLE.gateHeight;
helpers.createBlock(
  gateWidth,
  lintelHeight,
  t,
  0,
  CASTLE.gateHeight + lintelHeight / 2,
  frontZ,
  materials.wall,
);
```

A "verga" acima do vão do portão: o que sobra da altura da muralha depois de descontar a altura do portão (`CASTLE.gateHeight`), centrada verticalmente acima dele (`gateHeight + lintelHeight / 2`).

```js
  helpers.createBlock(width, wallHeight, t, 0, wallY, backZ, materials.wall);
  helpers.createBlock(t, wallHeight, sideLength, leftX, wallY, 0, materials.wall);
  helpers.createBlock(t, wallHeight, sideLength, rightX, wallY, 0, materials.wall);
}
```

As três muralhas restantes: a traseira (inteira, sem vão — `width` completo) e as duas laterais (leste/oeste, finas em X e compridas em Z: `t` de largura, `sideLength` de profundidade).

## `createTowers` (linhas 84-106)

```js
/**
 * Six towers sit outside the curtain walls: four round towers at the
 * corners and two parallelepiped towers at the midpoints of the sides.
 * Only a small overlap of each tower stays inside the walls.
 */
function createTowers(helpers, materials) {
  const radius = CASTLE.towerDiameter / 2;
  const halfW = CASTLE.width / 2;
  const halfD = CASTLE.depth / 2;
  const cornerOut = radius - CASTLE.towerOverlapCorners;
  const sideOut = radius - CASTLE.towerOverlapSide;
  const cornerX = halfW + cornerOut;
  const cornerZ = halfD + cornerOut;
  const sideX = halfW + sideOut;
```

O comentário já resume a intenção: torres ficam **por fora** das muralhas, com só uma pequena sobreposição por dentro (para parecer que as muralhas "encostam" nas torres, e não que flutuam separadas). `cornerOut`/`sideOut`: quanto o centro de cada torre precisa se deslocar para fora da muralha, calculado como `raio - sobreposição desejada` — quanto maior a sobreposição configurada (`towerOverlapCorners`/`towerOverlapSide`), menos a torre se desloca para fora (fica mais "afundada" na muralha). `cornerX`/`cornerZ`/`sideX`: as coordenadas finais dos centros das torres de canto e das torres laterais.

```js
  createRoundTower(helpers, materials, -cornerX, cornerZ);
  createRoundTower(helpers, materials, cornerX, cornerZ);
  createRoundTower(helpers, materials, -cornerX, -cornerZ);
  createRoundTower(helpers, materials, cornerX, -cornerZ);

  createSquareTower(helpers, materials, -sideX, 0);
  createSquareTower(helpers, materials, sideX, 0);
}
```

Quatro torres redondas, uma em cada combinação de sinal (`±cornerX, ±cornerZ`) — os quatro cantos. Duas torres quadradas, centradas em Z (`z = 0`, o meio da profundidade do castelo), uma de cada lado em X — os meios das muralhas leste/oeste.

## `createRoundTower` / `createSquareTower` (linhas 108-128)

```js
function createRoundTower(helpers, materials, x, z) {
  const radius = CASTLE.towerDiameter / 2;
  helpers.createCylinder(radius, CASTLE.towerHeight, x, z, materials.tower);
  addTowerFloor(helpers, materials, x, z, radius);
  addRoundParapet(helpers, materials, x, z, radius);
}

function createSquareTower(helpers, materials, x, z) {
  const size = CASTLE.towerDiameter;
  helpers.createBlock(
    size,
    CASTLE.towerHeight,
    size,
    x,
    CASTLE.towerHeight / 2,
    z,
    materials.tower,
  );
  addTowerFloor(helpers, materials, x, z, size / 2, true);
  addSquareParapet(helpers, materials, x, z, size);
}
```

Cada torre é composta de três partes, montadas em sequência: o corpo (cilindro ou caixa), o piso do topo (`addTowerFloor`) e o parapeito ao redor da borda (`addRoundParapet`/`addSquareParapet`). `createSquareTower` usa `CASTLE.towerDiameter` como o **lado** do quadrado (reaproveitando a mesma constante usada como diâmetro do círculo, para as torres redondas e quadradas terem "presença" comparável) e passa `size / 2` para `addTowerFloor` como o "raio" equivalente (metade do lado), junto com a flag `true` (é quadrada, não circular).

## `addTowerFloor` (linhas 130-146)

```js
function addTowerFloor(helpers, materials, x, z, radius, isSquare = false) {
  const thickness = CASTLE.towerFloorThickness;
  const y = CASTLE.towerHeight + thickness / 2;
  if (isSquare) {
    const size = radius * 2;
    helpers.createBlock(size, thickness, size, x, y, z, materials.platform);
    return;
  }
  const floor = helpers.createCylinder(
    radius,
    thickness,
    x,
    z,
    materials.platform,
  );
  floor.position.y = y;
}
```

Cria uma "tampa" fina exatamente no topo da torre (`y = towerHeight + thickness / 2`, ou seja, com a base dessa tampa encostando no topo do corpo da torre). Se `isSquare`, é uma caixa (lado = `radius * 2`, revertendo o "raio equivalente" recebido de volta ao tamanho do lado); senão, é um cilindro. Repare que para o cilindro, a posição em Y é **sobrescrita manualmente** depois de criado (`floor.position.y = y`) — porque `helpers.createCylinder` sempre calcula `y = height / 2` sozinho (pensando num cilindro "sentado no chão", como documentado em `castleHelpers.js`), o que aqui daria a altura errada; a chamada seguinte corrige isso.

## `addRoundParapet` (linhas 148-171)

```js
function addRoundParapet(helpers, materials, x, z, radius) {
  const { towerParapetHeight: height, towerParapetThickness: thickness } =
    CASTLE;
  const y = CASTLE.towerHeight + CASTLE.towerFloorThickness;
  const segments = 16;
  const ringR = radius - thickness / 2;
  const chord = 2 * ringR * Math.tan(Math.PI / segments) + 0.04;

  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    const bx = x + Math.cos(angle) * ringR;
    const bz = z + Math.sin(angle) * ringR;
    const segment = helpers.createBlock(
      thickness,
      height,
      chord,
      bx,
      y + height / 2,
      bz,
      materials.tower,
    );
    segment.rotation.y = -angle;
  }
}
```

O parapeito circular (a "muretinha" ao redor da borda do topo de uma torre redonda) é aproximado por 16 blocos retos dispostos em círculo — já que só existem primitivas retas disponíveis, um círculo de blocos é a forma manual de simular uma parede curva:

- `y`: a base do parapeito fica exatamente no topo do piso da torre (`towerHeight + towerFloorThickness`).
- `ringR = radius - thickness / 2`: o raio do **centro** de cada bloco (não da borda externa da torre) — recuado por metade da espessura do parapeito, para a face externa do parapeito ficar alinhada à borda do piso circular, e não ultrapassá-la.
- `chord = 2 * ringR * Math.tan(Math.PI / segments) + 0.04`: o comprimento de cada bloco. Geometricamente, essa é a fórmula da **corda** de um polígono regular de `segments` lados inscrito num círculo de raio `ringR` (cada bloco reto "encurta" o caminho entre dois pontos do círculo, como as cordas de um polígono aproximando uma circunferência) — o `+ 0.04` soma uma pequena folga para os blocos vizinhos se sobreporem levemente nas pontas, sem deixar frestas visíveis entre eles.
- O laço percorre os 16 segmentos, calculando o ângulo de cada um (`angle`, uniformemente distribuído em `2π`) e a posição do seu centro em coordenadas polares (`bx`/`bz`, convertendo ângulo+raio para X/Z via seno/cosseno).
- `segment.rotation.y = -angle`: gira cada bloco para ficar tangente ao círculo naquele ponto (apontando na direção da circunferência, não radialmente) — sem essa rotação, todos os 16 blocos ficariam com a mesma orientação, formando um polígono errado em vez de um anel.

## `addSquareParapet` (linhas 173-216)

```js
function addSquareParapet(helpers, materials, x, z, size) {
  const { towerParapetHeight: height, towerParapetThickness: thickness } =
    CASTLE;
  const y = CASTLE.towerHeight + CASTLE.towerFloorThickness + height / 2;
  const half = size / 2;
  const innerLen = size - 2 * thickness;

  helpers.createBlock(
    size,
    height,
    thickness,
    x,
    y,
    z + half - thickness / 2,
    materials.tower,
  );
  helpers.createBlock(
    size,
    height,
    thickness,
    x,
    y,
    z - half + thickness / 2,
    materials.tower,
  );
  helpers.createBlock(
    thickness,
    height,
    innerLen,
    x + half - thickness / 2,
    y,
    z,
    materials.tower,
  );
  helpers.createBlock(
    thickness,
    height,
    innerLen,
    x - half + thickness / 2,
    y,
    z,
    materials.tower,
  );
}
```

A versão quadrada do parapeito: em vez de 16 blocos em círculo, só quatro — um "anel" retangular clássico, mesma técnica já vista em `subtractRect`/`addWallsWithDoor` de `castleInterior.js`. As duas primeiras chamadas criam os lados frente/trás (compridos: `size` de largura), as duas últimas os lados esquerdo/direito (`innerLen = size - 2 * thickness`, mais curtos, para não se sobrepor às pontas dos lados frente/trás já criados).

## `createMainGate` (linhas 218-235)

```js
function createMainGate(helpers, materials, doorSystem) {
  const z = CASTLE.depth / 2 - CASTLE.wallThickness / 2;
  const doorway = helpers.createDoors({
    x: 0,
    z,
    width: CASTLE.gateWidth,
    height: CASTLE.gateHeight,
    thickness: CASTLE.gateThickness,
    facing: "south",
    material: materials.door,
  });
  doorSystem.registerDoor({
    triggerPoint: doorway.triggerPoint,
    triggerDistance: DOOR.gateTriggerDistance,
    leaves: doorway.leaves,
  });
  return doorway;
}
```

`z`: mesma posição usada para a muralha frontal em `createWalls` (`halfD - t/2`) — a porta fica exatamente no plano da muralha, preenchendo o vão do portão já deixado ali. Chama `createDoors` (de `castleHelpers.js`) com `facing: 'south'` (a porta "olha" para fora do castelo, em +Z). Registra no `doorSystem` com `triggerDistance: DOOR.gateTriggerDistance` **explícito** — diferente das portas internas de `castleInterior.js`, que usam o padrão — porque o portão principal, sendo maior e mais importante, tem sua própria distância de gatilho configurada em separado.

## `createCauseway` (linhas 237-258)

```js
function createCauseway(helpers, materials) {
  const height = CASTLE.causewayHeight;
  const length = CASTLE.causewayLength;
  const width = CASTLE.gateWidth;
  const wallOuterZ = CASTLE.depth / 2;
  const walkY = height / 2;
  const walkZ = wallOuterZ + length / 2;

  helpers.createBlock(
    width,
    height,
    length,
    0,
    walkY,
    walkZ,
    materials.platform,
  );

  const padRadius = CASTLE.causewayPadRadius;
  const padZ = wallOuterZ + length + padRadius - 2;
  helpers.createCylinder(padRadius, height, 0, padZ, materials.platform);
}
```

A calçada externa, por onde o jogador entra no castelo (é sobre ela que a câmera nasce, ver `CAMERA.initialPosition` em `[config.js](../js/config.js)`). `wallOuterZ`: a face externa da muralha frontal (`CASTLE.depth / 2`, sem descontar a espessura — é a borda mais externa). Um bloco reto (`width` igual à largura do portão, para a calçada não ser mais larga que a própria entrada) se estende de `wallOuterZ` até `wallOuterZ + length`, com `walkZ` marcando seu centro. Depois, um cilindro (`padRadius`) forma um "pátio circular" na ponta da calçada — `padZ` é calculado para esse círculo continuar a partir de onde o bloco reto termina, com uma pequena sobreposição (`- 2`) garantindo que não sobre nenhuma fresta entre os dois.

## `createWallTopAccess` (linhas 260-276)

```js
function createWallTopAccess(helpers, materials) {
  addWallWalk(helpers, materials);

  const wallInnerX = -CASTLE.width / 2 + CASTLE.wallThickness;
  const stairX = wallInnerX + STAIR.width / 2 - 0.4;
  const startZ = CASTLE.depth / 2 - CASTLE.wallThickness - 1.5;
  const targetHeight = CASTLE.wallHeight + CASTLE.wallWalkThickness;

  helpers.createStairsToHeight({
    x: stairX,
    z: startZ,
    targetHeight,
    material: materials.platform,
    axis: "z",
    sign: -1,
  });
}
```

Primeiro cria o "adarve" (o passeio no topo dos muros, `addWallWalk`), depois a escada que dá acesso a ele. `wallInnerX`: a face interna da muralha oeste. `stairX`: encosta a escada rente a essa face (deslocada por metade da largura da própria escada, menos uma pequena folga de 0.4m). `startZ`: perto da muralha frontal, por dentro do pátio. `targetHeight`: soma a espessura do capeamento do adarve (`wallWalkThickness`) à altura da muralha, para o último degrau terminar exatamente no nível da superfície andável do adarve — a escada de acesso aos muros exigida pelo enunciado.

## `addWallWalk` (linhas 278-313)

```js
function addWallWalk(helpers, materials) {
  const capT = CASTLE.wallWalkThickness;
  const y = CASTLE.wallHeight + capT / 2;
  const { width, depth, wallThickness: t, gateWidth } = CASTLE;
  const halfW = width / 2;
  const halfD = depth / 2;
  const frontZ = halfD - t / 2;
  const backZ = -halfD + t / 2;
  const leftX = -halfW + t / 2;
  const rightX = halfW - t / 2;
  const sideLength = depth - 2 * t;
  const sideWidth = (width - gateWidth) / 2;
  const mat = materials.platform;
```

As mesmas variáveis de posicionamento calculadas em `createWalls` (`frontZ`, `backZ`, `leftX`, `rightX`, `sideLength`, `sideWidth`) — recalculadas aqui porque `addWallWalk` é uma função separada (não recebe essas variáveis como parâmetro), mas geometricamente descreve o mesmo retângulo das muralhas, só que uma "casca" fina (`capT`) sentada exatamente no topo delas (`y = wallHeight + capT / 2`).

```js
  helpers.createBlock(sideWidth, capT, t, -gateWidth / 2 - sideWidth / 2, y, frontZ, mat);
  helpers.createBlock(sideWidth, capT, t, gateWidth / 2 + sideWidth / 2, y, frontZ, mat);
  helpers.createBlock(width, capT, t, 0, y, backZ, mat);
  helpers.createBlock(t, capT, sideLength, leftX, y, 0, mat);
  helpers.createBlock(t, capT, sideLength, rightX, y, 0, mat);
}
```

Cinco caixas finas, replicando exatamente a mesma disposição das cinco caixas de `createWalls` (duas metades frontais ao redor do vão do portão, a traseira inteira, as duas laterais) — só que rasas (`capT`, a espessura do capeamento) em vez de terem a altura cheia da muralha. É essa camada fina que forma o piso andável por cima das muralhas, contínuo do adarve inteiro.
