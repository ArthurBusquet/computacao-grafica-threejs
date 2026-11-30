# `skyDome.js` — explicação linha a linha

Arquivo: [`T3/js/shaders/skyDome.js`](../js/shaders/skyDome.js)

Primeiro dos shaders da Etapa 3: o **skybox animado**, que o enunciado pede como "duas skyboxes (ou skyspheres) animadas, representando tanto o dia quanto a noite", com a ressalva de que "o código utilizado para a criação desses objetos deve ser de entendimento do grupo".

O módulo cria **quatro** objetos:

- duas esferas de céu com `ShaderMaterial` próprio — uma para o turno das 10:00 e outra para o das 18:00 — cruzadas pela **mesma curva de fase** que o [`dayNightSystem.js`](dayNightSystem.md) já usa para mover o sol e escurecer a luz ambiente;
- o **sol** e a **lua**, dois objetos independentes das cúpulas e da luz direcional da cena, cada um na sua própria trajetória: o sol se põe no oeste no mesmo instante em que a lua nasce no leste.

Nenhuma das cúpulas usa textura: "animado" aqui significa que o próprio céu se move (nuvens derivando, estrelas cintilando), não que uma imagem estática esteja sendo deslizada.

A superfície de integração com o resto do jogo é mínima e deliberada: uma linha de `import` e duas de uso no [`main.js`](main.md), e um callback no `DayNightSystem`. O módulo não cria luz nenhuma, não toca em material de ninguém e não conhece `enemyManager`, `collisionSystem` nem o carregador de modelos.

---

## Decisões de projeto

Antes do código, as escolhas que o moldaram — é o que será cobrado na apresentação, mais do que a sintaxe.

- **Duas esferas separadas, e não um shader único com um uniform de mistura.** Com dois shaders, cada um fica pequeno e com um único assunto, que é exatamente o que torna o código defensável em voz alta. E um fragmento diurno nunca paga pelo campo de estrelas que não aparece: o shader da noite simplesmente não está em execução durante o dia.

- **Céu procedural, não panorama equirretangular.** O repositório tem `assets/textures/skybox/*.jpg`, e usá-los seria mais simples. Mas animar uma textura se resume a deslizar a UV, o que lê como um painel girando, não como céu. Gerar o céu no shader dá nuvens que mudam de forma e estrelas que piscam individualmente, pelo custo de ~40 linhas de GLSL que o grupo consegue explicar.

- **`build/jsm/objects/Sky.js` foi descartado.** É o céu de Preetham, procedural e bonito, mas é um modelo de espalhamento atmosférico grande, **não tem modo noite**, e colide frontalmente com a exigência de o código ser de entendimento do grupo.

- **Ruído de valor (*value noise*), não simplex.** Simplex tem qualidade melhor, mas uma implementação são ~40 linhas de constantes de distorção que ninguém sustenta numa pergunta. O ruído de valor são três funções curtas com uma história óbvia: um número pseudoaleatório por ponto da grade, interpolado suavemente, somado em oitavas.

- **A esfera do dia é opaca; só a da noite tem opacidade animada.** Essa assimetria é o que impede um furo no meio da transição. Se as duas fossem transparentes, no meio do cruzamento as duas estariam parcialmente translúcidas e daria para ver o `scene.background` através delas. Mantendo o dia como base opaca e desenhando a noite por cima, a transição nunca abre.

- **O sol e a lua são objetos de verdade, não discos dentro dos shaders das cúpulas.** Essa é a decisão com a razão mais concreta de todas. O sol tem que se pôr *enquanto* a lua nasce, ou seja, os dois estão em tela exatamente na janela em que as duas cúpulas estão se cruzando. Um disco desenhado dentro do shader do dia **desapareceria junto com aquela cúpula**, e o poente nunca seria visível. Como objetos separados, desenhados depois das duas cúpulas, o sol continua visível por cima do céu noturno que está entrando.
  - De quebra, ser objeto real dá oclusão de graça: eles ficam a `bodies.distance` da câmera, dentro do raio da cúpula, então uma torre ou um muro entre o jogador e o horizonte os esconde corretamente.
  - O que **fica** nas cúpulas é apenas o brilho ao redor de cada corpo, porque esse é genuinamente céu: luz espalhada pelo ar, que aquece a região em volta do sol e avermelha o horizonte quando ele mergulha nele.

- **A cúpula acompanha a câmera a cada frame.** Isso permite que o raio seja modesto (ele tem que caber dentro de `CAMERA.far`) sem o horizonte nunca se afastar: o jogador pode atravessar o mapa inteiro e o céu continua ao redor dele. É inofensivo visualmente porque a cúpula não tem paralaxe a perder — ela existe para parecer infinitamente distante.

- **O orçamento do céu é contado em hashes por fragmento.** O que custa aqui não é geometria, é o fragment shader: `valueNoise` chama o hash quatro vezes, `fbm` chama `valueNoise` uma vez por oitava, e isso tudo roda para cada pixel de céu visível. Três decisões saíram dessa conta, depois que a transição dia/noite ficou pesada:
  - hash sem `sin()` (ver a seção do `hash21`), que tirou a unidade transcendental do caminho e ainda corrigiu precisão no horizonte;
  - a nebulosa noturna removida — 12 dos 18 hashes da cúpula da noite, para um tom quase imperceptível;
  - `cloudOctaves` de 4 para 3, trocando 6% de amplitude por 16% do orçamento.

  Somadas, a transição caiu de **50 para 29 hashes por fragmento**, e os que sobraram são mais baratos um a um. A cúpula da noite sozinha foi de 18 para 5.

