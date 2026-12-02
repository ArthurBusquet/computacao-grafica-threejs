# `modelLoader.js` — explicação linha a linha

Arquivo: [`T2/js/systems/modelLoader.js`](../js/systems/modelLoader.js)

Carrega os modelos `.obj` dos inimigos (`T2/models/enemies/floating-ghost.obj` e `dragging-monster.obj`, apontados por `ENEMY.types[...].modelPath` em [`config.js`](../js/config.js)), repinta todo material para um `MeshLambertMaterial` na cor do tipo e normaliza escala/posição para que o modelo fique pronto para uso exatamente como as formas primitivas do resto do jogo. Não existe carregamento de `.mtl` aqui: o arquivo ignora qualquer material embutido no `.obj` e pinta tudo na cor passada pelo chamador, porque o enunciado exige `MeshLambertMaterial` em tudo que não for as chaves. Único consumidor: [`enemyManager.js`](../js/systems/enemyManager.js), que chama `loadObjModel` para cada inimigo que spawna.

---

## Imports (linhas 1-3)

```js
import * as THREE from 'three';
import { OBJLoader } from '../../../build/jsm/loaders/OBJLoader.js';
import { getMaxSize } from '../../../libs/util/util.js';
```

`THREE`: geometrias/materiais usados no placeholder e nos cálculos de bounding box (`Box3`, `Vector3`, `OctahedronGeometry`, `MeshLambertMaterial`). `OBJLoader`: o carregador de `.obj` do three.js, importado do diretório `build/` do projeto (três níveis acima de `js/systems/`, já que o repositório vendoriza sua própria cópia do three.js em vez de depender de um pacote instalado). `getMaxSize`: utilitário de `libs/util/util.js` que calcula a maior dimensão (X, Y ou Z) da bounding box de um objeto — usado para escalar o modelo importado para um tamanho-alvo em metros.

## Cache de templates (linhas 5-12)

```js
/**
 * Parsed models, keyed by url + requested size. Two enemies of the same
 * type ask for the same file, and parsing a multi-megabyte .obj twice (and
 * keeping two copies of its geometry on the GPU) buys nothing: the file is
 * loaded once and every caller gets a clone of that result instead.
 * @type {Map<string, Promise<THREE.Object3D>>}
 */
const templates = new Map();
```

`templates` guarda, por chave, a *Promise* do primeiro carregamento de cada combinação `objUrl` + `desiredSize` + `color` — não o modelo em si, mas a promessa, porque duas chamadas podem pedir o mesmo modelo quase ao mesmo tempo (os dois `floating-ghost` do config spawnam juntos) e a segunda não deve disparar um segundo `fetch`/parse do mesmo arquivo: ela reaproveita a promessa já em andamento. O comentário documenta o motivo: o `.obj` é potencialmente pesado, e manter duas cópias da geometria na GPU não traz benefício nenhum, já que a geometria nunca é modificada por instância.

## `loadObjModel` (linhas 14-44)

```js
/**
 * Loads an imported .obj model, paints every material with `color` as a
 * MeshLambertMaterial (the material the assignment requires for everything
 * except the keys), rescales it so its largest axis matches `desiredSize`,
 * and recenters it so it sits on its own local y = 0 with its horizontal
 * center at x = 0, z = 0. That lets every caller just set `.position` on
 * the result and get the model standing exactly there, the same way the
 * castle's own primitive-built meshes are authored.
 *
 * Each call resolves with its own clone: geometry is shared with the cached
 * template (that's the point), but materials are not, so one enemy fading
 * out on death can't drag every other copy of the same model with it.
 *
 * Resolves with a placeholder shape instead of rejecting when the file
 * can't be loaded, so a missing/renamed model degrades to something visible
 * rather than an enemy with no body - a console.warn marks the gap.
 *
 * @param {{objUrl: string, desiredSize?: number, color?: string}} spec
 * @returns {Promise<THREE.Object3D>}
 */
export function loadObjModel({ objUrl, desiredSize, color }) {
   const cacheKey = `${objUrl}|${desiredSize ?? ''}|${color ?? ''}`;

   let template = templates.get(cacheKey);
   if (!template) {
      template = loadTemplate(objUrl, desiredSize, color);
      templates.set(cacheKey, template);
   }

   return template.then(cloneWithOwnMaterials);
}
```

Função pública, única exportação do módulo. Recebe um objeto `spec` desestruturado em `objUrl` (caminho do `.obj`), `desiredSize` (tamanho desejado no maior eixo, em metros) e `color` (cor a pintar). O JSDoc acima documenta três decisões de design que valem a leitura antes do código:

- O modelo é recentrado para `y = 0`/`x = 0`/`z = 0` locais — assim o chamador (`enemyManager.js`) só precisa ajustar `.position` do resultado, exatamente como faz com qualquer mesh criado por `castleHelpers.js` (ver [`castleHelpers.md`](castleHelpers.md)).
- Cada chamada devolve um **clone**: a geometria é compartilhada (é aí que está a economia de memória), mas os materiais não — se um inimigo está sumindo (fade-out ao morrer), isso não pode afetar a opacidade de outro inimigo do mesmo tipo que ainda está vivo.
- Falha de carregamento nunca rejeita a Promise: ela resolve com uma forma placeholder, para o jogo continuar jogável mesmo com um arquivo de modelo ausente ou corrompido, e um `console.warn` deixa o problema visível no console sem travar nada.

