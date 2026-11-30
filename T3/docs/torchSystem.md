# `torchSystem.js` — explicação linha a linha

Arquivo: [`T3/js/shaders/torchSystem.js`](../js/shaders/torchSystem.js)

Terceiro e último shader da Etapa 3: o **fogo**. O enunciado pede tochas "em todas as partes internas (construções internas, torres cilíndricas, torres centrais), no pórtico de entrada (duas) e em cada um dos pedestais", cada uma com "uma fonte de iluminação pontual" associada, e avisa que o shader de fogo do repositório "deve ser aplicado com cautela para que o fogo tenha diferentes dimensões (tochas, por exemplo, são bem menores que o bloco do exemplo disponibilizado)".

São **17 tochas**. Este arquivo sabe construir uma e fazer todas funcionarem; *onde* elas ficam é responsabilidade do [`torchPlacements.js`](torchPlacements.md).

Os critérios de avaliação aqui são três: qualidade visual, **correta customização do shader de fogo**, e inclusão dos assets de tocha. Os dois últimos são o assunto deste documento.

---

## O aviso do enunciado é literal: o shader fornecido tem quatro armadilhas

Essa é a parte que vale a nota. O `Fire` de [`libs/util/shaders/fire.js`](../../libs/util/shaders/fire.js) tem quatro problemas, e **todos falham em silêncio** — o código roda, nada lança exceção, e o resultado só fica errado de um jeito difícil de rastrear.

Todos os quatro são corrigidos **de fora**, sem editar nada em `libs/`, que é código de template compartilhado com as outras listas da disciplina.

### Defeito 1 — `fireScale` não é o tamanho da chama

É o mais importante, e é exatamente o que o enunciado está avisando.

O tamanho da chama no mundo vem de `mesh.scale`, aplicado a uma `BoxGeometry(1,1,1)` que o shader percorre por *raymarching*. O uniform `scale` (que `Fire.setFileScale` preenche) é usado em **um único lugar** do fragment shader:

```
float rayLen = 0.0288 * length(scale.xyz);
```

E a marcha acontece em **espaço de mundo**: `rayPos` começa em `vWorldPos` e avança `rayDir * rayLen`, com `ITERATIONS = 20`. Ou seja, `rayLen × 20` é uma distância em metros.

Medido:

```
  caixa 0.151 x 0.360 x 0.151  diagonal 0.419 m
  fireScale 0.131, 0.312, 0.131  rayLen 0.01044 m
  marcha total 0.209 m = 0.50x a diagonal (alvo 0.50, igual ao exemplo)
  (com o default da lib seria 1.65 m = 4.0x a diagonal)
```

Com o default `(1, 2.5, 1)` da biblioteca, os 20 passos atravessariam uma chama de 36 cm **quatro vezes**, amostrando quase tudo fora do volume — a chama renderizaria como praticamente nada.

A correção é manter `fireScale` proporcional a `mesh.scale` pela razão do próprio exemplo, `0.866` (que é `|(1, 2.5, 1)| / |(1, 3, 1)|`). Isso trava a distância marchada em **0,50× a diagonal da caixa em qualquer tamanho** — é escala-invariante, e é essa a "correta customização do shader de fogo" que será cobrada.

### A armadilha dentro da armadilha: `setFileScale` não escreve o uniform

Essa parte **travou o jogo** na primeira execução, e vale registrar porque é a mais traiçoeira de todas.

`Fire.setFileScale(v)` faz uma coisa só: `this.fireScale = v`. Guarda o vetor numa propriedade **da malha**. O *uniform* só é escrito dentro de `Fire.update()`:

```js
      this.material.uniforms.scale.value = this.fireScale;
```

E este sistema **nunca chama `Fire.update()`**, de propósito (defeito 4). Resultado: `uniforms.scale` fica no default da biblioteca, que é **`null`**.

O que acontece então não é uma chama feia — é uma exceção. Como `scale` **é** lido pelo shader, o renderer monta um *setter* ativo para ele, e `setValueV3f` faz `v.x !== undefined` com `v = null`:

```
TypeError: Cannot read properties of null (reading 'x')
```

