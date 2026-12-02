# `keyManager.js` — explicação linha a linha

Arquivo: [`T2/js/systems/keyManager.js`](../js/systems/keyManager.js)

`KeyManager` é o dono de toda chave que um inimigo derrotado solta no mundo: ele spawna a esfera flutuante (uma cor por chave), detecta quando o jogador chega perto o suficiente para "carregá-la", e guarda o inventário resultante. O `PortalSystem` consulta esse inventário (`hasCarriedKey`) e gasta uma chave por vez (`takeCarriedKey`) quando o jogador coloca uma sobre um pedestal — ver [`docs/portalSystem.md`](portalSystem.md) se existir, ou `js/systems/portalSystem.js`. Também expõe o atalho de debug da tecla `K`, que concede o inventário inteiro de uma vez para testar o portal sem precisar derrotar todos os inimigos.

---

## Imports (linhas 1-3)

```js
import * as THREE from 'three';
import { SecondaryBox } from '../../../libs/util/util.js';
import { KEY } from '../config.js';
```

- `THREE`: usado para `Vector3`/`SphereGeometry`/`MeshPhongMaterial`/`Mesh` (a chave é uma esfera 3D).
- `SecondaryBox`: um HUD simples de `libs/util/util.js` — uma `div` fixa na tela com texto que pode ser atualizado (`changeMessage`). É o mesmo widget usado em outros lugares do projeto para mostrar contadores simples ao jogador; aqui mostra "Chaves: N/4".
- `KEY`: bloco de constantes de [`config.js`](../js/config.js) (raio da esfera, distância de coleta, velocidade/amplitude do "bob" flutuante, intensidade emissiva e a lista de cores). O comentário acima desse bloco em `config.js` já explica a relação 1:1 entre inimigo → chave → pedestal: o tamanho de `KEY.colors` é literalmente quantas chaves existem no jogo.

## Comentário da classe e construtor (linhas 5-32)

```js
/**
 * Owns every key dropped by a defeated enemy: spawning the glowing sphere
 * (each one a different color), picking it up when the player gets close,
 * and tracking which colors the player is carrying. PortalSystem spends
 * them, one per pedestal, via takeCarriedKey().
 */
export class KeyManager {
   /**
    * @param {THREE.Scene} scene
    * @param {import('./collisionSystem.js').CollisionSystem} collisionSystem used to rest a dropped key on the actual surface below it
    */
   constructor(scene, collisionSystem) {
      this.scene = scene;
      this.collisionSystem = collisionSystem;

      /** @type {Array<{mesh: THREE.Mesh, baseY: number, phase: number, colorIndex: number}>} */
      this.droppedKeys = [];
      /** @type {number[]} color indexes currently in the player's inventory */
      this.carriedKeys = [];
      this.nextColor = 0;

      // Non-null while the 'K' debug shortcut is active, holding the real
      // inventory to restore when it's pressed again.
      this.savedKeys = null;

      this.elapsed = 0;
      this.hud = new SecondaryBox(this._hudText());
   }
```

O comentário JSDoc da classe resume o papel completo: spawnar, coletar e rastrear, deixando explícito que é o `PortalSystem` quem consome o inventário via `takeCarriedKey()`.

Recebido no construtor, em `main.js` (`new KeyManager(scene, collisionSystem)`):

- `this.scene`: onde cada esfera de chave é adicionada/removida.
- `this.collisionSystem`: guardado para uso em `spawnKeyAt` — consultar `findGroundY` e pousar a chave na superfície certa (ver seção abaixo e [`docs/collisionSystem.md`](collisionSystem.md)).
- `this.droppedKeys`: lista das chaves atualmente **no mundo** (ainda não coletadas). Cada item guarda o `mesh`, a altura de repouso (`baseY`, antes do bob), uma `phase` aleatória (para que múltiplas chaves não flutuem perfeitamente sincronizadas) e o `colorIndex` daquela chave.
- `this.carriedKeys`: lista de índices de cor que o jogador está carregando — o "inventário" propriamente dito. Note que é uma lista de números (`colorIndex`), não de meshes: uma vez coletada, a chave não existe mais como objeto 3D, só como entrada de inventário.
- `this.nextColor`: contador que decide a cor da **próxima** chave spawnada, incrementado a cada `spawnKeyAt`. Usar um contador sequencial (em vez de, por exemplo, sortear a cor) garante que as quatro cores apareçam em rotação determinística, uma por inimigo derrotado.
- `this.savedKeys`: começa `null`. Só deixa de ser `null` enquanto o atalho de debug (tecla `K`) está "ligado" — guarda ali o inventário real do jogador, para poder restaurá-lo quando a tecla for pressionada de novo. O comentário no código já explica exatamente esse papel.
- `this.elapsed`: acumulador de tempo (somado a cada `update(delta, ...)`), usado como entrada da função seno que anima o bob de todas as chaves no mundo.
- `this.hud = new SecondaryBox(this._hudText())`: cria a caixa de HUD já com o texto inicial (`"Chaves: 0/4"`, já que `carriedKeys` começa vazio).

