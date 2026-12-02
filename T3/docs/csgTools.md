# `csgTools.js` — explicação linha a linha

Arquivo: [`T2/js/world/csgTools.js`](../js/world/csgTools.js)

Este arquivo não modela nada do castelo — ele é a **caixa de ferramentas de CSG** (Constructive Solid Geometry, geometria construtiva sólida: operações booleanas como união, subtração e interseção entre sólidos) usada por quase todo o resto de `T2/js/world/`. A ideia central é simples: Three.js só sabe desenhar as primitivas que você já modelou (caixas, cilindros, etc.); para "furar" uma parede com uma porta, uma seteira (fresta de arqueiro) ou um vão de escada, é preciso tratar dois meshes como sólidos matemáticos e subtrair um do outro. É isso que a biblioteca `CSG` (de [`libs/other/CSGMesh.js`](../../libs/other/CSGMesh.js), um BSP — *Binary Space Partitioning* — de sólidos) faz por baixo; este módulo só embrulha essa biblioteca numa API mais conveniente e cria alguns "cortadores" (*cutters*) prontos para as formas mais comuns do castelo (arcos, caixas).

Quem usa este módulo: [`roundTower.js`](../js/world/roundTower.js) (torres redondas — ver [`docs/roundTower.md`](roundTower.md)), [`castleExterior.js`](../js/world/castleExterior.js) (muralhas, torres quadradas, pórtico) e [`environment.js`](../js/world/environment.js) (ilha/terreno). Todos importam só as funções exportadas abaixo; nenhum chama a biblioteca `CSG` diretamente.

---

## Imports (linhas 1-2)

```js
import * as THREE from 'three';
import { CSG } from '../../../libs/other/CSGMesh.js';
```

- `THREE`: para as geometrias primitivas usadas pelos *cutters* (`BoxGeometry`, `CylinderGeometry`) e para `Mesh`/`Matrix4`.
- `CSG`: a biblioteca de operações booleanas de sólidos. Ela expõe um objeto `CSG` convertido a partir de um `Mesh` (`CSG.fromMesh`), com métodos `union`/`subtract`/`intersect` entre dois objetos `CSG`, e um conversor de volta para `Mesh` (`CSG.toMesh`). O caminho relativo `../../../` sobe de `T2/js/world/` até a raiz do repositório, onde `libs/other/` mora (fora da pasta `T2/`, compartilhada por outros trabalhos do mesmo repositório).

## `updateObject` (linhas 4-7)

```js
function updateObject(mesh) {
   mesh.matrixAutoUpdate = false;
   mesh.updateMatrix();
}
```

Função interna (não exportada), chamada antes de converter um mesh para CSG. `CSG.fromMesh` lê a matriz de transformação do mesh (`mesh.matrix`) para saber onde o sólido está no espaço — mas o Three.js só recalcula essa matriz automaticamente no próximo ciclo de render (`matrixAutoUpdate = true` é o padrão). Como as operações de CSG acontecem **antes** de qualquer render (os *cutters* nunca chegam a ser desenhados), é preciso forçar o cálculo manualmente com `mesh.updateMatrix()` — senão `CSG.fromMesh` leria uma matriz identidade (desatualizada) e ignoraria a posição/rotação que acabamos de definir em `position`/`rotation`. Desligar `matrixAutoUpdate` depois só evita recomputações automáticas desnecessárias nesses meshes descartáveis.

## `toCsg` (linhas 9-12)

```js
export function toCsg(mesh) {
   updateObject(mesh);
   return CSG.fromMesh(mesh);
}
```

O ponto de entrada "mesh → sólido CSG": garante a matriz atualizada (via `updateObject`) e delega para `CSG.fromMesh`, que percorre a geometria do mesh e constrói a representação interna de poliedro (BSP) usada nas operações booleanas. É chamada sempre que uma geometria (corpo ou *cutter*) precisa participar de uma `union`/`subtract`/`intersect` — ver, por exemplo, `environment.js`, que chama `toCsg(...).intersect(...)` diretamente.

## `createCsgMesh` (linhas 14-19)

