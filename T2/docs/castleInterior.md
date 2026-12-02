# `castleInterior.js` — explicação linha a linha

Arquivo: [`T2/js/world/castleInterior.js`](../js/world/castleInterior.js)

Monta o interior do castelo: o piso do pátio e as duas construções internas exigidas pelo enunciado, cada uma com porta, escada interna e um telhado plano (laje) com um vão por onde a escada emerge.

A escotilha e os quatro pedestais não nascem neste arquivo. `main.js` cria um `PortalSystem` filho do grupo do castelo, em `(-6, 0, 10)`, no trecho aberto do pátio. A geometria, a colisão e o brilho das chaves estão em [`portalSystem.md`](portalSystem.md).

---

## Import (linha 1)

```js
import { CASTLE, STAIR } from "../config.js";
```

`CASTLE`: dimensões gerais do castelo (usadas aqui só para o piso do pátio e a espessura da laje). `STAIR`: a proporção padrão de degraus, usada para calcular quantos degraus (e que comprimento) a escada de cada prédio vai ter, **antes** de efetivamente criá-la.

## `buildCastleInterior` — ponto de entrada (linhas 3-40)

```js
export function buildCastleInterior(_parent, helpers, materials, doorSystem) {
  createCourtyard(helpers, materials);
  createBuilding(helpers, materials, doorSystem, {
    x: -3,
    z: -14,
    width: 10,
    depth: 12,
    wallHeight: 5,
    wallThickness: 0.45,
    doorWall: "south",
    stairWall: "west",
    doorWidth: 1.8,
    doorHeight: 2.4,
  });
  createBuilding(helpers, materials, doorSystem, {
    x: 11,
    z: 4,
    width: 8,
    depth: 12,
    wallHeight: 5,
    wallThickness: 0.45,
    doorWall: "west",
    stairWall: "east",
    doorWidth: 1.8,
    doorHeight: 2.4,
  });
}
```

Função exportada, chamada por [`castle.js`](../js/world/castle.js). `_parent` tem `_` porque não é usado diretamente aqui — os `helpers` (fábricas de primitivas de `castleHelpers.js`) já sabem em qual grupo adicionar cada mesh criado, então esta função só precisa deles, de `materials` (mapa de materiais já prontos) e de `doorSystem` (para registrar as portas animadas).

Primeiro cria o piso do pátio, depois chama `createBuilding` duas vezes — uma por prédio, cada um com sua posição (`x`/`z`), dimensões, altura de parede, em qual parede fica a porta (`doorWall`) e em qual parede fica a escada (`stairWall`, propositalmente em lados opostos nos dois prédios, só para variar o layout).

## `createCourtyard` (linhas 42-44)

```js
function createCourtyard(helpers, materials) {
  helpers.createPlane(
    CASTLE.width,
    CASTLE.depth,
    0,
    0.02,
    0,
    materials.courtyard,
  );
}
```

Um único plano horizontal cobrindo toda a área interna do castelo (mesma largura/profundidade das muralhas), a `y = 0.02` — ligeiramente acima do chão base do terreno (que fica em `y ≈ 0`), evitando _z-fighting_ (dois planos quase coincidentes "brigando" visualmente por qual aparece por cima).

## `createBuilding` — monta um prédio inteiro (linhas 46-106)

```js
function createBuilding(helpers, materials, doorSystem, spec) {
   const { x, z, width, depth, wallHeight, wallThickness, doorWall, stairWall, doorWidth, doorHeight } = spec;
```

Desestrutura o objeto de configuração vindo de `buildCastleInterior`.

```js
helpers.createBlock(width, 0.2, depth, x, 0.1, z, materials.building);
```

O piso térreo: uma caixa achatada (altura 0.2) centrada em `y = 0.1`, ou seja, com a base em `y = 0` e o topo em `y = 0.2`.

```js
addWallsWithDoor(helpers, materials.building, {
  x,
  z,
  width,
  depth,
  height: wallHeight,
  thickness: wallThickness,
  doorWall,
  doorWidth,
  doorHeight,
});
```

Constrói as quatro paredes, deixando um vão aberto na parede indicada por `doorWall` (função explicada mais abaixo).

```js
addDoor(helpers, materials.door, doorSystem, {
  x,
  z,
  width,
  depth,
  thickness: wallThickness,
  doorWall,
  doorWidth,
  doorHeight,
});
```

Preenche esse vão com a porta de verdade (as folhas animadas) e a registra no `doorSystem`.

