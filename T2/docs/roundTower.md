# `roundTower.js` — explicação linha a linha

Arquivo: [`T2/js/world/roundTower.js`](../js/world/roundTower.js)

Constrói uma torre redonda completa do castelo: a casca cilíndrica (com porta, seteiras e parapeito crenelado no topo, todos "furados" por CSG — ver [`docs/csgTools.md`](csgTools.md)), o piso/deck interno com o vão da escada, a escada propriamente dita e os colisores invisíveis que substituem a malha CSG (que não serve como colisão real) por volumes simples. O jogo chama `createRoundTower` uma vez para cada torre, passando apenas sua posição `(x, z)` — toda a geometria é derivada dessa posição e das constantes de [`config.js`](../js/config.js) (`ROUND_TOWER`, `ARROW_SLIT`, `CASTLE`).

A peça central para entender o arquivo é a convenção de ângulo usada em toda a torre: um ponto a uma distância `r` do centro, no ângulo `angle`, fica em `(x + sin(angle) * r, z + cos(angle) * r)` — ou seja, `sin` dá o deslocamento em X e `cos` o deslocamento em Z (e não o inverso, como seria a convenção trigonométrica "de livro-texto" com X/Y). Essa é a mesma convenção do `rotation.y` do Three.js: girar um objeto por `rotation.y = angle` e depois andar ao longo do seu eixo local +Z o move, no mundo, exatamente por `(sin(angle), cos(angle))` vezes a distância andada. Usar a mesma convenção para posicionar os *cutters* e para girá-los (`rotationY = angle`) é o que garante que cada seteira/porta fique **radialmente alinhada**: olhando para fora do centro da torre, perpendicular à parede curva naquele ponto.

---

## Imports e constantes de módulo (linhas 1-12)

```js
import * as THREE from 'three';
import { ARROW_SLIT, CASTLE, ROUND_TOWER } from '../config.js';
import { carve, createArchCutter, createBoxCutter, createCollider, createCsgMesh, toCsg } from './csgTools.js';

const RADIUS = CASTLE.towerDiameter / 2;
const INNER_RADIUS = RADIUS - ROUND_TOWER.wallThickness;
const FLOOR_Y = CASTLE.wallHeight + CASTLE.wallWalkThickness + ROUND_TOWER.floorOffset;
const DECK_Y = FLOOR_Y + ROUND_TOWER.stepCount * ROUND_TOWER.stepRise;
const TOP_Y = DECK_Y + ROUND_TOWER.parapetHeight;
const CUTTER_RADIUS = RADIUS - 0.2;
const STAIR_LENGTH = ROUND_TOWER.stepCount * ROUND_TOWER.stepRun;
const WELL_WIDTH = ROUND_TOWER.stairWidth + 2 * ROUND_TOWER.wellMargin;
```

- `THREE`: só para `CylinderGeometry`/`Mesh` nos corpos sólidos (a torre em si, a câmara interna, o piso); os *cutters* vêm prontos de `csgTools.js`.
- `ARROW_SLIT`, `CASTLE`, `ROUND_TOWER`: blocos de configuração de [`config.js`](../js/config.js). `ARROW_SLIT` dá a forma das seteiras (compartilhada com as muralhas retas, em `castleExterior.js`); `ROUND_TOWER` tem todos os parâmetros específicos da torre redonda; `CASTLE` dá a altura da muralha (`wallHeight`), a espessura do caminho de ronda (`wallWalkThickness`) e o diâmetro padrão de torre (`towerDiameter`), que a torre redonda herda em vez de ter seu próprio diâmetro.
- `carve`, `createArchCutter`, `createBoxCutter`, `createCollider`, `createCsgMesh`, `toCsg`: toda a API de [`csgTools.js`](../js/world/csgTools.js) — ver [`docs/csgTools.md`](csgTools.md) para o que cada uma faz.

As oito constantes seguintes são calculadas **uma única vez**, no carregamento do módulo (não dependem de `x`/`z`, então são iguais para todas as torres):

