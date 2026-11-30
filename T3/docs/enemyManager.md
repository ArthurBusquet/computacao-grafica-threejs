# `enemyManager.js` — explicação linha a linha

Arquivo: [`T2/js/systems/enemyManager.js`](../js/systems/enemyManager.js)

`EnemyManager` é dono de todo inimigo da cena: carrega (ou substitui por um placeholder, via [`modelLoader.js`](../js/systems/modelLoader.js)) o modelo de cada um, faz cada inimigo patrulhar ida-e-volta ao redor do seu ponto de spawn, detecta tiros do jogador (chamado por `ProjectileManager`), aplica dano/HP com uma barra de vida flutuante, derrota o inimigo com um fade-out e dispara `onEnemyDefeated` (consumido por `main.js` para soltar uma chave no lugar da morte), e bloqueia fisicamente o jogador como um segundo passe de colisão, chamado por `CameraManager.update()` depois que o `CollisionSystem` já resolveu as paredes.

A classe é deliberadamente separada do `CollisionSystem`: um inimigo precisa ser testável por um projétil sem bloquear o próprio movimento do jogador contra paredes (um "fantasma" flutuante não tem motivo para agir como parede), então nenhum inimigo é registrado como sólido ali — este arquivo faz seu próprio teste de colisão, muito mais simples, baseado em distância.

---

## Imports e constantes de módulo (linhas 1-13)

```js
import * as THREE from 'three';
import { ENEMY, PLAYER } from '../config.js';
import { loadObjModel } from './modelLoader.js';

const HIT_POINT = new THREE.Vector3();
const BAR_PARENT_CORRECTION = new THREE.Quaternion();
const ENEMY_ALLOWED_MOVEMENT = new THREE.Vector3();

// How far ahead (in simulated seconds) the patrol position is sampled a
// second time, just to find the direction of travel to face the enemy
// towards - cheap and shape-agnostic, so a new patrol shape never needs
// its own velocity formula written out by hand.
const HEADING_LOOKAHEAD = 0.05;
```

- `THREE`: usado para `Vector3` e `Quaternion`.
- `ENEMY`, `PLAYER`: constantes de [`config.js`](../js/config.js) — `ENEMY` traz os tipos de inimigo, a lista de spawns, as configs da luz pontual, da barra de HP e do fade; `PLAYER` é usado só para `PLAYER.radius`, no bloqueio físico do jogador.
- `loadObjModel`: carrega e pinta um `.obj` já redimensionado/centrado — ver [`modelLoader.js`](../js/systems/modelLoader.js).
- `HIT_POINT`, `BAR_PARENT_CORRECTION`, `ENEMY_ALLOWED_MOVEMENT`: vetores/quaternion criados **uma vez** no nível do módulo e reaproveitados a cada chamada, para não alocar objetos novos a cada frame — o mesmo padrão usado em [`collisionSystem.js`](collisionSystem.md) (`PLAYER_BOX`, `ALLOWED_MOVEMENT`, etc.) e em `cameraManager.js`.
- `HEADING_LOOKAHEAD = 0.05`: um pequeno intervalo de tempo (segundos simulados) usado só para descobrir a direção de movimento de um inimigo em patrulha, amostrando sua posição "um instante no futuro" e comparando com a posição atual. O comentário explica o porquê dessa abordagem em vez de calcular a velocidade analiticamente: é barata e funciona para **qualquer formato de patrulha**, sem precisar escrever uma fórmula de velocidade específica para cada novo tipo de trajeto que algum dia seja adicionado.

## Comentário da classe (linhas 15-25)

Resume o papel da classe (carregamento/placeholder dos modelos, luz pontual, barra de HP flutuante, animação de flutuar/arrastar, dano da arma, fade-out na morte) e justifica a separação do `CollisionSystem`: inimigos nunca são registrados como sólidos porque precisam ser atingíveis por projéteis sem travar o movimento do jogador como se fossem parede — por isso esta classe implementa seu próprio teste de colisão por distância, muito mais simples que `Box3`/`intersectsBox`.

---

## Construtor (linhas 26-50)

```js
export class EnemyManager {
   /** @param {THREE.Scene} scene */
   constructor(scene) {
      this.scene = scene;

      /**
       * @type {Array<{
       *   group: THREE.Group, type: string, floats: boolean, baseY: number,
       *   center: {x: number, z: number}, patrol: object|null, phase: number,
       *   hp: number, maxHp: number, hitRadius: number,
       *   fading: boolean, fadeElapsed: number, materials: THREE.Material[],
       *   light: THREE.PointLight, barGroup: THREE.Group, barFill: THREE.Mesh,
       * }>}
       */
      this.enemies = [];
      this.elapsed = 0;
      // 0 = day (hidden), 1 = night (fully shown). The assignment only
      // shows enemies during the night turn.
      this.nightFactor = 0;

      /** Set by main.js: called with the death position so a key can be dropped there. */
      this.onEnemyDefeated = null;

      for (const spawn of ENEMY.spawns) this._spawn(spawn);
   }
```

