# `environment.js` — explicação linha a linha

Arquivo: [`T2/js/world/environment.js`](../js/world/environment.js)

Constrói tudo que fica **fora** do castelo propriamente dito (que é responsabilidade de [`castle.js`](../js/world/castle.js)/[`castleExterior.js`](../js/world/castleExterior.js)): o fosso d'água ao redor, o aterro/ponte de acesso ligando a margem ao portão, uma pequena ilha com uma ruína em ponta de estrada, e as faixas de grama/areia/pedra que cobrem cada superfície. Toda a geometria é construída com primitivas do three.js (caixas e cilindros) posicionadas a partir de constantes de [`config.js`](../js/config.js), com um uso pontual de CSG (via [`csgTools.js`](csgTools.md)) para a areia que precisa se encaixar no contorno redondo da ilha e para a ruína (que tem porta, interior vazado e uma "brecha" cortada na parede).

O módulo expõe duas funções: `buildEnvironment`, chamada uma vez em [`main.js`](../js/main.js) para montar toda essa cena; e `rescuePlayerFromMoat`, chamada a cada frame do loop principal para teleportar o jogador de volta ao ponto inicial se ele cair na água e descer demais.

---

## Imports (linhas 1-3)

```js
import * as THREE from 'three';
import { CAMERA, ENVIRONMENT, PLAYER } from '../config.js';
import { carve, createArchCutter, createBoxCutter, createCsgMesh, toCsg } from './csgTools.js';
```

`THREE`: geometrias (`BoxGeometry`, `CylinderGeometry`), `Mesh`, `MeshLambertMaterial`, `Group`. `CAMERA`, `ENVIRONMENT`, `PLAYER` de `config.js`: `CAMERA.initialPosition` é usado por `rescuePlayerFromMoat` como ponto de teleporte; `ENVIRONMENT` é o bloco com todas as constantes de cor/posição/dimensão lidas neste arquivo (cores, as alturas `waterY`/`stoneTopY`/`grassTopY`/`sandTopY`, as extensões em Z do aterro/pescoço/caminho, os parâmetros da ilha e o sub-objeto `ruin`); `PLAYER.height` dá a distância entre o olho da câmera e os pés do jogador, necessária para `rescuePlayerFromMoat` calcular onde os pés estão a partir da posição da câmera. As cinco funções de [`csgTools.js`](csgTools.md) (`carve`, `createArchCutter`, `createBoxCutter`, `createCsgMesh`, `toCsg`) são usadas em `createSandPath` (para recortar a faixa de areia no contorno redondo da ilha) e em `createRuin` (para esvaziar o interior da torre em ruínas e abrir sua porta e sua brecha).

## `buildEnvironment` (linhas 5-26)

```js
export function buildEnvironment(scene, groundPlane) {
   const environment = new THREE.Group();
   environment.name = 'Environment';

   const materials = {
      foundation: createStoneMaterial(ENVIRONMENT.foundationColor),
      stone: createStoneMaterial(ENVIRONMENT.stoneColor),
      grass: createStoneMaterial(ENVIRONMENT.grassColor),
      sand: createStoneMaterial(ENVIRONMENT.sandColor),
   };

   createWater(groundPlane);
   createFoundation(environment, materials);
   createEmbankment(environment, materials);
   createNeck(environment, materials);
   createIsland(environment, materials);
   createSandPath(environment, materials);
   createRuin(environment, materials);

   scene.add(environment);
   return environment;
}
```

Ponto de entrada exportado, chamado uma vez em `main.js` (`const environment = buildEnvironment(scene, groundPlane);`). Recebe a `scene` e o `groundPlane` — um plano já criado em [`sceneSetup.js`](../js/core/sceneSetup.js) e usado como chão genérico da cena, que esta função reaproveita como a superfície da água (ver `createWater`).