---

## `spawnKeyAt(position)` (linhas 34-55)

```js
   /**
    * Drops a pickup-able key sphere at a world position (an enemy's death
    * spot). Rather than trusting that position's own height - the enemy
    * could have died mid-air (a floater) or while patrolling close to a
    * wall - this rests the key on whatever actual surface is below it, so
    * it's always sitting above the ground/floor/wall-walk it landed on and
    * never floating in open space or clipped into geometry. High enough
    * above that even the bob animation's lowest point stays clear of it.
    */
   spawnKeyAt(position) {
      const colorIndex = this.nextColor % KEY.colors.length;
      this.nextColor += 1;

      const groundY = this.collisionSystem.findGroundY(position.x, position.z, position.y + 0.5);
      const restY = (groundY === null ? position.y : groundY) + KEY.radius + KEY.bobAmplitude + 0.05;

      const mesh = createKeySphere(colorIndex);
      mesh.position.set(position.x, restY, position.z);
      this.scene.add(mesh);

      this.droppedKeys.push({ mesh, baseY: restY, phase: Math.random() * Math.PI * 2, colorIndex });
   }
```

Chamado por `main.js` via `enemyManager.onEnemyDefeated = (position) => keyManager.spawnKeyAt(position);` — ou seja, roda exatamente no momento em que um inimigo morre, com a posição de morte dele.

O comentário do método explica a decisão de design central: a posição de morte do inimigo (`position`) não é confiável como altura de repouso da chave, porque o inimigo pode ter morrido no ar (um "floater", algum tipo que voa/flutua) ou patrulhando perto de uma parede — nesses casos, usar `position.y` diretamente deixaria a chave flutuando no vazio ou parcialmente dentro da geometria. Por isso:

- `colorIndex = this.nextColor % KEY.colors.length`: cor da nova chave, em rotação (`%` garante que, após a quarta chave, volta para a cor 0). `this.nextColor += 1` avança o contador para a próxima chamada.
- `groundY = this.collisionSystem.findGroundY(position.x, position.z, position.y + 0.5)`: pergunta ao `CollisionSystem` qual é a superfície sólida mais alta abaixo (ou ligeiramente acima, por isso o `+ 0.5` de margem) do ponto de morte, nas coordenadas X/Z do inimigo — exatamente o método documentado em [`docs/collisionSystem.md`](collisionSystem.md) (`findGroundY(x, z, maxY)`), que varre `solids` procurando a caixa mais alta cujo topo não excede `maxY` e cuja extensão X/Z cobre o ponto pedido. O `+ 0.5` dá uma margem para cima da posição de morte, para o caso de o inimigo ter morrido ligeiramente afundado/encostado na superfície (sem esse fôlego, uma superfície exatamente na altura de `position.y` poderia ser descartada por estar "acima" do limite).
- `restY = (groundY === null ? position.y : groundY) + KEY.radius + KEY.bobAmplitude + 0.05`: a altura final de repouso da chave.
  - Se não houver nenhuma superfície encontrada (`groundY === null` — caso raro, cai de volta na própria `position.y` do inimigo, como fallback.
  - Soma três coisas ao topo da superfície: `KEY.radius` (a esfera não deve ter seu centro encostado no chão, e sim seu raio inteiro acima dele), `KEY.bobAmplitude` (garante, como o comentário do método diz, que mesmo o ponto mais baixo da animação de flutuação — `baseY - bobAmplitude` — ainda fique acima da superfície, nunca a atravessando) e `0.05` (uma folga extra de segurança contra z-fighting/clipping visual).
- `createKeySphere(colorIndex)`: constrói o mesh (função auxiliar exportada, ver seção final).
- `mesh.position.set(position.x, restY, position.z)`: posiciona a esfera nas coordenadas X/Z de morte, na altura de repouso calculada.
- `this.scene.add(mesh)`: adiciona à cena.
- `this.droppedKeys.push({...})`: registra a chave na lista de chaves no mundo, com `baseY: restY` (a altura de repouso, sem o bob ainda aplicado), uma `phase` aleatória entre 0 e 2π (para dessincronizar a animação de flutuação de chaves vizinhas) e o `colorIndex`.

## `update(delta, playerPosition)` (linhas 57-69)

```js
   /** @param {number} delta @param {THREE.Vector3} playerPosition */
   update(delta, playerPosition) {
      this.elapsed += delta;

      for (let i = this.droppedKeys.length - 1; i >= 0; i--) {
         const key = this.droppedKeys[i];
         key.mesh.position.y = key.baseY + Math.sin(this.elapsed * KEY.bobSpeed + key.phase) * KEY.bobAmplitude;

         if (playerPosition.distanceTo(key.mesh.position) <= KEY.pickupDistance) {
            this._collect(key, i);
         }
      }
   }
```

Chamado uma vez por frame a partir de `main.js` (`keyManager.update(delta, cameraManager.camera.position)`).

- `this.elapsed += delta`: acumula o tempo total decorrido, independente de framerate (soma o `delta` real a cada frame).
- O laço percorre `droppedKeys` **de trás para frente** (`i` decrescente, de `length - 1` até `0`). Isso é o padrão seguro para remover itens de um array dentro do próprio laço que o percorre: `_collect` chama `this.droppedKeys.splice(index, 1)`, o que desloca os índices dos elementos à frente — percorrendo de trás para frente, os índices já visitados/removidos nunca afetam os índices ainda não visitados (que estão todos *antes*, com índice menor).
- `key.mesh.position.y = key.baseY + Math.sin(this.elapsed * KEY.bobSpeed + key.phase) * KEY.bobAmplitude`: a animação de flutuação em si — uma onda senoidal centrada em `baseY`, oscilando com amplitude `KEY.bobAmplitude` e velocidade `KEY.bobSpeed`. Somar `key.phase` (fixo por chave, sorteado em `spawnKeyAt`) desloca a fase da onda de cada chave, para que chaves próximas não bobem exatamente em sincronia (visualmente mais natural que um conjunto de esferas "respirando" em uníssono).
- `playerPosition.distanceTo(key.mesh.position) <= KEY.pickupDistance`: se o jogador está dentro do raio de coleta da posição **atual** da chave (já incluindo o bob, não só `baseY`), ela é coletada.
- `this._collect(key, i)`: delega a coleta ao método privado abaixo, passando o item e seu índice atual na lista (necessário para o `splice`).

## `hasCarriedKey()` (linhas 71-74)

```js
   /** @returns {boolean} */
   hasCarriedKey() {
      return this.carriedKeys.length > 0;
   }
```

Pergunta booleana simples: há pelo menos uma chave no inventário? É isso que `PortalSystem.update` checa antes de tentar colocar uma chave num pedestal (`if (!keyManager.hasCarriedKey()) return;`) — sem chave carregada, não há nada a fazer.

## `takeCarriedKey()` (linhas 76-86)

```js
   /**
    * Removes one carried key and returns its color, for a pedestal to display.
    * @returns {{colorIndex: number, color: string, emissive: string}|null}
    */
   takeCarriedKey() {
      if (this.carriedKeys.length === 0) return null;

      const colorIndex = this.carriedKeys.pop();
      this._refreshHud();
      return { colorIndex, ...KEY.colors[colorIndex] };
   }
```

É o método que o `PortalSystem` usa para "gastar" uma chave quando o jogador a coloca sobre um pedestal:

- `if (this.carriedKeys.length === 0) return null;`: guarda contra inventário vazio (defensivo — na prática `PortalSystem` já checou `hasCarriedKey()` antes).
- `this.carriedKeys.pop()`: remove e devolve o **último** índice de cor adicionado ao inventário (comportamento de pilha — a última chave coletada é a primeira gasta). A ordem exata não importa para a jogabilidade (todas as quatro precisam ser colocadas de qualquer forma), então `pop` é só a operação mais simples/barata disponível num array.
- `this._refreshHud()`: atualiza o texto do HUD, já que o total carregado mudou.
- `return { colorIndex, ...KEY.colors[colorIndex] }`: devolve um objeto combinando o índice da cor com os próprios campos de cor (`color`, `emissive`) vindos de `KEY.colors[colorIndex]`, via spread (`...`). Isso poupa o `PortalSystem` de precisar reconsultar `KEY.colors` por conta própria — ele recebe tudo que precisa (índice + as duas cores) para colorir o pedestal e a luz pontual do mesmo jeito que a esfera original.

## `_collect(key, index)` (linhas 88-96)

```js
   _collect(key, index) {
      this.scene.remove(key.mesh);
      key.mesh.geometry.dispose();
      key.mesh.material.dispose();
      this.droppedKeys.splice(index, 1);

      this.carriedKeys.push(key.colorIndex);
      this._refreshHud();
   }
```

Método privado (prefixo `_`) chamado só por `update()` quando o jogador entra no raio de coleta de uma chave:

- `this.scene.remove(key.mesh)`: tira a esfera da cena (ela não é mais visível nem flutua).
- `key.mesh.geometry.dispose()` / `key.mesh.material.dispose()`: libera a geometria e o material da GPU — necessário porque `remove` por si só não libera recursos do WebGL; sem o `dispose`, cada chave coletada deixaria memória de GPU presa (vazamento), já que o jogo spawna uma chave nova por inimigo derrotado continuamente.
- `this.droppedKeys.splice(index, 1)`: remove o item da lista de chaves "no mundo", no índice que `update()` passou (é por isso que `update()` precisa percorrer de trás para frente — ver acima).
- `this.carriedKeys.push(key.colorIndex)`: move a chave, efetivamente, da lista de "chaves no mundo" para o inventário do jogador.
- `this._refreshHud()`: atualiza o HUD com o novo total.

## `toggleDebugKeys()` (linhas 98-108)

```js
   /** 'K' shortcut: grants every key so the portal can be tested without finding/eliminating enemies. */
   toggleDebugKeys() {
      if (this.savedKeys === null) {
         this.savedKeys = this.carriedKeys.slice();
         this.carriedKeys = KEY.colors.map((_, colorIndex) => colorIndex);
      } else {
         this.carriedKeys = this.savedKeys;
         this.savedKeys = null;
      }
      this._refreshHud();
   }
```

Chamado por `main.js` quando a tecla `K` (`KEY_BINDINGS.toggleDebugKeys` em [`config.js`](../js/config.js)) é pressionada — um atalho de debug para testar o portal sem precisar derrotar todos os inimigos primeiro, como o próprio comentário do método e o comentário ao lado de `toggleDebugKeys` em `config.js` explicam.

É um alternador (*toggle*) de dois estados, decidido por `this.savedKeys`:

- **Ligando o atalho** (`this.savedKeys === null`, ou seja, ainda não está ativo): `this.savedKeys = this.carriedKeys.slice()` guarda uma **cópia** (`slice()`, não a mesma referência) do inventário real atual, para não perder o progresso genuíno do jogador. Em seguida, `this.carriedKeys = KEY.colors.map((_, colorIndex) => colorIndex)` substitui o inventário por **todas** as cores disponíveis — `map` sobre `KEY.colors` descartando o valor (`_`) e mantendo só o índice (`colorIndex`) produz exatamente `[0, 1, 2, ..., KEY.colors.length - 1]`, ou seja, uma chave de cada cor.
- **Desligando o atalho** (`else`, ou seja, `this.savedKeys` não é `null`): restaura o inventário genuíno (`this.carriedKeys = this.savedKeys`) e zera `savedKeys` de volta para `null`, para que a próxima pressionada de `K` volte a "ligar" o atalho do zero.
- `this._refreshHud()`: em ambos os casos, atualiza o HUD para refletir o novo total.

## `_hudText()` e `_refreshHud()` (linhas 110-116)

```js
   _hudText() {
      return `Chaves: ${this.carriedKeys.length}/${KEY.colors.length}`;
   }

   _refreshHud() {
      this.hud.changeMessage(this._hudText());
   }
```

- `_hudText()`: monta a string exibida no HUD, no formato `"Chaves: N/4"` — `this.carriedKeys.length` é quantas o jogador carrega agora, `KEY.colors.length` é o total possível (4, hoje), lido diretamente do config em vez de um número fixo, então se mais cores forem adicionadas ao array `KEY.colors` o HUD se ajusta automaticamente.
- `_refreshHud()`: reescreve o texto do widget `SecondaryBox` (`this.hud.changeMessage(...)`) com o resultado de `_hudText()`. É chamado sempre que o inventário muda: em `takeCarriedKey`, `_collect` e `toggleDebugKeys`.

---

## `createKeySphere(colorIndex)` (linhas 119-142)

```js
/**
 * Phong + emissive, per the assignment: every other object in the scene is
 * Lambert, and only keys are Phong. Also casts and receives the main shadow.
 * @param {number} colorIndex
 * @returns {THREE.Mesh}
 */
export function createKeySphere(colorIndex) {
   const tint = KEY.colors[colorIndex % KEY.colors.length];
   const material = new THREE.MeshPhongMaterial({
      color: tint.color,
      emissive: tint.emissive,
      emissiveIntensity: KEY.emissiveIntensity,
      specular: KEY.specularColor,
      shininess: KEY.shininess,
   });
   const mesh = new THREE.Mesh(new THREE.SphereGeometry(KEY.radius, 20, 16), material);
   mesh.castShadow = true;
   mesh.receiveShadow = true;
   return mesh;
}
```

Função auxiliar exportada separadamente da classe (não é um método de `KeyManager`), usada tanto por `spawnKeyAt` (chave flutuante no mundo) quanto, presumivelmente, por `portalSystem.js` para desenhar a cópia da esfera que fica sobre o pedestal depois de colocada (reaproveitando a mesma aparência visual).

O comentário documenta uma decisão deliberada ligada ao enunciado do trabalho: todo o resto da cena usa material Lambert (`MeshLambertMaterial`), e só as chaves usam **Phong** (`MeshPhongMaterial`) — provavelmente para satisfazer um requisito da disciplina de ter ao menos um objeto com material Phong/especular na cena.

- `tint = KEY.colors[colorIndex % KEY.colors.length]`: busca o par `{color, emissive}` correspondente ao índice, com `% KEY.colors.length` como proteção extra contra um `colorIndex` fora do intervalo (a mesma técnica de wrap-around usada em `spawnKeyAt`).
- `MeshPhongMaterial({...})`: material com reflexo especular, além de uma cor **emissiva** (`emissive`, `emissiveIntensity: KEY.emissiveIntensity`) que faz a esfera parecer brilhar com luz própria, reforçando a leitura de "item mágico/coletável" independente da iluminação da cena ao redor (relevante especialmente de noite, ver [`docs/dayNightSystem.md`](dayNightSystem.md)).

### Por que `specular` precisa ser escrito à mão

As duas linhas de especular merecem explicação, porque a primeira versão tinha só `shininess: 80` e as chaves saíam **foscas** — o oposto da intenção.

O motivo é o default do three: `MeshPhongMaterial.specular` nasce em `0x111111`, descrito no próprio código como *"very dark grey"*. Isso é 6,7% de intensidade. O reflexo especular estava lá o tempo todo, com um brilho que ninguém conseguia ver — e subir o `shininess` só **apertava** um brilho invisível.

Vale ver como os dois entram no BRDF do three (`BRDF_BlinnPhong`, em `bsdfs`):

```
F = F_Schlick(specular, 1.0, dotVH)
G = 0.25
D = (1/PI) * (shininess * 0.5 + 1) * pow(dotNH, shininess)
especular = F * G * D
```

Duas leituras saem daí:

- **`specular` escala tudo.** É o fator de Fresnel, e no ângulo frontal `F ≈ specular`. Ir de 0,0667 para 1,0 multiplica o brilho por 15.
- **`shininess` não só aperta, também ilumina.** O termo `D` é normalizado por `(shininess / 2 + 1)`, então aumentar o expoente eleva o pico ao mesmo tempo que estreita a mancha. Não é só um controle de tamanho.

Com os valores atuais (`specular` branco, `shininess` 180) o pico fica em ~7,2 — isto é, o núcleo do brilho satura em branco, que é exatamente a aparência de uma conta polida — contra 0,218 de antes, **33 vezes mais**. A mancha cobre cerca de 10° de ângulo refletido; para comparação, uma chave de raio 0,22 ocupa 8,4° a 3 m de distância. De perto é um glint nítido, de longe vira um ponto branco — útil, já que achar as chaves no pátio escuro é a função delas.

O branco é deliberado: uma conta vítrea reflete branco, enquanto um especular tingido com a cor da chave leria como metal.

Os dois valores moram em `KEY.specularColor` e `KEY.shininess` no [`config.js`](config.md) — o `shininess: 80` original estava solto aqui, fora da convenção do projeto.

Como o `PortalSystem` também chama esta mesma função para as esferas que ficam nos pedestais (`portalSystem.js:200`), o ajuste vale para os dois usos sem nenhuma alteração lá.
- `new THREE.Mesh(new THREE.SphereGeometry(KEY.radius, 20, 16), material)`: a geometria é uma esfera com raio `KEY.radius` e resolução 20×16 (segmentos largos × altos) — suficiente para uma esfera pequena e lisa sem gastar polígonos desnecessários.
- `mesh.castShadow = true; mesh.receiveShadow = true;`: a chave participa do sistema de sombras da cena nos dois sentidos — projeta sombra sobre o chão e recebe sombra de outros objetos.