- `this.scene`: guardado para poder adicionar/remover o `group` de cada inimigo (`_spawn` e `_advanceFade`).
- `this.enemies`: a lista principal — um objeto plano por inimigo vivo (ou ainda em fade), com tudo que os outros métodos precisam: o `group` (nó que contém modelo, luz e barra de HP), o `type` (chave em `ENEMY.types`), se ele flutua (`floats`), sua altura base (`baseY`), o centro da patrulha (`center`), a config da patrulha (`patrol`, pode ser `null`), uma fase aleatória (`phase`, ver abaixo), HP atual/máximo, o raio de acerto (`hitRadius`), o estado de morte (`fading`/`fadeElapsed`), a lista de materiais do modelo (para aplicar opacidade/fade), a luz pontual e as duas peças da barra de HP (`barGroup`, `barFill`).
- `this.elapsed`: tempo total acumulado desde a criação (somado a cada `update`), usado como base de tempo para o bob de flutuação e para a posição de patrulha.
- `this.nightFactor`: controla quão "presentes" os inimigos estão — `0` de dia (escondidos) e `1` de noite (totalmente visíveis), porque o enunciado do trabalho só exige que os inimigos apareçam no turno noturno; é ajustado de fora via `setNightFactor`, chamado pelo `dayNightSystem.js`.
- `this.onEnemyDefeated`: um único callback (não uma lista), atribuído de fora — `main.js` faz `enemyManager.onEnemyDefeated = (position) => keyManager.spawnKeyAt(position)`, de modo que matar um inimigo solta uma chave exatamente onde ele morreu.
- `for (const spawn of ENEMY.spawns) this._spawn(spawn);`: percorre a lista de spawns definida em [`config.js`](../js/config.js) (posição, tipo e patrulha de cada um dos quatro inimigos do jogo) e cria cada inimigo já no construtor.

## `_spawn(spawn)` (linhas 52-124)

```js
   _spawn(spawn) {
      const type = ENEMY.types[spawn.type];

      const group = new THREE.Group();
      group.position.copy(spawn.position);
      this.scene.add(group);

      const light = new THREE.PointLight(ENEMY.pointLight.color, ENEMY.pointLight.intensity, ENEMY.pointLight.distance);
      light.castShadow = false;
      this.scene.add(light);

      const enemy = {
         group,
         type: spawn.type,
         floats: type.floats,
         facingOffset: type.facingOffset || 0,
         baseY: spawn.position.y,
         center: { x: spawn.position.x, z: spawn.position.z },
         patrol: spawn.patrol || null,
         phase: Math.random() * Math.PI * 2,
         hp: type.hitsToKill,
         maxHp: type.hitsToKill,
         hitRadius: type.scale * 0.5,
         fading: false,
         fadeElapsed: 0,
         materials: [],
         light,
         barGroup: null,
         barFill: null,
      };

      this._buildHealthBar(enemy);

      // The loader already paints every material in this type's color (the
      // crawling enemy green, the ghost purple) and hands back a clone with
      // its own materials, so fading this one out on death never touches
      // the other copy of the same model.
      void loadObjModel({
         objUrl: type.modelPath,
         desiredSize: type.scale,
         color: type.color,
      }).then((model) => {
         group.add(model);
         model.traverse((child) => {
            if (!child.isMesh) return;
            enemy.materials.push(...(Array.isArray(child.material) ? child.material : [child.material]));
         });
         this._applyOpacity(enemy);
      });

      this.enemies.push(enemy);
      this._applyOpacity(enemy);
   }
```

- `type = ENEMY.types[spawn.type]`: resolve a entrada de `spawn` (ex.: `'floating'`, `'dragging'`) para a config completa daquele tipo (`modelPath`, `hitsToKill`, `scale`, `floats`, `color`, `facingOffset`).
- `group`: um `THREE.Group` vazio, posicionado na posição de spawn e já adicionado à cena — é o nó que vai acumular o modelo (carregado assincronamente), a luz e a barra de HP, e é ele que se move/gira a cada frame para animar o inimigo.
- `light`: uma `THREE.PointLight` com cor/intensidade/alcance vindos de `ENEMY.pointLight`. Ela fica um pouco **acima** do topo do modelo (`lightHeight`, proporcional à escala do tipo), não na origem do grupo — o comentário em `config.js` explica: uma luz enterrada dentro do modelo deixa toda superfície voltada para fora sem iluminação, porque as normais apontam para longe dela, e só o chão embaixo pegava o brilho.

### Por que a luz vai na cena, e não no grupo

Esta é a linha menos óbvia do método, e ela existe por um motivo de performance medido.

A luz **era** filha de `group`, o que é o natural — ela acompanharia o inimigo de graça. O problema é o que o `_applyOpacity` faz com esse grupo: `enemy.group.visible = opacity > 0.02` o esconde durante o dia. E o renderer do three coleta as luzes da cena com `scene.traverseVisible`, então uma luz parentada ali **desaparece e reaparece junto com o grupo**.

Isso muda a **contagem** de luzes pontuais da cena, o que incrementa `lights.state.version`, o que faz o renderer marcar `needsProgramChange` para **todo material iluminado do castelo** — recompilando e relinkando todos eles num único frame, exatamente quando o lapso dia/noite começa. Era o pior travamento da transição.

Mantendo a luz sempre presente, a contagem fica fixa em 12 luzes pontuais (8 das tochas + 4 dos inimigos) e nenhuma recompilação acontece. O preço são quatro luzes a mais avaliadas por fragmento durante o dia, com intensidade 0 — a mesma troca que o `TorchSystem` faz com o pool dele, e pelo mesmo motivo.

A consequência é que a luz precisa ser carregada à mão: é o que `_placeLight` faz, chamado no spawn e a cada frame por `_animateLiving`.
- O objeto `enemy`: ver os campos já descritos no construtor acima. Dois merecem destaque aqui:
  - `facingOffset: type.facingOffset || 0`: alguns modelos importados foram desenhados de frente para -Z em vez do +Z assumido pelo cálculo de direção de patrulha (ver `_animateLiving`); esse valor extra de rotação corrige isso por tipo, sem precisar reexportar o modelo.
  - `phase: Math.random() * Math.PI * 2`: uma fase aleatória por inimigo, usada tanto no bob de flutuação quanto no cálculo da posição de patrulha — sem ela, todo inimigo com a mesma `patrol.speed` oscilaria em perfeita sincronia, o que pareceria artificial.
  - `hitRadius: type.scale * 0.5`: o raio de acerto/colisão escala com o tamanho do modelo — um inimigo maior (`dragging`, escala 1.9) tem uma área de acerto maior que um menor (`floating`, escala 1.6).