Isso estoura **a cada frame, dentro de `renderer.render()`, para cada uma das 17 chamas**. E como o laço de render do [`main.js`](main.md) chama `requestAnimationFrame(render)` *antes* do trabalho, o próximo frame já está agendado quando a exceção sobe: o loop continua se reagendando, o `render` nunca termina, o canvas nunca atualiza e o console recebe 60 erros por segundo. De fora, o jogo simplesmente travou.

A lição geral: **replicar o que `Fire.update()` faz significa replicar as três escritas dele**, não duas. Um uniform que o shader lê e ficou `null` não degrada a imagem — derruba o render.

O mesmo valia para `color`, que também nasce `null`. Ele é morto no corpo do shader, então o compilador GLSL normalmente o remove e o renderer nunca cria setter — mas isso depende do driver, e dar um valor custa uma linha.

### Defeito 2 — `seed` não existe como uniform

O fragment shader **declara** `uniform float seed;` e o usa em `p.y -= (seed + time) * scale.w`, mas `seed` **não está** no objeto `FireShader.uniforms`. Confirmado por ferramenta:

```
FireShader.uniforms   : fireTex, color, time, invModelMatrix, scale, magnitude, lacunarity, gain
declarados no GLSL    : color, time, seed, invModelMatrix, scale, magnitude, lacunarity, gain, fireTex

declarado no GLSL mas ausente de uniforms: seed
```

Consequência: `seed` vale 0 em toda instância, e **as 17 tochas tremulariam em sincronia perfeita**. Com essa quantidade de chamas em tela isso é imediatamente artificial, e o critério é qualidade visual.

A correção é uma linha, adicionando o uniform por fora.

### Defeito 3 — `Fire.update()` recalcula uma matriz inversa por frame

`Fire.update()` faz `updateMatrixWorld()` e inverte `matrixWorld` a cada chamada. Tochas estão pregadas na parede: a matriz nunca muda. Fazer 17 inversões de matriz 4×4 por frame para geometria imóvel é desperdício puro, e aqui ela é **assada uma vez** no construtor.

### Defeito 4 — `Fire.update(clock)` corrompe o relógio compartilhado

```js
update(clock) {
   clock.update();
   const time = clock.getElapsed();
```

A primeira linha é o problema: ela avança o timer. O [`main.js`](main.md) tem **um** `THREE.Timer` alimentando o `delta` de todos os sistemas. Um sistema que chama `update()` nele move o marcador de tempo anterior, e o `delta` que todos os outros leem no frame seguinte fica sistematicamente curto — movimento, pulo, inimigos, projéteis e o ciclo dia/noite rodariam devagar.

Por isso `Fire.update()` **nunca é chamado**. O trabalho dele é feito aqui, contra o acumulador próprio deste sistema. É a mesma armadilha que o [`skyDome.js`](skyDome.md) já evita.

### E uma curiosidade: `color` é uniform morto

`color` está no bloco `uniforms` e é declarado no fragment shader, mas **nunca é lido no corpo** dele. A cor da chama vem 100% de `fire.png`. Vale saber para não perder tempo tentando tingir a chama por uniform — o caminho é trocar a textura.

---

## A outra decisão grande: um *pool* de luzes, não uma luz por tocha

O enunciado pede uma luz pontual por tocha. Literalmente, são 17 — e os inimigos já contribuem 4, o portal até 4 mais. O three.js avalia **toda** luz pontual da cena por fragmento, em **toda** superfície Lambert do castelo. Vinte e cinco luzes pontuais é inviável.

A correção óbvia — desligar as distantes — é pior do que parece. O renderer coleta luzes com `scene.traverseVisible`, então `visible = false` realmente tira a luz do shader; isso muda a **contagem** de luzes, e isso **recompila todo material da cena**. Atravessar o castelo faria o jogo engasgar sem parar.

A solução é um pool de tamanho fixo, reatribuído às tochas mais próximas. A contagem nunca muda, então o programa é compilado uma vez e nunca mais. As tochas sem luz atribuída **continuam com a chama**, que é um `ShaderMaterial` auto-iluminado e não depende da iluminação da cena — visualmente ninguém distingue quais tochas estão com luz.