- `RADIUS`: raio externo da torre, metade do diâmetro padrão de torre do castelo.
- `INNER_RADIUS`: raio da cavidade interna — o raio externo menos a espessura da parede (`ROUND_TOWER.wallThickness`). É o raio usado pela câmara oca, pelo piso/deck e pelos colisores de parede.
- `FLOOR_Y`: a altura do piso térreo da torre. A torre fica apoiada sobre o topo da muralha (`CASTLE.wallHeight`) mais a espessura do caminho de ronda que corre por cima dela (`CASTLE.wallWalkThickness`); `ROUND_TOWER.floorOffset` é uma folga extra pequena (4cm) para o piso da torre não ficar exatamente coincidente com o caminho de ronda (evita *z-fighting* e garante uma pequena borda/degrau na transição).
- `DECK_Y`: a altura do piso superior (o deck, de onde se vê o parapeito) — `FLOOR_Y` mais a altura total que a escada sobe (`stepCount` degraus de `stepRise` cada).
- `TOP_Y`: a altura do topo da torre (o topo do parapeito) — `DECK_Y` mais `ROUND_TOWER.parapetHeight`. É também a altura total do cilindro externo da torre (ver `createShell`).
- `CUTTER_RADIUS`: o raio em que os *cutters* radiais (porta, seteiras, crenéis) são posicionados — ligeiramente menor que `RADIUS` (0.2m de margem) para garantir que o *cutter*, que tem sua própria profundidade (`cutterDepth`), comece de dentro da parede e a atravesse inteira até fora, sem deixar nenhuma "casca" não furada por erro de arredondamento.
- `STAIR_LENGTH`: comprimento total (na direção de avanço) da escada: número de degraus vezes a corrida (`stepRun`) de cada um.
- `WELL_WIDTH`: a largura do vão no deck por onde a escada emerge: a largura da própria escada (`stairWidth`) mais uma margem (`wellMargin`) de cada lado, para o vão ser um pouco mais largo que os degraus.

## `createRoundTower` — ponto de entrada (linhas 14-27)

```js
export function createRoundTower(parent, helpers, materials, x, z) {
   const placement = {
      x,
      z,
      signX: -Math.sign(x),
      signZ: -Math.sign(z),
      doorAngle: Math.atan2(-Math.sign(x), -Math.sign(z)),
   };

   createShell(parent, materials, placement);
   createDeck(parent, materials, placement);
   createStairs(helpers, materials, placement);
   createColliders(parent, placement);
}
```

Função exportada, chamada (presumivelmente de [`castleExterior.js`](../js/world/castleExterior.js)) uma vez por torre redonda, passando o grupo-pai (`parent`), as fábricas de primitivas (`helpers`, de [`castleHelpers.js`](../js/world/castleHelpers.js) — ver [`docs/castleHelpers.md`](castleHelpers.md)), os materiais prontos e a posição `(x, z)` do centro da torre.

Monta primeiro o objeto `placement`, que empacota tudo que as funções internas precisam saber sobre esta torre específica, para não repetir esses cálculos em cada uma:

- `x`, `z`: a posição do centro, repassada.
- `signX: -Math.sign(x)`, `signZ: -Math.sign(z)`: o sinal **invertido** de cada coordenada. As torres redondas ficam nos quatro cantos do castelo (`x` e `z` diferentes de zero, com sinais que identificam o canto); o sinal invertido dá a direção "para dentro do pátio" em cada eixo — usado para decidir de que lado a escada/poço do deck ficam (sempre do lado de dentro da torre, nunca do lado de fora voltado para o exterior do castelo).
- `doorAngle: Math.atan2(-Math.sign(x), -Math.sign(z))`: o ângulo (na convenção descrita na introdução, onde `sin` é X e `cos` é Z) que aponta do centro da torre **para o pátio**. `Math.atan2(a, b)` devolve o ângulo cujo seno é proporcional a `a` e cujo cosseno é proporcional a `b`; aqui `a = -sign(x)` e `b = -sign(z)` são exatamente `signX`/`signZ` definidos acima — ou seja, `doorAngle` é o ângulo da diagonal que aponta na direção `(signX, signZ)`, apontando do canto onde a torre está de volta para o centro do castelo. É por isso que a porta (criada em `createShell`) sempre abre voltada para o pátio interno, nunca para fora da muralha.