- `this._buildHealthBar(enemy)`: monta a geometria da barra de HP e preenche `enemy.barGroup`/`enemy.barFill` (ver abaixo), **antes** do modelo terminar de carregar — a barra não depende do modelo estar pronto.
- `void loadObjModel({...}).then((model) => {...})`: dispara o carregamento assíncrono do modelo (o `void` deixa explícito que a Promise é intencionalmente não aguardada/não tratada além do `.then`). Quando o modelo chega:
  - `group.add(model)`: anexa o modelo já carregado, redimensionado e centrado (por `modelLoader.js`) ao grupo do inimigo.
  - `model.traverse(...)`: percorre todos os descendentes do modelo e, para cada mesh, empilha seu(s) material(is) em `enemy.materials` — essa lista é o que `_applyOpacity` depois usa para aplicar fade/opacidade uniformemente, sem precisar re-percorrer a hierarquia a cada frame.
  - `this._applyOpacity(enemy)`: aplica a opacidade atual (baseada em `nightFactor`/fade) assim que os materiais chegam — sem essa chamada, um modelo que termina de carregar durante a noite apareceria por um instante com opacidade total (padrão), mesmo que o jogo ainda devesse escondê-lo.
  - O comentário explica por que cada clone tem seus próprios materiais: o loader já pinta cada tipo com sua cor (verde para o `dragging`, roxo para o `floating`) e devolve um clone com materiais independentes — assim, o fade-out de morte de **um** inimigo nunca "contamina" a opacidade de outra cópia do mesmo modelo.
- `this.enemies.push(enemy)` e a segunda chamada a `this._applyOpacity(enemy)`: o inimigo entra na lista de simulação imediatamente (mesmo sem o modelo ainda carregado — a luz e a barra de HP já existem) e recebe sua opacidade inicial correta (provavelmente `0`, já que `nightFactor` começa em `0`).

## `_buildHealthBar(enemy)` (linhas 126-161)

```js
   _buildHealthBar(enemy) {
      const { width, height, yOffset, backgroundColor, fillColor } = ENEMY.hpBar;

      const barGroup = new THREE.Group();
      barGroup.position.y = yOffset;

      // Ordinary depth testing (the default) so a wall or building between
      // the camera and the enemy correctly hides the bar, instead of it
      // drawing on top of everything regardless of what's in the way.
      const background = new THREE.Mesh(
         new THREE.PlaneGeometry(width, height),
         new THREE.MeshBasicMaterial({ color: backgroundColor }),
      );
      background.renderOrder = 10;
      background.castShadow = false;
      background.receiveShadow = false;

      // Geometry translated so its pivot sits at its own left edge, then the
      // mesh is placed at the bar's left edge - scaling fill.scale.x then
      // shrinks it from the right, keeping the left edge (and the reading
      // direction of "how much HP is left") fixed. renderOrder (plus the
      // tiny z offset above) keeps it drawing in front of the background
      // despite both being at nearly the same depth.
      const fillGeometry = new THREE.PlaneGeometry(width, height * 0.72);
      fillGeometry.translate(width / 2, 0, 0.001);
      const fill = new THREE.Mesh(fillGeometry, new THREE.MeshBasicMaterial({ color: fillColor }));
      fill.position.x = -width / 2;
      fill.renderOrder = 11;
      fill.castShadow = false;
      fill.receiveShadow = false;

      barGroup.add(background, fill);
      enemy.group.add(barGroup);
      enemy.barGroup = barGroup;
      enemy.barFill = fill;
   }
```

- Desestrutura `ENEMY.hpBar` (dimensões, deslocamento vertical e as duas cores) direto de `config.js`.
- `barGroup`: um sub-grupo posicionado `yOffset` metros acima da origem do inimigo (y = 0 do modelo) — é esse grupo que depois é rotacionado em `_animateLiving` para sempre olhar para a câmera (billboarding).
- `background`: um plano simples do tamanho total da barra (`width` × `height`), com `MeshBasicMaterial` (não reage a luz — uma barra de UI não deveria escurecer à noite por causa da iluminação da cena) na cor de fundo. `renderOrder = 10` e `castShadow`/`receiveShadow = false` porque é um elemento de interface, não parte do cenário; o comentário destaca que o teste de profundidade padrão (não desativado) é proposital — assim uma parede entre a câmera e o inimigo corretamente esconde a barra, em vez de ela "atravessar" paredes desenhando sempre por cima.
- `fillGeometry`: a parte que efetivamente mostra o HP restante, com altura um pouco menor (`height * 0.72`) para parecer uma faixa "dentro" do fundo. `fillGeometry.translate(width / 2, 0, 0.001)` desloca a geometria para que seu pivô (ponto `0,0,0` local) passe a ficar na **borda esquerda** do retângulo, em vez do centro — e o pequeno deslocamento em Z (`0.001`) tira o plano exatamente do mesmo plano do fundo, evitando z-fighting. Depois, `fill.position.x = -width / 2` recoloca essa geometria já deslocada de volta na borda esquerda da barra (cancelando o deslocamento de `width/2` da translação, mas mantendo o pivô lá). O efeito combinado: quando `damage()` faz `enemy.barFill.scale.x = hp / maxHp`, a barra encolhe **a partir da direita**, mantendo a borda esquerda fixa — o que é a direção de leitura esperada para "quanto de vida resta" (começa cheia da esquerda, encolhe para a direita conforme o inimigo é ferido). `renderOrder = 11` (maior que o do fundo) garante que o preenchimento sempre desenhe por cima do fundo, mesmo estando os dois quase na mesma profundidade.
- `barGroup.add(background, fill)`, depois anexa `barGroup` ao `enemy.group` e guarda as referências (`enemy.barGroup`, `enemy.barFill`) para uso posterior em `_applyOpacity`, `damage` e `_animateLiving`.

## `setNightFactor(factor)` (linhas 163-172)

