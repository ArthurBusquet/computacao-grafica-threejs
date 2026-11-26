# `dartFactory.js` — explicação linha a linha

Arquivo: [`T2/js/systems/dartFactory.js`](../js/systems/dartFactory.js)

`dartFactory.js` constrói, a partir de primitivas do three.js, a geometria do virote (_bolt_) da besta — um eixo fino, uma ponta cônica e um leme de penas (_fletching_) — e expõe funções auxiliares para descartar e orientar esse mesh. É usado em dois lugares que precisam exibir exatamente a mesma peça: [`WeaponSystem`](weaponSystem.md), para o virote "carregado" visível em repouso sobre a besta, e `ProjectileManager`, para o mesmo virote em voo depois de disparado.

---

## Imports e comentário do módulo (linhas 1-16)

```js
import * as THREE from 'three';
import { setDefaultMaterial } from '../../../libs/util/util.js';
import { DART } from '../config.js';

/**
 * Builds one crossbow bolt from primitives (per the assignment: the dart
 * must be modeled, not imported) - a thin shaft, a conical head, and a fan
 * of fletching at the back. Shared by the weapon (the bolt resting
 * visibly on the crossbow before firing) and the projectile manager (the
 * same bolt in flight), so both look identical.
 *
 * Authored pointing down local -Z (the tip at the most negative Z), the
 * same "forward" convention the camera and its fire direction already use,
 * so a flying bolt's orientation can be set directly from its travel
 * direction with no extra bookkeeping.
 */
```

- `THREE`: usado para `Group`, `CylinderGeometry`, `ConeGeometry`, `BoxGeometry`, `Mesh` e `Vector3`.
- `setDefaultMaterial`: a função de utilidade do curso usada em toda a base (também em [`weaponSystem.md`](weaponSystem.md) e [`doorSystem.md`](doorSystem.md)) para criar um `MeshLambertMaterial` sólido a partir de uma cor.
- `DART`: as constantes de dimensão e cor do virote, em [`config.js`](../js/config.js) (bloco reproduzido abaixo).
- O comentário do módulo explica duas decisões de projeto: (1) o enunciado exige que o dardo seja modelado com primitivas, não importado de um arquivo externo; (2) o virote é construído apontando para o seu **-Z local**, a mesma convenção de "frente" que a câmera e `FIRE_DIRECTION` já usam em `WeaponSystem.fire()` (ver [`docs/weaponSystem.md`](weaponSystem.md)) — assim, orientar o dardo em voo para a direção de disparo é só copiar essa direção para a rotação do dardo, sem nenhuma conversão de eixo extra (ver `orientDartToDirection` abaixo).

## Bloco `DART` relevante em `config.js`

```js
export const DART = {
  shaftLength: 0.42,
  shaftRadius: 0.014,
  headLength: 0.09,
  headRadius: 0.028,
  fletchCount: 3,
  fletchLength: 0.1,
  fletchHeight: 0.05,
  fletchThickness: 0.006,
  shaftColor: 'rgb(90, 60, 30)',
  headColor: 'rgb(110, 110, 115)',
  fletchColor: 'rgb(180, 30, 30)',
};
```

Todas as dimensões do virote: comprimento/raio do eixo, comprimento/raio da ponta cônica, quantas penas o leme tem (`fletchCount: 3`) e as dimensões/cor de cada pena individual, além das três cores (madeira do eixo, metal da ponta, pena vermelha). Mudar qualquer valor aqui já se reflete em ambos os usos (arma carregada e projétil em voo), sem tocar em `dartFactory.js`.

## `createDartMesh()` — setup (linhas 17-23)

```js
export function createDartMesh() {
   const dart = new THREE.Group();

   const shaftMaterial = setDefaultMaterial(DART.shaftColor);
   const headMaterial = setDefaultMaterial(DART.headColor);
   const fletchMaterial = setDefaultMaterial(DART.fletchColor);
```

`dart` é um `THREE.Group` vazio que vai acumular todas as peças (eixo, ponta, penas) como filhos — é esse grupo que a função devolve ao final, e é nele que `orientDartToDirection` gira/`WeaponSystem`/`ProjectileManager` posicionam o virote inteiro como uma unidade só. Três materiais são criados antecipadamente, um por tipo de peça, já que cada parte do virote tem uma cor diferente (`shaftColor`, `headColor`, `fletchColor`).

## O eixo (_shaft_) (linhas 24-27)

```js
   const shaftGeometry = new THREE.CylinderGeometry(DART.shaftRadius, DART.shaftRadius, DART.shaftLength, 8);
   shaftGeometry.rotateX(-Math.PI / 2);
   const shaft = new THREE.Mesh(shaftGeometry, shaftMaterial);
   dart.add(shaft);
```