- **Acumulador de tempo próprio, nunca o `THREE.Timer` compartilhado do `main.js`.** `Timer.update()` move o marcador de tempo anterior do próprio timer, então um sistema que o chama encurta o `delta` que todos os outros leem naquele frame. O shader de fogo em `libs/util/shaders/fire.js` tem exatamente esse defeito embutido no seu `update()` — esta fase já nasce imune a ele.

---

## Imports (linhas 1-2)

```js
import * as THREE from 'three';
import { SHADERS } from '../config.js';
```

`THREE` traz `SphereGeometry`, `PlaneGeometry`, `ShaderMaterial`, `Mesh`, `Color`, `Vector3` e `MathUtils`. `SHADERS` é o bloco novo de [`config.js`](config.md): **nenhuma constante numérica mora dentro deste arquivo**, nem cor, nem raio, nem velocidade, nem ângulo de trajetória — todas são lidas de `SHADERS.sky`.

## `COMMON_GLSL` (linhas 4-90)

GLSL compartilhado pelos dois fragment shaders das cúpulas: as funções de hash, o ruído, e a projeção que converte uma direção de visão em coordenadas sobre uma camada plana acima da cabeça. É concatenado na frente de cada um na construção dos materiais. Os shaders dos corpos celestes **não** o usam — eles não precisam de ruído.

### `varying vec3 vDirection` (linha 16)

```js
   varying vec3 vDirection;
```

Declarado **aqui e não em cada fragment shader**, justamente porque os dois são montados como `COMMON_GLSL + <...>_FRAGMENT_SHADER`. Declarar nos dois lugares seria erro de compilação por redeclaração — e é um dos itens que o verificador descrito no fim deste documento checa.

### `hash21` e `hash31` (linhas 18-45)

```js
   float hash21(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
   }
```

A GPU não tem gerador de números aleatórios nem estado entre fragmentos, então "aleatório" tem que ser uma função pura da entrada. O que essas três linhas fazem é embaralhar os bits por conta própria: multiplicam por uma constante irracional e cortam a parte inteira (`fract`), somam um produto escalar com os componentes **trocados de ordem** — é isso que faz `x` influenciar `y` e vice-versa, impedindo que `(1,2)` e `(2,1)` caiam no mesmo valor — e cortam de novo.

O resultado não é estatisticamente bom como um gerador de verdade, mas é **determinístico e sem estado**: a mesma entrada dá a mesma saída em todo frame, o que é a propriedade de que as estrelas dependem para não tremerem de posição.

### Por que não é o `fract(sin(dot(...)))` de sempre

A primeira versão usava o clássico `fract(sin(dot(p, k)) * 43758.5)`. Foi trocado por dois motivos, e os dois são concretos.

**Velocidade.** `sin()` roda na unidade transcendental, cuja vazão costuma ser um quarto da ALU comum. As duas cúpulas juntas chamavam essas funções **50 vezes por fragmento**. Tudo na versão nova é multiplicação, soma e `fract` — vazão plena. Hoje sobra **um único `sin()` em todo o GLSL do arquivo**, na cintilação das estrelas.

**Precisão, que pesa mais do que parece.** O `layerUv` divide pela altura do raio, então perto do horizonte as coordenadas chegam às centenas. `sin()` de um argumento grande joga fora quase toda a mantissa, e isso aparecia como faixamento e repetição na linha do céu. O primeiro `fract()` da versão nova dobra a entrada de volta para 0..1 antes de qualquer outra coisa, então coordenada grande não custa precisão nenhuma.

O preço é que o **padrão** do ruído mudou — nuvens e estrelas se reorganizaram — mas o **caráter** é o mesmo.

### `valueNoise` (linhas 47-62)

```js
   float valueNoise(vec2 p) {
      vec2 cell = floor(p);
      vec2 f = fract(p);
      vec2 w = f * f * (3.0 - 2.0 * f);

      float a = hash21(cell);
      float b = hash21(cell + vec2(1.0, 0.0));
      float c = hash21(cell + vec2(0.0, 1.0));
      float d = hash21(cell + vec2(1.0, 1.0));

      return mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
   }
```

Ruído suave a partir do hash:

- `floor(p)` diz em qual célula da grade inteira o ponto caiu, e `fract(p)` onde dentro dela.
- `a`, `b`, `c`, `d` são os valores de hash dos **quatro cantos** dessa célula.
- `w = f * f * (3 - 2f)` é a curva `smoothstep`. Ela existe por um motivo visual concreto: interpolar com `f` cru deixa a grade visível, porque a derivada do resultado salta na fronteira de cada célula. A `smoothstep` tem derivada zero nas duas pontas, então as células se encontram sem vinco.
- os três `mix` encadeados são uma interpolação bilinear: primeiro em `x` nas duas arestas horizontais, depois entre os dois resultados em `y`.

### `fbm` (linhas 64-78)

```js
   float fbm(vec2 p) {
      float total = 0.0;
      float amplitude = 0.5;

      for (int i = 0; i < SKY_OCTAVES; i++) {
         total += amplitude * valueNoise(p);
         p *= 2.0;
         amplitude *= 0.5;
      }

      return total;
   }
```

*Fractal Brownian motion*: somar o mesmo ruído várias vezes, cada camada com **o dobro da frequência e metade da amplitude** da anterior. É o que transforma manchas lisas em algo que lê como nuvem — a primeira oitava dá a forma geral, as seguintes dão a borda irregular e o detalhe fino.

`SKY_OCTAVES` não é constante do shader: entra por `defines` na construção do material, a partir de `cloudOctaves` em `config.js`. Cada oitava é uma chamada completa a `valueNoise` — quatro hashes — por fragmento, então é o botão de custo mais direto do arquivo.