```js
const slabT = CASTLE.buildingSlabThickness;
const targetHeight = wallHeight + slabT;
const steps = Math.max(1, Math.round(targetHeight / STAIR.rise));
const stairLength = steps * STAIR.run;
const stair = stairPlacement({
  x,
  z,
  width,
  depth,
  wallThickness,
  stairWall,
  stairLength,
});
```

Calcula tudo sobre a escada **antes** de criá-la: `targetHeight` é a altura das paredes **mais** a espessura da laje do telhado (a escada precisa vencer a laje inteira, não só as paredes, para o jogador emergir em cima dela). `steps`/`stairLength` replicam o mesmo cálculo que `helpers.createStairsToHeight` faria internamente — só que calculado aqui **antes** da chamada, porque `stairLength` (comprimento total da escada) é necessário para `stairPlacement` decidir o tamanho do buraco a recortar no telhado.

```js
helpers.createStairsToHeight({
  x: stair.x,
  z: stair.z,
  targetHeight,
  material: materials.platform,
  axis: stair.axis,
  sign: stair.sign,
});
```

Cria de fato a escada, usando a posição/direção que `stairPlacement` calculou.

```js
   addRoofSlab(helpers, materials.platform, {
      x, z, width, depth, wallHeight, hole: stair.hole,
   });
}
```

Cria a laje do telhado, já recortando o vão (`hole`) por onde a escada sobe.

## `stairPlacement` — decide onde a escada fica (linhas 108-147)

```js
function stairPlacement({ x, z, width, depth, wallThickness, stairWall, stairLength }) {
   const hw = width / 2;
   const hd = depth / 2;
   const inset = wallThickness + STAIR.width / 2;
   const wellPad = 0.25;
   const holeW = STAIR.width + wellPad * 2;
   const holeD = stairLength + wellPad * 2;
```

`hw`/`hd`: meia-largura e meia-profundidade do prédio (para converter o centro `x`/`z` em coordenadas de borda). `inset`: quanto a escada precisa ficar afastada da parede lateral para caber inteira dentro do prédio (espessura da parede + metade da largura da própria escada, já que `createStairsToHeight` posiciona pelo **centro**). `wellPad`: uma folga de 0.25m ao redor da escada para o buraco no telhado (o "poço da escada") ficar um pouco maior que os degraus. `holeW`/`holeD`: dimensões finais desse buraco.

```js
   if (stairWall === 'east') {
      const sx = x + hw - inset;
      const sz = z + hd - wallThickness;
      return {
         x: sx, z: sz, axis: 'z', sign: -1,
         hole: { x: sx, z: sz - stairLength / 2, w: holeW, d: holeD },
      };
   }

   const sx = x - hw + inset;
   const sz = z + hd - wallThickness;
   return {
      x: sx, z: sz, axis: 'z', sign: -1,
      hole: { x: sx, z: sz - stairLength / 2, w: holeW, d: holeD },
   };
}
```

Dois ramos praticamente idênticos (só espelhados em X): um para `stairWall === 'east'`, outro para o padrão (`'west'`, usado pelo primeiro prédio). Em ambos:

- `sx`: encosta a escada perto da parede leste (`x + hw - inset`) ou oeste (`x - hw + inset`).
- `sz`: sempre perto da parede sul do prédio (`z + hd - wallThickness`) — é daí que a escada começa a subir.
- `axis: 'z', sign: -1`: a escada sobe andando no sentido -Z (para dentro do prédio).
- `hole`: o centro do buraco fica no meio do comprimento da escada (`sz - stairLength / 2`, deslocando do início da escada para o meio dela).

(Os dois blocos de retorno diferem só no `sx` — poderia ser uma única expressão condicional, mas os dois ramos calculam exatamente a mesma geometria, espelhada.)

## `addDoor` (linhas 149-172)

```js
function addDoor(helpers, material, doorSystem, { x, z, width, depth, thickness, doorWall, doorWidth, doorHeight }) {
   const hw = width / 2;
   const hd = depth / 2;
   let dx = x;
   let dz = z;

   if (doorWall === 'south') dz = z + hd - thickness / 2;
   else if (doorWall === 'north') dz = z - hd + thickness / 2;
   else if (doorWall === 'east') dx = x + hw - thickness / 2;
   else dx = x - hw + thickness / 2;
```

Calcula onde o **centro** da porta deve ficar, dependendo da parede escolhida: se sul, desloca em Z para a face externa dessa parede; se norte, o mesmo do outro lado; se leste/oeste, desloca em X. Sempre por `± thickness / 2`, para a porta ficar exatamente no meio da espessura da parede.

