# `portalSystem.js` — explicação linha a linha

Arquivo: [`T2/js/systems/portalSystem.js`](../js/systems/portalSystem.js)

`PortalSystem` constrói e anima o alçapão circular do pátio e os quatro pedestais ao redor dele. Cada pedestal é uma cunha triangular (uma "rampa") sobre uma base retangular; quando o jogador se aproxima carregando uma chave (gerenciada pelo [`KeyManager`](keyManager.md)), a chave mais recentemente pega é depositada sobre a rampa de um pedestal vazio, o contorno do pedestal passa a brilhar na cor daquela chave, e uma luz pontual é ligada. Quando as quatro chaves foram colocadas, o alçapão abre: as duas folhas semicirculares da tampa giram para trás como uma escotilha, e uma coluna de luz cresce de dentro do poço.

Além da classe, o arquivo tem várias funções auxiliares de módulo (fora da classe) que só fabricam geometria ou calculam uma posição: `keySpotAboveHypotenuse`, `createWedgeGeometry`, `createHatchLeaf`, `createGlowOutline` e `smoothStep`. Elas existem separadas da classe porque não dependem de nenhum estado de instância — são puras, recebem parâmetros e devolvem um valor.

---

## Imports e `PEDESTAL_ANCHOR` (linhas 1-5)

```js
import * as THREE from 'three';
import { KEY, PORTAL, WORLD_COLORS } from '../config.js';
import { createKeySphere } from './keyManager.js';

const PEDESTAL_ANCHOR = new THREE.Vector3();
```

- `THREE`: geometrias primitivas (`CylinderGeometry`, `TorusGeometry`, `CircleGeometry`, `BoxGeometry`), `Shape`/`ExtrudeGeometry` para a cunha e as folhas, `EdgesGeometry`/`LineSegments` para os contornos, além de `Group`, `Vector3`, `Mesh`, `PointLight` e os materiais.
- `KEY`, `PORTAL`, `WORLD_COLORS`: constantes de [`config.js`](../js/config.js). `PORTAL` traz a posição do conjunto, o raio do alçapão, a distância dos pedestais, as dimensões da base/cunha, a folga da chave sobre a rampa e os parâmetros de luz/animação. `KEY` fornece o raio da esfera da chave (usado para afastá-la da rampa) e a paleta de cores por chave.
- `createKeySphere`: a mesma função que o [`KeyManager`](../js/systems/keyManager.js) usa para desenhar a chave carregável/largada — reutilizada aqui para que a chave "pousada" no pedestal seja visualmente idêntica à que o jogador estava carregando.
- `PEDESTAL_ANCHOR`: um `Vector3` de escopo de módulo, reaproveitado como *scratch buffer* por `_addPedestals` e `_tryPlaceKey` (via `getWorldPosition`) para evitar alocar um `Vector3` novo a cada pedestal/a cada frame. É seguro porque o código é síncrono e cada uso lê o valor imediatamente após escrevê-lo, sem nenhum outro trecho rodando no meio.

## Comentário da classe e construtor (linhas 7-39)

```js
/**
 * Courtyard portal: a circular hatch in the floor and four pedestals around
 * it. Walking up to an empty pedestal while carrying a key sets that key
 * on the wedge, above the hypotenuse, and lights the pedestal's outline in
 * the sphere's color. The hatch swings open once all four are in place.
 */
export class PortalSystem {
   /** @param {THREE.Object3D} parent castle group the portal is built into */
   constructor(parent) {
      this.elapsed = 0;
      this.openAmount = 0;
      this.opening = false;

      this.group = new THREE.Group();
      this.group.name = 'Portal';
      this.group.position.copy(PORTAL.position);
      parent.add(this.group);

      const stone = new THREE.MeshLambertMaterial({ color: WORLD_COLORS.platform });
      const hatchStone = new THREE.MeshLambertMaterial({ color: 'rgb(98, 90, 76)' });
      const well = new THREE.MeshLambertMaterial({
         color: 'rgb(186, 120, 255)',
         transparent: true,
         opacity: 0.95,
      });
      this.columnMaterial = well.clone();
      this.columnMaterial.side = THREE.DoubleSide;
      this.columnMaterial.opacity = 0;

      this._addPad(stone);
      this._addHatch(hatchStone, well);
      this.pedestals = this._addPedestals(stone);
   }
```

O construtor recebe `parent` — o grupo raiz do castelo, exatamente o objeto que [`buildCastle`](../js/world/castle.js) devolve e que [`main.js`](../js/main.js) passa com `new PortalSystem(castle)`.