```js
   /**
    * How present enemies are this frame. 0 hides them completely (day);
    * 1 is the night turn. Values in between fade the body, the HP bar and
    * the point light together, so they appear as the sky darkens.
    * @param {number} factor
    */
   setNightFactor(factor) {
      this.nightFactor = Math.min(1, Math.max(0, factor));
      for (const enemy of this.enemies) this._applyOpacity(enemy);
   }
```

Chamado por `dayNightSystem.js` a cada frame com o progresso do ciclo dia/noite. `Math.min(1, Math.max(0, factor))` limita o valor recebido ao intervalo `[0, 1]`, por segurança (mesmo que o chamador já devesse mandar um valor nesse intervalo). Depois, repassa a mudança para todo inimigo vivo chamando `_applyOpacity`, que é o método que de fato lê `nightFactor` para decidir visibilidade/transparência — assim o body, a barra de HP e a luz pontual de todos os inimigos aparecem/desaparecem juntos, em sincronia com o anoitecer.

## `_displayedOpacity(enemy)` (linhas 174-178)

```js
   /** @param {object} enemy */
   _displayedOpacity(enemy) {
      const death = enemy.fading ? Math.max(1 - enemy.fadeElapsed / ENEMY.fadeOutDuration, 0) : 1;
      return death * this.nightFactor;
   }
```

Calcula a opacidade final combinando **dois** fatores independentes:

- `death`: `1` enquanto o inimigo está vivo (`!enemy.fading`); se estiver morrendo, decai linearmente de `1` para `0` ao longo de `ENEMY.fadeOutDuration` segundos (`1 segundo`, por `config.js`), usando `Math.max(..., 0)` para nunca ficar negativo depois que o tempo de fade já passou.
- O retorno multiplica `death * this.nightFactor` — ou seja, um inimigo que está no meio do fade de morte **e** ao mesmo tempo o ciclo está virando para o dia desaparece pela combinação dos dois efeitos, nunca mais visível que o menor dos dois fatores permitiria.

## `_applyOpacity(enemy)` (linhas 180-199)

```js
   /** @param {object} enemy */
   _applyOpacity(enemy) {
      const opacity = this._displayedOpacity(enemy);
      enemy.group.visible = opacity > 0.02;
      enemy.light.intensity = enemy.fading ? 0 : ENEMY.pointLight.intensity * opacity;

      for (const material of enemy.materials) {
         material.transparent = opacity < 0.99;
         material.opacity = opacity;
      }

      enemy.barGroup.traverse((child) => {
         if (!child.isMesh) return;
         child.material.transparent = opacity < 0.99;
         child.material.opacity = opacity;
      });
   }
```

Aplica a opacidade calculada acima a **todas** as partes visuais do inimigo:

- `opacity = this._displayedOpacity(enemy)`: o valor combinado (morte × dia/noite).
- `enemy.group.visible = opacity > 0.02`: esconde o grupo inteiro (modelo + luz + barra) quando a opacidade é praticamente zero — uma pequena margem (`0.02`, não `0`) evita manter o objeto "visível" render-wise com opacidade residual imperceptível, economizando o custo de desenhar algo que não se vê de qualquer forma.
- `enemy.light.intensity = enemy.fading ? 0 : ...`: a luz pontual se apaga proporcionalmente ao longo do ciclo dia/noite, em vez de simplesmente ligar/desligar — assim o brilho ao redor do inimigo aparece suavemente com o anoitecer. O ramo `enemy.fading ? 0` corta a luz de uma vez assim que o inimigo começa a morrer, que é o que o antigo `group.remove(enemy.light)` do `_startDeath` fazia; dirigir a intensidade em vez de mexer no grafo de cena é o que mantém a contagem de luzes fixa (ver a seção do `_spawn`).
- O primeiro laço (`for (const material of enemy.materials)`) ajusta cada material do modelo: `transparent = opacity < 0.99` liga o blending de transparência do three.js só quando necessário (deixá-lo sempre ligado tem custo de render e pode gerar artefatos de ordenação em objetos totalmente opacos), e `opacity = opacity` aplica o valor em si.
- O segundo laço faz o mesmo para os dois meshes da barra de HP (fundo e preenchimento), percorrendo `enemy.barGroup` com `traverse` e filtrando só meshes (`if (!child.isMesh) return`) — assim a barra desaparece/aparece em sincronia com o corpo do inimigo.

## `checkHit(point)` (linhas 201-218)

```js
   /**
    * Returns the first alive, non-fading enemy within hit range of a
    * world-space point (a flying projectile's current position), or null.
    * First rather than closest on purpose: enemies can't overlap (they
    * block each other's patrol space), so at most one is ever in range.
    */
   checkHit(point) {
      if (this.nightFactor < 0.5) return null;

      for (const enemy of this.enemies) {
         if (enemy.fading) continue;

         HIT_POINT.copy(enemy.group.position);
         HIT_POINT.y += enemy.hitRadius;
         if (point.distanceTo(HIT_POINT) <= enemy.hitRadius) return enemy;
      }
      return null;
   }
```

Chamado por `ProjectileManager` a cada frame, para cada projétil ativo, com a posição atual do projétil:

- `if (this.nightFactor < 0.5) return null;`: de dia (ou na transição ainda mais clara que escura), os inimigos não são considerados atingíveis — coerente com `_applyOpacity`, que já os deixa praticamente invisíveis nesse caso; evita acertar um inimigo que o jogador não consegue nem ver.
- O laço ignora inimigos já em fade (`if (enemy.fading) continue`) — um inimigo que já está morrendo não pode ser "atingido" de novo.
- `HIT_POINT.copy(enemy.group.position); HIT_POINT.y += enemy.hitRadius;`: usa o vetor reaproveitável do módulo para montar o centro aproximado do corpo do inimigo — a posição do grupo é a base (y=0 do modelo), então soma `hitRadius` para aproximar o centro vertical de uma esfera de acerto.
- `if (point.distanceTo(HIT_POINT) <= enemy.hitRadius) return enemy;`: teste de distância simples (esfera, não caixa) — se o ponto do projétil está dentro do raio de acerto desse centro aproximado, esse é o inimigo atingido.
- O comentário do método explica por que devolve o **primeiro** em vez do **mais próximo**: como os inimigos não podem se sobrepor (cada um bloqueia o espaço de patrulha do outro, via `resolvePlayerMovement`/`_blocksPlayerAt` aplicado também entre eles indiretamente pelo posicionamento manual em `config.js`), nunca há mais de um inimigo dentro do alcance de um mesmo ponto ao mesmo tempo — então não existe ambiguidade a resolver escolhendo o mais próximo.
- Se nenhum inimigo bate, devolve `null`.