```js
   const doorway = helpers.createDoors({
      x: dx, z: dz, width: doorWidth, height: doorHeight,
      facing: doorWall, material,
   });
   doorSystem.registerDoor({
      triggerPoint: doorway.triggerPoint,
      leaves: doorway.leaves,
   });
}
```

Chama `createDoors` de `castleHelpers.js` (cria as duas folhas com dobradiças), passando `facing: doorWall` para as folhas abrirem virada para o lado certo. Registra no `doorSystem` o ponto de gatilho e as folhas — sem passar `triggerDistance` (diferente do portão principal em `castleExterior.js`), então essa porta usa o valor padrão `DOOR.triggerDistance` do config.

## `addRoofSlab` (linhas 174-184)

```js
function addRoofSlab(
  helpers,
  material,
  { x, z, width, depth, wallHeight, hole },
) {
  const thickness = CASTLE.buildingSlabThickness;
  const y = wallHeight + thickness / 2;
  const parts = subtractRect({ x, z, w: width, d: depth }, hole);
  for (const part of parts) {
    helpers.createBlock(part.w, thickness, part.d, part.x, y, part.z, material);
  }
}
```

`y`: centra a laje logo acima do topo das paredes (`wallHeight`), somando metade de sua própria espessura. Chama `subtractRect` para obter os pedaços da laje **sem** a área do buraco da escada, criando um `createBlock` para cada pedaço retornado.

## `subtractRect` — "buraco" sem booleana (linhas 186-230)

Como o three.js aqui só permite primitivas (sem CSG), esta função calcula manualmente até 4 retângulos que, juntos, formam a laje "com um buraco no meio":

```js
function subtractRect(outer, hole) {
   const oMinX = outer.x - outer.w / 2;
   const oMaxX = outer.x + outer.w / 2;
   const oMinZ = outer.z - outer.d / 2;
   const oMaxZ = outer.z + outer.d / 2;
   const hMinX = Math.max(oMinX, hole.x - hole.w / 2);
   const hMaxX = Math.min(oMaxX, hole.x + hole.w / 2);
   const hMinZ = Math.max(oMinZ, hole.z - hole.d / 2);
   const hMaxZ = Math.min(oMaxZ, hole.z + hole.d / 2);
```

Converte os dois retângulos (`outer` = a laje inteira, `hole` = o vão da escada) de "centro + tamanho" para "bordas mín/máx". O `Math.max`/`Math.min` no cálculo do buraco garante que ele fique recortado (_clamp_) para nunca ultrapassar os limites da própria laje.

```js
const parts = [];
if (hMinX > oMinX + 0.05) {
  parts.push({
    x: (oMinX + hMinX) / 2,
    z: (oMinZ + oMaxZ) / 2,
    w: hMinX - oMinX,
    d: outer.d,
  });
}
```

Faixa à **esquerda** do buraco (do início da laje até o início do buraco em X), cobrindo a profundidade inteira (`d: outer.d`) — só se tiver largura relevante (`> 0.05`, evitando caixas de espessura quase zero por erro de ponto flutuante).

```js
if (oMaxX > hMaxX + 0.05) {
  parts.push({
    x: (hMaxX + oMaxX) / 2,
    z: (oMinZ + oMaxZ) / 2,
    w: oMaxX - hMaxX,
    d: outer.d,
  });
}
```

O mesmo, faixa à **direita** do buraco.

```js
if (hMinZ > oMinZ + 0.05) {
  parts.push({
    x: (hMinX + hMaxX) / 2,
    z: (oMinZ + hMinZ) / 2,
    w: hMaxX - hMinX,
    d: hMinZ - oMinZ,
  });
}
```

Faixa de **frente** do buraco (entre o início da laje e o início do buraco em Z) — mas só na largura do buraco em X (`hMaxX - hMinX`), porque os cantos já foram cobertos pelas duas faixas laterais (que vão pela profundidade inteira). É a peça que fecha o "topo" do anel.

```js
   if (oMaxZ > hMaxZ + 0.05) {
      parts.push({ x: (hMinX + hMaxX) / 2, z: (hMaxZ + oMaxZ) / 2, w: hMaxX - hMinX, d: oMaxZ - hMaxZ });
   }
   return parts;
}
```

A mesma ideia, faixa de **trás** do buraco.

No total: até 2 faixas compridas (esquerda/direita, cobrindo toda a profundidade) + até 2 faixas curtas (frente/trás, só na largura do buraco) formam um "anel" retangular ao redor do vão, sem sobreposição e sem buracos indesejados nos cantos.