Hoje **só a cúpula do dia chama `fbm`**. A noturna tinha uma nebulosa que também o usava, removida por performance (ver a seção do `main` da noite); a função continua em `COMMON_GLSL` porque o bloco é compartilhado, e o compilador GLSL a descarta no programa noturno por não ser usada. É por isso que o material da noite ainda precisa definir `SKY_OCTAVES`: o código está lá, mesmo sem ser chamado.

São 3 oitavas, não 4. A quarta tinha amplitude 1/16 — cerca de 6% do total — e custava 16% do orçamento do céu inteiro.

### `layerUv` (linhas 80-89)

```js
   vec2 layerUv(vec3 direction, float scale) {
      float height = max(direction.y, 0.06);
      return direction.xz / height * scale;
   }
```

Onde o raio de visão cruza uma camada plana acima da cabeça. Dividir `xz` pela própria altura do raio é uma **divisão de perspectiva**: faz o padrão se esticar em direção ao horizonte exatamente como um teto de nuvens real, em vez de ser pintado uniformemente no lado de dentro de uma bola.

O `max(direction.y, 0.06)` é obrigatório, não cosmético. Quando o raio aponta para a horizontal, `direction.y` tende a zero e a divisão explodiria para o infinito — a última célula de ruído viraria uma listra dura ao longo da linha do horizonte. O piso de `0.06` limita o esticamento, e o shader do dia ainda apaga as nuvens perto do horizonte por cima disso.

## `VERTEX_SHADER` (linhas 92-105)

```js
   varying vec3 vDirection;

   void main() {
      vDirection = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
   }
```

Compartilhado pelas duas cúpulas, e deliberadamente trivial.

`vDirection = normalize(position)` merece a explicação: `position` é a posição do vértice em **espaço de objeto**. Como a cúpula é uma esfera centrada na câmera e **nunca é rotacionada**, a posição do vértice normalizada já *é* a direção em que aquele fragmento está olhando. Não precisa de `normalMatrix`, nem de `modelMatrix`, nem de `cameraPosition`.

Essa economia depende de duas invariantes que o resto do arquivo mantém: a cúpula é reposicionada na câmera a cada frame (`update`) e nunca recebe rotação. Se alguém girar a esfera algum dia, esta linha passa a estar errada — e silenciosamente, porque o céu só ficaria "torto" sem nenhum erro aparecer.

## `DAY_FRAGMENT_SHADER` (linhas 107-169)

A cúpula diurna: gradiente vertical, duas camadas de nuvem derivando, e o brilho atmosférico do sol.

### Uniforms (linhas 112-120)

```js
   uniform float uTime;
   uniform vec3 uHorizonColor;
   uniform vec3 uZenithColor;
   uniform vec3 uCloudColor;
   uniform vec3 uSunDirection;
   uniform vec3 uSunColor;
   uniform float uCloudCover;
   uniform float uCloudScale;
   uniform float uCloudSpeed;
```

Nove, e todos os nove têm entrada correspondente no objeto `uniforms` do material. Isso não é obviedade: o shader de fogo de `libs/util/shaders/fireShader.js` declara `uniform float seed;` e **não** o inclui no seu bloco `uniforms`, com a consequência de o valor ficar em 0 em toda instância. A última seção deste documento descreve a verificação que fecha essa porta.

### Gradiente (linhas 123-129)

```js
      vec3 direction = normalize(vDirection);
      float height = clamp(direction.y, 0.0, 1.0);

      vec3 color = mix(uHorizonColor, uZenithColor, pow(height, 0.55));
```

`vDirection` é renormalizado porque a interpolação linear de um vetor unitário entre vértices não preserva o comprimento.

`height` é a componente vertical da direção: 0 na linha do horizonte, 1 no zênite. O `pow(height, 0.55)` enviesa o gradiente para baixo, de modo que a maior parte do céu visível seja a cor do zênite e a faixa pálida do horizonte fique estreita — que é como um céu limpo realmente se comporta à altura dos olhos. Sem o expoente, o gradiente fica linear e o céu parece lavado.

### Nuvens (linhas 131-147)

```js
      vec2 uv = layerUv(direction, uCloudScale);
      float lower = fbm(uv + vec2(uTime * uCloudSpeed, uTime * uCloudSpeed * 0.35));
      float upper = fbm(uv * 2.3 + vec2(-uTime * uCloudSpeed * 1.7, uTime * uCloudSpeed * 0.2));

      float density = lower * 0.65 + upper * 0.35;
      float clouds = smoothstep(uCloudCover, uCloudCover + 0.28, density);

      clouds *= smoothstep(0.0, 0.18, direction.y);
      color = mix(color, uCloudColor, clouds * 0.9);
```

Duas camadas, e a diferença entre elas é o ponto inteiro:

- escalas diferentes (`uv` e `uv * 2.3`), então uma dá nuvens grandes e a outra o detalhe;
- **direções de deriva opostas** e velocidades diferentes (`uCloudSpeed` contra `-uCloudSpeed * 1.7`). Uma camada sozinha desliza como uma folha rígida e entrega o truque na hora; duas em desacordo produzem paralaxe, e as formas parecem se transformar em vez de apenas transladar.

O `smoothstep(uCloudCover, uCloudCover + 0.28, density)` é o que transforma um campo de ruído contínuo em nuvem-com-vão: `uCloudCover` é o corte (mais alto = menos nuvem) e a largura `0.28` da rampa é a suavidade da borda. Um `step` no lugar dele daria nuvens com contorno recortado.