Depois chama, em ordem, as quatro funções que efetivamente criam geometria: a casca da torre, o deck, a escada e por fim os colisores (que dependem de tudo que já foi definido nas constantes de módulo, não da ordem de criação visual).

## `radialCutterPosition` (linhas 29-34)

```js
function radialCutterPosition({ x, z }, angle) {
   return {
      x: x + Math.sin(angle) * CUTTER_RADIUS,
      z: z + Math.cos(angle) * CUTTER_RADIUS,
   };
}
```

A função geométrica central do arquivo: dado o centro da torre e um ângulo, devolve o ponto na circunferência de raio `CUTTER_RADIUS` naquele ângulo, na convenção `sin → X`, `cos → Z` explicada na introdução. É chamada para posicionar **qualquer** *cutter* radial — porta, seteiras, crenéis — sempre no mesmo raio (perto da espessura real da parede), variando só o ângulo e a altura (`y`) de cada chamador.

## `createRadialSlit` (linhas 36-39)

```js
function createRadialSlit(placement, angle, baseY) {
   const { x, z } = radialCutterPosition(placement, angle);
   return createArchCutter(ARROW_SLIT.width, ARROW_SLIT.straightHeight, ROUND_TOWER.cutterDepth, x, baseY, z, angle);
}
```

Fabrica o *cutter* de uma seteira (fresta de arqueiro): calcula sua posição na parede via `radialCutterPosition` e cria um `createArchCutter` (ver [`docs/csgTools.md`](csgTools.md)) com a largura/altura padrão de seteira (`ARROW_SLIT`, compartilhada com as muralhas retas) e a profundidade de corte da torre (`ROUND_TOWER.cutterDepth`, suficiente para atravessar a parede curva). `baseY` (a altura da base da seteira) é passado por quem chama, porque a mesma função é usada duas vezes por ângulo, em duas alturas diferentes (ver `createShell`). O último argumento, `angle`, vira o `rotationY` do *cutter* — garantindo que a seteira fique radial (perpendicular à parede, "olhando para fora"), e não tangencial.

## `createCrenel` (linhas 41-44)

```js
function createCrenel(placement, angle) {
   const { x, z } = radialCutterPosition(placement, angle);
   return createBoxCutter(ROUND_TOWER.crenelWidth, 2 * ROUND_TOWER.crenelHeight, ROUND_TOWER.cutterDepth, x, TOP_Y, z, angle);
}
```

Fabrica o *cutter* de um crenel (o entalhe vazado do parapeito, entre dois merlões/ameias). Mesma lógica de posicionamento radial, mas usando `createBoxCutter` (sem arco — um crenel é um recorte reto) e sempre na altura fixa `TOP_Y` (o topo da torre). A altura do *cutter* é `2 * ROUND_TOWER.crenelHeight` — o dobro da profundidade real do entalhe (`crenelHeight`) — porque a caixa é centrada em `TOP_Y`: ela cobre de `TOP_Y - crenelHeight` até `TOP_Y + crenelHeight`. A metade de baixo recorta o entalhe no corpo do parapeito; a metade de cima "sobra" acima do topo da torre (fora do sólido original), o que não tem efeito na subtração, mas garante que o corte chegue exatamente até a borda superior, sem risco de sobrar uma fina lâmina de material por erro de arredondamento — o entalhe fica aberto para o céu, como um crenel de verdade.

## `createShell` (linhas 46-82)