- `this.elapsed`: relógio interno próprio, incrementado em `update()`, usado como fase das animações senoidais de pulso/flutuação (não depende do `delta` entre dois pontos específicos, só acumula tempo total).
- `this.openAmount`: progresso de abertura do alçapão, de `0` (fechado) a `1` (totalmente aberto).
- `this.opening`: flag que só vira `true` quando os quatro pedestais estão ocupados (ver `_tryPlaceKey`); enquanto for `false`, `_animate` nunca avança `openAmount`.
- `this.group`: o `Group` raiz de todo o portal, nomeado `'Portal'` (ajuda a identificá-lo no inspector de cena), posicionado em `PORTAL.position` e adicionado como filho de `parent` — todo o resto (pad, alçapão, pedestais) é construído relativo a este grupo.
- `stone`: material Lambert cinza-pedra, reaproveitando `WORLD_COLORS.platform` — a mesma cor de pedra usada em outras plataformas do castelo, por consistência visual. É usado no pad, no rebordo (`rim`), nas bases e nas cunhas dos pedestais.
- `hatchStone`: um marrom-acinzentado próprio, só para as duas folhas da tampa do alçapão — diferencia visualmente a tampa do restante da pedra.
- `well`: material Lambert roxo, semitransparente (`opacity: 0.95`) — a cor do "poço" mágico visível sob o alçapão.
- `this.columnMaterial = well.clone()`: uma **cópia independente** do material `well`, só para a coluna de luz que cresce quando o alçapão abre. Precisa ser uma instância separada porque sua opacidade vai ser animada quadro a quadro (em `_animate`) sem afetar a opacidade fixa do disco (`well` original, usado em `_addHatch`). `side = THREE.DoubleSide` é necessário porque a coluna é um cilindro aberto nas pontas (ver `_addHatch`) — sem as duas faces renderizando, a parede interna do cilindro ficaria invisível de certos ângulos. `opacity = 0` deixa a coluna completamente invisível até a abertura começar.
- As três chamadas finais (`_addPad`, `_addHatch`, `_addPedestals`) constroem, nessa ordem, o piso/rebordo, depois a tampa com o poço, depois os quatro pedestais — cujo array de estado é guardado em `this.pedestals` para ser consultado a cada frame.

## `update` (linhas 41-50)

```js
   /**
    * @param {number} delta
    * @param {THREE.Vector3} playerPosition
    * @param {import('./keyManager.js').KeyManager} keyManager
    */
   update(delta, playerPosition, keyManager) {
      this.elapsed += delta;
      this._tryPlaceKey(playerPosition, keyManager);
      this._animate(delta);
   }
```

Chamado uma vez por frame em `main.js` (`portalSystem.update(delta, cameraManager.camera.position, keyManager)`). Acumula `this.elapsed`, tenta encaixar uma chave carregada num pedestal vazio próximo, e então avança todas as animações (abertura do alçapão e pulsos dos pedestais ocupados). A ordem importa pouco aqui porque `_tryPlaceKey` só muda estado (`occupied`, `opening`) e `_animate` é quem de fato lê esse estado para desenhar — mas colocar `_tryPlaceKey` antes garante que, no mesmo frame em que a quarta chave é encaixada, `_animate` já veja `this.opening = true` e comece a abrir sem esperar um frame extra.

## `_addPad` (linhas 52-69)

```js
   /** @param {THREE.Material} stone */
   _addPad(stone) {
      const radius = PORTAL.pedestalDistance + 0.85;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.05, 32), stone);
      pad.position.y = 0.055;
      pad.receiveShadow = true;
      pad.castShadow = true;
      pad.userData.noCollision = true;
      this.group.add(pad);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(PORTAL.hatchRadius + 0.02, 0.07, 8, 28), stone);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.1;
      rim.castShadow = true;
      rim.receiveShadow = true;
      rim.userData.noCollision = true;
      this.group.add(rim);
   }
```

- `radius = PORTAL.pedestalDistance + 0.85`: o pad (uma plataforma cilíndrica baixa) precisa ser maior que o círculo onde os pedestais estão (`pedestalDistance` é a distância do centro a cada pedestal) — a margem fixa de `0.85` garante uma borda de pedra visível além dos próprios pedestais.
- `CylinderGeometry(radius, radius, 0.05, 32)`: raio igual no topo e na base (paredes retas), altura de só `0.05` (um disco baixo, não uma coluna), `32` lados para a borda circular parecer lisa.
- `pad.position.y = 0.055`: a meia-altura do cilindro mais uma fração — deixa o topo do pad ligeiramente acima de `y = 0.08`, um pouco acima do piso do pátio, para não brigar (*z-fighting*) com o chão por baixo.
- `userData.noCollision = true`: lido por `CollisionSystem` (`js/systems/collisionSystem.js`, linha 83) para **não** registrar este mesh como sólido — é um piso decorativo que o jogador deve simplesmente andar por cima, não um obstáculo.
- `rim`: um toro (`TorusGeometry`) com raio igual a `hatchRadius + 0.02` — uma fração maior que o próprio alçapão, formando um aro de pedra bem na borda do buraco. `rotation.x = Math.PI / 2` deita o toro (que por padrão fica de pé, voltado para +Z) para ficar plano no plano XZ. `position.y = 0.1` o coloca um pouco acima do pad, como uma moldura visível em volta da tampa.
- Ambos recebem `castShadow`/`receiveShadow = true` (participam normalmente do sistema de sombras) mas ficam fora da colisão pela mesma flag `noCollision`.

## `_addHatch` (linhas 71-109)

```js
   /**
    * Two semicircular lids, hinged on the diameter, plus the glowing well
    * they cover until the portal opens.
    * @param {THREE.Material} hatchStone
    * @param {THREE.Material} well
    */
   _addHatch(hatchStone, well) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(PORTAL.hatchRadius * 0.96, 28), well);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.07;
      disc.receiveShadow = true;
      disc.userData.noCollision = true;
      this.group.add(disc);

      this.column = new THREE.Mesh(
         new THREE.CylinderGeometry(PORTAL.hatchRadius * 0.72, PORTAL.hatchRadius * 0.9, 1, 20, 1, true),
         this.columnMaterial,
      );
      this.column.geometry.translate(0, 0.5, 0);
      this.column.position.y = 0.08;
      this.column.scale.y = 0.001;
      this.column.userData.noCollision = true;
      this.group.add(this.column);

      const leafGeometry = createHatchLeaf(PORTAL.hatchRadius * 0.98, 0.07);
      this.leafA = new THREE.Group();
      this.leafB = new THREE.Group();
      this.leafB.rotation.y = Math.PI;

      for (const hinge of [this.leafA, this.leafB]) {
         const leaf = new THREE.Mesh(leafGeometry, hatchStone);
         leaf.castShadow = true;
         leaf.receiveShadow = true;
         leaf.userData.noCollision = true;
         hinge.add(leaf);
         hinge.position.y = 0.12;
         this.group.add(hinge);
      }
   }
```