No pior caso: 8 do pool + 4 de inimigos + 4 do portal = **16 luzes pontuais**, constante.

---

## Imports (linhas 1-4)

```js
import * as THREE from 'three';
import Fire from '../../../libs/util/shaders/fire.js';
import { loadObjModel } from '../systems/modelLoader.js';
import { SHADERS } from '../config.js';
```

`Fire` é `export default`, daí a importação sem chaves.

`loadObjModel` é o carregador que o projeto já tem em [`modelLoader.js`](modelLoader.md), usado pela sua API pública e **sem nenhuma alteração naquele arquivo**. Ele pinta tudo em `MeshLambertMaterial`, que é o material que o enunciado exige em tudo exceto as chaves — a tocha segue a regra.

## Construtor (linhas 28-65)

```js
      this.elapsed = 0;
      this.sinceLightPass = Infinity;
```

O acumulador próprio (defeito 4) e o cronômetro do passe de luzes. `Infinity` força o primeiro passe a rodar no frame 1, em vez de esperar o intervalo.

```js
      this.flameTexture = new THREE.TextureLoader().load(SHADERS.torch.flameTextureUrl);
```

Uma textura para as 17 chamas. O `Fire` só a lê, então compartilhar é de graça.

```js
      /** @type {THREE.Object3D|null} set once the .obj arrives. */
      this.bodyTemplate = null;

      this.torches = placements.map((placement) => this._createTorch(placement));
```

O corpo nasce `null` porque o modelo é **assíncrono**: o construtor termina, assa as matrizes e os primeiros frames já são desenhados antes de o `.obj` chegar. Cada tocha é só uma chama queimando no lugar certo até o corpo dela aparecer.

Isso funciona porque **nada do que é assado depende do corpo** — a chama é posicionada por fatores de config, não pela geometria carregada. A carga é disparada na última linha do construtor.

```js
      this.group.updateMatrixWorld(true);
      for (const torch of this.torches) {
         torch.flame.material.uniforms.invModelMatrix.value.copy(torch.flame.matrixWorld).invert();
         torch.flame.getWorldPosition(torch.lightPosition);
      }
```

O defeito 3, resolvido. Tudo já está parenteado e posicionado, então as matrizes de mundo podem ser calculadas uma vez aqui. A ordem importa: `updateMatrixWorld(true)` tem que rodar **antes** das inversões, senão elas invertem matrizes ainda desatualizadas — e silenciosamente, porque o resultado seria uma chama deslocada sem nenhum erro aparecer.

A posição de mundo da chama também é guardada aqui, e é o que o passe de luzes usa depois para medir distância sem reconsultar o grafo.

## `_loadBodies` (linhas 67-115)

O **asset da tocha**: o modelo importado de `T3/models/enemies/torch/torch.obj`.

Medido direto do arquivo, ele é um **suporte de parede**: placa de fixação no fundo (Z ≈ −0,11, ocupando o meio-baixo do modelo), braço subindo para frente, e a cesta no topo à frente. Caixa envolvente original: 0,0924 × 0,6255 × 0,2234.

Duas propriedades do modelo que o teste confirmou, e das quais o código depende:

- **o eixo mais longo é Y**, então o `desiredSize` do `loadObjModel` equivale diretamente à *altura* da tocha;
- ele já é autorado com o braço apontando para **+Z**, exatamente a convenção contra a qual o [`torchPlacements.js`](torchPlacements.md) escreve os `rotationY` — não precisa de rotação corretiva nenhuma.

```js
      void loadObjModel({
         objUrl: torch.modelPath,
         desiredSize: torch.height,
         color: torch.modelColor,
      }).then((template) => {
```

Passa pelo `loadObjModel` que já existe, pela API pública e **sem alterar aquele arquivo**. Ele faz três coisas de que este módulo depende: o parse uma vez, com cache por URL; pinta todo material como `MeshLambertMaterial` numa cor só; e redimensiona para o eixo mais longo casar com `desiredSize`, deixando o modelo **em pé sobre o próprio y = 0 local**.