- `CylinderGeometry(DART.shaftRadius, DART.shaftRadius, DART.shaftLength, 8)`: um cilindro fino (mesmo raio no topo e na base) com só 8 lados — suficiente para parecer redondo num objeto tão pequeno na tela, sem gastar triângulos à toa.
- `shaftGeometry.rotateX(-Math.PI / 2)`: por padrão, a altura de um cilindro do three.js corre ao longo do seu eixo **Y local**. Rotacionar -90° em X deita esse eixo para o **Z local** — é essa rotação (aplicada à geometria, não ao mesh) que materializa a convenção "o dardo aponta para -Z" mencionada no comentário do módulo. O sinal negativo (em vez de +90°) é o que decide **qual** extremidade do cilindro acaba no Z mais negativo; o resto da função (posição da ponta, abaixo) é construído em torno dessa escolha.
- `new THREE.Mesh(shaftGeometry, shaftMaterial)` e `dart.add(shaft)`: cria o mesh do eixo e o anexa ao grupo. Como nenhuma `.position` é definida para `shaft`, ele fica centrado na origem do grupo — é a peça de referência a partir da qual a ponta e as penas são posicionadas, abaixo.

## A ponta (_head_) (linhas 29-33)

```js
   const headGeometry = new THREE.ConeGeometry(DART.headRadius, DART.headLength, 10);
   headGeometry.rotateX(-Math.PI / 2);
   const head = new THREE.Mesh(headGeometry, headMaterial);
   head.position.z = -(DART.shaftLength / 2 + DART.headLength / 2);
   dart.add(head);
```

- `ConeGeometry(DART.headRadius, DART.headLength, 10)`: um cone com 10 lados na base — a ponta de metal do virote.
- `headGeometry.rotateX(-Math.PI / 2)`: mesma rotação aplicada ao eixo, pela mesma razão — por padrão um cone do three.js tem a ponta apontando para +Y e a base em -Y; girar -90° em X faz a ponta apontar para -Z, alinhada com a convenção "frente = -Z" do dardo inteiro.
- `head.position.z = -(DART.shaftLength / 2 + DART.headLength / 2)`: posiciona a ponta encostada na extremidade frontal (a mais negativa em Z) do eixo. `DART.shaftLength / 2` é a distância do centro do eixo até sua ponta frontal; somando `DART.headLength / 2` (a distância do centro do cone até sua própria base), o resultado é exatamente a distância necessária para que a base do cone toque a ponta do eixo sem sobrepor nem deixar vão — e o sinal `-` na frente de tudo move isso para o lado **negativo** de Z, coerente com "a ponta é a extremidade mais negativa em Z" do comentário do módulo.
- `dart.add(head)`: anexa a ponta ao mesmo grupo.

## O leme de penas (_fletching_) (linhas 35-45)

```js
   const fletchGeometry = new THREE.BoxGeometry(DART.fletchThickness, DART.fletchHeight, DART.fletchLength);
   const fletchZ = DART.shaftLength / 2 - DART.fletchLength / 2;
   for (let i = 0; i < DART.fletchCount; i++) {
      const fin = new THREE.Mesh(fletchGeometry, fletchMaterial);
      fin.position.set(DART.shaftRadius + DART.fletchThickness / 2, 0, fletchZ);

      const finGroup = new THREE.Group();
      finGroup.rotation.z = (i / DART.fletchCount) * Math.PI * 2;
      finGroup.add(fin);
      dart.add(finGroup);
   }
```

Esta é a parte com mais trigonometria do arquivo — posicionar `DART.fletchCount` penas (3, por padrão) distribuídas igualmente em volta do eixo, na extremidade traseira (a mais positiva em Z, oposta à ponta).