## `resolvePlayerMovement(playerPosition, desiredMovement)` (linhas 220-247)

```js
   /**
    * Resolves the player's intended movement against every alive enemy,
    * the same per-axis sliding CollisionSystem already does against walls
    * (resolvePlayerMovement there): each enemy blocks like a simple
    * horizontal circle, radius = its own hitRadius plus the player's own
    * PLAYER.radius. Meant to run as a second pass on whatever movement the
    * walls already allowed, so the player can still slide along a wall
    * while also being blocked by an enemy standing in the way.
    * @param {THREE.Vector3} playerPosition
    * @param {THREE.Vector3} desiredMovement movement already allowed by CollisionSystem
    * @returns {THREE.Vector3} movement actually allowed
    */
   resolvePlayerMovement(playerPosition, desiredMovement) {
      ENEMY_ALLOWED_MOVEMENT.set(0, 0, 0);

      if (desiredMovement.x !== 0 && !this._blocksPlayerAt(playerPosition, desiredMovement.x, 0)) {
         ENEMY_ALLOWED_MOVEMENT.x = desiredMovement.x;
      }

      if (
         desiredMovement.z !== 0 &&
         !this._blocksPlayerAt(playerPosition, ENEMY_ALLOWED_MOVEMENT.x, desiredMovement.z)
      ) {
         ENEMY_ALLOWED_MOVEMENT.z = desiredMovement.z;
      }

      return ENEMY_ALLOWED_MOVEMENT;
   }
```

É o método público chamado por `CameraManager.update()` (ver [`docs/cameraManager.md`](cameraManager.md)) **depois** que `CollisionSystem.resolvePlayerMovement` já decidiu quanto do movimento desejado é permitido contra paredes — este método recebe esse resultado já filtrado como `desiredMovement` e aplica o mesmo tipo de filtro, agora contra os inimigos:

1. `ENEMY_ALLOWED_MOVEMENT.set(0, 0, 0)`: zera o vetor de resultado reaproveitado do módulo.
2. Testa o eixo X isoladamente: se o jogador tentou se mover em X e essa posição (deslocada só em X) não colide com nenhum inimigo (`_blocksPlayerAt`), o movimento em X é aprovado.
3. Testa o eixo Z, mas já a partir do X aprovado no passo anterior (`ENEMY_ALLOWED_MOVEMENT.x`, não o `desiredMovement.x` original) — a mesma técnica usada em `CollisionSystem.resolvePlayerMovement` (ver [`docs/collisionSystem.md`](collisionSystem.md)) para evitar atravessar um canto: testar Z a partir de onde o X já colocaria o jogador, não da posição original.
4. Devolve o vetor final, que o `CameraManager` soma de volta à posição da câmera.

O comentário do método deixa explícito o modelo geométrico usado: cada inimigo bloqueia como um círculo horizontal simples, de raio igual a `hitRadius` do próprio inimigo **mais** `PLAYER.radius` do jogador — e que este é, por design, um **segundo passe** sobre o que as paredes já permitiram, para que o jogador continue conseguindo deslizar ao longo de uma parede mesmo quando também há um inimigo no caminho.

## `_blocksPlayerAt(playerPosition, offsetX, offsetZ)` (linhas 249-265)

```js
   /** True if the player, offset by (offsetX, offsetZ), would overlap an alive enemy. */
   _blocksPlayerAt(playerPosition, offsetX, offsetZ) {
      const x = playerPosition.x + offsetX;
      const z = playerPosition.z + offsetZ;

      if (this.nightFactor < 0.5) return false;

      for (const enemy of this.enemies) {
         if (enemy.fading) continue;

         const dx = x - enemy.group.position.x;
         const dz = z - enemy.group.position.z;
         const minDistance = enemy.hitRadius + PLAYER.radius;
         if (dx * dx + dz * dz < minDistance * minDistance) return true;
      }
      return false;
   }
```

- `x`/`z`: a posição horizontal candidata do jogador (posição atual deslocada pelo offset testado).
- `if (this.nightFactor < 0.5) return false;`: mesma regra de `checkHit` — de dia os inimigos não bloqueiam o jogador, coerente com estarem praticamente invisíveis/ausentes da simulação.
- O laço ignora inimigos em fade (um inimigo morrendo não deveria mais bloquear a passagem).
- `dx`/`dz`: diferença horizontal entre a posição candidata e a posição do inimigo.
- `minDistance = enemy.hitRadius + PLAYER.radius`: a soma dos dois raios — a distância mínima entre os centros para não haver sobreposição (teste clássico de colisão círculo-círculo).
- `dx * dx + dz * dz < minDistance * minDistance`: compara distâncias **ao quadrado** em vez de usar `Math.sqrt`/`distanceTo` — equivalente matematicamente, mas evita a raiz quadrada (mais cara) numa checagem que roda para todo inimigo, em ambos os eixos, a cada frame.
- Devolve `true` no primeiro inimigo que colide (bloqueio encontrado), ou `false` se nenhum colidir.

## `_patrolPosition(enemy, time)` (linhas 267-281)