A multiplicação por `smoothstep(0.0, 0.18, direction.y)` apaga o teto perto do horizonte, por cima do que o `max()` do `layerUv` já limita.

`uCloudSpeed` vale `0.03` em `config.js`. Como uma feição de ruído tem cerca de uma unidade de largura, a camada atravessa a própria largura em ~33 s: claramente em movimento se você olhar para cima, sem virar distração durante o jogo.

### Brilho do sol (linhas 149-157)

```js
      float alignment = max(dot(direction, uSunDirection), 0.0);
      color += uSunColor * pow(alignment, 24.0) * 0.25;
      color += uSunColor * pow(alignment, 4.0) * 0.08;
```

Isto é o brilho atmosférico, **não o sol**. O disco é um objeto separado (ver `BODY_*` e `_createBody` abaixo), porque ele precisa continuar em tela enquanto esta cúpula já está desaparecendo. O que fica aqui é só a parte que é genuinamente céu: luz espalhada pelo ar perto do sol.

São duas potências do produto escalar, não uma:

- `pow(alignment, 24.0)` é o halo apertado, logo em volta do disco;
- `pow(alignment, 4.0)` é o espalhamento largo, que cobre um quadrante inteiro do céu de forma fraca. É ele que avermelha a região do horizonte quando o sol mergulha nela, porque nessa hora o quadrante aquecido *é* o horizonte.

`uSunDirection` segue a trajetória do objeto sol, não a luz direcional da cena — às 10:00 as duas coincidem exatamente, e depois a elevação se separa (ver a seção de `setPhase`).

### Saída e color space (linhas 159-168)

```js
      gl_FragColor = vec4(color, 1.0);

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
   }
```

Esses dois `#include` são obrigatórios e a razão não é óbvia. Conferido no build do repositório: `colorspace_fragment` é o trecho `gl_FragColor = linearToOutputTexel( gl_FragColor );`, e ele aparece **escrito dentro do código-fonte de cada material nativo** do three (Lambert, Phong, Basic...). Um `ShaderMaterial` customizado **não o recebe automaticamente** — o que o three fornece sozinho é apenas a função `linearToOutputTexel` no prefixo.

Sem esses `#include`, esta cúpula ficaria em espaço linear enquanto todo o resto da cena é convertido para sRGB na saída, e o céu renderizaria visivelmente **mais escuro e mais saturado** do que tudo ao redor dele. O `tonemapping_fragment` é no-op hoje (o renderer usa `NoToneMapping`), e está ali para o caso de alguém ligar tone mapping depois.

Os `#include` funcionam porque o three roda `resolveIncludes()` em todo material; a exceção seria um `RawShaderMaterial`, que também não receberia o prefixo com a função.

## `NIGHT_FRAGMENT_SHADER` (linhas 171-246)

A cúpula noturna: gradiente escuro, estrelas cintilando e o brilho da lua. Transparente, e é a opacidade dela que faz o cruzamento das duas.

### `starField` (linhas 187-216)

```js
   float starField(vec3 direction) {
      vec3 p = direction * uStarDensity;
      vec3 cell = floor(p);

      float present = step(1.0 - uStarCoverage, hash31(cell));

      vec3 offset = 0.25 + 0.5 * vec3(hash31(cell + 17.0), hash31(cell + 29.0), hash31(cell + 43.0));
      float distance = length(fract(p) - offset);
      float core = 1.0 - smoothstep(0.0, uStarSize, distance);

      float phase = hash31(cell + 61.0) * 6.2831853;
      float twinkle = 0.55 + 0.45 * sin(uTime * uTwinkleSpeed + phase);

      return present * core * twinkle;
   }
```

A parte mais interessante do arquivo. Uma estrela candidata por célula cúbica do espaço de direções, e **nenhuma estrela é armazenada em lugar nenhum**: o campo é recalculado a partir da direção em todo frame e ainda assim é idêntico de frame a frame, porque tudo vem de hash da célula. É isso que permite milhares de estrelas pelo custo de alguns hashes.

Linha por linha:

- `direction * uStarDensity` e `floor` identificam a célula. O céu visível atravessa cerca de `4 · π · densidade²` células, então `uStarDensity = 110` dá ~152 mil candidatas.
- `step(1.0 - uStarCoverage, hash31(cell))` decide se **existe** estrela nessa célula. `step` em vez de um `if` por escolha: sem ramificação, todo fragmento segue o mesmo caminho, que é o que a GPU prefere. Com `uStarCoverage = 0.055`, sobram ~8 mil estrelas.
- `offset = 0.25 + 0.5 * vec3(...)` posiciona a estrela dentro da célula, **restrito à metade central** (0,25 a 0,75). Isso não é arbitrário: cada fragmento só avalia a sua própria célula, então uma estrela colocada junto à parede teria o lado de fora cortado. Apertar o deslocamento garante que o núcleo inteiro caiba, o que é muito mais barato do que testar as 26 células vizinhas para capturar o transbordo.
- `core` é o perfil radial, com `smoothstep` dando uma borda suave — necessária, porque uma estrela de ~1,7 pixel com borda dura cintilaria por *aliasing* em vez de por desenho.
- `phase` vem do hash da célula, então **cada estrela tem a sua própria fase** de cintilação. Sem isso, todas pulsariam juntas, que é exatamente o defeito que o shader de fogo tem com o seu `seed` ausente — e o mesmo problema que as tochas vão precisar resolver na fase 4.

### `main` (linhas 218-245)

```js
      color += vec3(starField(direction) * smoothstep(0.02, 0.25, direction.y));
```