```js
export function createCsgMesh(csg, material) {
   const mesh = CSG.toMesh(csg, new THREE.Matrix4(), material);
   mesh.castShadow = true;
   mesh.receiveShadow = true;
   return mesh;
}
```

O caminho inverso "sólido CSG → mesh": `CSG.toMesh` reconstrói uma `BufferGeometry` a partir do resultado booleano e cria um `THREE.Mesh` com ela. O segundo argumento, `new THREE.Matrix4()` (a matriz identidade), diz à biblioteca para gravar os vértices resultantes já em **coordenadas de mundo/local absolutas** no próprio buffer da geometria, em vez de aplicar uma transformação extra em cima — como os sólidos de entrada (`toCsg`) já carregavam suas próprias posições/rotações embutidas na matriz capturada por `updateObject`, o mesh final não precisa (e não deve) de nenhuma transformação adicional. `castShadow`/`receiveShadow` são ligados por padrão porque todo sólido resultante de uma operação CSG neste jogo é uma peça visível da arquitetura do castelo (paredes, torres), que deve participar do sombreamento.

## `carve` (linhas 21-33)

```js
export function carve(mesh, cutters) {
   let csg = toCsg(mesh);
   for (const cutter of cutters) {
      csg = csg.subtract(toCsg(cutter));
   }

   const carved = createCsgMesh(csg, mesh.material);
   if (mesh.parent) {
      mesh.parent.add(carved);
      mesh.parent.remove(mesh);
   }
   return carved;
}
```

A função mais usada do módulo: recebe um mesh "sólido" (`mesh`, normalmente uma parede ou o corpo de uma torre) e uma lista de `cutters` (outros meshes, cada um representando um volume a remover) e devolve o mesh já "furado".

- `let csg = toCsg(mesh)`: converte o corpo original para CSG.
- `for (const cutter of cutters) { csg = csg.subtract(toCsg(cutter)); }`: subtrai cada *cutter*, um por um, acumulando no mesmo `csg`. Encadear as subtrações assim (em vez de unir todos os *cutters* primeiro e subtrair uma vez só) é o que permite que os próprios *cutters* se sobreponham entre si sem causar geometria degenerada — cada subtração é sempre feita contra o sólido já resultante da anterior.
- `createCsgMesh(csg, mesh.material)`: reconstrói o mesh final, reaproveitando o material do mesh original (a cor/textura da parede não muda só porque ela foi furada).
- `if (mesh.parent) { mesh.parent.add(carved); mesh.parent.remove(mesh); }`: troca o mesh antigo (sólido, sem os furos) pelo novo (furado) no mesmo grupo-pai da cena — só se o mesh original já tiver sido adicionado a algum `parent` antes de chamar `carve` (senão não há nada para substituir, e quem chamou é responsável por adicionar `carved` manualmente).
- `return carved`: devolve o novo mesh, para quem chamou poder, por exemplo, marcar `userData.noCollision` nele (como faz `roundTower.js`).

Os próprios `cutters` (e o `mesh` original) nunca são adicionados à cena — eles só existem para alimentar as conversões `toCsg`, e são descartados depois.

## `createArchCutter` (linhas 35-47)

```js
export function createArchCutter(width, straightHeight, depth, x, baseY, z, rotationY = 0) {
   const body = new THREE.Mesh(new THREE.BoxGeometry(width, straightHeight, depth));
   body.position.y = straightHeight / 2;

   const top = new THREE.Mesh(new THREE.CylinderGeometry(width / 2, width / 2, depth, 24));
   top.rotation.x = Math.PI / 2;
   top.position.y = straightHeight;

   const cutter = createCsgMesh(toCsg(body).union(toCsg(top)));
   cutter.position.set(x, baseY, z);
   cutter.rotation.y = rotationY;
   return cutter;
}
```

Fabrica um *cutter* em forma de "porta/janela em arco": um corpo reto embaixo (a abertura propriamente dita) com um topo arredondado (o arco), a forma clássica de porta medieval — e também a forma usada para as seteiras (frestas de arqueiro) deste jogo.