```js
   /**
    * Horizontal (x, z) position of an enemy's movement pattern at a given
    * time: a back-and-forth pace along one world axis, up to `radius` on
    * either side of the spawn point. An enemy with no `patrol` stays put.
    */
   _patrolPosition(enemy, time) {
      if (!enemy.patrol) return enemy.center;

      const angle = time * enemy.patrol.speed + enemy.phase;
      const offset = Math.sin(angle) * enemy.patrol.radius;
      return {
         x: enemy.center.x + (enemy.patrol.axis === 'x' ? offset : 0),
         z: enemy.center.z + (enemy.patrol.axis === 'z' ? offset : 0),
      };
   }
```

Função pura (não lê/grava estado além dos parâmetros) que calcula a posição horizontal (x, z) da patrulha de um inimigo em um instante `time` qualquer — é por ser pura que pode ser chamada duas vezes com instantes diferentes em `_animateLiving` só para extrair uma direção, sem efeitos colaterais.

- `if (!enemy.patrol) return enemy.center;`: um inimigo sem config de patrulha (`patrol: null`) simplesmente fica parado no seu centro de spawn.
- `angle = time * enemy.patrol.speed + enemy.phase`: um ângulo que avança linearmente no tempo, na velocidade angular `patrol.speed` (em `config.js`, valores entre `0.35` e `0.5`), somado à fase aleatória do inimigo (`enemy.phase`, definida em `_spawn`) para desincronizar inimigos diferentes.
- `offset = Math.sin(angle) * enemy.patrol.radius`: o deslocamento atual, em metros, a partir do centro — uma onda senoidal entre `-radius` e `+radius`, ou seja, um vaivém contínuo (nunca para abruptamente nas pontas, ao contrário de um movimento linear com reversão instantânea).
- O `return`: aplica esse `offset` só no eixo configurado em `patrol.axis` (`'x'` ou `'z'`) e mantém o outro eixo fixo no centro — por isso cada spawn em `config.js` só precisa dizer "patrulha ao longo de X" ou "ao longo de Z", nunca os dois ao mesmo tempo (é sempre um vaivém em linha reta sobre um único eixo, dimensionado manualmente para não bater numa parede/borda — ver os comentários ao lado de cada spawn em `config.js`).

## `_turnToward(enemy, targetAngle, delta)` (linhas 283-295)

```js
   /**
    * Rotates an enemy towards `targetAngle` at most ENEMY.turnRate
    * radians/second, instead of snapping straight to it - without this, a
    * 'line' patrol reversing direction mid-sweep flips its facing 180
    * degrees in a single frame, which reads as an instant spin rather than
    * an actual turn.
    */
   _turnToward(enemy, targetAngle, delta) {
      const current = enemy.group.rotation.y;
      const diff = Math.atan2(Math.sin(targetAngle - current), Math.cos(targetAngle - current));
      const maxStep = ENEMY.turnRate * delta;
      enemy.group.rotation.y = current + Math.max(-maxStep, Math.min(maxStep, diff));
   }
```

- `current = enemy.group.rotation.y`: o ângulo de rotação (em Y, "yaw") que o inimigo tem agora.
- `diff = Math.atan2(Math.sin(targetAngle - current), Math.cos(targetAngle - current))`: calcula a diferença angular entre o alvo e o atual, mas **normalizada** para o intervalo `(-π, π]` — passar a diferença bruta por `sin`/`cos` e depois por `atan2` é a forma padrão de "enrolar" um ângulo de volta para esse intervalo, evitando que o inimigo gire pelo caminho mais longo quando o ângulo bruto passa de `π` (ex.: ir de `350°` para `10°` deveria girar só `20°` para frente, não `340°` para trás).
- `maxStep = ENEMY.turnRate * delta`: quanto o inimigo pode girar neste frame, na velocidade máxima configurada (`ENEMY.turnRate = Math.PI * 1.5` rad/s), multiplicada pelo tempo do frame — independente do framerate.
- `enemy.group.rotation.y = current + Math.max(-maxStep, Math.min(maxStep, diff))`: aplica no máximo `maxStep` radianos de giro, na direção de `diff` (`Math.min`/`Math.max` encaixam o passo real dentro de `[-maxStep, maxStep]`) — ou seja, se o alvo está a uma diferença angular menor que `maxStep`, o inimigo chega lá neste frame; senão, só se aproxima gradualmente.
- O comentário (e o do `ENEMY.turnRate` em `config.js`) explica a razão de existir esse limite: sem ele, uma patrulha do tipo "vaivém" (`'line'`, no sentido de ida-e-volta sobre um eixo) que inverte de direção no meio do trajeto faria o modelo girar 180° **instantaneamente**, o que no vídeo lido pelo olho parece um giro irreal (um "spin" de bonequinho de brinquedo), e não um inimigo virando-se de fato.

## `damage(enemy)` (linhas 297-305)

```js
   /** Applies one hit of damage; starts the death fade once HP runs out. */
   damage(enemy) {
      if (enemy.fading) return;

      enemy.hp -= 1;
      enemy.barFill.scale.x = Math.max(enemy.hp, 0) / enemy.maxHp;

      if (enemy.hp <= 0) this._startDeath(enemy);
   }
```

Chamado por `ProjectileManager` (`this.enemyManager.damage(hitEnemy)`) quando `checkHit` já identificou um acerto:

- `if (enemy.fading) return;`: um inimigo já morrendo não pode receber dano de novo (evita, por exemplo, disparar `onEnemyDefeated` mais de uma vez para o mesmo inimigo).
- `enemy.hp -= 1`: cada acerto tira exatamente 1 ponto de vida — o número de tiros necessários para matar vem de `type.hitsToKill` (3 para `floating`, 5 para `dragging`), não de dano variável por tiro.
- `enemy.barFill.scale.x = Math.max(enemy.hp, 0) / enemy.maxHp`: atualiza a escala horizontal do preenchimento da barra de HP para a fração de vida restante — graças à geometria montada em `_buildHealthBar` (pivô na borda esquerda), essa escala encolhe a barra a partir da direita, sem deslocar sua borda esquerda. `Math.max(enemy.hp, 0)` evita uma escala negativa caso `hp` já tenha ficado abaixo de zero.
- `if (enemy.hp <= 0) this._startDeath(enemy);`: ao esgotar o HP, inicia a sequência de morte.