### A nebulosa que estava aqui

Havia uma nebulosa derivando antes das estrelas: um `fbm` de três oitavas, **doze hashes por fragmento** — um quarto do orçamento de todo o céu — para um tom que no máximo entrava com `mix 0.35` e ainda era reduzido por um `smoothstep(0.52, 0.95)` e por um apagamento no horizonte.

Foi removida quando a transição ficou pesada: era a maior economia disponível pela menor perda visível. O gradiente e as estrelas sustentam o céu noturno sozinhos. A cúpula da noite caiu de 18 para **5 hashes por fragmento**.

As estrelas são atenuadas perto do horizonte por `smoothstep(0.02, 0.25, direction.y)`, onde atmosfera real as extinguiria. Também esconde o fato de que as células ficam esticadas lá embaixo.

```js
      float alignment = max(dot(direction, uMoonDirection), 0.0);
      color += uMoonColor * pow(alignment, 40.0) * 0.14;
```

Mesma divisão da cúpula diurna: o brilho é céu, o disco é objeto próprio. Mais apertado (expoente 40 contra 24) e mais fraco (0,14 contra 0,25) porque a lua espalha muito menos luz no ar em volta dela, e não tem o termo largo de quadrante.

```js
      gl_FragColor = vec4(color, uOpacity);
```

O alpha é `uOpacity`, e é esse único valor que executa a transição entre dia e noite. O trecho `colorspace_fragment` preserva o alpha (converte só `.rgb`), então a conversão de cor não interfere no cruzamento.

## `BODY_VERTEX_SHADER` (linhas 248-267)

```js
   varying vec2 vUv;

   void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
   }
```

Trivial de propósito: só repassa a UV do quad. O `uv` vem como atributo padrão da `PlaneGeometry`, e o three liga atributos por nome mesmo num `ShaderMaterial`, então não há nada a declarar.

Note que `vUv` é declarado tanto aqui quanto no fragment shader — isso é obrigatório para um `varying`, e é diferente do caso de `vDirection`, que aparece uma vez por *estágio* porque o `COMMON_GLSL` já o declara pelo lado do fragment.

## `BODY_FRAGMENT_SHADER` (linhas 269-301)

```js
      float d = length(vUv - 0.5) * 2.0;

      float disc = 1.0 - smoothstep(uDiscEdge * 0.92, uDiscEdge, d);

      float halo = pow(max(1.0 - d, 0.0), 2.5) * uGlow;

      gl_FragColor = vec4(uColor * (disc + halo) * uOpacity, 1.0);
```

Um disco macio com halo, e cada linha tem uma restrição por trás:

- `d` vale 0 no centro do quad e 1 no meio da aresta. Nos cantos passa de 1 (chega a √2), o que importa para a linha do halo.
- `disc` é 1 dentro do raio `uDiscEdge` e 0 fora, com uma rampa curta de 8% para a borda sofrer *antialiasing* em vez de mostrar a escadinha de pixels do próprio quad.
- `halo` usa `max(1.0 - d, 0.0)`, e esse `max` **é obrigatório**: ele força o halo a chegar a zero na aresta do quad. Sem isso, o contorno quadrado do quad ficaria visível contra o céu — o halo teria valor positivo nos cantos e cortaria num retângulo.
- a saída usa **blending aditivo**, então o alpha fica em 1 e a intensidade viaja na cor. Com alpha tradicional, o sol seria um disco chapado colado no céu; aditivo é o que o faz ler como fonte de luz. `uOpacity` é dirigido pela elevação do próprio corpo, e é o que o apaga quando ele encontra o horizonte.

## `bodyDirection` (linhas 303-323)

```js
function bodyDirection(arc, phase, target) {
   const elevation = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(arc.startElevation, arc.endElevation, phase));
   const azimuth = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(arc.startAzimuth, arc.endAzimuth, phase));

   return target.set(
      Math.cos(elevation) * Math.cos(azimuth),
      Math.sin(elevation),
      Math.cos(elevation) * Math.sin(azimuth),
   );
}
```

A direção de um corpo celeste num dado ponto da transição, interpolando elevação e azimute entre os dois extremos definidos em `config.js`.

A convenção esférica é **a mesma** de `DayNightSystem.sunPosition`, de propósito: isso é o que permite comparar diretamente os números de `SHADERS.sky.bodies` com os de `LIGHTING`, e é por isso que a trajetória do sol começa exatamente nos 58°/52° da `LIGHTING.day`.

O vetor sai unitário sem precisar de `normalize()`, porque `cos²e·cos²a + sin²e + cos²e·sin²a = cos²e + sin²e = 1`. Escreve direto no `target` para não alocar.

## `SkyDome`: construtor (linhas 325-437)

### O acumulador de tempo

```js
      this.scene = scene;
      this.elapsed = 0;
```

O comentário no código explica, e vale repetir aqui porque é a armadilha mais sutil desta etapa: **este módulo não aceita o `THREE.Timer` compartilhado do `main.js`**. Conferido no build, `Timer.update()` faz

```js
this._previousTime = this._currentTime;
this._currentTime = ( timestamp !== undefined ? timestamp : performance.now() ) - this._startTime;
this._delta = ( this._currentTime - this._previousTime ) * this._timescale;
```

Um sistema que chama `update()` nesse timer move o marcador de tempo anterior para o instante atual, e o `delta` que o `main.js` lê no frame seguinte passa a ser medido a partir dali — curto, de forma sistemática, por todo o tempo que o frame gastou no meio. Movimento, pulo, inimigos, projéteis e o próprio ciclo dia/noite ficariam lentos.