- `disc`: um círculo (`CircleGeometry`, raio `hatchRadius * 0.96` — levemente menor que o próprio buraco, para não vazar pelas bordas) com o material `well` (roxo translúcido), deitado (`rotation.x = -Math.PI / 2`) e posicionado em `y = 0.07`. É o "fundo do poço": fica sempre lá, visível só quando as folhas da tampa (ver abaixo) se afastam. `noCollision` porque é puramente decorativo, abaixo de onde o jogador pisaria.
- `this.column`: a coluna de luz que sobe quando o portal abre. `CylinderGeometry(hatchRadius*0.72, hatchRadius*0.9, 1, 20, 1, true)` — raio do topo menor que o da base (um tronco de cone sutil, afunilando para cima), altura `1` (unidade de referência, redimensionada depois por `scale.y`), `20` segmentos radiais, `1` segmento de altura, e o último `true` é `openEnded`: o cilindro não tem tampas nas pontas, por isso precisa do material `DoubleSide` ajustado no construtor (senão a parede interna, vista de dentro ou de baixo, desapareceria). `geometry.translate(0, 0.5, 0)` desloca a geometria (que por padrão fica centrada entre `y = -0.5` e `y = 0.5`) para ficar entre `y = 0` e `y = 1` — assim a **base** do cilindro passa a coincidir com a origem local, e redimensionar `scale.y` faz a coluna crescer a partir do chão, em vez de crescer para os dois lados a partir do meio. `position.y = 0.08` alinha essa base um pouco acima do disco. `scale.y = 0.001` começa a coluna praticamente colapsada (invisível) — é esse valor que `_animate` vai aumentar conforme o alçapão abre.
- `leafGeometry = createHatchLeaf(...)`: construída uma única vez e **compartilhada** pelas duas folhas (`leafA`/`leafB`) — só a orientação do grupo-dobradiça muda entre as duas, não a geometria.
- `this.leafA`/`this.leafB`: dois `Group`s, cada um representando uma dobradiça. `leafB.rotation.y = Math.PI` gira o grupo B em 180° antes de qualquer outra coisa — como `createHatchLeaf` sempre desenha um semicírculo "voltado para -Z" (ver a função abaixo), girar o grupo inteiro em Y faz a folha B ocupar a metade **oposta** do círculo, e as duas juntas formam o disco completo do alçapão fechado.
- O laço `for (const hinge of [this.leafA, this.leafB])` monta cada folha: cria um `Mesh` com a geometria compartilhada e o material `hatchStone`, marca sombra e `noCollision`, adiciona a folha como filha da dobradiça (`hinge.add(leaf)` — é por isso que girar `hinge.rotation.x` depois, em `_animate`, gira a folha inteira em torno do diâmetro, como uma tampa de verdade, em vez de girar em torno do próprio centro da folha), posiciona a dobradiça em `y = 0.12` (ligeiramente acima do disco e da coluna, para a tampa "flutuar" por cima do poço quando fechada) e adiciona a dobradiça ao grupo do portal.

## `_addPedestals` (linhas 111-159)

```js
   /**
    * @param {THREE.Material} stone
    * @returns {Array<object>}
    */
   _addPedestals(stone) {
      const pedestals = [];
      for (let i = 0; i < 4; i++) {
         const angle = Math.PI / 4 + i * (Math.PI / 2);
         const pedestal = new THREE.Group();
         pedestal.position.set(
            Math.cos(angle) * PORTAL.pedestalDistance,
            0,
            Math.sin(angle) * PORTAL.pedestalDistance,
         );
         this.group.add(pedestal);
         this.group.getWorldPosition(PEDESTAL_ANCHOR);
         pedestal.lookAt(PEDESTAL_ANCHOR);

         const base = new THREE.Mesh(
            new THREE.BoxGeometry(PORTAL.baseWidth, PORTAL.baseHeight, PORTAL.baseDepth),
            stone,
         );
         base.position.y = PORTAL.baseHeight / 2;
         base.castShadow = true;
         base.receiveShadow = true;

         const wedge = new THREE.Mesh(
            createWedgeGeometry(PORTAL.baseWidth, PORTAL.baseDepth, PORTAL.wedgeRise),
            stone,
         );
         wedge.position.y = PORTAL.baseHeight;
         wedge.castShadow = true;
         wedge.receiveShadow = true;

         const outlines = [createGlowOutline(base), createGlowOutline(wedge)];
         pedestal.add(base, wedge);

         pedestals.push({
            group: pedestal,
            occupied: false,
            outlines,
            keyMesh: null,
            light: null,
            phase: i * 1.3,
            restY: 0,
         });
      }
      return pedestals;
   }
```