Essa última parte define o significado do `y` de cada posicionamento: ele é a **base do suporte**, não o ponto de fixação. Com `height` em 0,6, a placa toca a parede entre `y + 0,09` e `y + 0,36`, e a cesta fica em `y + 0,56`.

```js
         this.bodyTemplate = template;
         for (const entry of this.torches) entry.group.add(template.clone());
```

Um parse, um conjunto de materiais, 17 clones. `Object3D.clone()` compartilha **geometria e material**, e aqui isso é o que se quer — ao contrário dos inimigos, cujos materiais têm que ser por instância porque cada um desvanece na própria morte (ver [`modelLoader.md`](modelLoader.md)). Nenhuma tocha precisa mudar de cor sozinha, então o clone de material por instância que o `loadObjModel` faz é pago **uma vez** em vez de dezessete.

O nome `entry` no laço não é capricho: `torch` ali em cima é o bloco de configuração, e sombreá-lo dentro do laço seria um jeito fácil de uma edição futura ler o objeto errado sem erro nenhum aparecer.

## `_applyTexture` (linhas 117-142)

```js
      const texture = new THREE.TextureLoader().load(url);
      texture.colorSpace = THREE.SRGBColorSpace;

      model.traverse((child) => {
         if (!child.isMesh) return;

         for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
            material.map = texture;
            material.color.set('rgb(255, 255, 255)');
            material.needsUpdate = true;
         }
      });
```

Devolve ao modelo a textura dele.

O `loadObjModel` **descarta os materiais originais** de propósito, substituindo tudo por um Lambert de cor única — e com isso joga fora as **2966 coordenadas UV** que este modelo traz. Este método reanexa o `map` por cima, com a cor resetada para branco para não tingir a imagem. Continua `MeshLambertMaterial`, então a regra de material do enunciado se mantém.

Resolver de fora é o que evita alterar o `modelLoader.js`, que é arquivo de outro integrante.

É **no-op enquanto `SHADERS.torch.textureUrl` for `null`**, que é o estado atual: o `.obj` referencia um `torch.mtl` que não está no repositório, e nenhuma imagem de textura foi fornecida. Até lá a tocha aparece na cor chapada de `modelColor`.
## `_createTorch` (linhas 143-172)

```js
      group.userData.noCollision = true;
```

A tocha é decoração, nunca geometria que o jogador ou um dardo possa acertar. Há duas proteções:

- o sistema inteiro é adicionado **direto na `scene`**, e `CollisionSystem.registerGroup` só é chamado nos grupos `castle` e `environment` — então nada daqui entra na lista de sólidos;
- a flag é o cinto para esse par de suspensórios. Sem ela, uma caixa transparente viraria parede invisível e dardos morreriam no ar na frente de cada tocha.

## `_createFlame` (linhas 174-252)

O coração do arquivo, e onde os defeitos 1 e 2 são corrigidos.

```js
      const height = torch.flameHeight;
      const width = height * torch.flameWidthFactor;

      flame.scale.set(width, height, width);
      const rayScale = new THREE.Vector3(width, height, width).multiplyScalar(torch.rayScaleRatio);
      flame.setFileScale(rayScale);
      flame.material.uniforms.scale.value = rayScale;
      flame.material.uniforms.color.value = new THREE.Color(torch.flameTint);
```

As duas primeiras parecem redundantes e não são: uma é o **tamanho no mundo** da caixa, a outra é o **passo da marcha do raio**. Só existe uma variável de entrada (`flameHeight`), e as duas saem dela — é isso que torna impossível encolher a chama e esquecer de ajustar o raymarching.

A terceira é a que travava o jogo: `setFileScale` guarda o vetor na malha e **não escreve o uniform** (ver a armadilha dentro do defeito 1). A quarta dá valor ao `color`, que também nasce `null`.

```js
      flame.material.uniforms.seed = { value: Math.random() * 100 };
```

O defeito 2. Note que é uma **atribuição de propriedade nova**, não a alteração de um valor: o uniform não existia. Funciona porque o three monta a lista de uniforms a partir deste objeto na primeira compilação do material.