No corpo:

```js
const cacheKey = `${objUrl}|${desiredSize ?? ''}|${color ?? ''}`;
```

Monta a chave do cache concatenando os três parâmetros (com `??` tratando `undefined` como string vazia) — a chave inclui `desiredSize` e `color` porque, em teoria, o mesmo arquivo `.obj` poderia ser pedido com tamanhos/cores diferentes por chamadores distintos; na prática, hoje cada tipo de inimigo sempre usa os mesmos `desiredSize`/`color` (vêm do mesmo `ENEMY.types[...]`), mas a chave protege o cache mesmo que isso mude.

```js
let template = templates.get(cacheKey);
if (!template) {
   template = loadTemplate(objUrl, desiredSize, color);
   templates.set(cacheKey, template);
}

return template.then(cloneWithOwnMaterials);
```

Busca a Promise já em cache; se não existir, cria com `loadTemplate` e guarda **antes** dela resolver (é a própria Promise que é cacheada, não o resultado), para que uma segunda chamada concorrente também reaproveite o carregamento em andamento em vez de disparar outro. Por fim, encadeia `.then(cloneWithOwnMaterials)`: o `.then` devolve uma *nova* Promise a cada chamada de `loadObjModel`, então cada chamador recebe sua própria clonagem, mesmo compartilhando o mesmo `template`.

## `loadTemplate` (linhas 46-62)

```js
function loadTemplate(objUrl, desiredSize, color) {
   return new Promise((resolve) => {
      new OBJLoader().load(
         objUrl,
         (object) => {
            paintLambert(object, color);
            fitToSize(object, desiredSize);
            resolve(object);
         },
         undefined,
         () => {
            console.warn(`[modelLoader] could not load "${objUrl}" - using a placeholder shape instead.`);
            resolve(buildPlaceholder(desiredSize, color));
         },
      );
   });
}
```

Faz o carregamento de fato, embrulhado numa `Promise` que **nunca rejeita** — por isso o construtor só usa `resolve`, nos dois callbacks. `OBJLoader().load(url, onLoad, onProgress, onError)` recebe quatro argumentos:

- `objUrl`: o caminho do arquivo.
- callback de sucesso: pinta o objeto (`paintLambert`), ajusta escala/posição (`fitToSize`) e resolve a Promise com o `object` já pronto — a ordem importa, porque `fitToSize` precisa calcular a bounding box *depois* de qualquer alteração de material que pudesse (em teoria) afetar geometria, embora na prática `paintLambert` só troque materiais, nunca geometria.
- `undefined` no lugar do callback de progresso: não é usado, não há barra de carregamento.
- callback de erro: em vez de propagar o erro, registra um aviso no console e resolve com `buildPlaceholder(desiredSize, color)` — uma forma qualquer, mas do tamanho e cor certos, para o inimigo nunca ficar "invisível" por um `.obj` ausente.

## `cloneWithOwnMaterials` (linhas 64-76)

```js
/** Shares the template's geometry (the memory win) but gives the copy its own materials. */
function cloneWithOwnMaterials(template) {
   const copy = template.clone();

   copy.traverse((child) => {
      if (!child.isMesh) return;
      child.material = Array.isArray(child.material)
         ? child.material.map((material) => material.clone())
         : child.material.clone();
   });

   return copy;
}
```

`template.clone()` (método padrão de `THREE.Object3D`) já clona toda a hierarquia de filhos, mas mantém a mesma referência de `geometry` **e** de `material` em cada mesh clonado — é um clone "superficial" nesse sentido. `copy.traverse(...)` percorre toda a árvore do clone; para cada mesh (`child.isMesh`), substitui `child.material` por uma cópia independente: se for um array de materiais (caso de um `.obj` com múltiplos grupos/sub-materiais), clona cada item do array; senão, clona o material único. O resultado: a geometria continua compartilhada com o `template` (e com qualquer outro clone dele — o ganho de memória do cache), mas cada clone tem seus próprios objetos de material, que podem ter sua `opacity`/`color` alteradas (ex.: fade-out ao morrer, em `enemyManager.js`) sem afetar nenhuma outra cópia.

## `paintLambert` (linhas 78-90)

```js
/** Every mesh gets a Lambert material in `color`, per the assignment's material rules. */
function paintLambert(object, color) {
   object.traverse((child) => {
      if (!child.isMesh) return;

      const groupCount = Array.isArray(child.material) ? child.material.length : 1;
      const build = () => new THREE.MeshLambertMaterial({ color: color || 'rgb(170, 170, 170)' });

      child.material = groupCount === 1 ? build() : Array.from({ length: groupCount }, build);
      child.castShadow = true;
      child.receiveShadow = true;
   });
}
```