## `_startDeath(enemy)` (linhas 307-314)

```js
   _startDeath(enemy) {
      enemy.fading = true;
      this._applyOpacity(enemy);

      if (this.onEnemyDefeated) this.onEnemyDefeated(enemy.group.position.clone());
   }
```

- `enemy.fading = true`: liga a flag que faz `update()` (abaixo) passar a tratar esse inimigo como "morrendo" em vez de animá-lo normalmente, e que todos os outros métodos (`checkHit`, `_blocksPlayerAt`, `damage`) já usam para ignorá-lo.
- `this._applyOpacity(enemy)`: desliga a luz pontual imediatamente, em vez de deixá-la fazendo parte do fade gradual — uma vez morto, o inimigo não deveria continuar iluminando a área enquanto desaparece. Antes isso era `enemy.group.remove(enemy.light)`; agora é só uma reavaliação da opacidade, porque `enemy.fading` já está ligado e o ramo correspondente em `_applyOpacity` zera a intensidade. **Nenhuma alteração no grafo de cena**, pelo motivo explicado no `_spawn`.
- `if (this.onEnemyDefeated) this.onEnemyDefeated(enemy.group.position.clone());`: se `main.js` registrou o callback, ele é chamado com uma **cópia** (`.clone()`) da posição atual do grupo — uma cópia, não a referência viva, porque o grupo continua existindo e potencialmente se movendo (ou sendo removido) depois disso, e `main.js` usa essa posição para decidir onde a chave aparece (`keyManager.spawnKeyAt(position)`), que precisa de um valor estável e independente do que acontece com o inimigo a partir daqui.

## `update(delta, camera)` (linhas 316-330)

```js
   /** @param {number} delta @param {THREE.Camera} camera used to billboard every HP bar towards it */
   update(delta, camera) {
      this.elapsed += delta;

      for (let i = this.enemies.length - 1; i >= 0; i--) {
         const enemy = this.enemies[i];

         if (enemy.fading) {
            if (this._advanceFade(enemy, delta)) this.enemies.splice(i, 1);
            continue;
         }

         this._animateLiving(enemy, camera, delta);
      }
   }
```

Chamado uma vez por frame por `main.js` (`enemyManager.update(delta, cameraManager.camera)`):

- `this.elapsed += delta`: acumula o tempo total, usado como base para o bob de flutuação e a posição de patrulha de todos os inimigos (ver `_patrolPosition`/`_animateLiving`).
- O laço percorre `this.enemies` **de trás para frente** (`i` decrescente) — necessário porque o corpo do laço pode remover o item atual via `this.enemies.splice(i, 1)` quando um fade termina; percorrer de trás para frente evita o problema clássico de "pular" o próximo item depois de uma remoção no meio de um laço crescente.
- Para cada inimigo: se está em fade (`enemy.fading`), avança o fade (`_advanceFade`) e, se esse método sinalizar que o fade terminou (retorno `true`), remove o inimigo da lista com `splice` — depois disso o inimigo não existe mais em lugar nenhum (nem na cena, nem na lista). `continue` pula a animação normal para esse inimigo neste frame.
- Senão (inimigo vivo), chama `_animateLiving`, que cuida do bob, da patrulha, do giro e do billboard da barra de HP.

## `_advanceFade(enemy, delta)` (linhas 332-345)

```js
   /** Advances a dying enemy's fade; returns true once it's fully gone and should be dropped. */
   _advanceFade(enemy, delta) {
      enemy.fadeElapsed += delta;
      this._applyOpacity(enemy);

      if (enemy.fadeElapsed < ENEMY.fadeOutDuration) return false;
      this.scene.remove(enemy.group);
      return true;
   }
```

- `enemy.fadeElapsed += delta`: avança o cronômetro de fade deste inimigo especificamente (cada inimigo tem o seu, iniciado em `0` no construtor de `_spawn`).
- `this.scene.remove(enemy.group)`: **só o corpo sai da cena.** A luz pontual dele fica, com intensidade zero, de propósito — removê-la mudaria a contagem de luzes e dispararia justamente a recompilação que esse arranjo existe para evitar (ver `_spawn`). Quatro luzes mortas custam quatro multiplicações por zero por fragmento; um relink da cena inteira custa centenas de milissegundos.
- `this._applyOpacity(enemy)`: recalcula e aplica a opacidade (que, com `fading = true`, agora decai conforme `_displayedOpacity` já descrito) — é essa chamada, frame a frame, que produz o efeito visual de desaparecer gradualmente, em vez de sumir de uma vez.
- `if (enemy.fadeElapsed < ENEMY.fadeOutDuration) return false;`: enquanto o tempo de fade (1 segundo, por config) não tiver decorrido, o inimigo continua existindo (ainda visível, parcialmente transparente) — devolve `false` para `update()` saber que ainda não deve remover da lista.
- Quando o tempo se esgota: `this.scene.remove(enemy.group)` finalmente tira o grupo (modelo + barra de HP; a luz já havia sido removida em `_startDeath`) da cena, e devolve `true`, sinal para `update()` fazer o `splice` que o tira também da lista `this.enemies`.

## `_placeLight(enemy)` (linhas 347-354)

```js
   _placeLight(enemy) {
      enemy.light.position.set(
         enemy.group.position.x,
         enemy.group.position.y + enemy.lightHeight,
         enemy.group.position.z,
      );
   }
```

O preço de a luz morar na cena em vez de no grupo: ela não herda mais transformação nenhuma, então precisa ser carregada à mão. Chamado uma vez no `_spawn` e a cada frame no fim do `_animateLiving`.