- Cria um `THREE.Group` vazio chamado `'Environment'`: todo o resto do ambiente é adicionado a esse grupo, nunca direto na `scene` — é esse grupo que `main.js` depois passa para `collisionSystem.registerGroup(environment)`, registrando automaticamente como sólido de colisão **cada mesh** adicionado a ele (exceto algum com `userData.noCollision`, convenção de [`collisionSystem.js`](../js/systems/collisionSystem.js); nenhuma mesh criada aqui usa essa flag, então tudo neste arquivo colide).
- `materials`: um material por "tipo de superfície" (fundação, pedra, grama, areia), cada um criado uma única vez e reutilizado por várias peças de geometria — mesma estratégia de `castleHelpers.js` (ver [`castleHelpers.md`](castleHelpers.md)), evitando duplicar materiais idênticos.
- As sete chamadas seguintes constroem, nesta ordem: a água (reposiciona o `groundPlane` existente), a fundação (base de pedra sob o castelo, visível por baixo da linha d'água), o aterro de acesso, o "pescoço" que liga o aterro à ilha, a ilha, a faixa de areia que atravessa tudo isso, e por fim a ruína decorativa na ilha. A ordem importa pouco entre si (são peças independentes), exceto que `createSandPath` depende da ilha já ter sua geometria definida (usa o mesmo raio para recortar a areia) e `createRuin` é posicionada dentro da área da ilha.
- `scene.add(environment)` adiciona o grupo inteiro à cena de uma vez (todas as peças já são filhas dele); devolve o grupo para `main.js` registrar a colisão.

## `rescuePlayerFromMoat` (linhas 28-33)

```js
export function rescuePlayerFromMoat(cameraManager) {
   if (cameraManager.isOrbitMode) return;

   const feetY = cameraManager.camera.position.y - PLAYER.height;
   if (feetY < ENVIRONMENT.rescueY) cameraManager.camera.position.copy(CAMERA.initialPosition);
}
```

Segunda função exportada, chamada a cada frame pelo loop de `main.js` (`rescuePlayerFromMoat(cameraManager)`). Sua única tarefa é impedir que o jogador fique permanentemente submerso ou caia para fora do mundo navegável caindo na água.

- `if (cameraManager.isOrbitMode) return`: no modo órbita (câmera livre, sem o jogador "andando"), não há jogador para resgatar — a verificação não se aplica e a função sai imediatamente.
- `feetY = cameraManager.camera.position.y - PLAYER.height`: a câmera representa os olhos do jogador; subtraindo `PLAYER.height` (1.7 m, de `config.js`) chega-se à altura dos pés — a mesma conta que `collisionSystem.js` faz para posicionar sua caixa de colisão.
- `if (feetY < ENVIRONMENT.rescueY)`: `rescueY` (-1) fica um pouco abaixo de `waterY` (-1.5)... na verdade *acima* de `waterY` em valor (-1 > -1.5) — ou seja, o resgate dispara **antes** dos pés chegarem ao fundo real da água, assim que eles afundam abaixo da superfície da água por uma margem razoável. Isso cobre o caso em que o jogador escorrega da margem para dentro do fosso: ele pode boiar momentaneamente na superfície (`waterY`, registrada como `floor` de colisão por `createWater`/`registerFloor`), mas se continuar afundando (sem chão sob os pés além daquele plano), o teletransporte entra em ação.
- `cameraManager.camera.position.copy(CAMERA.initialPosition)`: teleporta a câmera direto para a posição inicial do jogo (`new THREE.Vector3(0, 2, 38)`), o mesmo ponto onde ele começa a partida — não há interpolação nem efeito visual, é instantâneo.

## `createStoneMaterial` (linhas 35-37)

```js
function createStoneMaterial(color) {
   return new THREE.MeshLambertMaterial({ color, flatShading: true });
}
```

Fábrica simples reaproveitada pelas quatro entradas de `materials` em `buildEnvironment`. Apesar do nome ("stone"), é usada para todas as cores (pedra, grama, areia, fundação) — o nome reflete que a textura visual pretendida é sempre a mesma: `flatShading: true` faz cada face poligonal plana aparecer com sua própria normal (sem suavização entre faces vizinhas), dando a aparência de blocos facetados/rochosos em vez de superfícies lisas — coerente com o estilo "low-poly" do resto do blockout do castelo.

## `createWater` (linhas 39-42)

```js
function createWater(groundPlane) {
   groundPlane.matrix.setPosition(0, ENVIRONMENT.waterY, 0);
   groundPlane.material.color.set(ENVIRONMENT.waterColor);
}
```

Não cria um mesh novo: reutiliza o `groundPlane` que já existe na cena (criado em `sceneSetup.js`, provavelmente como o piso padrão em `y = 0`) e o transforma na superfície do fosso.

- `groundPlane.matrix.setPosition(0, ENVIRONMENT.waterY, 0)`: reposiciona o plano diretamente na matriz de transformação (em vez de `.position.set(...)`) — indício de que esse mesh tem `matrixAutoUpdate = false` (comum em meshes estáticos grandes, por economia de cálculo por frame, como o comentário de `collisionSystem.js` também observa a respeito de peças estáticas do castelo); escrever direto na matriz evita depender de um recálculo automático que não vai ocorrer. Desce o plano para `waterY` (-1.5), abaixo de todas as outras superfícies do fosso.
- `groundPlane.material.color.set(ENVIRONMENT.waterColor)`: repinta o material existente do plano (não cria um novo) para a cor da água (`rgb(22, 48, 58)`, um azul-verde escuro). Como o `groundPlane` é registrado em `main.js` via `collisionSystem.registerFloor(groundPlane)`, ele também funciona como "chão" de colisão na altura da água — é o que permite ao jogador boiar na superfície antes do resgate de `rescuePlayerFromMoat` entrar em ação.

## `createBox` (linhas 44-50)

```js
function createBox(width, minY, maxY, minZ, maxZ, material) {
   const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, maxY - minY, maxZ - minZ), material);
   mesh.position.set(0, (minY + maxY) / 2, (minZ + maxZ) / 2);
   mesh.castShadow = true;
   mesh.receiveShadow = true;
   return mesh;
}
```

Helper de baixo nível usado por quase todas as peças retas do ambiente (fundação, aterro, pescoço, caminho de areia). Diferente de `createBlock` em `castleHelpers.js` (que recebe dimensão + **centro**), esta função recebe **limites** em Y e Z (`minY`/`maxY`, `minZ`/`maxZ`) — mais conveniente aqui porque todo o ambiente é pensado em termos de "de que altura até que altura" e "de que posição em Z até que posição em Z" (cada camada de superfície empilhada sobre a anterior). `width` continua sendo uma dimensão direta em X (todas essas peças são simétricas em X, centradas em `x = 0`, então não precisam de limites separados nesse eixo).

- `BoxGeometry(width, maxY - minY, maxZ - minZ)`: converte os limites recebidos nas dimensões que `BoxGeometry` espera.
- `mesh.position.set(0, (minY + maxY) / 2, (minZ + maxZ) / 2)`: centra o mesh no ponto médio de cada intervalo — `x` sempre 0 (centrado no eixo de simetria do castelo), `y`/`z` no meio do intervalo pedido, porque `BoxGeometry`/`Mesh.position` sempre posicionam pelo **centro**.
- Sombra ativada nos dois sentidos, como em todo o resto do blockout.

## `createIslandPrism` (linhas 52-61)

```js
function createIslandPrism(topRadius, bottomRadius, minY, maxY, material) {
   const { islandCenterZ, islandRotation, islandScaleX, islandScaleZ } = ENVIRONMENT;
   const mesh = new THREE.Mesh(new THREE.CylinderGeometry(topRadius, bottomRadius, maxY - minY, 8), material);
   mesh.position.set(0, (minY + maxY) / 2, islandCenterZ);
   mesh.rotation.y = islandRotation;
   mesh.scale.set(islandScaleX, 1, islandScaleZ);
   mesh.castShadow = true;
   mesh.receiveShadow = true;
   return mesh;
}
```

Equivalente de `createBox`, mas para as camadas em forma de "prisma" (na prática, um cilindro de poucos lados) usadas pela ilha. Mesmo princípio de limites Y (`minY`/`maxY`), mas agora com raios de topo/base diferentes (`topRadius`/`bottomRadius`), permitindo um leve "alargamento" na base (usado por `createIsland` para dar uma sensação de erosão/talude na linha d'água — ver abaixo).

- `CylinderGeometry(topRadius, bottomRadius, maxY - minY, 8)`: só 8 lados (`radialSegments`), deliberadamente poligonal/facetado em vez de um círculo suave, coerente com o estilo low-poly flat-shaded do resto da cena.
- `mesh.position.set(0, (minY + maxY) / 2, islandCenterZ)`: centro vertical no meio do intervalo (mesma lógica de `createBox`); em Z, sempre em `islandCenterZ` (60) — a ilha fica fixa nessa posição ao longo do eixo de avanço do caminho.
- `mesh.rotation.y = islandRotation`: gira o octógono (8 lados, visto de cima) por `Math.PI / 8` (22.5°) — só para que suas facetas não fiquem alinhadas simetricamente com os eixos do mundo, dando uma silhueta menos "obviamente poligonal regular" quando vista de perto.
- `mesh.scale.set(islandScaleX, 1, islandScaleZ)`: achata/estica o cilindro perfeitamente circular em uma elipse (`islandScaleX = 1.25`, `islandScaleZ = 0.85`, isto é, mais largo em X do que em Z) — sem essa escala a ilha seria um octógono perfeitamente regular; com ela, fica alongada, uma forma mais orgânica/natural para uma pequena ilha. A escala em Y fica em 1 (não altera a altura).

## `createFoundation` (linhas 63-66)

```js
function createFoundation(parent, materials) {
   const { foundationWidth, waterY, foundationTopY, foundationMinZ, foundationMaxZ } = ENVIRONMENT;
   parent.add(createBox(foundationWidth, waterY, foundationTopY, foundationMinZ, foundationMaxZ, materials.foundation));
}
```

A base de pedra sob o castelo, visível por baixo d'água (o castelo em si começa em `y ≈ 0`; a fundação cobre de `waterY` (-1.5) até `foundationTopY` (-0.05), ou seja, quase todo o intervalo submerso, só não encostando em `y = 0`). Vai de `foundationMinZ` (-31) a `foundationMaxZ` (30) — toda a extensão em Z do próprio castelo (frente e fundos), com largura `foundationWidth` (52), mais larga que o castelo para a base de pedra "sustentar" visualmente as muralhas vistas de fora/de baixo.

## `createEmbankment` (linhas 68-82)

```js
function createEmbankment(parent, materials) {
   const { embankmentWidth, embankmentMinZ, embankmentMaxZ, stoneMargin, waterY, stoneTopY, grassTopY } = ENVIRONMENT;

   parent.add(createBox(embankmentWidth, waterY, stoneTopY, embankmentMinZ, embankmentMaxZ, materials.stone));
   parent.add(
      createBox(
         embankmentWidth - 2 * stoneMargin,
         stoneTopY,
         grassTopY,
         embankmentMinZ,
         embankmentMaxZ - stoneMargin,
         materials.grass,
      ),
   );
}
```

A ponte/aterro de acesso que liga a margem externa (longe do castelo) até o portão, atravessando o fosso. É montada em duas camadas empilhadas, como uma "sanduíche" vertical:

- **Base de pedra**: de `waterY` até `stoneTopY` (0.18), ocupando toda a extensão `embankmentMinZ` (29.8) a `embankmentMaxZ` (47) e largura `embankmentWidth` (13) — essa é a parte que sai da água e forma a estrutura visível do aterro, como uma margem de pedra.
- **Camada de grama por cima**: de `stoneTopY` até `grassTopY` (0.24), um pouco mais estreita (`embankmentWidth - 2 * stoneMargin`, recuando `stoneMargin` = 0.3 de cada lado — para a grama não "vazar" pelas bordas da pedra, deixando uma margem de pedra visível nas laterais) e um pouco mais curta no fim (`embankmentMaxZ - stoneMargin`, recuando a mesma margem na ponta próxima ao pescoço, para a grama não avançar sobre a próxima peça).

Esse padrão — camada de pedra larga por baixo, camada de grama/sand mais estreita e recuada por cima — se repete em `createIsland` (pedra + grama) e é a mesma lógica usada por `createSandPath` para a trilha de areia por cima do pescoço/ilha.

## `createNeck` (linhas 84-87)

```js
function createNeck(parent, materials) {
   const { neckWidth, embankmentMaxZ, neckMaxZ, waterY, stoneTopY } = ENVIRONMENT;
   parent.add(createBox(neckWidth, waterY, stoneTopY, embankmentMaxZ, neckMaxZ, materials.stone));
}
```

Um trecho estreito de pedra (`neckWidth` = 4.6, bem mais estreito que o aterro de 13) que liga o fim do aterro (`embankmentMaxZ`, 47) até o início da ilha (`neckMaxZ`, 52) — um "pescoço" ou passarela mais fina entre a ponte principal e a ilha, sem a camada de grama por cima (só pedra, da água até `stoneTopY`): a ideia é que essa parte seja visivelmente mais estreita e "funcional" (uma simples ligação) em contraste com a ponte mais larga do aterro.

## `createIsland` (linhas 89-96)

```js
function createIsland(parent, materials) {
   const { islandRadius, islandBaseFlare, stoneMargin, waterY, stoneTopY, grassTopY } = ENVIRONMENT;

   parent.add(createIslandPrism(islandRadius, islandRadius + islandBaseFlare, waterY, stoneTopY, materials.stone));
   parent.add(
      createIslandPrism(islandRadius - stoneMargin, islandRadius - stoneMargin, stoneTopY, grassTopY, materials.grass),
   );
}
```

A mesma estratégia de duas camadas de `createEmbankment`, só que com `createIslandPrism` no lugar de `createBox`:

- **Base de pedra**: de `waterY` até `stoneTopY`, com `topRadius = islandRadius` (11) e `bottomRadius = islandRadius + islandBaseFlare` (11.8) — a base é **maior** que o topo (`islandBaseFlare` = 0.8), dando um leve alargamento perto da linha d'água, como se a ilha "se abrisse" na base em vez de ter paredes verticais retas (sugerindo erosão/rocha natural em vez de um bloco artificial).
- **Camada de grama**: de `stoneTopY` até `grassTopY`, com topo e base iguais (`islandRadius - stoneMargin` nos dois), ou seja, um cilindro reto (sem afunilamento), levemente recuado da borda de pedra pela mesma margem `stoneMargin` usada no aterro — de novo, para deixar uma faixa de pedra visível na borda, sem a grama cobrindo até a beirada.

## `createSandPath` (linhas 98-113)

```js
function createSandPath(parent, materials) {
   const { pathWidth, pathMinZ, neckMaxZ, pathMaxZ, pathBottomY, sandTopY, islandRadius, stoneMargin } = ENVIRONMENT;

   const straight = createBox(pathWidth, pathBottomY, sandTopY, pathMinZ, neckMaxZ, materials.sand);
   const acrossIsland = createBox(pathWidth, pathBottomY, sandTopY, neckMaxZ - 1, pathMaxZ, materials.sand);
   const islandOutline = createIslandPrism(
      islandRadius - stoneMargin,
      islandRadius - stoneMargin,
      pathBottomY,
      sandTopY,
      materials.sand,
   );

   const clipped = toCsg(acrossIsland).intersect(toCsg(islandOutline));
   parent.add(createCsgMesh(toCsg(straight).union(clipped), materials.sand));
}
```

A trilha de areia que corre por cima de tudo, do portão do castelo até a ruína na ilha — a camada mais alta (`sandTopY` = 0.3, acima de `grassTopY`), a superfície que o jogador efetivamente pisa ao cruzar a ponte. É a única peça "reta" do ambiente que usa CSG, porque seu traçado precisa, na parte final, seguir o contorno **redondo** da ilha em vez de continuar reto — uma caixa comum ultrapassaria a borda circular da ilha (nos cantos) ou não cobriria até ela (no meio), então a função constrói três formas auxiliares e combina com booleanas:

- `straight`: a faixa reta sobre o aterro e o pescoço, de `pathMinZ` (25, já dentro do castelo/perto do portão) até `neckMaxZ` (52, o fim do pescoço/início da ilha) — essa parte nunca precisa de recorte, por isso é adicionada depois sem nenhum CSG aplicado a ela sozinha.
- `acrossIsland`: uma caixa retangular que **cobriria** toda a extensão restante até `pathMaxZ` (75, onde fica a ruína) — mas é só retangular, então ultrapassa os limites redondos da ilha nas bordas; o `- 1` em `neckMaxZ - 1` garante uma pequena sobreposição com `straight` (1 metro), para as duas peças não deixarem uma fresta entre si quando unidas.
- `islandOutline`: um prisma com o mesmo raio da camada de grama da ilha (`islandRadius - stoneMargin`, igual à chamada em `createIsland`) — não é adicionado à cena diretamente, serve só como "molde" para a operação booleana seguinte.
- `clipped = toCsg(acrossIsland).intersect(toCsg(islandOutline))`: a **interseção** entre a caixa reta e o contorno redondo da ilha — o resultado é a parte da caixa que cabe dentro do círculo da ilha, com as bordas já cortadas no formato redondo certo.
- `createCsgMesh(toCsg(straight).union(clipped), materials.sand)`: une a faixa reta (sem modificação) com a parte recortada no círculo, formando uma única mesh final de areia que vai reta pelo aterro/pescoço e depois segue o contorno da ilha.

Ver [`csgTools.js`](../js/world/csgTools.js): `toCsg` converte um `Mesh` para a representação CSG (biblioteca `CSGMesh.js`), `intersect`/`union` são operações da própria lib CSG, e `createCsgMesh` converte o resultado booleano de volta para um `THREE.Mesh` usável.

## `createRuin` (linhas 115-134)

```js
function createRuin(parent, materials) {
   const { x, z, radius, wallThickness, height, doorWidth, doorStraightHeight, breakY, breakAngle } = ENVIRONMENT.ruin;
   const { waterY, grassTopY } = ENVIRONMENT;
   const totalHeight = height - waterY;

   const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, totalHeight, 8), materials.stone);
   body.position.set(x, waterY + totalHeight / 2, z);

   const innerRadius = radius - wallThickness;
   const interiorHeight = height - grassTopY + 1;
   const interior = new THREE.Mesh(new THREE.CylinderGeometry(innerRadius, innerRadius, interiorHeight, 8));
   interior.position.set(x, grassTopY + interiorHeight / 2, z);

   const door = createArchCutter(doorWidth, doorStraightHeight, 2 * wallThickness, x - radius, grassTopY, z, Math.PI / 2);

   const breach = createBoxCutter(4 * radius, height, 4 * radius, x, breakY + height / 2, z);
   breach.rotation.z = breakAngle;

   parent.add(carve(body, [interior, door, breach]));
}
```

Monta a pequena torre em ruínas sobre a ilha (`ENVIRONMENT.ruin`: posição `x`/`z` = (8.6, 43) — note que `z` = 43 fica *antes* de `islandCenterZ` (60), ou seja, a ruína não está no centro da ilha, mas deslocada para a borda mais próxima do caminho). É um único cilindro de pedra, esvaziado por dentro e com duas aberturas, tudo via CSG (subtração booleana em `carve`).

- `totalHeight = height - waterY`: a altura total do corpo do cilindro vai da linha d'água (`waterY`, -1.5) até o topo (`height`, 8.5) — ou seja, a torre "nasce" debaixo d'água (parte dela fica submersa/escondida, como a fundação do castelo) e sobe até 8.5 no mundo.
- `body`: o cilindro externo, raio `radius` (2.8), posicionado com o centro vertical no meio desse intervalo (`waterY + totalHeight / 2`) — de novo a mesma convenção de centrar pelo meio do intervalo.
- `innerRadius = radius - wallThickness`: o raio interno, descontando a espessura da parede (`wallThickness`, 0.7) — isso é o que será "escavado" do corpo.
- `interiorHeight = height - grassTopY + 1`: a altura do vazio interno, do nível da grama (`grassTopY`) até o topo (`height`), mais 1 metro de margem para o corte atravessar além do topo do cilindro externo (garantindo que a parte de cima da torre também fique aberta/sem teto, coerente com "ruína" — uma torre em ruínas normalmente não tem cobertura).
- `interior`: o cilindro de corte (sem material — nunca é adicionado à cena, só serve de "molde" para a subtração CSG), posicionado centrado nesse intervalo vertical a partir de `grassTopY` — ou seja, o corte começa no nível do solo da ilha e não desce até a base do `body` (não esvazia a parte submersa/fundação da torre, só o volume habitável acima do solo).
- `door = createArchCutter(doorWidth, doorStraightHeight, 2 * wallThickness, x - radius, grassTopY, z, Math.PI / 2)`: um cortador de porta em forma de arco (retângulo reto + topo arredondado — ver [`csgTools.js`](../js/world/csgTools.js)), de largura `doorWidth` (1.2) e altura reta `doorStraightHeight` (1.8) antes do arco. É posicionado em `x - radius` — ou seja, exatamente na borda externa do cilindro, no lado de `-x` — na altura do solo (`grassTopY`), com profundidade de corte `2 * wallThickness` (1.4, suficiente para atravessar a parede de 0.7 de espessura com margem). `rotationY = Math.PI / 2` (90°) gira o cortador para ficar alinhado radialmente, atravessando a parede perpendicularmente nesse ponto da borda (em vez de cortar na direção errada, que é como o cortador nasce orientado por padrão).
- `breach = createBoxCutter(4 * radius, height, 4 * radius, x, breakY + height / 2, z)`: um cortador em caixa, deliberadamente enorme (`4 * radius` nos dois eixos horizontais — bem maior que a própria torre) para garantir que atravesse a parede inteira de ponta a ponta sem se preocupar com alinhamento fino, centrado verticalmente a partir de `breakY` (6) subindo `height / 2`. `breach.rotation.z = breakAngle` (0.35 rad ≈ 20°) inclina esse corte num ângulo, para a "brecha" na parede ficar com uma borda diagonal/irregular — como se fosse dano real na estrutura, em vez de um buraco retangular perfeitamente alinhado, que pareceria artificial.
- `parent.add(carve(body, [interior, door, breach]))`: `carve` (de `csgTools.js`) subtrai sucessivamente os três cortadores (`interior`, depois `door`, depois `breach`) do `body`, devolvendo um novo mesh já com o material de pedra (`carve` reaproveita `mesh.material` do próprio `body`) — é esse resultado final, já esvaziado e com as duas aberturas, que é adicionado ao grupo do ambiente.