## `addWallsWithDoor` (linhas 232-281)

```js
function addWallsWithDoor(
  helpers,
  material,
  { x, z, width, depth, height, thickness, doorWall, doorWidth, doorHeight },
) {
  const hw = width / 2;
  const hd = depth / 2;
  const t = thickness;

  addDoorOrSolidWall(helpers, material, {
    isAlongX: true,
    centerX: x,
    centerZ: z - hd + t / 2,
    wallLength: width,
    height,
    thickness: t,
    doorWidth,
    doorHeight,
    hasDoor: doorWall === "north",
  });
  addDoorOrSolidWall(helpers, material, {
    isAlongX: true,
    centerX: x,
    centerZ: z + hd - t / 2,
    wallLength: width,
    height,
    thickness: t,
    doorWidth,
    doorHeight,
    hasDoor: doorWall === "south",
  });
  addDoorOrSolidWall(helpers, material, {
    isAlongX: false,
    centerX: x + hw - t / 2,
    centerZ: z,
    wallLength: depth,
    height,
    thickness: t,
    doorWidth,
    doorHeight,
    hasDoor: doorWall === "east",
  });
  addDoorOrSolidWall(helpers, material, {
    isAlongX: false,
    centerX: x - hw + t / 2,
    centerZ: z,
    wallLength: depth,
    height,
    thickness: t,
    doorWidth,
    doorHeight,
    hasDoor: doorWall === "west",
  });
}
```

Chama `addDoorOrSolidWall` quatro vezes, uma por parede (norte, sul, leste, oeste), cada uma centrada na borda correspondente do prédio (deslocando `z`/`x` por `±hd`/`±hw`, recuado por meia espessura `t/2` para a parede ficar rente à borda em vez de centralizada nela). `isAlongX` indica se a parede corre ao longo de X (norte/sul, `wallLength = width`) ou de Z (leste/oeste, `wallLength = depth`). `hasDoor` é simplesmente `doorWall === '<lado>'`: só a parede que bate com o `doorWall` escolhido recebe `hasDoor: true`; as outras três ficam sólidas.

## `addDoorOrSolidWall` (linhas 283-306)

```js
function addDoorOrSolidWall(helpers, material, spec) {
   const { isAlongX, centerX, centerZ, wallLength, height, thickness, doorWidth, doorHeight, hasDoor } = spec;
   const y = height / 2;

   if (!hasDoor) {
      if (isAlongX) helpers.createBlock(wallLength, height, thickness, centerX, y, centerZ, material);
      else helpers.createBlock(thickness, height, wallLength, centerX, y, centerZ, material);
      return;
   }
```

Se a parede não tem porta, é só uma caixa maciça: se `isAlongX`, largura (X) é `wallLength` e profundidade (Z) é `thickness`; senão, invertido — porque uma parede leste/oeste é fina em X e comprida em Z.

```js
const side = (wallLength - doorWidth) / 2;
const lintelH = height - doorHeight;
const lintelY = doorHeight + lintelH / 2;
```

Se **tem** porta: `side` é a largura de cada pedaço de parede maciça ao lado do vão (o que sobra da parede dividido pelos dois lados). `lintelH`/`lintelY`: a "verga" (o pedaço acima da porta, do topo da porta até o teto) — altura é o que falta da parede menos a altura da porta, centro vertical no meio desse trecho.

```js
   if (isAlongX) {
      helpers.createBlock(side, height, thickness, centerX - doorWidth / 2 - side / 2, y, centerZ, material);
      helpers.createBlock(side, height, thickness, centerX + doorWidth / 2 + side / 2, y, centerZ, material);
      helpers.createBlock(doorWidth, lintelH, thickness, centerX, lintelY, centerZ, material);
   } else {
      helpers.createBlock(thickness, height, side, centerX, y, centerZ - doorWidth / 2 - side / 2, material);
      helpers.createBlock(thickness, height, side, centerX, y, centerZ + doorWidth / 2 + side / 2, material);
      helpers.createBlock(thickness, lintelH, doorWidth, centerX, lintelY, centerZ, material);
   }
}
```

Três caixas formam a parede com vão: uma à esquerda do vão, uma à direita, e a verga por cima cobrindo a largura inteira do vão (`doorWidth`) na altura `lintelY`. Os dois ramos (`isAlongX` verdadeiro/falso) fazem exatamente a mesma coisa, só trocando qual eixo recebe o deslocamento lateral — a mesma técnica de "moldura ao redor de um vão" usada em `subtractRect`, só que numa dimensão (dois lados + o topo) em vez de um anel completo em duas.