O deslocamento é puramente vertical, e isso não é detalhe: o grupo do inimigo só gira em torno de Y (é o que `_turnToward` escreve), e uma rotação em Y não mexe num deslocamento em Y. Por isso uma soma simples basta, sem precisar aplicar o quaternion do grupo.

Inimigos em fade não passam por aqui — `update` pula o `_animateLiving` deles — mas isso é inofensivo, porque a luz já está com intensidade zero nesse ponto.

## `_animateLiving(enemy, camera, delta)` (linhas 356-392)

```js
   /** Float bob, patrol movement + facing, and HP bar billboarding for a still-alive enemy. */
   _animateLiving(enemy, camera, delta) {
      if (enemy.floats) {
         enemy.group.position.y = enemy.baseY + Math.sin(this.elapsed * ENEMY.float.speed + enemy.phase) * ENEMY.float.amplitude;
      }

      if (enemy.patrol) {
         const here = this._patrolPosition(enemy, this.elapsed);
         enemy.group.position.x = here.x;
         enemy.group.position.z = here.z;

         // Faces the direction it's currently moving in, found by sampling
         // the patrol path a moment ahead rather than deriving each shape's
         // velocity by hand. `facingOffset` corrects for whichever way the
         // imported model itself was authored facing (the base formula
         // assumes +Z).
         const ahead = this._patrolPosition(enemy, this.elapsed + HEADING_LOOKAHEAD);
         const dx = ahead.x - here.x;
         const dz = ahead.z - here.z;
         if (Math.abs(dx) > 1e-5 || Math.abs(dz) > 1e-5) {
            this._turnToward(enemy, Math.atan2(dx, dz) + enemy.facingOffset, delta);
         }
      }

      // barGroup's quaternion is local to enemy.group, which now rotates to
      // face the patrol direction - copying the camera's quaternion
      // straight in would make the bar inherit that rotation too and no
      // longer actually face the camera. Cancelling out the parent's own
      // rotation first keeps the bar's *world* orientation equal to the
      // camera's regardless of which way the enemy itself is turned.
      BAR_PARENT_CORRECTION.copy(enemy.group.quaternion).invert();
      enemy.barGroup.quaternion.copy(camera.quaternion).premultiply(BAR_PARENT_CORRECTION);
   }
```

Reúne três comportamentos independentes de um inimigo vivo, todos dentro do mesmo método porque rodam juntos a cada frame:

1. **Flutuação** (`if (enemy.floats)`): só os tipos marcados como `floats: true` em `config.js` (o `floating`) sobem e descem — `enemy.group.position.y = baseY + Math.sin(elapsed * float.speed + phase) * float.amplitude` é um bob senoidal clássico: oscila em torno da altura de spawn (`baseY`), na velocidade `ENEMY.float.speed` e amplitude `ENEMY.float.amplitude` (ambos em `config.js`), usando a mesma fase aleatória (`enemy.phase`) do construtor para desincronizar inimigos.
2. **Patrulha e direção** (`if (enemy.patrol)`):
   - `here = this._patrolPosition(enemy, this.elapsed)`: a posição horizontal deste frame, e aplica em `group.position.x`/`.z`.
   - `ahead = this._patrolPosition(enemy, this.elapsed + HEADING_LOOKAHEAD)`: a mesma função, só que avaliada um instante (`HEADING_LOOKAHEAD = 0.05`s) no futuro — o "truque" descrito no comentário do topo do arquivo para descobrir a direção de movimento sem derivar a velocidade manualmente para cada formato de patrulha.
   - `dx`/`dz`: a diferença entre a posição futura e a atual — aponta na direção em que o inimigo está se movendo agora.
   - `if (Math.abs(dx) > 1e-5 || Math.abs(dz) > 1e-5)`: só tenta recalcular o ângulo de destino se o deslocamento for maior que um limiar numérico minúsculo — nos extremos do vaivém (quando `sin` está perto do pico, velocidade momentânea perto de zero), `dx`/`dz` ficam tão pequenos que `atan2` se tornaria numericamente instável/ruidoso; nesse instante o inimigo simplesmente mantém a última direção que já tinha, em vez de girar de forma errática.
   - `Math.atan2(dx, dz) + enemy.facingOffset`: converte o vetor de direção `(dx, dz)` num ângulo de yaw (a ordem `atan2(dx, dz)`, não `atan2(dz, dx)`, é o que faz o ângulo zero corresponder a "olhando para +Z", a convenção assumida pelo resto do código), somado ao `facingOffset` do tipo para corrigir modelos que foram desenhados de frente para -Z (ver `_spawn` e os comentários em `config.js`).
   - `this._turnToward(enemy, ..., delta)`: aplica esse ângulo-alvo através do giro limitado por `ENEMY.turnRate`, em vez de girar instantaneamente — a razão já explicada em `_turnToward`.
3. **Billboard da barra de HP**: a barra precisa sempre encarar a câmera, independente de para onde o inimigo esteja virado (passo 2 acima pode ter acabado de girar `enemy.group`). Como `barGroup` é filho de `enemy.group`, seu quaternion é **local** ao pai — copiar diretamente o quaternion da câmera faria a barra herdar também a rotação do inimigo (giraria junto, errado). A correção:
   - `BAR_PARENT_CORRECTION.copy(enemy.group.quaternion).invert()`: calcula o inverso da rotação atual do grupo do inimigo.
   - `enemy.barGroup.quaternion.copy(camera.quaternion).premultiply(BAR_PARENT_CORRECTION)`: começa com a rotação da câmera (no espaço do mundo) e pré-multiplica pelo inverso da rotação do pai — o resultado é o quaternion local que, uma vez composto com a rotação do pai (que o three.js já faz automaticamente ao renderizar a hierarquia), cancela exatamente a rotação do inimigo e deixa a orientação **mundial** final da barra igual à da câmera, qualquer que seja o ângulo em que o inimigo esteja virado naquele frame.