- `angle = Math.PI / 4 + i * (Math.PI / 2)`: para `i = 0..3`, dá `45°, 135°, 225°, 315°` — os quatro pedestais ficam nas **diagonais** em volta do alçapão, não nos eixos X/Z. É um deslocamento de fase fixo (`π/4`) somado a um passo de `90°` por pedestal, simplesmente para posicioná-los de forma simétrica e visualmente equilibrada ao redor do círculo.
- `pedestal.position.set(cos(angle) * dist, 0, sin(angle) * dist)`: parametrização padrão de um círculo no plano XZ — `pedestalDistance` é o raio, `angle` o ângulo polar.
- `this.group.add(pedestal)` seguido de `this.group.getWorldPosition(PEDESTAL_ANCHOR)`: adiciona o pedestal como filho do grupo do portal, depois lê a posição **mundial** do próprio `this.group` (ou seja, o centro do alçapão) no buffer compartilhado `PEDESTAL_ANCHOR`.
- `pedestal.lookAt(PEDESTAL_ANCHOR)`: orienta o pedestal para encarar o centro do alçapão. Ponto importante: `Object3D.lookAt` em three.js tem uma convenção diferente para câmeras/luzes e para objetos genéricos — câmeras e luzes apontam o eixo local **-Z** para o alvo, mas um `Group`/`Mesh` comum (como este `pedestal`) aponta o eixo local **+Z** para o alvo. Isso importa diretamente para `createWedgeGeometry`/`keySpotAboveHypotenuse` abaixo: é por essa inversão que o lado "baixo" da cunha (voltado para +Z local) acaba de fato voltado para o alçapão, e o lado "alto"/reto da cunha (-Z local) fica voltado para fora, no fundo do pedestal.
- `base`: uma caixa (`BoxGeometry`) com as dimensões de `PORTAL`, cujo centro é colocado em `y = baseHeight / 2` para a base da caixa tocar o chão (`y = 0`) — a mesma convenção usada em `createBlock` de `castleHelpers.js` (ver [`docs/castleHelpers.md`](castleHelpers.md)).
- `wedge`: a cunha triangular (ver `createWedgeGeometry` abaixo), posicionada em `y = baseHeight` — ou seja, sentada exatamente no topo da caixa `base`, formando o pedestal completo (bloco + rampa por cima).
- `outlines = [createGlowOutline(base), createGlowOutline(wedge)]`: cada peça (base e cunha) recebe seu próprio par de linhas de contorno/halo (ver `createGlowOutline`), guardadas juntas num array de dois elementos.
- `pedestal.add(base, wedge)`: anexa as duas peças ao grupo do pedestal (que já está orientado para o alçapão — então tanto `base` quanto `wedge`, sem rotação própria, compartilham essa orientação).
- O objeto de estado empurrado para `pedestals`: `group` (para posicionar/consultar no mundo), `occupied` (ainda vazio), `outlines` (para acender depois), `keyMesh`/`light` (ainda `null`, preenchidos só quando uma chave é colocada), `phase: i * 1.3` (um deslocamento de fase distinto por pedestal — `0`, `1.3`, `2.6`, `3.9` radianos — usado em `_animate` para que os quatro pulsos/flutuações de chave não fiquem sincronizados, mesmo todos usando a mesma função seno), `restY: 0` (placeholder, só ganha sentido depois que uma chave é colocada).

## `_tryPlaceKey` (linhas 161-190)

```js
   /**
    * @param {THREE.Vector3} playerPosition
    * @param {import('./keyManager.js').KeyManager} keyManager
    */
   _tryPlaceKey(playerPosition, keyManager) {
      if (!keyManager.hasCarriedKey()) return;

      let closest = null;
      let closestDistance = PORTAL.approachDistance;

      for (const pedestal of this.pedestals) {
         if (pedestal.occupied) continue;
         pedestal.group.getWorldPosition(PEDESTAL_ANCHOR);
         const dx = playerPosition.x - PEDESTAL_ANCHOR.x;
         const dz = playerPosition.z - PEDESTAL_ANCHOR.z;
         const distance = Math.hypot(dx, dz);
         if (distance < closestDistance) {
            closest = pedestal;
            closestDistance = distance;
         }
      }

      if (!closest) return;

      const key = keyManager.takeCarriedKey();
      if (!key) return;
      this._placeOn(closest, key);

      if (this.pedestals.every((pedestal) => pedestal.occupied)) this.opening = true;
   }
```

- `if (!keyManager.hasCarriedKey()) return`: saída antecipada — sem nenhuma chave no inventário, não há nada a fazer. Evita o laço de busca inteiro na maioria dos frames (jogador andando sem chave).
- `closest`/`closestDistance`: busca do pedestal vazio **mais próximo**, não apenas "o primeiro dentro do alcance". `closestDistance` começa em `PORTAL.approachDistance` (o raio máximo de interação) e só diminui — então qualquer pedestal fora desse raio nunca é considerado, e entre vários dentro do raio, vence o de menor distância.
- Dentro do laço: `if (pedestal.occupied) continue` ignora pedestais já preenchidos. `pedestal.group.getWorldPosition(PEDESTAL_ANCHOR)` escreve a posição mundial daquele pedestal no buffer compartilhado (reaproveitado a cada iteração — seguro porque é lido imediatamente nas duas linhas seguintes antes do próximo pedestal sobrescrevê-lo). `dx`/`dz` e `Math.hypot(dx, dz)`: distância **horizontal** apenas (X/Z, ignorando Y) entre jogador e pedestal — o mesmo padrão usado em `DoorSystem` (ver [`docs/doorSystem.md`](doorSystem.md)), para a altura do jogador não interferir na detecção de proximidade.
- `if (!closest) return`: nenhum pedestal vazio dentro do alcance — nada a fazer, a chave carregada permanece intacta no inventário.
- `keyManager.takeCarriedKey()`: remove e devolve a chave do **topo da pilha** de chaves carregadas (implementado como `.pop()` em `KeyManager`, ver [`docs/keyManager.md`](keyManager.md) ou o próprio `js/systems/keyManager.js`) — ou seja, a última chave pega é a primeira a ser colocada. `if (!key) return` é uma checagem defensiva (não deveria disparar, já que `hasCarriedKey()` foi checado no início, mas protege contra uma corrida/ordem de chamadas inesperada).
- `this._placeOn(closest, key)`: efetivamente monta a chave sobre o pedestal escolhido (ver próxima seção).
- `this.pedestals.every((pedestal) => pedestal.occupied)`: depois de colocar essa chave, verifica se **todos** os quatro pedestais agora estão ocupados; se sim, `this.opening = true` dá a largada para a animação de abertura em `_animate`.

