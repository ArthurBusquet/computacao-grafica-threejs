# `castle.js` — explicação linha a linha

Arquivo: [`T2/js/world/castle.js`](../js/world/castle.js)

`castle.js` expõe `buildCastle`, o único ponto de entrada que `main.js` usa para montar o castelo inteiro. Ele não modela nada diretamente — só cria os materiais compartilhados e os helpers, e delega a modelagem de fato para `buildCastleExterior` (ver [`docs/castleExterior.md`](castleExterior.md)) e `buildCastleInterior` (ver [`docs/castleInterior.md`](castleInterior.md)), mantendo essas duas áreas do castelo em arquivos separados e independentes de manter.

---

## Imports (linhas 1-6)

```js
import * as THREE from 'three';
import { setDefaultMaterial } from '../../../libs/util/util.js';
import { WORLD_COLORS } from '../config.js';
import { createHelpers } from './castleHelpers.js';
import { buildCastleExterior } from './castleExterior.js';
import { buildCastleInterior } from './castleInterior.js';
```

- `THREE`: usado só para `THREE.Group`, o grupo raiz de todo o castelo.
- `setDefaultMaterial`: a função de utilidade do curso, usada aqui para criar cada material compartilhado (pedra do muro, pedra da torre, madeira da porta, etc.) a partir de uma cor sólida.
- `WORLD_COLORS`: as cores reservadas para cada parte do castelo, em [`config.js`](../js/config.js) (bloco reproduzido abaixo).
- `createHelpers`: de `castleHelpers.js` (não listado nos arquivos a documentar aqui) — monta os objetos auxiliares de modelagem (como `createDoors`, citado em [`docs/doorSystem.md`](doorSystem.md)) que `buildCastleExterior`/`buildCastleInterior` usam para não duplicar código de construção repetitivo entre si.
- `buildCastleExterior`/`buildCastleInterior`: as duas funções que de fato modelam a geometria do castelo, uma para a área externa (muralhas, torres, portão principal, adarve) e outra para o interior (cômodos, portas internas, plataformas). A explicação linha a linha de cada uma está em seus próprios documentos — este arquivo só as invoca.

## Bloco `WORLD_COLORS` relevante em `config.js`

```js
export const WORLD_COLORS = {
  wallStone: 'rgb(150, 140, 120)',
  towerStone: 'rgb(140, 130, 110)',
  woodDoor: 'rgb(90, 60, 30)',
  buildingStone: 'rgb(165, 150, 128)',
  roofTile: 'rgb(120, 65, 50)',
  courtyard: 'rgb(186, 175, 150)',
  platform: 'rgb(125, 115, 95)',
};
```

Sete cores, uma por categoria de superfície do castelo (pedra do muro, pedra da torre, madeira de porta, pedra de construção interna, telha do teto, piso do pátio, piso de plataforma). Centralizar essas cores aqui — em vez de cada função de modelagem escolher a sua — garante consistência visual entre exterior e interior, e é o que permite a `buildCastle` criar **um** conjunto de materiais e repassá-lo para as duas funções, em vez de cada uma criar os seus próprios.

## Comentário da função e assinatura (linhas 8-22)

```js
/**
 * Single entry point main.js uses to assemble the whole castle. Keeping
 * the exterior and interior modeling in separate files keeps each one
 * focused and easier to extend independently as the modeling work
 * progresses across the two areas.
 *
 * The large terrain plane already comes from createScene() in
 * core/sceneSetup.js. Day/night lights live in DayNightSystem. This
 * function only adds the castle blockout. Every primitive opts into the
 * shadow map (see castleHelpers).
 *
 * @param {THREE.Scene} scene
 * @param {import('../systems/collisionSystem.js').CollisionSystem} _collisionSystem reserved for a later step
 * @param {import('../systems/doorSystem.js').DoorSystem} doorSystem
 */
export function buildCastle(scene, _collisionSystem, doorSystem) {
```

O comentário situa `buildCastle` no resto do projeto: o plano de chão já vem de [`createScene()`](sceneSetup.md) (não duplicado aqui), e as luzes pertencem a `DayNightSystem` — esta função cuida só do _blockout_ (a modelagem em blocos/primitivas) do castelo em si. "Every primitive opts into the shadow map (see castleHelpers)" aponta para onde `castShadow`/`receiveShadow` são de fato ligados em cada mesh criado (dentro dos helpers, não aqui).

Os três parâmetros:

- `scene`: a cena para onde o grupo do castelo será adicionado ao final.
- `_collisionSystem`: recebido mas **não usado** diretamente nesta função (por isso o prefixo `_`, convenção para "parâmetro intencionalmente não utilizado" e evitar aviso de lint) — o JSDoc deixa explícito que está "reservado para uma etapa futura". Hoje, o registro de colisão do castelo acontece de fora, em `main.js` (`collisionSystem.registerGroup(castle)`), depois que `buildCastle` já devolveu o grupo pronto.
- `doorSystem`: repassado adiante para `buildCastleExterior` e `buildCastleInterior`, que são quem efetivamente chama `doorSystem.registerDoor(...)` para cada porta que modelam (ver [`docs/doorSystem.md`](doorSystem.md)).

## Corpo da função (linhas 23-43)

```js
   const castle = new THREE.Group();
   castle.name = 'Castle';

   const materials = {
      wall: setDefaultMaterial(WORLD_COLORS.wallStone),
      tower: setDefaultMaterial(WORLD_COLORS.towerStone),
      door: setDefaultMaterial(WORLD_COLORS.woodDoor),
      building: setDefaultMaterial(WORLD_COLORS.buildingStone),
      roof: setDefaultMaterial(WORLD_COLORS.roofTile),
      courtyard: setDefaultMaterial(WORLD_COLORS.courtyard),
      platform: setDefaultMaterial(WORLD_COLORS.platform),
   };

   const helpers = createHelpers(castle);
   buildCastleExterior(castle, helpers, materials, doorSystem);
   buildCastleInterior(castle, helpers, materials, doorSystem);

   scene.add(castle);
   return castle;
}
```

- `const castle = new THREE.Group()`: o grupo raiz que vai conter absolutamente tudo do castelo — muralhas, torres, cômodos, portas, etc. Ambas as funções de modelagem recebem esse mesmo grupo e adicionam seus próprios meshes como descendentes dele.
- `castle.name = 'Castle'`: dá um nome legível ao grupo, útil para depuração (por exemplo, inspecionando a árvore de cena no devtools do navegador ou em qualquer log que imprima nomes de objetos).
- `materials`: um objeto único com um material por categoria (`wall`, `tower`, `door`, `building`, `roof`, `courtyard`, `platform`), cada um criado uma única vez aqui com `setDefaultMaterial(WORLD_COLORS.<cor>)`. Construir os materiais **uma vez** em `buildCastle` e passá-los como parâmetro, em vez de cada função de modelagem criar os seus próprios, garante que todas as paredes externas e internas da mesma categoria compartilhem exatamente a mesma instância de material (mais barato que recriar `MeshLambertMaterial` repetidamente, e garante cor idêntica em todo lugar).
- `const helpers = createHelpers(castle)`: cria os objetos/funções auxiliares de modelagem (de `castleHelpers.js`), já vinculados a este `castle` específico — é o que permite, por exemplo, que `createDoors(...)` (chamado de dentro de `buildCastleExterior`/`buildCastleInterior`) adicione as portas criadas diretamente como filhas do grupo certo, sem precisar repassar `castle` em toda chamada de helper individualmente.
- `buildCastleExterior(castle, helpers, materials, doorSystem)`: modela tudo da área externa (ver [`docs/castleExterior.md`](castleExterior.md)), adicionando diretamente ao grupo `castle` e registrando qualquer porta externa (como o portão principal) no `doorSystem`.
- `buildCastleInterior(castle, helpers, materials, doorSystem)`: modela o interior (ver [`docs/castleInterior.md`](castleInterior.md)), chamado **depois** do exterior — a ordem entre as duas chamadas não afeta o resultado visual final (ambas só adicionam filhos independentes ao mesmo grupo), mas reflete a ordem natural de se pensar na construção: de fora para dentro.
- `scene.add(castle)`: só agora, com o castelo inteiro montado, ele é de fato inserido na cena — se isso fosse feito antes das duas chamadas de modelagem, o resultado visual seria o mesmo (a referência ao `Group` já estaria na cena e seus filhos renderizariam normalmente assim que adicionados), mas adicionar ao final deixa claro, na leitura do código, que o grupo só é "publicado" quando está completo.
- `return castle`: devolve o grupo raiz para `main.js`, que o usa depois para registrar colisão (`collisionSystem.registerGroup(castle)`) — ver [`docs/main.md`](main.md).