```js
      flame.position.y = torch.height * torch.basketHeightFactor + height / 2 - torch.flameSink;
      flame.position.z = torch.height * torch.basketDepthFactor;
```

A chama é posta na cesta do modelo. Os dois deslocamentos são **frações da altura da tocha, medidas do arquivo** — 0,93 na vertical e 0,103 na profundidade — e não lidas da geometria carregada. O motivo é a assincronia: a chama precisa ser posicionada antes de o `.obj` ter entregado qualquer coisa para medir.

Conferido contra o arquivo: a borda da cesta é o topo exato da caixa envolvente, e o centro dela fica 0,103 da altura à frente da placa. O teste mede 0,932 e 0,103 contra os 0,93 e 0,103 do config.

A caixa do `Fire` é centrada, então somar `height / 2` põe a **base** dela na cesta em vez do meio. O `flameSink` afunda a chama alguns centímetros, para a base ficar escondida pela borda da cesta.

```js
      flame.castShadow = false;
```

Obrigatório. A chama é uma caixa transparente percorrida por raios; projetar sombra dela daria a sombra de um cubo sólido.

## `_createLightPool` (linhas 254-291)

```js
         const pointLight = new THREE.PointLight(light.color, 0, light.distance);
         pointLight.castShadow = false;
```

Intensidade 0 no nascimento — o primeiro passe de luzes atribui os valores reais.

`castShadow = false` **sem exceção**: 17 luzes pontuais com sombra significariam 17 *cube shadow maps* por frame, o que não é uma opção.

As luzes vão na `scene`, não no grupo de tochas, porque elas não pertencem a nenhuma tocha em particular — são um recurso compartilhado que circula.

## `update` (linhas 293-321)

```js
      for (const torch of this.torches) {
         torch.flame.material.uniforms.time.value = this.elapsed;
      }
```

É isso. O único uniform que muda por frame é `time`; `invModelMatrix` e `scale` foram assados no construtor. Dezessete escritas de float por frame, contra 17 inversões de matriz da versão da biblioteca.

```js
      this.sinceLightPass += delta;
      if (this.sinceLightPass >= SHADERS.torch.light.updateInterval) {
```

O passe de luzes roda algumas vezes por segundo, não a cada frame. Ordenar 17 tochas 60 vezes por segundo seria desperdício para uma informação que muda devagar (a posição do jogador).

## `_assignLights` (linhas 323-364)

```js
      const nearest = [...this.torches].sort((a, b) => a.distance - b.distance);
```

Uma ordenação completa de 17 itens custa menos que o código necessário para evitá-la (uma seleção parcial dos *k* menores), e roda cinco vezes por segundo. Vale notar o `[...]`: a cópia existe para a ordenação não embaralhar `this.torches`, cuja ordem é a do arquivo de posicionamento.

```js
         pointLight.intensity =
            light.intensity * (1 - THREE.MathUtils.smoothstep(torch.distance, light.fadeStart, light.fadeEnd));
```

O desvanecimento é o que torna a reatribuição invisível: quando uma tocha sai do conjunto das mais próximas, a luz dela já está em intensidade zero, então a troca acontece numa luz que ninguém está vendo. É isso que dispensa a histerese que uma versão baseada em `visible` teria exigido.

`fadeStart` (13 m) e `fadeEnd` (19 m) são distâncias de **câmera**, e são deliberadamente muito maiores que `light.distance` (7 m, o alcance físico da luz). O motivo: a poça de luz que uma tocha lança continua visível de bem longe da tocha, então o desvanecimento tem que começar mais longe do que a luz alcança, ou escureceria visivelmente uma parede que o jogador está olhando de frente.

## `dispose` (linhas 366-387)

```js
      this.bodyTemplate.traverse((child) => { ... });

      for (const torch of this.torches) {
         torch.flame.geometry.dispose();
         torch.flame.material.dispose();
      }
```

A assimetria é consequência direta da decisão de clonagem: os corpos todos compartilham a geometria e o material do template, então liberar o template cobre os 17 clones. As chamas, não — o `Fire` constrói um `ShaderMaterial` próprio por instância (`UniformsUtils.clone`), que é justamente o que permite o `seed` por tocha.

---