## `_placeOn` (linhas 192-217)

```js
   /**
    * @param {object} pedestal
    * @param {{colorIndex: number, color: string, emissive: string}} key
    */
   _placeOn(pedestal, key) {
      pedestal.occupied = true;

      const spot = keySpotAboveHypotenuse();
      const mesh = createKeySphere(key.colorIndex);
      mesh.position.copy(spot);
      pedestal.group.add(mesh);
      pedestal.keyMesh = mesh;
      pedestal.restY = spot.y;

      const light = new THREE.PointLight(key.emissive, PORTAL.placedLightIntensity, PORTAL.placedLightDistance, 2);
      light.position.copy(spot);
      light.castShadow = false;
      pedestal.group.add(light);
      pedestal.light = light;

      for (const outline of pedestal.outlines) {
         outline.visible = true;
         outline.material.color.set(key.color);
         outline.halo.material.color.set(key.emissive);
      }
   }
```

- `pedestal.occupied = true`: marca o pedestal como preenchido — é essa flag que `_tryPlaceKey` consulta para pular pedestais já ocupados e para decidir quando todos os quatro estão completos.
- `spot = keySpotAboveHypotenuse()`: a posição local (dentro do grupo do pedestal) onde a chave deve flutuar, calculada pela função auxiliar explicada abaixo.
- `mesh = createKeySphere(key.colorIndex)`: a mesma esfera Phong usada para a chave largada/carregada (de `keyManager.js`), recriada aqui na cor certa — visualmente é "a mesma chave", só que agora pousada.
- `mesh.position.copy(spot)` e `pedestal.group.add(mesh)`: posiciona a esfera no ponto calculado e a adiciona como filha do **grupo do pedestal** (não do grupo do portal) — assim ela herda automaticamente a orientação (`lookAt`) e a posição daquele pedestal específico, sem precisar converter a coordenada local para mundial manualmente.
- `pedestal.keyMesh = mesh` e `pedestal.restY = spot.y`: guarda a referência para `_animate` poder mover a esfera depois, e fixa a altura de repouso (`restY`) em torno da qual a flutuação (bob) vai oscilar.
- `light = new THREE.PointLight(key.emissive, placedLightIntensity, placedLightDistance, 2)`: uma luz pontual na cor emissiva da chave; o quarto argumento (`2`) é o `decay` (expoente de atenuação física da luz com a distância — `2` é o decaimento realista de inverso do quadrado). `light.castShadow = false`: com até quatro dessas luzes simultâneas, desativar sombra em cada uma evita o custo de quatro mapas de sombra extras.
- `light.position.copy(spot)` e `pedestal.group.add(light)`: a luz nasce exatamente na posição da chave, também como filha do grupo do pedestal.
- O laço final percorre as duas entradas de `pedestal.outlines` (base e cunha, criadas em `_addPedestals`): torna cada contorno visível (estavam `visible = false` desde `createGlowOutline`), tinge a linha "apertada" (`outline.material`) com `key.color` e o halo aditivo (`outline.halo.material`) com `key.emissive` — o pedestal inteiro passa a brilhar na cor exata daquela chave.

## `_animate` (linhas 219-242)

```js
   /** @param {number} delta */
   _animate(delta) {
      if (this.opening && this.openAmount < 1) {
         this.openAmount = Math.min(1, this.openAmount + delta / PORTAL.openDuration);
         const swung = 1.2 * smoothStep(this.openAmount);
         this.leafA.rotation.x = swung;
         this.leafB.rotation.x = swung;
         this.column.scale.y = 0.15 + 2.4 * smoothStep(this.openAmount);
         this.columnMaterial.opacity = 0.15 + 0.7 * this.openAmount;
      }

      for (const pedestal of this.pedestals) {
         if (!pedestal.occupied) continue;

         const pulse = 0.55 + 0.45 * Math.sin(this.elapsed * 3 + pedestal.phase);
         for (const outline of pedestal.outlines) {
            outline.material.opacity = 0.45 + 0.55 * pulse;
            outline.halo.material.opacity = 0.15 + 0.4 * pulse;
         }
         pedestal.keyMesh.position.y = pedestal.restY + Math.sin(this.elapsed * 2.2 + pedestal.phase) * 0.035;
         pedestal.light.position.y = pedestal.keyMesh.position.y;
         pedestal.light.intensity = PORTAL.placedLightIntensity * (0.75 + 0.25 * pulse);
      }
   }
```

Primeiro bloco — abertura do alçapão, só roda enquanto `opening` está ativo e a animação não terminou:

- `this.openAmount += delta / PORTAL.openDuration`, limitado a `1` por `Math.min`: avanço **linear** no tempo — depois de `PORTAL.openDuration` segundos acumulados, `openAmount` chega a `1`.
- `swung = 1.2 * smoothStep(openAmount)`: o ângulo de abertura das folhas, em radianos (`1.2 rad ≈ 68.7°`), mas passado por `smoothStep` em vez de usado linear — isso faz a tampa acelerar e depois desacelerar (ease-in-out) em vez de girar a velocidade angular constante, um efeito mais natural para algo pesado se abrindo.
- `leafA.rotation.x = swung` e `leafB.rotation.x = swung`: ambas as dobradiças giram pelo **mesmo** ângulo em torno do próprio eixo X local do grupo-dobradiça. Como cada folha (ver `createHatchLeaf`) se estende para -Z a partir da dobradiça, girar em X positivo levanta essa metade para cima e para trás, como uma escotilha — as duas metades abrem simetricamente, uma para cada lado do diâmetro.
- `column.scale.y = 0.15 + 2.4 * smoothStep(openAmount)`: a coluna de luz (que tem base em `y=0` graças ao `geometry.translate` feito em `_addHatch`) cresce de uma altura mínima de `0.15` (quase um traço) até `0.15 + 2.4 = 2.55` unidades, também suavizada por `smoothStep`.
- `columnMaterial.opacity = 0.15 + 0.7 * openAmount`: a opacidade da coluna sobe **linearmente** (sem `smoothStep`) de `0.15` a `0.85` — a diferença de curva aqui não chama muita atenção porque, no início da abertura, a coluna ainda está quase colapsada por `scale.y`, então sua opacidade real importa pouco visualmente até ela já ter crescido.

Segundo bloco — roda **todo frame**, independente de `opening`, para cada pedestal já ocupado (o `continue` pula os vazios):

- `pulse = 0.55 + 0.45 * sin(elapsed * 3 + phase)`: uma oscilação senoidal remapeada do intervalo `[-1, 1]` para `[0.1, 1]`, com frequência angular `3` e deslocada pela `phase` própria do pedestal (`i * 1.3`, de `_addPedestals`) — por isso os quatro pedestais pulsam fora de sincronia entre si, mesmo compartilhando a mesma fórmula.
- Contorno (`outline.material.opacity = 0.45 + 0.55 * pulse`) e halo (`outline.halo.material.opacity = 0.15 + 0.4 * pulse`): ambos acompanham o mesmo `pulse`, mas com faixas diferentes — o contorno fica sempre bem visível (`0.45`-`1.0`), o halo aditivo fica mais sutil (`0.15`-`0.55`), mantendo o núcleo nítido e o brilho ao redor mais suave.
- `keyMesh.position.y = restY + sin(elapsed * 2.2 + phase) * 0.035`: a esfera da chave flutua suavemente (amplitude de `3.5cm`) em torno da sua altura de repouso. Usa uma frequência (`2.2`) e amplitude diferentes das do `pulse` (`3`), deliberadamente **fora de sincronia** com o brilho do contorno — dá uma sensação mais orgânica do que se tudo se movesse em lockstep.
- `light.position.y = keyMesh.position.y`: a luz pontual acompanha a altura da esfera, para parecer que a luz realmente emana daquele objeto flutuante.
- `light.intensity = placedLightIntensity * (0.75 + 0.25 * pulse)`: a intensidade da luz pulsa discretamente (±25%) em sincronia com o brilho do contorno (usa o mesmo `pulse`, não a fase do bob).

## `keySpotAboveHypotenuse` (linhas 245-262)

```js
/**
 * Local position of a key hovering above the wedge hypotenuse.
 * The wedge's low end faces the hatch (local -Z); the right angle is at
 * the back, on top of the box. The offset is along the upward normal, so
 * the sphere stays clear of the slope instead of sitting on it.
 * @returns {THREE.Vector3}
 */
function keySpotAboveHypotenuse() {
   const { baseHeight, baseDepth, wedgeRise, keyClearance } = PORTAL;
   const length = Math.hypot(baseDepth, wedgeRise);
   const lift = KEY.radius + keyClearance;
   // Normal of the slope points up and toward local +Z (the hatch).
   return new THREE.Vector3(
      0,
      baseHeight + wedgeRise / 2 + (baseDepth / length) * lift,
      (wedgeRise / length) * lift,
   );
}
```

Calcula, em coordenadas **locais do pedestal**, onde a esfera da chave deve flutuar — exatamente no meio da hipotenusa da cunha, afastada da rampa ao longo da normal da superfície (para não ficar enterrada/colada na pedra).

- `length = Math.hypot(baseDepth, wedgeRise)`: o comprimento da própria hipotenusa — a cunha é um triângulo retângulo com cateto horizontal `baseDepth` e cateto vertical `wedgeRise`, então a hipotenusa mede `√(baseDepth² + wedgeRise²)` pelo teorema de Pitágoras.
- `lift = KEY.radius + keyClearance`: a distância total, medida perpendicularmente à rampa, entre a superfície da hipotenusa e o **centro** da esfera — soma o raio da esfera (para a superfície da esfera, não o centro, ficar na distância de folga) com `PORTAL.keyClearance`, uma folga extra para a esfera visivelmente flutuar acima da pedra em vez de tangenciá-la.
- O vetor retornado tem `x = 0` (centrado no eixo de largura da cunha, que é o eixo X local — a cunha é extrudada ao longo de X, ver `createWedgeGeometry`).
- `y = baseHeight + wedgeRise/2 + (baseDepth/length) * lift`: `baseHeight` eleva até o topo da caixa (onde a cunha começa); `wedgeRise/2` chega à altura do **meio** da hipotenusa (que vai de `0` a `wedgeRise`); o termo final soma a componente vertical do deslocamento ao longo da normal.
- `z = (wedgeRise/length) * lift`: o ponto médio da hipotenusa está exatamente em `z = 0` local (ver `createWedgeGeometry`), então este termo é puramente a componente em Z do deslocamento pela normal.
- Essas duas componentes (`baseDepth/length`, `wedgeRise/length`) são o vetor normal **unitário** da face inclinada: a direção ao longo da própria hipotenusa (de um canto ao outro) é proporcional a `(-wedgeRise, baseDepth)` (sobe `wedgeRise` enquanto avança `baseDepth` em Z, ou o inverso); girar esse vetor 90° dá a perpendicular `(baseDepth, wedgeRise)`, que — dividida por `length` para normalizar — é exatamente `(baseDepth/length, wedgeRise/length)`, apontando para cima e para o lado "baixo" da rampa (afastando-se do material sólido da cunha). Multiplicar essa normal por `lift` e somar ao ponto médio é o deslocamento perpendicular que mantém a esfera fora da pedra.
- O comentário inline (`// Normal of the slope points up and toward local +Z`) e o docstring de `createWedgeGeometry` (abaixo) concordam que esse lado baixo/normal-positiva corresponde ao eixo **+Z local**, que — por causa da inversão de convenção do `Object3D.lookAt` para objetos comuns (explicada em `_addPedestals`) — é o lado que efetivamente fica voltado para o alçapão. (O parêntese "`(local -Z)`" no JSDoc desta função está invertido em relação ao resto do arquivo; o comportamento real, confirmado pela geometria e pelo comentário inline duas linhas abaixo, é +Z.)