`libs/util/shaders/fire.js` tem precisamente essa chamada dentro do seu `update(clock)`. A cúpula integra pelo `delta` que recebe e mantém o seu próprio relógio.

### Material e malha do dia

```js
      const dayGeometry = new THREE.SphereGeometry(sky.radius, sky.segments, sky.segments / 2);
      this.dayMaterial = new THREE.ShaderMaterial({
         defines: { SKY_OCTAVES: sky.cloudOctaves },
         uniforms: { /* ... */ },
         vertexShader: VERTEX_SHADER,
         fragmentShader: COMMON_GLSL + DAY_FRAGMENT_SHADER,
         side: THREE.BackSide,
         depthWrite: false,
      });
```

Cada propriedade está ali por um motivo:

- **`side: THREE.BackSide`** porque a câmera está *dentro* da esfera. Com o padrão `FrontSide`, as faces voltadas para o jogador seriam descartadas e o céu não apareceria.
- **`depthWrite: false`** para que a cúpula nunca possa ocultar geometria do mundo, independentemente de como o renderer acabe ordenando os objetos. O **teste** de profundidade continua ligado, então qualquer coisa mais próxima simplesmente desenha por cima. Na prática, a cúpula opaca é desenhada por último no passe opaco (ordenado de perto para longe) e só preenche os pixels onde nada mais foi desenhado, o que também é o comportamento mais eficiente.
- **`fragmentShader: COMMON_GLSL + DAY_FRAGMENT_SHADER`** — a concatenação simples é o que torna as funções de ruído compartilhadas sem repetição; é também por isso que `vDirection` é declarado só em `COMMON_GLSL`.
- **`frustumCulled = false`** porque a esfera envolve a câmera. O teste de frustum do three usa a esfera envolvente do objeto, e um objeto que contém a câmera é um caso em que o teste não ajuda em nada e pode, dependendo do centro, descartar indevidamente.
- **`renderOrder = -2`** e `-1` para a noite: as duas cúpulas antes de tudo, e a noite depois do dia. A ordem já sairia correta pelo fato de a noite ser transparente (o three desenha o passe transparente depois do opaco), mas deixá-la explícita custa duas linhas e protege a intenção.
- **`segments: 48`** é baixo de propósito. Todo o detalhe visível é produzido no fragment shader; triângulo a mais não compra nada aqui.

O raio, lido de `SHADERS.sky.radius = 900`, tem **duas restrições** registradas no `config.js`: tem que ficar abaixo de `CAMERA.far` (1000), ou a cúpula é recortada; e acima da metade da extensão do plano de água da fase 2, ou a borda distante da água aparece para fora do horizonte.

A cúpula noturna é igual, com `transparent: true`, raio `sky.radius * 0.995` (redundância contra empate no teste de profundidade) e `visible = false` no nascimento, já que o jogo começa às 10:00.

### Direções e corpos

```js
      this.sunDirection = new THREE.Vector3(0, 1, 0);
      this.moonDirection = new THREE.Vector3(0, -1, 0);

      this.sun = this._createBody(sky.bodies, sky.bodies.sun, 'Sun');
      this.moon = this._createBody(sky.bodies, sky.bodies.moon, 'Moon');

      scene.add(this.day, this.night, this.sun, this.moon);
```

As direções de viagem são **campos**, não rascunho de módulo, porque o `update()` precisa delas em todo frame — inclusive nos frames em que a fase não mudou, que são a maioria.

## `_createBody` (linhas 439-482)

```js
      const discRadius = bodies.distance * Math.tan(body.angularRadius);
      const size = (2 * discRadius) / bodies.discEdge;
```

Essas duas linhas são a conversão que permite o `config.js` falar em **radianos** em vez de em unidades de mundo. O raciocínio invertido: o disco sólido do shader termina em `discEdge` da meia-largura do quad, e esse disco precisa subtender `angularRadius` visto de `distance` de distância. Resolvendo para o tamanho do quad, sai a expressão acima.

Manter o config em radianos tem valor concreto: dá para comparar com o tamanho angular real do sol (~0,0047 rad) e ver de imediato que o nosso é deliberadamente ~10× maior, porque o real renderizaria como um pixel apagado.

```js
         transparent: true,
         depthWrite: false,
         blending: THREE.AdditiveBlending,
```

```js
      mesh.renderOrder = 0;
      mesh.frustumCulled = false;
      mesh.visible = false;
```

`renderOrder = 0` contra o `-2` e `-1` das cúpulas: dentro do passe transparente, os corpos são desenhados **depois** das duas. É exatamente isso que deixa o sol poente visível por cima do céu noturno que está entrando — o objetivo inteiro de ele ser um objeto separado.

## `setPhase` (linhas 484-536)

```js
   setPhase(nightFactor) {
      const night = Math.min(1, Math.max(0, nightFactor));
      const { bodies } = SHADERS.sky;

      this.nightMaterial.uniforms.uOpacity.value = night;

      bodyDirection(bodies.sun, night, this.sunDirection);
      bodyDirection(bodies.moon, night, this.moonDirection);

      this._fadeBody(this.sun, this.sunDirection.y, bodies, 1);
      this._fadeBody(this.moon, this.moonDirection.y, bodies, night);

      this.dayMaterial.uniforms.uSunDirection.value.copy(this.sunDirection);
      this.nightMaterial.uniforms.uMoonDirection.value.copy(this.moonDirection);

      this.night.visible = night > 0.01;
      this.day.visible = night < 0.9;
   }
```

Chamado pelo `DayNightSystem` sempre que a hora muda — **não** a cada frame, porque a fase só muda durante a transição.