```js
function createShell(parent, materials, placement) {
   const { x, z, doorAngle } = placement;

   const body = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS, RADIUS, TOP_Y, 32), materials.tower);
   body.position.set(x, TOP_Y / 2, z);

   const chamberHeight = TOP_Y - FLOOR_Y + 1;
   const chamber = new THREE.Mesh(new THREE.CylinderGeometry(INNER_RADIUS, INNER_RADIUS, chamberHeight, 32));
   chamber.position.set(x, FLOOR_Y + chamberHeight / 2, z);

   const doorPosition = radialCutterPosition(placement, doorAngle);
   const door = createArchCutter(
      ROUND_TOWER.doorWidth,
      ROUND_TOWER.doorStraightHeight,
      ROUND_TOWER.cutterDepth,
      doorPosition.x,
      FLOOR_Y,
      doorPosition.z,
      doorAngle,
   );

   const cutters = [chamber, door];

   for (const offset of ROUND_TOWER.slitAngles) {
      const angle = doorAngle + Math.PI + offset;
      cutters.push(createRadialSlit(placement, angle, ROUND_TOWER.lowerSlitY));
      cutters.push(createRadialSlit(placement, angle, FLOOR_Y + ROUND_TOWER.upperSlitOffset));
   }

   for (let i = 0; i < ROUND_TOWER.crenelCount; i++) {
      cutters.push(createCrenel(placement, doorAngle + (i * 2 * Math.PI) / ROUND_TOWER.crenelCount));
   }

   const shell = carve(body, cutters);
   shell.userData.noCollision = true;
   parent.add(shell);
}
```

A função mais longa do arquivo: monta o cilindro sólido da torre e sucessivamente remove dele (via `carve`) tudo que precisa ser vazio — a cavidade interna, a porta, as seteiras e os crenéis do parapeito — numa única passada de CSG.

**O corpo sólido.** `body` é um cilindro `CylinderGeometry(RADIUS, RADIUS, TOP_Y, 32)` (raio igual no topo e na base — paredes retas, não um tronco de cone; 32 segmentos radiais para a curva ficar lisa). Sua altura é `TOP_Y` (a altura inteira da torre, do chão `y = 0` até o topo do parapeito) e, como `CylinderGeometry` centra sua própria origem na metade da altura, `body.position.set(x, TOP_Y / 2, z)` sobe o centro para que a base fique em `y = 0` e o topo em `y = TOP_Y`.

**A cavidade interna.** `chamber` é um cilindro mais estreito (`INNER_RADIUS`) que representa o espaço vazio por dentro da torre, do piso térreo até acima do topo. `chamberHeight = TOP_Y - FLOOR_Y + 1`: começa em `FLOOR_Y` (abaixo disso é a base sólida da torre, apoiada na muralha — ver `createColliders`) e vai até `TOP_Y`, **mais 1 metro de sobra** — assim como o crenel acima, essa sobra garante que a cavidade atravesse completamente o topo da torre (sem deixar uma fina tampa sólida por erro de arredondamento), deixando o topo da torre aberto para o jogador ficar de pé no deck, dentro do parapeito. `chamber.position.set(x, FLOOR_Y + chamberHeight / 2, z)` centra essa altura corretamente a partir de `FLOOR_Y`.

**A porta.** `doorPosition = radialCutterPosition(placement, doorAngle)`: a posição na parede, no ângulo que aponta para o pátio (calculado em `createRoundTower`). `door = createArchCutter(...)` com a largura/altura de porta do config (`doorWidth`, `doorStraightHeight`), profundidade `cutterDepth`, na altura do piso `FLOOR_Y` (a base do vão fica no chão) e girada por `doorAngle` — a porta sempre abre para dentro do castelo.

**As seteiras.** `ROUND_TOWER.slitAngles` é uma lista de pequenos deslocamentos angulares (ex.: `[-0.9, 0, 0.9]` radianos) relativos ao lado **oposto** à porta: `angle = doorAngle + Math.PI + offset` soma 180° (`Math.PI`) a `doorAngle` para apontar para o lado externo da torre (voltado para fora do castelo, de onde vêm os atacantes), e então espalha `offset` para os lados — três seteiras nesse exemplo, uma de frente e uma de cada lado, cobrindo um arco de visão/tiro mais largo. Para cada ângulo, duas seteiras são criadas na mesma direção radial, mas em alturas diferentes (`ROUND_TOWER.lowerSlitY`, uma altura fixa perto do chão, e `FLOOR_Y + ROUND_TOWER.upperSlitOffset`, relativa ao piso da torre) — duas fileiras de seteiras, uma embaixo e uma mais alta, sem precisar de um segundo andar real.