- `body`: uma caixa `width × straightHeight × depth` — a parte reta do vão, da altura `baseY` (sua base, depois de posicionada) até `baseY + straightHeight`. `body.position.y = straightHeight / 2` sobe seu centro para que sua **base** fique em `y = 0` (localmente, antes do deslocamento final) — a mesma convenção de "centro vs. base" usada em `castleHelpers.js` (ver [`docs/castleHelpers.md`](castleHelpers.md)).
- `top`: um cilindro usado como o **arco** (a parte curva no topo da abertura). Um `CylinderGeometry` por padrão tem seu eixo ao longo de Y; `top.rotation.x = Math.PI / 2` (90°) o deita, de forma que seu eixo passe a apontar em Z — isso faz o cilindro funcionar como uma "meia-cana" vista de frente (um semicírculo quando cortado pela caixa `body` logo abaixo), com `depth` sendo agora o comprimento do cilindro (a mesma profundidade da caixa, para as duas peças ficarem alinhadas na direção que atravessa a parede) e `width / 2` o raio (metade da largura do vão — o raio do arco cobre exatamente a largura da abertura reta). `top.position.y = straightHeight`: o centro do cilindro fica exatamente onde a parte reta termina, para o arco "nascer" do topo da caixa sem sobra nem buraco.
- `createCsgMesh(toCsg(body).union(toCsg(top)))`: funde as duas peças (caixa + meio-cilindro) numa só geometria via união booleana — é esse sólido único, e não duas peças separadas, que depois será subtraído do corpo da parede/torre em `carve`.
- `cutter.position.set(x, baseY, z); cutter.rotation.y = rotationY;`: só então o *cutter* (já montado com a base do vão em seu próprio `y = 0` local) é posicionado no mundo. `baseY` é a altura do **piso** do vão (não o centro) — graças ao deslocamento feito em `body.position.y` acima. `rotationY` gira o vão inteiro em torno de Y, permitindo cortar portas/seteiras em paredes com qualquer orientação (ver o uso com ângulos calculados em [`roundTower.js`](../js/world/roundTower.js), explicado em [`docs/roundTower.md`](roundTower.md)).

## `createBoxCutter` (linhas 49-54)

```js
export function createBoxCutter(width, height, depth, x, y, z, rotationY = 0) {
   const cutter = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth));
   cutter.position.set(x, y, z);
   cutter.rotation.y = rotationY;
   return cutter;
}
```

A versão mais simples: um *cutter* retangular puro, sem arco. Diferente de `createArchCutter`, aqui `y` é o **centro** da caixa (convenção padrão de `BoxGeometry`/`createBlock`), não a base — quem chama decide o deslocamento vertical que precisar. Usado para formas que não precisam de topo arredondado: a câmara interna oca de uma torre, o vão de um crenel (ameia) no parapeito, ou um "rombo" genérico numa muralha.

## `createCollider` (linhas 56-62)

```js
export function createCollider(parent, width, height, depth, x, y, z) {
   const collider = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth));
   collider.position.set(x, y, z);
   collider.visible = false;
   parent.add(collider);
   return collider;
}
```

Esta função não tem nada a ver com CSG — ela está aqui porque é usada no mesmo contexto: sempre que uma geometria é modificada por `carve` (furada com um boolean), o sistema de colisão não consegue mais confiar na geometria real do mesh (uma malha CSG resultante de uma subtração pode ter triângulos irregulares, não convexos, ou simplesmente não existir ainda no momento certo do carregamento). A solução é marcar esses meshes com `userData.noCollision = true` e criar, à mão, caixas de colisão simples e invisíveis (`collider.visible = false`) no lugar certo — é exatamente isso que `createCollider` fabrica: uma `BoxGeometry` posicionada em `(x, y, z)` (seu **centro**, convenção padrão), invisível, já adicionada a `parent`. Usada extensivamente por `roundTower.js` (ver [`docs/roundTower.md`](roundTower.md)) e por `castleExterior.js` para dar solidez física a paredes, torres e o pórtico, sem depender da malha visual furada por CSG.
