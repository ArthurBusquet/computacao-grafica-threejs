# `projectileManager.js` — explicação linha a linha

Arquivo: [`T1/js/systems/projectileManager.js`](../js/systems/projectileManager.js)

`ProjectileManager` é dono do conjunto de esferas ("tiros") ativas no jogo: cria cada uma, avança sua posição a cada frame, e a remove da cena quando ela colide com algo ou percorre uma distância máxima sem acertar nada.

---

## Imports (linhas 1-3)

```js
import * as THREE from 'three';
import { setDefaultMaterial } from '../../../libs/util/util.js';
import { WEAPON } from '../config.js';
```

`THREE`: para `SphereGeometry`, `Mesh` e `Vector3` (indiretamente, via `.clone()`). `setDefaultMaterial`: mesma função de utilidade usada em todo o resto do projeto. `WEAPON`: tamanho, velocidade, distância máxima e cor do projétil, em [`config.js`](../js/config.js).

## Comentário da classe (linhas 5-14)

Deixa explícito onde termina a responsabilidade deste arquivo: ele **não** decide se um projétil colidiu com uma parede — isso é perguntado ao `CollisionSystem` a cada frame (ver [`docs/collisionSystem.md`](collisionSystem.md)). `ProjectileManager` só reage à resposta (`true`/`false`) para decidir se remove o projétil.

## Construtor (linhas 15-25)

```js
export class ProjectileManager {
   /**
    * @param {THREE.Scene} scene
    * @param {import('./collisionSystem.js').CollisionSystem} collisionSystem used to detect wall/floor hits
    */
   constructor(scene, collisionSystem) {
      this.scene = scene;
      this.collisionSystem = collisionSystem;
      /** @type {Array<{mesh: THREE.Mesh, direction: THREE.Vector3, travelDistance: number}>} */
      this.activeProjectiles = [];
   }
```

Guarda a cena (para poder adicionar/remover meshes) e o `CollisionSystem` (para consultar colisões). `this.activeProjectiles`: a lista de projéteis vivos no momento — cada item guarda o `mesh` (a esfera visível), a `direction` (vetor unitário, a direção de voo) e `travelDistance` (quantas unidades esse projétil já percorreu desde que foi disparado, usado para o limite de alcance).

## `spawnProjectile(origin, direction)` (linhas 27-47)

```js
   /**
    * Spawns a new projectile sphere at `origin` traveling towards
    * `direction`, coming out of the weapon's cylinder as required by the
    * assignment.
    * @param {THREE.Vector3} origin muzzle position, in world space
    * @param {THREE.Vector3} direction normalized direction vector
    */
   spawnProjectile(origin, direction) {
      const geometry = new THREE.SphereGeometry(WEAPON.projectileRadius, 12, 12);
      const material = setDefaultMaterial(WEAPON.projectileColor);

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.copy(origin);
      this.scene.add(mesh);

      this.activeProjectiles.push({
         mesh,
         direction: direction.clone(),
         travelDistance: 0,
      });
   }
```

Chamado por `WeaponSystem.fire()` a cada tiro. Cria uma esfera nova (`SphereGeometry` com 12 segmentos de largura e altura — suficiente para parecer redonda de perto sem gastar polígonos à toa), posiciona-a em `origin` (copiando os valores do vetor recebido, não guardando uma referência a ele — importante, porque `origin` é o `MUZZLE_WORLD_POSITION` reutilizado de `WeaponSystem`, que será sobrescrito no próximo tiro) e a adiciona à cena.

Depois, empilha um novo registro em `activeProjectiles`. Aqui, `direction: direction.clone()` **cria uma cópia independente** do vetor direção recebido — diferente de `mesh.position.copy(origin)` (que copia valores para dentro de um `Vector3` que já existe, o `mesh.position`), `direction` ainda não tem "um lugar para morar" dentro do projétil, então `.clone()` cria um `Vector3` novo com os mesmos valores. Isso é necessário pelo mesmo motivo: `direction` recebido é o `FIRE_DIRECTION` reutilizado de `WeaponSystem`, que mudaria no próximo tiro se não fosse clonado aqui. `travelDistance: 0`: todo projétil nasce sem ter percorrido nada ainda.