**Os crenéis.** O laço final espalha `ROUND_TOWER.crenelCount` crenéis uniformemente pelos 360° do topo da torre: `doorAngle + (i * 2 * Math.PI) / ROUND_TOWER.crenelCount` divide o círculo completo (`2π`) em `crenelCount` partes iguais, começando do ângulo da porta (só para ter uma referência fixa — o resultado visual é o mesmo começando de qualquer ângulo, já que os crenéis são igualmente espaçados). Cada um gera um corte (`createCrenel`) na altura fixa `TOP_Y`.

**A subtração final.** `carve(body, cutters)` (ver [`docs/csgTools.md`](csgTools.md)) subtrai, em sequência, a cavidade, a porta, todas as seteiras e todos os crenéis do cilindro sólido, devolvendo um único mesh já com todos os furos. `shell.userData.noCollision = true` marca esse mesh para o sistema de colisão **ignorar** sua geometria real (uma malha resultante de várias subtrações booleanas encadeadas não é confiável/eficiente para detecção de colisão) — a solidez física da torre é recriada à parte, com caixas simples, em `createWallColliders`. Por fim, `parent.add(shell)` adiciona a casca pronta à cena.

## `createDeck` (linhas 84-103)

```js
function createDeck(parent, materials, { x, z, signX, signZ }) {
   const thickness = ROUND_TOWER.deckThickness;

   const slab = new THREE.Mesh(new THREE.CylinderGeometry(INNER_RADIUS + 0.05, INNER_RADIUS + 0.05, thickness, 32));
   slab.position.set(x, DECK_Y - thickness / 2, z);

   const wellLength = ROUND_TOWER.wellStart + RADIUS;
   const well = createBoxCutter(
      WELL_WIDTH,
      2 * thickness,
      wellLength,
      x + signX * ROUND_TOWER.stairOffset,
      DECK_Y - thickness / 2,
      z + signZ * (ROUND_TOWER.wellStart - wellLength / 2),
   );

   const deck = createCsgMesh(toCsg(slab).subtract(toCsg(well)), materials.platform);
   deck.userData.noCollision = true;
   parent.add(deck);
}
```

Constrói o piso superior (o deck, de onde se alcança o parapeito), com um vão por onde a escada sobe.

- `slab`: um disco cilíndrico de raio `INNER_RADIUS + 0.05` (5cm maior que a cavidade interna da torre — ligeiramente "encaixado" na parede, para não deixar uma fresta visível entre o deck e a parede curva) e espessura `thickness` (`ROUND_TOWER.deckThickness`). `slab.position.set(x, DECK_Y - thickness / 2, z)` posiciona o centro de forma que o **topo** do deck fique exatamente em `DECK_Y` (a altura de chegada da escada) — a mesma convenção de "topo conhecido, centro calculado" vista em `castleInterior.js` (`addRoofSlab`, ver [`docs/castleInterior.md`](castleInterior.md)).
- `wellLength = ROUND_TOWER.wellStart + RADIUS`: o comprimento (na direção radial, ao longo de Z local da torre) do vão da escada no deck — da distância `wellStart` (onde o vão começa, perto do centro) até além da borda externa da torre (`+ RADIUS`, garantindo que o corte atravesse toda a espessura do deck naquela direção, sem deixar sobra na borda).
- `well`: um `createBoxCutter` (sem rotação — a escada sempre sobe alinhada ao eixo Z local da torre) com largura `WELL_WIDTH` (a largura da escada mais a margem do poço, constante de módulo), altura `2 * thickness` (mesma lógica de sobra do crenel: atravessa o deck de sobra para cima e para baixo) e comprimento `wellLength`. Sua posição em X é deslocada por `signX * ROUND_TOWER.stairOffset` (o mesmo lado em que a escada real fica, calculado em `createStairs`) e em Z por `signZ * (ROUND_TOWER.wellStart - wellLength / 2)` — o centro do retângulo do vão, a partir de onde ele começa (`wellStart`) até onde termina, projetado para o lado interno da torre (`signZ`).
- `createCsgMesh(toCsg(slab).subtract(toCsg(well)), materials.platform)`: aqui a subtração é feita "na mão" (sem usar `carve`, já que não há necessidade de trocar nenhum mesh já na cena — o disco `slab` nunca foi adicionado a nenhum `parent`). Resultado: um disco com um retângulo vazado, por onde a escada emerge.
- `deck.userData.noCollision = true`: mesma razão da casca — a colisão real do deck é recriada com caixas simples em `createDeckColliders`.