## `createWedgeGeometry` (linhas 264-281)

```js
/**
 * Right-triangular prism. In local space, before it is lifted onto the
 * box: the base lies on y = 0, the vertical leg is at -Z (the back), and
 * the hypotenuse falls toward +Z (the hatch).
 * @returns {THREE.BufferGeometry}
 */
function createWedgeGeometry(width, depth, rise) {
   const shape = new THREE.Shape();
   shape.moveTo(0, 0);
   shape.lineTo(depth, 0);
   shape.lineTo(depth, rise);
   shape.closePath();

   const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
   geometry.translate(-depth / 2, 0, -width / 2);
   geometry.rotateY(Math.PI / 2);
   return geometry;
}
```

Constrói a cunha como um prisma triangular: desenha o perfil 2D do triângulo retângulo e extruda ao longo de um eixo para dar espessura (a largura do pedestal).

- `shape`: um triângulo em 2D com vértices `(0,0)`, `(depth,0)`, `(depth,rise)` — a base no eixo horizontal (de `x=0` a `x=depth`), um cateto vertical em `x=depth` (de `y=0` a `y=rise`), e o `closePath()` fecha a figura voltando a `(0,0)`, criando a hipotenusa entre `(0,0)` e `(depth,rise)`. O ângulo reto fica no vértice `(depth,0)`.
- `ExtrudeGeometry(shape, { depth: width, bevelEnabled: false })`: extrude esse triângulo 2D (que vive no plano XY) ao longo do eixo Z por uma distância `width` — sem bisel nas bordas (`bevelEnabled: false`, para manter as arestas vivas, importante para o contorno nítido de `createGlowOutline`). Nesse ponto a geometria 3D tem X em `[0, depth]`, Y em `[0, rise]`, Z em `[0, width]`.
- `geometry.translate(-depth/2, 0, -width/2)`: centra a geometria em X (passa a `[-depth/2, depth/2]`) e em Z (passa a `[-width/2, width/2]`), mas deixa Y intocado — a base continua em `y=0`, como diz o comentário ("the base lies on y = 0"), porque a cunha vai se apoiar sobre o topo da caixa `base` em `_addPedestals` (`wedge.position.y = baseHeight`).
- `geometry.rotateY(Math.PI / 2)`: gira a geometria inteira 90° em torno do eixo Y, **assada diretamente nos vértices** do `BufferGeometry` (diferente de rodar `mesh.rotation.y`, que seria uma transformação do objeto, não da geometria). Essa rotação troca os papéis dos eixos: o que antes era o eixo de extrusão (Z, de comprimento `width`) passa a ser o eixo X final (a largura do pedestal, consistente com os outros eixos do pedestal) e o que antes era o eixo X do triângulo (de comprimento `depth`, com o perfil da rampa) passa a ser o eixo Z final — só que invertido: o vértice que estava no lado "fechado" do triângulo (ângulo reto, canto alto) termina em `z = -depth/2`, e o vértice baixo da hipotenusa termina em `z = +depth/2`. É exatamente essa inversão que o comentário resume: "the vertical leg is at -Z (the back), and the hypotenuse falls toward +Z (the hatch)" — a parte alta/reta da cunha aponta para fora do portal, a parte baixa da rampa aponta para o alçapão.

## `createHatchLeaf` (linhas 283-299)

```js
/**
 * Semicircular slab lying in XZ, diameter on X, body toward -Z. A parent
 * rotating on +X lifts that half up like a hatch lid; the opposite half
 * is the same mesh turned 180° around Y.
 * @returns {THREE.BufferGeometry}
 */
function createHatchLeaf(radius, thickness) {
   const shape = new THREE.Shape();
   shape.moveTo(0, 0);
   shape.absarc(0, 0, radius, 0, Math.PI, false);
   shape.lineTo(0, 0);

   const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
   geometry.translate(0, 0, -thickness / 2);
   geometry.rotateX(-Math.PI / 2);
   return geometry;
}
```

Constrói a geometria de **uma** folha semicircular da tampa, reutilizada (a mesma instância) pelas duas folhas em `_addHatch`.