- `fletchGeometry`: uma única `BoxGeometry` (caixa fina e achatada: pouca espessura, mais altura, mais comprimento) **reutilizada** pelas três penas — todas as instâncias de `THREE.Mesh` abaixo compartilham essa mesma geometria, já que nenhuma delas a modifica depois de criada (só a posição/rotação do `Mesh`/`Group` em volta dela muda).
- `fletchZ = DART.shaftLength / 2 - DART.fletchLength / 2`: a posição em Z do centro de cada pena, para que a extremidade **traseira** da pena (a mais positiva em Z) coincida com a extremidade traseira do eixo (`+shaftLength / 2`) — o mesmo raciocínio de "subtrair a metade do próprio comprimento" usado para a ponta, mas no sentido oposto (penas ficam atrás, não na frente).
- O laço `for` roda uma vez por pena (`DART.fletchCount` vezes). Para cada uma:
  - `fin.position.set(DART.shaftRadius + DART.fletchThickness / 2, 0, fletchZ)`: posiciona a pena deslocada do **eixo central** (X = 0) por `DART.shaftRadius + DART.fletchThickness / 2` — ou seja, encostada na superfície externa do eixo fino (`shaftRadius`), mais metade da própria espessura da pena (para a face interna da pena tocar a superfície do eixo, em vez do centro da pena coincidir com ela). Y fica em 0 (sem deslocamento vertical — a rotação abaixo é que vai girar essa posição em torno do eixo Z). Z é o `fletchZ` calculado acima.
  - `finGroup`, um `THREE.Group` vazio por pena, existe só para poder girar a posição X calculada acima **em torno da origem do dardo** (eixo Z), sem precisar recalcular manualmente as coordenadas X/Y rotacionadas com seno/cosseno. Em vez de fazer essa trigonometria à mão, o código delega para a própria matriz de rotação do three.js: coloca a pena a uma distância fixa do eixo central ainda na posição "0°" (apontando para +X), depois gira o grupo em torno de Z pelo ângulo necessário — o resultado final é equivalente, mas sem código de seno/cosseno explícito.
  - `finGroup.rotation.z = (i / DART.fletchCount) * Math.PI * 2`: o ângulo de cada pena, distribuído uniformemente ao redor de uma volta completa (`2π` radianos = 360°). Para `fletchCount = 3`, as penas ficam em `0`, `2π/3` (120°) e `4π/3` (240°) — espaçadas igualmente, formando o leme característico de uma flecha/virote visto de trás.
  - `finGroup.add(fin)` e `dart.add(finGroup)`: a pena entra no seu próprio subgrupo de rotação, e esse subgrupo entra no grupo raiz do dardo.

## Sombras e retorno (linhas 47-54)

```js
   dart.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
   });

   return dart;
}
```

`dart.traverse(...)` percorre recursivamente **todos** os descendentes do grupo (o eixo, a ponta, e cada pena dentro do seu `finGroup`), não só os filhos diretos — necessário porque as penas estão um nível mais profundo (dentro de `finGroup`), não direto embaixo de `dart`. `if (!child.isMesh) return` pula os `Group`s (que não têm geometria própria para projetar sombra) e só liga `castShadow`/`receiveShadow` nos `Mesh`s reais. Por fim, `return dart` devolve o grupo montado para quem chamou (`WeaponSystem` ou `ProjectileManager`).

## `disposeDartMesh(dart)` (linhas 56-63)

```js
/** Disposes every geometry/material under a dart mesh (it's a Group, not a single Mesh). */
export function disposeDartMesh(dart) {
   dart.traverse((child) => {
      if (!child.isMesh) return;
      child.geometry.dispose();
      child.material.dispose();
   });
}
```

Mesmo padrão de `traverse` + filtro por `isMesh` usado acima, só que aqui para **liberar** memória de GPU: `geometry.dispose()` e `material.dispose()` em cada mesh folha. É preciso percorrer a árvore em vez de chamar `.dispose()` só no grupo porque um `THREE.Group` não tem geometria/material próprios para descartar — só seus `Mesh`s filhos (e, aqui, "nietos", dentro dos `finGroup`s) têm. Chamado por `ProjectileManager` quando um virote em voo é removido da cena (atingiu algo ou excedeu o alcance máximo), para não acumular geometrias órfãs na GPU a cada tiro.

## `DEFAULT_FORWARD` e `orientDartToDirection(dart, direction)` (linhas 65-70)

```js
const DEFAULT_FORWARD = new THREE.Vector3(0, 0, -1);

/** Points a dart mesh along a world-space travel direction. */
export function orientDartToDirection(dart, direction) {
   dart.quaternion.setFromUnitVectors(DEFAULT_FORWARD, direction);
}
```

- `DEFAULT_FORWARD`: um `Vector3(0, 0, -1)` criado uma única vez no nível do módulo (não a cada chamada) — representa a direção para onde o dardo aponta **antes** de qualquer rotação, exatamente a convenção "frente = -Z local" estabelecida na construção da geometria acima.
- `orientDartToDirection(dart, direction)`: gira o grupo do dardo inteiro para que seu "para frente" (`DEFAULT_FORWARD`) passe a apontar para `direction` (um vetor unitário em espaço de mundo, normalmente a mesma direção de disparo calculada em `WeaponSystem.fire()`). `quaternion.setFromUnitVectors(a, b)` é o método do three.js que calcula diretamente o quaternion de rotação mínima que leva o vetor unitário `a` até o vetor unitário `b` — dispensa decompor isso em ângulos de Euler ou matrizes manualmente. É por essa função existir, e por ela depender de `dart` já apontar para -Z por construção, que a geometria acima precisou ser cuidadosamente orientada daquele jeito: qualquer outra convenção de "frente" exigiria compensar aqui com uma rotação extra.