## `createStairs` (linhas 105-123)

```js
function createStairs(helpers, materials, { x, z, signX, signZ }) {
   const steps = helpers.createSimpleStairs({
      x: x + signX * ROUND_TOWER.stairOffset,
      y: FLOOR_Y,
      z: z + (signZ * STAIR_LENGTH) / 2,
      stepWidth: ROUND_TOWER.stairWidth,
      stepRise: ROUND_TOWER.stepRise,
      stepRun: ROUND_TOWER.stepRun,
      steps: ROUND_TOWER.stepCount,
      material: materials.platform,
      axis: 'z',
      sign: -signZ,
   });

   for (const step of steps) {
      step.castShadow = true;
      step.receiveShadow = true;
   }
}
```

Delega a construção física dos degraus para `helpers.createSimpleStairs` (de [`castleHelpers.js`](../js/world/castleHelpers.js) — ver [`docs/castleHelpers.md`](castleHelpers.md) para a mecânica de empilhamento de blocos), passando:

- `x: x + signX * ROUND_TOWER.stairOffset`: a escada fica deslocada do centro da torre pelo mesmo lado (`signX`) usado no vão do deck, por `stairOffset` (um valor negativo no config, então o deslocamento real é oposto ao sinal — ajustado empiricamente para encostar a escada perto da parede interna, sem colidir com ela).
- `z: z + (signZ * STAIR_LENGTH) / 2`: `createSimpleStairs` recebe `x`/`z` como o **início** da escada (de onde se começa a subir), não o centro; como a escada mede `STAIR_LENGTH` no total, deslocar por metade disso (na direção `signZ`, para dentro da torre) posiciona corretamente o ponto de partida a partir do centro da torre.
- `stepWidth`/`stepRise`/`stepRun`/`steps`: vêm diretamente de `ROUND_TOWER` — a mesma proporção de degrau usada em todo o resto da torre (coerente com `STAIR_LENGTH`/`DECK_Y`, calculados com os mesmos valores).
- `axis: 'z'`: a escada avança ao longo do eixo Z local da torre (coerente com o vão do deck, que também é alinhado em Z).
- `sign: -signZ`: o sentido de avanço é o **oposto** de `signZ`. Como `z` (o ponto de início) já foi deslocado para dentro da torre por `signZ`, a escada precisa andar de volta, para fora (`-signZ`), subindo em direção à parede/vão onde o deck a espera.

O laço final (`step.castShadow = true; step.receiveShadow = true;`) ativa sombra em cada bloco de degrau — `createSimpleStairs` não faz isso por padrão (é genérica para qualquer escada do jogo); aqui é ligado explicitamente porque as escadas das torres ficam bem visíveis sob a luz que entra pelo vão do deck.

## `createColliders` (linhas 125-130)

```js
function createColliders(parent, placement) {
   const { x, z } = placement;
   createCollider(parent, 2 * RADIUS, FLOOR_Y, 2 * RADIUS, x, FLOOR_Y / 2, z);
   createDeckColliders(parent, placement);
   createWallColliders(parent, placement);
}
```

Agrupa a criação de **todos** os colisores físicos da torre (necessários porque `shell` e `deck` foram marcados `noCollision`, por serem malhas CSG). Três partes:

- Um colisor único, maciço, para a **base** da torre: uma caixa de `2 * RADIUS` (o diâmetro) por `FLOOR_Y` (do chão até o piso térreo) por `2 * RADIUS`, centrada em `(x, FLOOR_Y / 2, z)`. Representa o volume sólido abaixo do piso da torre (a parte que, na casca CSG, nem tem cavidade — a `chamber` só começa em `FLOOR_Y`), simplificado como uma caixa em vez de um cilindro porque, para fins de colisão nessa região (bloquear o jogador por baixo do piso), a forma exata não importa.
- `createDeckColliders`: os colisores do piso superior (explicado abaixo).
- `createWallColliders`: o anel de colisores da parede curva (explicado abaixo).

## `createDeckColliders` (linhas 132-154)

```js
function createDeckColliders(parent, { x, z, signX, signZ }) {
   const thickness = ROUND_TOWER.deckThickness;
   const y = DECK_Y - thickness / 2;
   const wellInner = ROUND_TOWER.stairOffset + WELL_WIDTH / 2;
   const wellOuter = WELL_WIDTH / 2 - ROUND_TOWER.stairOffset;

   const innerWidth = INNER_RADIUS - wellInner;
   createCollider(parent, innerWidth, thickness, 2 * INNER_RADIUS, x + signX * (wellInner + innerWidth / 2), y, z);

   const outerWidth = INNER_RADIUS - wellOuter;
   createCollider(parent, outerWidth, thickness, 2 * INNER_RADIUS, x - signX * (wellOuter + outerWidth / 2), y, z);

   const landingDepth = INNER_RADIUS - ROUND_TOWER.wellStart;
   createCollider(
      parent,
      WELL_WIDTH,
      thickness,
      landingDepth,
      x + signX * ROUND_TOWER.stairOffset,
      y,
      z + signZ * (ROUND_TOWER.wellStart + landingDepth / 2),
   );
}
```

Recria, com três caixas simples, a mesma forma de "disco com um vão retangular" que `createDeck` fez por CSG (análogo ao que `subtractRect` faz em [`castleInterior.js`](../js/world/castleInterior.js) — ver [`docs/castleInterior.md`](castleInterior.md) — mas aqui calculado à mão, peça por peça, em vez de com uma função genérica de "anel ao redor de um buraco").

`y = DECK_Y - thickness / 2`: mesma altura central do deck real, para os colisores coincidirem exatamente com a malha visual.

`wellInner`/`wellOuter`: as distâncias (a partir do centro da torre, ao longo de X, já que o vão é deslocado por `signX * stairOffset`) até cada borda do vão do deck — `wellInner` do lado de dentro (mais próximo de onde `stairOffset` desloca o vão) e `wellOuter` do lado de fora. Repare que, como `stairOffset` é negativo, `wellInner` subtrai e `wellOuter` soma seu valor absoluto — os dois juntos (`wellInner + wellOuter = WELL_WIDTH`) sempre somam a largura total do vão, independente do deslocamento.

- **Faixa interna** (entre o centro da torre e o vão): `innerWidth = INNER_RADIUS - wellInner` é o que resta do raio interno depois de tirar a distância até o vão; a caixa tem essa largura, a espessura do deck, e profundidade `2 * INNER_RADIUS` (o diâmetro interno — cobre toda a extensão perpendicular ao eixo X, de um lado a outro da torre, sem se preocupar em recortar essa dimensão). Sua posição em X, `x + signX * (wellInner + innerWidth / 2)`, centra essa faixa exatamente entre o centro da torre e a borda interna do vão, do lado `signX`.
- **Faixa externa** (do outro lado do vão, até a parede): mesma lógica espelhada, usando `wellOuter`/`outerWidth` e o sinal oposto (`x - signX * (...)`, porque essa faixa fica no lado contrário ao deslocamento do vão).
- **Faixa de desembarque** (a "ponta" do deck, na direção Z, entre o início do vão e a parede interna da torre): `landingDepth = INNER_RADIUS - ROUND_TOWER.wellStart` é a distância restante, na direção de avanço da escada, depois do ponto onde o vão termina (`wellStart`) até a parede. A caixa tem a largura do vão (`WELL_WIDTH` — cobre exatamente a abertura, lateralmente) e essa profundidade, posicionada em Z a partir de `wellStart` mais metade de `landingDepth` (seu centro), na direção `signZ` (para dentro da torre).