Percorre o objeto recém-carregado e substitui **todo** material original (o que quer que o `.obj` tenha trazido, incluindo texturas/cores próprias — nunca usadas) por um `MeshLambertMaterial` na cor pedida. `groupCount`: quantos materiais o mesh original tinha (um `.obj` pode definir vários grupos de faces, cada um com seu próprio índice de material) — descoberto checando se `child.material` já é um array. `build`: fábrica que cria um `MeshLambertMaterial` novo a cada chamada, na cor passada ou, na ausência dela, um cinza neutro (`rgb(170, 170, 170)`) como padrão de segurança. Se havia só um material (`groupCount === 1`), cria um único; senão, usa `Array.from({ length: groupCount }, build)` para gerar um array com uma instância *distinta* por posição — importante usar `build` (uma função) e não um valor fixo, porque `Array.from` chama o segundo argumento uma vez por índice, garantindo que os vários grupos não acabem compartilhando o mesmo objeto de material. Por fim, ativa sombra (`castShadow`/`receiveShadow`) em cada mesh, do mesmo jeito que todo mesh do castelo.

## `fitToSize` (linhas 92-104)

```js
/** Rescales to `desiredSize` meters (largest axis) and drops/recenters the model onto its own y = 0, x = 0, z = 0. */
function fitToSize(object, desiredSize) {
   if (desiredSize) {
      const maxSize = getMaxSize(object);
      if (maxSize > 0) object.scale.multiplyScalar(desiredSize / maxSize);
   }

   const box = new THREE.Box3().setFromObject(object);
   const center = box.getCenter(new THREE.Vector3());
   object.position.x -= center.x;
   object.position.z -= center.z;
   object.position.y -= box.min.y;
}
```

Um `.obj` externo chega em qualquer escala e qualquer origem arbitrária — esta função o normaliza para o mesmo contrato usado pelo resto do jogo (criado primitivamente): tamanho em metros reais e base/centro alinhados aos eixos locais.

- `if (desiredSize)`: só reescala se um tamanho foi pedido (parâmetro opcional).
- `getMaxSize(object)` (de `libs/util/util.js`): calcula a bounding box do objeto **no seu estado atual** e devolve a maior das três dimensões (X, Y ou Z) — essa é a métrica usada para "tamanho", porque não se sabe a priori qual eixo é o "comprimento" de um modelo importado qualquer.
- `object.scale.multiplyScalar(desiredSize / maxSize)`: escala uniformemente (mesmo fator nos três eixos, preservando a proporção do modelo) por `desiredSize / maxSize`, fazendo o maior eixo passar a medir exatamente `desiredSize`. A guarda `maxSize > 0` evita uma divisão por zero/`Infinity` se o modelo vier com bounding box degenerada (ex.: geometria vazia).
- `new THREE.Box3().setFromObject(object)`: recalcula a bounding box **depois** de escalar, para os próximos cálculos já considerarem o tamanho final.
- `box.getCenter(new THREE.Vector3())`: centro da bounding box nos três eixos.
- `object.position.x -= center.x; object.position.z -= center.z;`: desloca o objeto para que seu centro horizontal (X/Z) caia exatamente na origem local — é isso que permite ao chamador tratar `desiredSize`/posição do inimigo como se o modelo estivesse centrado nele.
- `object.position.y -= box.min.y`: desloca verticalmente para que a base do modelo (não o centro) fique em `y = 0` local — convenção idêntica à de `createBlock`/`createCylinder` em [`castleHelpers.js`](castleHelpers.md), onde "sentar no chão" significa base em `y = 0`.

## `buildPlaceholder` (linhas 106-116)

```js
function buildPlaceholder(desiredSize, color) {
   const size = desiredSize || 1;
   const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(size / 2, 0),
      new THREE.MeshLambertMaterial({ color: color || 'rgb(170, 170, 170)' }),
   );
   mesh.position.y = size / 2;
   mesh.castShadow = true;
   mesh.receiveShadow = true;
   return mesh;
}
```

A forma de emergência usada quando o carregamento do `.obj` falha (chamada só a partir do callback de erro de `loadTemplate`). `size = desiredSize || 1`: usa o tamanho pedido, ou 1 metro se nenhum foi passado. `OctahedronGeometry(size / 2, 0)`: um octaedro (oito faces triangulares) com raio `size / 2` — escolhido por ser uma forma simples, claramente "não é o modelo real" visualmente, mas ainda lê como um corpo sólido de inimigo, não uma caixa genérica. O segundo argumento `0` é o nível de detalhe (sem subdivisão extra). `mesh.position.y = size / 2`: como a geometria do octaedro é centrada na própria origem, subir seu centro por `size / 2` faz sua base tocar `y = 0` — a mesma convenção de "base no chão local" que `fitToSize` aplica ao modelo real, garantindo que o placeholder apareça na posição correta mesmo sem passar por `fitToSize`. Sombra ativada do mesmo jeito que os meshes reais, e o material usa a mesma cor/fallback cinza de `paintLambert`, então o placeholder já sai pintado na cor certa do tipo de inimigo.