## `update(delta)` (linhas 49-71)

```js
   /**
    * Advances every active projectile and removes the ones that collided
    * with the world or traveled past WEAPON.maxTravelDistance.
    * @param {number} delta seconds elapsed since the previous frame
    */
   update(delta) {
      const step = WEAPON.projectileSpeed * delta;
```

Chamado uma vez por frame a partir de [`main.js`](../js/main.js). `step`: a distância que **qualquer** projétil percorre neste frame específico — velocidade constante (`WEAPON.projectileSpeed`) multiplicada pelo tempo decorrido (`delta`), para o movimento ser independente do framerate.

```js
      // Iterate backwards so removing an entry doesn't skip the next one.
      for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
         const projectile = this.activeProjectiles[i];
```

O comentário já explica a escolha: o laço percorre o array **de trás para frente** (do último índice até o `0`). Isso importa porque `removeProjectile` (chamado dentro deste mesmo laço, mais abaixo) usa `splice` para tirar um item do meio do array — o que desloca todos os itens **depois** dele uma posição para trás. Se o laço fosse do início para o fim e um item no meio fosse removido, o próximo item (que "escorregou" para o índice que acabou de ser processado) seria pulado sem ser atualizado naquele frame. Percorrendo de trás para frente, remover o item atual só afeta índices **já processados**, então nada é pulado.

```js
         projectile.mesh.position.addScaledVector(projectile.direction, step);
         projectile.travelDistance += step;
```

- `addScaledVector(direction, step)`: método do `Vector3` que faz `position += direction * step` numa única chamada (em vez de criar um vetor temporário para o produto e depois somar) — avança a esfera `step` unidades na direção em que foi disparada.
- `travelDistance += step`: acumula a distância total já percorrida por este projétil específico, usada logo abaixo para o limite de alcance.

```js
         const hitSomething = this.collisionSystem.checkProjectileCollision(projectile.mesh);
         const exceededRange = projectile.travelDistance >= WEAPON.maxTravelDistance;

         if (hitSomething || exceededRange) {
            this.removeProjectile(projectile);
         }
      }
   }
```

Depois de mover, pergunta ao `CollisionSystem` se essa esfera, na sua nova posição, está tocando algum sólido (`hitSomething`), e separadamente verifica se ela já percorreu mais que o alcance máximo configurado (`exceededRange`) — cobrindo exatamente os dois casos exigidos pelo enunciado: "removida ao colidir com parede/chão" **ou** "desaparece ao atingir uma distância especificada, se não colidir com nada" (por exemplo, disparada para cima, para o céu vazio). Se qualquer uma das duas condições for verdadeira, o projétil é removido imediatamente, no mesmo frame em que a condição passou a valer.

## `removeProjectile(projectile)` (linhas 73-85)

```js
   /**
    * Disposes of a projectile's resources and removes it from the scene
    * and from this.activeProjectiles.
    * @param {{mesh: THREE.Mesh}} projectile
    */
   removeProjectile(projectile) {
      this.scene.remove(projectile.mesh);
      projectile.mesh.geometry.dispose();
      projectile.mesh.material.dispose();

      const index = this.activeProjectiles.indexOf(projectile);
      if (index !== -1) this.activeProjectiles.splice(index, 1);
   }
}
```

Faz a limpeza completa de um projétil, em três partes:
- `this.scene.remove(projectile.mesh)`: tira o mesh da árvore da cena, para ele parar de ser desenhado.
- `.geometry.dispose()` / `.material.dispose()`: libera a memória de GPU alocada para a geometria e o material daquele mesh especificamente. Isso é necessário porque cada projétil cria sua **própria** `SphereGeometry`/material novos em `spawnProjectile` (não reaproveita um único material/geometria compartilhados entre todos os projéteis) — sem chamar `dispose()`, remover o mesh da cena só o torna invisível, mas os dados na GPU continuariam alocados indefinidamente (um vazamento de memória que cresceria a cada tiro dado durante a partida).
- `indexOf` + `splice`: localiza esse projétil específico dentro de `activeProjectiles` e o remove da lista, para ele parar de ser processado nos próximos frames de `update()`.