O argumento recebido é o termo `dusk` daquele sistema, que é `t * t`, e não o `t` cru. A escolha importa em dois lugares:

- **para as cores**, com a curva quadrática o céu mantém a luz do dia durante a primeira parte da transição e escurece depressa no fim, que é a mesma curva que a intensidade do sol e a cor ambiente já seguem;
- **para as trajetórias**, parametrizar pelo `dusk` em vez de pelo `t` é o que trava o poente na mesma curva das cores do céu, de modo que o sol encontra o horizonte exatamente no instante em que o céu noturno termina de chegar. Com `t`, as duas coisas andariam em ritmos diferentes e a cena se partiria em dois.

Sol e lua percorrem trajetórias **próprias**, independentes da luz que projeta sombra, porque nenhuma direção única consegue ao mesmo tempo se pôr no oeste e nascer no leste.

As duas opacidades têm regras diferentes, de propósito:

- o **sol** desvanece só pela elevação, então continua visível enquanto mergulha no horizonte mesmo com a cúpula diurna atrás dele já indo embora;
- a **lua** tem o fator `night` multiplicado por cima, porque uma lua não deveria estar pendurada num céu matinal claro. A trajetória dela já começa abaixo do horizonte, então são duas garantias para a mesma coisa.

As duas últimas linhas desligam a cúpula que não contribui nada, e valem milissegundos reais: durante a transição **as duas estão sombreando**, que é o maior custo sustentado do lapso.

O limiar do dia é `0.9`, não `0.99`. Nesse ponto a cúpula noturna já está 90% opaca por cima dela, então o último décimo da contribuição diurna é 10% de uma cor que já está quase coberta — desligar ali devolve o shader do dia inteiro para o trecho final da transição. Baixar muito além de 0,9 começa a aparecer como degrau, porque aí uma fração visível do céu diurno some de uma vez em vez de desvanecer.

## `_fadeBody` (linhas 538-554)

```js
   _fadeBody(mesh, height, bodies, extraFade) {
      const opacity = THREE.MathUtils.smoothstep(height, bodies.fadeFrom, bodies.fadeTo) * extraFade;

      mesh.material.uniforms.uOpacity.value = opacity;
      mesh.visible = opacity > 0.002;
   }
```

Apaga um corpo conforme ele se aproxima do horizonte, usando a componente `y` da direção (o seno da elevação) como entrada.

A faixa começa **abaixo** da elevação 0 de propósito, e a razão é bem concreta: lá a `bodies.distance` não existe terreno para esconder um corpo. Um corpo deixado numa elevação negativa ficaria pendurado visivelmente *embaixo* da linha do horizonte, em vez de ter se posto. Deixá-lo mergulhar um pouco abaixo da linha enquanto já está fraco lê como extinção atmosférica; deixá-lo brilhante lá embaixo lê como erro.

A faixa `-0.05 .. 0.10` corresponde a mais ou menos −2,9° a 5,7° de elevação. **Alargar essa faixa é o que torna o poente mais longo**, até o teto imposto por `LIGHTING.transitionDuration`: com 4 s para a transição inteira, o sol tem só uma fração de segundo na vizinhança do horizonte.

## `update` (linhas 556-582)

```js
   update(delta, camera) {
      this.elapsed += delta;
      this.dayMaterial.uniforms.uTime.value = this.elapsed;
      this.nightMaterial.uniforms.uTime.value = this.elapsed;

      camera.getWorldPosition(this.day.position);
      this.night.position.copy(this.day.position);

      const { distance } = SHADERS.sky.bodies;
      this.sun.position.copy(this.day.position).addScaledVector(this.sunDirection, distance);
      this.moon.position.copy(this.day.position).addScaledVector(this.moonDirection, distance);
      this.sun.lookAt(this.day.position);
      this.moon.lookAt(this.day.position);
   }
```

As coisas que precisam acontecer a cada frame.

`camera.getWorldPosition(...)` em vez de `camera.position.clone()` porque o `main.js` passa `cameraManager.getActiveCamera()`, que pode ser a câmera em primeira pessoa (filha da cena) ou a orbital — e `getWorldPosition` responde certo nos dois casos sem o módulo precisar saber a diferença. Também escreve direto no destino, sem alocar.

Os dois uniforms de tempo recebem o **mesmo** `elapsed`, de propósito: durante a transição as duas cúpulas estão visíveis ao mesmo tempo, e relógios separados fariam nuvens e estrelas derivarem em ritmos que não combinam.

Os corpos celestes são reposicionados ao longo da própria direção, partindo da câmera, e giram para encará-la (`lookAt`, que alinha o +Z do plano com a câmera — a `PlaneGeometry` tem a normal em +Z, então isso é exatamente o *billboard* que se quer). As duas coisas precisam acontecer todo frame, não só na mudança de fase: andar já invalida a posição, e virar a cabeça já invalida o billboard.

## `dispose` (linhas 584-592)

```js
   dispose() {
      this.scene.remove(this.day, this.night, this.sun, this.moon);

      for (const mesh of [this.day, this.night, this.sun, this.moon]) {
         mesh.geometry.dispose();
         mesh.material.dispose();
      }
   }
```

Libera as quatro geometrias e os quatro materiais. Nada no jogo chama este método hoje — o céu vive enquanto a página vive — mas ele existe pelo mesmo motivo que `disposeDartMesh` em [`dartFactory.md`](dartFactory.md): quem cria recurso de GPU oferece o caminho de volta.

---

## Integração: o que mudou fora deste arquivo

Três pontos, todos pequenos por desenho.

### `dayNightSystem.js`