## Verificação feita

Como no resto da etapa, a verificação é por ferramenta, porque tudo aqui falha em silêncio.

- **Sintaxe** dos quatro arquivos tocados: OK.
- **Os dois defeitos de uniform foram confirmados por extração**, não por leitura: `seed` é o único nome declarado no GLSL e ausente de `FireShader.uniforms`, e `color` está nos dois lugares mas nunca é lido no corpo do shader.
- **Todo uniform que o shader LÊ tem valor depois do setup deste sistema.** Esse é o teste que faltava, e é o que teria pego a trava: ele instancia um `Fire` de verdade em node, aplica exatamente o que `_createFlame` aplica, separa os uniforms lidos no corpo dos declarados em vão, e verifica que nenhum dos lidos ficou `null`. Saída atual:

```
LIDOS no corpo : time, seed, invModelMatrix, scale, magnitude, lacunarity, gain, fireTex
mortos         : color

  OK  time             = 0
  OK  seed             = 42
  OK  invModelMatrix   = Matrix4
  OK  scale            = Vector3(0.131, 0.312, 0.131)
  OK  magnitude        = 1.1
  OK  lacunarity       = 2
  OK  gain             = 0.5
  OK  fireTex          = Texture
```

- **Paridade com o `Fire`**: todo uniform que a classe original tocava é tocado aqui também (`fireTex` vem do construtor dela). É essa checagem que falhava antes da correção, com `scale` de fora.
- **Os uniforms que o módulo toca** (`invModelMatrix`, `magnitude`, `time`, `seed`) foram conferidos contra os dois conjuntos, distinguindo "existe e é usado" de "adicionado para corrigir o defeito".
- **As 24 chaves de `SHADERS.torch` são todas lidas e nenhuma ficou órfã**, testado carregando o config de verdade. A primeira versão do teste acusou seis falsos positivos por não reconhecer o acesso via *destructuring* (`const { light } = SHADERS.torch`).
- **A conta do raymarching** foi verificada numericamente: razão 0,50 contra os 4,0 do default da biblioteca.
- **As 17 posições foram validadas geometricamente**, importando o módulo de posicionamento de verdade em node com um portal falso. As checagens estão descritas em [`torchPlacements.md`](torchPlacements.md).
- **O modelo foi medido do arquivo `.obj`**, não assumido: caixa envolvente 0,0924 × 0,6255 × 0,2234, eixo mais longo confirmado como Y (sem o que `desiredSize` não daria a altura), e os dois fatores da cesta conferidos contra o config (medido 0,932 / 0,103 contra 0,93 / 0,103).
- **As folgas verticais**: com a base a 1,95, a chama dos prédios termina em 2,84, abaixo da laje de 5 m; nas torres redondas termina em 10,80, abaixo do topo da câmara em 12,41; nos pedestais a cesta fica em 1,04, abaixo da chave.
- **`modelPath` resolve** relativo ao documento `T3.html`, a mesma convenção de `ENEMY.types.*.modelPath`.
- **Coerência da luz**: `fadeStart < fadeEnd`, `fadeStart > light.distance`, e a contagem no pior caso (16 luzes pontuais).

O que **não** foi verificado, e só o navegador dirá: a aparência da chama e o custo real das 16 luzes. `flameHeight`, `flameMagnitude`, `flameSink` e as cores saíram de escolha, não de medição — e `light.maxActive` é o primeiro número a baixar se o desempenho apertar, sem nenhum prejuízo para as chamas.

Sobre o asset: o enunciado pede "um asset que represente as tochas", e o modelo foi fornecido — `T3/models/enemies/torch/torch.obj`, um suporte de parede low-poly de 2248 vértices exportado do Blender. Fica uma pendência: o `.obj` referencia um `torch.mtl` que **não está no repositório**, e por isso as 2966 UVs dele estão sem uso e a tocha aparece numa cor chapada. O gancho para resolver já existe (`SHADERS.torch.textureUrl` + `_applyTexture`); falta a imagem.

Vale notar que a pasta é `models/enemies/torch/` — uma tocha não é inimigo, mas o caminho foi mantido como o arquivo foi entregue.