- `shape.moveTo(0, 0)` seguido de `shape.absarc(0, 0, radius, 0, Math.PI, false)`: começa no centro do círculo (a origem) e traça um arco de raio `radius`, de `0` a `π` radianos (180°, meia volta), sentido não-anti-horário (`false`) — ou seja, um semicírculo completo partindo da origem.
- `shape.lineTo(0, 0)`: fecha a figura voltando ao centro em linha reta — o contorno final é "meio disco" (um semicírculo fechado pelo diâmetro), não apenas um arco aberto.
- `ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false })`: dá espessura ao semicírculo plano, extrudando por `thickness` ao longo de Z — a forma 3D é uma "fatia" semicircular fina, como metade de um disco de hóquei.
- `geometry.translate(0, 0, -thickness / 2)`: centra essa espessura simetricamente em torno de `z = 0` (de `[0, thickness]` para `[-thickness/2, thickness/2]`).
- `geometry.rotateX(-Math.PI / 2)`: gira -90° em torno de X, assado nos vértices — isso deita o semicírculo (que antes era desenhado no plano XY, de pé) para ficar plano no plano XZ, com o diâmetro ao longo do eixo X (o comentário confirma: "lying in XZ, diameter on X") e o corpo do semicírculo se estendendo para o lado **-Z** (a direção em que o arco de `absarc` cresce, depois da rotação).
- Por isso, em `_addHatch`, cada folha é filha de um grupo-dobradiça (`hinge`) posicionado em uma borda do diâmetro: girar `hinge.rotation.x` levanta a parte que se estende em -Z (como o comentário descreve: "a parent rotating on +X lifts that half up like a hatch lid"), e a folha B (girada 180° em Y antes de receber a mesma geometria) acaba ocupando exatamente a metade oposta do círculo, completando o disco quando ambas estão fechadas.

## `createGlowOutline` (linhas 301-334)

```js
/**
 * Sharp edges of a pedestal piece, drawn twice: a tight contour and a
 * slightly larger additive halo, both hidden until a key is placed.
 * @param {THREE.Mesh} mesh
 * @returns {THREE.LineSegments}
 */
function createGlowOutline(mesh) {
   const edges = new THREE.EdgesGeometry(mesh.geometry, 20);
   const material = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      toneMapped: false,
   });
   const lines = new THREE.LineSegments(edges, material);
   lines.visible = false;
   lines.scale.setScalar(1.015);

   const haloMaterial = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
   });
   const halo = new THREE.LineSegments(edges, haloMaterial);
   halo.scale.setScalar(1.045);
   lines.add(halo);
   lines.halo = halo;

   mesh.add(lines);
   return lines;
}
```

Para uma peça qualquer do pedestal (base ou cunha), gera um par de contornos luminosos, inicialmente invisíveis, que `_placeOn` revela e `_animate` faz pulsar.

- `edges = new THREE.EdgesGeometry(mesh.geometry, 20)`: extrai só as arestas "nítidas" da geometria — segmentos entre duas faces cujo ângulo diferem em mais de `20°` — descartando as arestas internas da triangulação que não representam uma quebra visual real. É a técnica padrão para desenhar um contorno limpo em vez de todos os triângulos da malha.
- `material`: branco, transparente, opacidade inicial `0` (invisível), `toneMapped: false` — desliga a curva de tone mapping do renderizador para este material, para que a cor definida (`outline.material.color.set(key.color)`, em `_placeOn`) permaneça exatamente como especificada, sem ser "achatada" pelo tone mapping geral da cena (importante para um brilho saturado).
- `lines = new THREE.LineSegments(edges, material)`: o contorno "apertado" propriamente dito. `visible = false` até uma chave ser colocada. `scale.setScalar(1.015)`: levemente maior (1.5%) que a malha original — suficiente para o contorno aparecer ligeiramente por fora da superfície (evitando *z-fighting*/sobreposição exata com a própria peça), mas sem se destacar como uma "segunda camada" visível.
- `haloMaterial`: mesma ideia, mas com `blending: THREE.AdditiveBlending` (em vez de combinar por transparência normal, as cores se **somam** ao que já está atrás — o efeito clássico de brilho/glow, onde a sobreposição fica mais clara em vez de só semitransparente) e `depthWrite: false` (não escreve no buffer de profundidade, evitando conflitos de oclusão com outros objetos — prática padrão para elementos aditivos/transparentes).
- `halo = new THREE.LineSegments(edges, haloMaterial)`: reaproveita a **mesma** `EdgesGeometry` do contorno apertado (não recalcula as arestas de novo), só com material e escala diferentes. `scale.setScalar(1.045)`: ainda maior (4.5%) que a malha original, para o halo formar um brilho mais largo por fora do contorno nítido.
- `lines.add(halo)`: o halo é adicionado como **filho** do contorno apertado (não da peça diretamente) — assim ele herda a mesma transformação de `lines` automaticamente.
- `lines.halo = halo`: anexa uma propriedade customizada (não nativa do three.js) a `lines`, só para `_placeOn`/`_animate` conseguirem acessar `outline.halo` diretamente, sem precisar percorrer `children`.
- `mesh.add(lines)`: o par de contornos inteiro é filho da própria peça (`base` ou `wedge`) — por isso se move e gira junto com ela automaticamente, sem lógica extra.
- A função devolve `lines` (que já carrega o `halo` dentro de si); é esse valor que compõe o array `outlines` em `_addPedestals`.

## `smoothStep` (linhas 336-339)

```js
/** @param {number} t @returns {number} */
function smoothStep(t) {
   return t * t * (3 - 2 * t);
}
```

A curva clássica de suavização Hermite (`3t² - 2t³`): para `t` entre `0` e `1`, devolve um valor também entre `0` e `1`, mas com derivada zero em ambas as pontas — ou seja, a animação começa e termina "devagar" e acelera no meio (ease-in-out), em vez de andar a taxa constante. É usada tanto no ângulo de abertura das folhas (`swung`) quanto no crescimento da coluna de luz (`column.scale.y`) em `_animate`, para a abertura do alçapão parecer mecânica e pesada em vez de instantânea/linear.