Juntas, as três caixas cobrem o deck inteiro **menos** a área do vão da escada — sem usar nenhuma operação booleana, só geometria de retângulos calculada diretamente.

## `createWallColliders` (linhas 156-176)

```js
function createWallColliders(parent, { x, z, doorAngle }) {
   const height = TOP_Y - FLOOR_Y;
   const size = ROUND_TOWER.wallColliderSize;
   const ringRadius = RADIUS - ROUND_TOWER.wallThickness / 2;

   for (let i = 0; i < ROUND_TOWER.wallColliderCount; i++) {
      const angle = doorAngle + (i * 2 * Math.PI) / ROUND_TOWER.wallColliderCount;
      const distanceToDoor = Math.abs(Math.atan2(Math.sin(angle - doorAngle), Math.cos(angle - doorAngle)));
      if (distanceToDoor < ROUND_TOWER.doorGapAngle) continue;

      createCollider(
         parent,
         size,
         height,
         size,
         x + Math.sin(angle) * ringRadius,
         FLOOR_Y + height / 2,
         z + Math.cos(angle) * ringRadius,
      );
   }
}
```

Substitui a parede curva da casca (CSG, `noCollision`) por um **anel de pequenas caixas** colocadas ao redor de toda a circunferência, aproximando a curva por segmentos — a mesma ideia de "poligonal aproximando um círculo" usada pelos `radialSegments` de uma `CylinderGeometry`, só que aplicada manualmente a colisores.

- `height = TOP_Y - FLOOR_Y`: a altura coberta pelos colisores — do piso da torre até o topo, cobrindo toda a extensão vertical da parede.
- `ringRadius = RADIUS - ROUND_TOWER.wallThickness / 2`: o raio do **meio** da espessura da parede (não o raio externo nem o interno) — para cada caixa de colisão ficar centrada dentro da espessura real da parede.
- O laço roda `wallColliderCount` vezes (36, no config — ou seja, caixas a cada 10°), com `angle = doorAngle + (i * 2 * Math.PI) / ROUND_TOWER.wallColliderCount` distribuindo-as uniformemente pelo círculo completo, começando da direção da porta (só como referência, igual aos crenéis).
- **O "buraco" na porta.** `distanceToDoor = Math.abs(Math.atan2(Math.sin(angle - doorAngle), Math.cos(angle - doorAngle)))` calcula a menor distância angular entre `angle` e `doorAngle`. A diferença direta `angle - doorAngle` não bastaria sozinha, porque ângulos "dão a volta": `doorAngle` poderia estar, por exemplo, a `+170°` de um colisor e a `-190°` do mesmo colisor (a mesma posição física, duas representações numéricas diferentes) — sem tratar isso, um colisor do lado "errado" do ponto de corte poderia parecer muito mais distante do que realmente está. Passar a diferença por `sin`/`cos` e de volta por `atan2` normaliza o resultado para o intervalo `[-π, π]` (sempre o caminho mais curto ao redor do círculo); `Math.abs` então dá a distância angular absoluta, independente do sentido. Se essa distância for menor que `ROUND_TOWER.doorGapAngle`, o colisor seria colocado bem onde está a porta — `continue` pula essa iteração, deixando um vão livre no anel de colisores exatamente do tamanho da porta, para o jogador poder atravessar.
- Para os ângulos que sobram, `createCollider` cria uma caixa `size × height × size` (um cubo, já que `wallColliderSize` é usado nas duas dimensões horizontais) na posição `(x + sin(angle) * ringRadius, FLOOR_Y + height / 2, z + cos(angle) * ringRadius)` — a mesma convenção `sin → X, cos → Z` usada em toda a torre, aplicada agora ao longo do círculo médio da parede.
