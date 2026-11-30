# `sceneSetup.js` — explicação linha a linha

Arquivo: [`T2/js/core/sceneSetup.js`](../js/core/sceneSetup.js)

`sceneSetup.js` monta o esqueleto que toda cena do projeto precisa: o renderer WebGL, a raiz da cena (`THREE.Scene`), o material padrão e o plano de chão sobre o qual o castelo é construído. É o mesmo conjunto de peças básicas montado em `examples/basicScene.js` do material do curso, só que empacotado numa única função para `main.js` chamar de uma vez.

---

## Imports (linhas 1-7)

```js
import * as THREE from 'three';
import {
   initRenderer,
   setDefaultMaterial,
   createGroundPlaneXZ,
} from '../../../libs/util/util.js';
import { WORLD } from '../config.js';
```

- `THREE`: usado para `THREE.Scene` e para `THREE.PCFShadowMap` (o tipo de mapa de sombra passado para `initRenderer`).
- `initRenderer`, `setDefaultMaterial`, `createGroundPlaneXZ`: três funções utilitárias de [`libs/util/util.js`](../../libs/util/util.js), as mesmas usadas nos exemplos do curso — `initRenderer` cria e configura o `WebGLRenderer`, `setDefaultMaterial` cria um `MeshLambertMaterial` sólido a partir de uma cor (também usado em [`weaponSystem.md`](weaponSystem.md), [`dartFactory.md`](dartFactory.md) e em `castle.js`), e `createGroundPlaneXZ` cria um `PlaneGeometry` já rotacionado para ficar horizontal (no plano XZ, não XY).
- `WORLD`: as constantes de cor/tamanho do mundo, em [`config.js`](../js/config.js) (bloco reproduzido abaixo).

## Bloco `WORLD` relevante em `config.js`

```js
export const WORLD = {
  backgroundColor: 'rgb(135, 206, 235)',
  defaultMaterialColor: 'rgb(180, 170, 150)',
  groundSize: 400,
};
```

`backgroundColor`: um azul claro de céu, usado como cor de fundo do renderer. `defaultMaterialColor`: um bege neutro, o material padrão devolvido (hoje não usado para nenhuma geometria própria desta função, mas exposto para quem chamar `createScene()` precisar de um material genérico). `groundSize`: o lado (em unidades de mundo) do plano de chão quadrado — 400x400, grande o suficiente para conter o castelo inteiro e sobrar margem ao redor.

## Comentário da função e assinatura (linhas 9-18)

```js
/**
 * Assembles the pieces every scene in this project needs: the WebGL
 * renderer, the scene graph root, the default material and the large
 * ground plane the castle will be built on top of. Day/night lighting is
 * not created here - DayNightSystem owns the sun, the fill and the ambient
 * light so the two don't stack.
 *
 * @returns {{scene: THREE.Scene, renderer: THREE.WebGLRenderer, defaultMaterial: THREE.Material, groundPlane: THREE.Mesh}}
 */
export function createScene() {
```

O comentário é explícito sobre o que **não** está aqui: a luz do dia/noite. Diferente do padrão de `examples/basicScene.js` (que chamaria algo como `initDefaultBasicLight` diretamente), este projeto tem um sistema dedicado (`DayNightSystem`) que é o único dono do sol, da luz de preenchimento e da luz ambiente — se `createScene()` também criasse uma luz básica, as duas fontes se somariam e a iluminação ficaria incorreta (mais clara do que deveria, com sombras duplicadas/inconsistentes). O JSDoc `@returns` documenta a forma exata do objeto devolvido, já que a função não tem parâmetros para inferir isso só pela assinatura.

## Corpo da função (linhas 19-29)

```js
   const scene = new THREE.Scene();
   const renderer = initRenderer(WORLD.backgroundColor, THREE.PCFShadowMap);
   const defaultMaterial = setDefaultMaterial(WORLD.defaultMaterialColor);

   // Large plane the castle will be modeled on top of (Etapa: Modelagem do ambiente).
   const groundPlane = createGroundPlaneXZ(WORLD.groundSize, WORLD.groundSize);
   groundPlane.receiveShadow = true;
   groundPlane.castShadow = false;
   scene.add(groundPlane);

   return { scene, renderer, defaultMaterial, groundPlane };
}
```

- `new THREE.Scene()`: cria a raiz vazia do grafo de cena — tudo que `buildCastle`, `cameraManager.camera`, as luzes do `DayNightSystem`, etc. adicionam depois entra como descendente desta instância.
- `initRenderer(WORLD.backgroundColor, THREE.PCFShadowMap)`: cria o `WebGLRenderer`, já configurado com a cor de fundo do céu e `THREE.PCFShadowMap` como algoritmo de mapa de sombra (_Percentage-Closer Filtering_ — sombras com bordas suavizadas, em vez do mapa de sombra básico sem filtragem).
- `setDefaultMaterial(WORLD.defaultMaterialColor)`: cria o material padrão bege, devolvido para quem chamar a função (hoje não consumido dentro deste próprio arquivo).
- `createGroundPlaneXZ(WORLD.groundSize, WORLD.groundSize)`: cria o plano retangular (aqui, quadrado, já que largura e altura são iguais a `WORLD.groundSize`) no plano XZ — o comentário ao lado marca essa linha como parte da etapa de "Modelagem do ambiente" exigida pelo enunciado do trabalho.
- `groundPlane.receiveShadow = true`: o chão deve **receber** sombras projetadas por outros objetos (o castelo, o jogador) — sem isso, sombras simplesmente não apareceriam sobre ele.
- `groundPlane.castShadow = false`: o próprio chão não deve **projetar** sombra sobre nada — ele é um plano infinitamente fino, então sombra própria não faria sentido visual, e desligar isso explicitamente evita cálculo de sombra desnecessário para esse mesh.
- `scene.add(groundPlane)`: insere o plano na cena — sem isso, ele existiria como objeto JavaScript mas nunca seria desenhado.
- `return { scene, renderer, defaultMaterial, groundPlane }`: devolve as quatro peças montadas como um único objeto, desestruturado por quem chama (em `main.js`: `const { scene, renderer, groundPlane } = createScene();` — `defaultMaterial` não é usado ali, mas continua disponível para qualquer outro consumidor futuro).