Ganhou o campo `onPhaseChange`, o método `setPhaseListener(listener)` e uma linha no fim de `_apply`. O método dispara o listener **imediatamente** ao assinar, e isso é necessário, não conveniência: o construtor do `DayNightSystem` roda `_apply()` antes de o `main.js` ter tido chance de conectar nada, então um listener que só esperasse a próxima mudança mostraria o céu errado até o jogador apertar `H` pela primeira vez.

O listener recebe `(dusk, sunPosition)`. A cúpula usa só o primeiro — ela tem as próprias trajetórias — mas o segundo fica na assinatura porque o shader de água da fase 2 vai precisar dele para `sunDirection`.

### `main.js`

Um `import`, um `new SkyDome(scene)`, a linha que assina o listener, e uma chamada no laço de render. A chamada fica **depois** do `cameraManager.update` e do `dayNightSystem.update`, para a cúpula se recentrar em onde a câmera de fato terminou o frame.

### `config.js`

O bloco `SHADERS` novo, com a subárvore `sky` e, dentro dela, `bodies`. Os blocos existentes não foram tocados.

---

## Uma inconsistência conhecida

A luz direcional da cena vai de azimute 52° (dia) a 228° (noite), e o objeto sol segue quase o mesmo caminho — 52° a 232°, dentro de poucos graus dela. Isso é bom: durante todo o dia o disco e as sombras apontam para a mesma direção, divergindo só em **altura**, porque a luz deliberadamente fica alta para as sombras continuarem legíveis enquanto o sol precisa de fato se pôr.

A lua é outra história. Ela nasce no leste, azimute 48°, mas `LIGHTING.night.azimuth` segue em 228° — oeste. Então, às 18:00, **o luar vem do lado oposto ao da lua visível**. É defensável (às 18:00 o crepúsculo ainda domina, e a luz da lua está em 0,55 de intensidade), mas é fisicamente inconsistente.

Corrigir é trocar `LIGHTING.night.azimuth` para perto de 48°. Não foi feito de propósito: isso move a direção das sombras de toda a cena noturna, e iluminação é responsabilidade de outro integrante.

---

## Verificação feita

Além da checagem de sintaxe dos três arquivos tocados, foi rodado um verificador específico do GLSL, porque erro de shader **não aparece como erro de JavaScript** — `node --check` aprova um fragment shader completamente quebrado.

O que foi conferido nos três programas (dia, noite, corpos):

- **Balanceamento de chaves e parênteses** em cada um dos seis blocos GLSL, descontando comentários. Todos fecham. Vale um aviso para quem reusar o verificador: o arquivo é CRLF, e em JavaScript `.` não casa `\r`, então um regex de remoção de comentário escrito como `//.*$` falha silenciosamente nesses arquivos e produz falso positivo.
- **Cada `uniform` declarado no GLSL contra cada chave do objeto `uniforms` do material**, nas duas direções. Dia 9/9, noite 10/10, corpos 4/4. Nenhum declarado sem valor, nenhum fornecido sem uso. Esse é exatamente o teste que pega o defeito do `seed` no shader de fogo, e é o que deve ser repetido na fase das tochas.
- **`varying` duplicado** dentro de um mesmo fragment — nenhum — e **`varying` casando entre vertex e fragment** nos dois pares (`vec3 vDirection` nas cúpulas, `vec2 vUv` nos corpos).
- **Os nomes dos `#include`** existem de fato em `THREE.ShaderChunk` (`tonemapping_fragment` e `colorspace_fragment`, confirmados no build).

As trajetórias foram verificadas numericamente, reimplementando `bodyDirection` e `_fadeBody` fora do shader e amostrando a transição inteira:

```
   t     dusk | SOL: elev   azim  lado   opac | LUA: elev  azim  lado   opac
  0.00   0.000 |       58.0    52  LESTE  1.000 |      -6.0  48  LESTE  0.000
  0.60   0.360 |       35.3   117  LESTE  1.000 |       1.2  48  LESTE  0.165
  0.80   0.640 |       17.7   167  OESTE  1.000 |       6.8  48  LESTE  0.640
  0.92   0.846 |        4.7   204  OESTE  0.958 |      10.9  48  LESTE  0.846
  0.96   0.922 |       -0.1   218  OESTE  0.250 |      12.4  48  LESTE  0.922
  1.00   1.000 |       -5.0   232  OESTE  0.000 |      14.0  48  LESTE  1.000
```

Os seis critérios: sol visível às 10:00 e invisível às 18:00; lua invisível às 10:00 e visível às 18:00; sol começa no leste e termina no oeste; lua no leste quando aparece; sol alinhado com a luz direcional às 10:00; e os dois visíveis **ao mesmo tempo** de `t = 0,48` a `t = 0,98`, ou seja 1,97 s dos 4 s da transição.

- **O custo por fragmento foi recontado da árvore de chamadas**, não estimado: `valueNoise` chama `hash21` 4×, o dia faz 2 `fbm` × 3 oitavas = 24 hashes, a noite faz 5 (só as estrelas). Durante a transição as duas somam 29, contra 50 antes das simplificações — e hoje resta **um único `sin()`** em todo o GLSL do arquivo.

O que **não** foi verificado, e só o navegador dirá: a compilação real dos shaders na GPU e a aparência. Os valores visuais (`cloudCover`, `starSize`, `twinkleSpeed`, as cores) foram escolhidos por cálculo — o tamanho de estrela, por exemplo, foi dimensionado para ~1,7 pixel a 1080p com FOV de 60° — não por observação. Esperem ajustar alguns deles na primeira execução.
