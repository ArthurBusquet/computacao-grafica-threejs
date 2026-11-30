# `skyDome.js` — explicação linha a linha

Arquivo: [`T3/js/shaders/skyDome.js`](../js/shaders/skyDome.js)

Primeiro dos shaders da Etapa 3: o **skybox**, que o enunciado pede como "duas skyboxes (ou skyspheres) animadas, representando tanto o dia quanto a noite", com a ressalva de que "o código utilizado para a criação desses objetos deve ser de entendimento do grupo".

O módulo cria **quatro** objetos:

- duas esferas de céu com `ShaderMaterial` próprio — uma para o turno das 10:00 e outra para o das 18:00 — cruzadas pela **mesma curva de fase** que o [`dayNightSystem.js`](dayNightSystem.md) já usa para mover o sol e escurecer a luz ambiente;
- o **sol** e a **lua**, dois objetos independentes das cúpulas e da luz direcional da cena, cada um na sua própria trajetória: o sol se põe no oeste no mesmo instante em que a lua nasce no leste.

Nenhuma das cúpulas usa textura — o céu é gerado no shader — e **nenhuma das duas é animada por dentro**. As nuvens ficam em pontos fixos do céu e as estrelas não cintilam. Isso é deliberado, e a próxima seção trata do assunto.

A superfície de integração com o resto do jogo é mínima: uma linha de `import` e duas de uso no [`main.js`](main.md), e um callback no `DayNightSystem`. O módulo não cria luz nenhuma, não toca em material de ninguém e não conhece `enemyManager`, `collisionSystem` nem o carregador de modelos.

---

## Sobre "animadas" — leia antes da apresentação

O enunciado pede skyboxes **animadas**, e esta versão tirou a animação de dentro das cúpulas de propósito. Vale entrar na apresentação sabendo o que responder.

O que **se move** na cena do céu:

- o **sol atravessa o céu e se põe no oeste**, e a **lua nasce no leste** no mesmo instante — dois objetos de verdade, cada um na sua trajetória de elevação e azimute;
- as duas cúpulas **se cruzam** ao longo do lapso de 4 s, com o gradiente, as cores e o brilho atmosférico acompanhando;
- o brilho ao redor do sol vai junto com ele, avermelhando a região do horizonte conforme ele mergulha.

O que **não se move**: as nuvens e as estrelas. Elas são geradas proceduralmente, mas em posições fixas.

Foi uma troca consciente por um céu **muito mais simples e mais barato**: não há ruído, não há fBm e não há relógio nenhum dentro dos shaders. Se o grupo preferir recuperar o movimento, a versão anterior (nuvens em duas camadas de fBm derivando em velocidades opostas, estrelas cintilando com fase individual, nebulosa) existia e está descrita no histórico desta etapa.

---

## Decisões de projeto

- **Duas esferas separadas, e não um shader único com um uniform de mistura.** Com dois shaders, cada um fica pequeno e com um único assunto, que é exatamente o que torna o código defensável em voz alta. E um fragmento diurno nunca paga pelo campo de estrelas que não aparece: o shader da noite simplesmente não está em execução durante o dia.

- **Céu procedural, não panorama equirretangular.** O repositório tem `assets/textures/skybox/*.jpg`, e usá-los seria mais simples ainda. Mas o céu procedural é o que permite as duas cúpulas compartilharem o mesmo gradiente controlado por config e casarem com as cores da iluminação, e mantém tudo em ~50 linhas de GLSL que o grupo consegue explicar.

- **`build/jsm/objects/Sky.js` foi descartado.** É o céu de Preetham, procedural e bonito, mas é um modelo de espalhamento atmosférico grande, **não tem modo noite**, e colide frontalmente com a exigência de o código ser de entendimento do grupo.

- **Nuvens por soma de discos, não por ruído.** Dez nuvens de cinco discos cada, em **dois perfis fixos** que reproduzem a nuvem de desenho clássica (base reta, corcovas com entalhe) em duas silhuetas diferentes. É a decisão que mais simplificou o arquivo: saíram `valueNoise`, `fbm`, `hash21` e `layerUv`, quatro funções, e entrou uma de duas linhas. Mas o custo é **linear no número de discos**, e o formato exigiu cinco por nuvem: 50 discos dão ~900 operações escalares por fragmento, contra ~600 da versão com ruído. Foi uma troca consciente de desempenho por aparência.

- **Estrelas em posições fixas, uma por célula, sem cintilação.** De cinco hashes por fragmento para **um**.

- **A esfera do dia é opaca; só a da noite tem opacidade animada.** Essa assimetria é o que impede um furo no meio da transição. Se as duas fossem transparentes, no meio do cruzamento as duas estariam parcialmente translúcidas e daria para ver o `scene.background` através delas. Mantendo o dia como base opaca e desenhando a noite por cima, a transição nunca abre.

- **O sol e a lua são objetos de verdade, não discos dentro dos shaders das cúpulas.** O sol tem que se pôr *enquanto* a lua nasce, ou seja, os dois estão em tela exatamente na janela em que as cúpulas estão se cruzando. Um disco desenhado dentro do shader do dia **desapareceria junto com aquela cúpula**, e o poente nunca seria visível. De quebra, ser objeto real dá oclusão de graça: eles ficam a `bodies.distance` da câmera, dentro do raio da cúpula, então uma torre entre o jogador e o horizonte os esconde corretamente.
  - O que **fica** nas cúpulas é apenas o brilho ao redor de cada corpo, porque esse é genuinamente céu: luz espalhada pelo ar.

- **A cúpula acompanha a câmera a cada frame.** Isso permite que o raio seja modesto (ele tem que caber dentro de `CAMERA.far`) sem o horizonte nunca se afastar: o jogador pode atravessar o mapa inteiro e o céu continua ao redor dele. É inofensivo porque a cúpula não tem paralaxe a perder — ela existe para parecer infinitamente distante.

---

## Imports (linhas 1-2)

```js
import * as THREE from 'three';
import { SHADERS } from '../config.js';
```

`THREE` traz `SphereGeometry`, `PlaneGeometry`, `ShaderMaterial`, `Mesh`, `Color`, `Vector3` e `MathUtils`. `SHADERS` é o bloco de [`config.js`](config.md): nenhuma cor, raio ou limiar mora dentro deste arquivo.

A exceção são **as posições das nuvens**, que estão escritas no próprio shader. Elas não são ajuste, são geometria de céu — como as medidas da besta são geometria de arma — e passá-las por uniform exigiria um array, o que andaria na direção oposta à de simplificar.

## `COMMON_GLSL` (linhas 4-18)

GLSL compartilhado pelos dois fragment shaders das cúpulas. Depois da simplificação sobraram **duas** funções; antes eram cinco (`hash21`, `hash31`, `valueNoise`, `fbm`, `layerUv`).

### `hash31` (linhas 7-11)

```js
   float hash31(vec3 p) {
      vec3 p3 = fract(p * 0.1031);
      p3 += dot(p3, p3.zyx + 31.32);
      return fract((p3.x + p3.y) * p3.z);
   }
```

O único gerador pseudoaleatório que restou no arquivo, e ele serve para **uma** decisão: quais células do céu noturno têm estrela. Sem ele as estrelas caem numa grade perfeita e leem como xadrez, não como céu.

Como funciona: multiplica por uma constante irracional e corta a parte inteira (`fract`), soma um produto escalar com os componentes **trocados de ordem** — é isso que faz `x` influenciar `y` e vice-versa, impedindo que `(1,2,3)` e `(3,2,1)` caiam no mesmo valor — e corta de novo.

Duas propriedades importam:

- **Não usa `sin()`.** O clássico `fract(sin(dot(p, k)) * 43758.5)` roda na unidade transcendental, cuja vazão costuma ser um quarto da ALU comum. Hoje não há **nenhum `sin()`** no GLSL deste arquivo.
- **O `fract` vem primeiro.** Isso dobra a entrada para 0..1 antes de qualquer outra coisa, então uma coordenada grande não custa precisão. A versão com `sin` perdia quase toda a mantissa com argumento grande, e isso aparecia como faixamento perto do horizonte.

### `puff` (linhas 13-17)

```js
   float puff(vec3 direction, vec3 towards, float radius) {
      vec3 offset = direction - towards;
      float inner = radius * 0.35;
      return 1.0 - smoothstep(inner * inner, radius * radius, dot(offset, offset));
   }
```

Duas linhas que substituíram todo o aparato de ruído.

A distância entre dois vetores unitários é uma **corda**, e uma corda cresce com o ângulo entre eles. Então isto é simplesmente "quão longe este fragmento está do meio da nuvem", e o `smoothstep` transforma essa distância num disco com borda suave. Corda 0,15 cobre cerca de 8,6° de céu; corda 0,33, cerca de 19°.

Dois detalhes fazem valer a pena.

**`towards` tem que chegar já normalizado.** Os discos são gerados assim em `buildCloudDiscs`, exatamente para esta função nunca pagar um `normalize()`.

**Tudo fica elevado ao quadrado.** `dot(offset, offset)` em vez de `length()`, e os dois limiares do `smoothstep` ao quadrado junto — assim não há `sqrt` aqui. Com cinquenta chamadas por fragmento de céu, são cinquenta raízes quadradas economizadas. Elevar ao quadrado entorta um pouco a curva de queda, então a silhueta foi comparada com a versão linear antes da troca: o entalhe entre as corcovas e a base reta sobrevivem aos dois.

## `VERTEX_SHADER` (linhas 20-27)

```js
   varying vec3 vDirection;

   void main() {
      vDirection = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
   }
```

Compartilhado pelas duas cúpulas, e deliberadamente trivial.

`vDirection = normalize(position)` merece a explicação: `position` é a posição do vértice em **espaço de objeto**. Como a cúpula é uma esfera centrada na câmera e **nunca é rotacionada**, a posição do vértice normalizada já *é* a direção em que aquele fragmento está olhando. Não precisa de `normalMatrix`, nem de `modelMatrix`, nem de `cameraPosition`.

Essa economia depende de duas invariantes que o resto do arquivo mantém: a cúpula é reposicionada na câmera a cada frame (`update`) e nunca recebe rotação. Se alguém girar a esfera, esta linha passa a estar errada — e silenciosamente, porque o céu só ficaria "torto" sem erro nenhum aparecer.

## `DAY_FRAGMENT_SHADER` (linhas 29-69)

A cúpula diurna: gradiente vertical, as nuvens fixas e o brilho atmosférico do sol.

### Uniforms (linhas 30-39)

```js
   uniform vec3 uHorizonColor;
   uniform vec3 uZenithColor;
   uniform vec3 uCloudColor;
   uniform vec3 uSunDirection;
   uniform vec3 uSunColor;
   uniform float uCloudCover;
```

Seis, e **nenhum `uTime`**. Era o sinal mais claro de que a cúpula virou estática: sem relógio, não há o que animar. Todos os seis têm entrada correspondente no objeto `uniforms` do material — isso não é obviedade, e a seção de verificação explica por quê.

### Gradiente

```js
      vec3 direction = normalize(vDirection);
      float height = clamp(direction.y, 0.0, 1.0);

      vec3 color = mix(uHorizonColor, uZenithColor, pow(height, 0.55));
```

`vDirection` é renormalizado porque a interpolação linear de um vetor unitário entre vértices não preserva o comprimento.

`height` é a componente vertical da direção: 0 na linha do horizonte, 1 no zênite. O `pow(height, 0.55)` enviesa o gradiente para baixo, de modo que a maior parte do céu visível seja a cor do zênite e a faixa pálida do horizonte fique estreita — que é como um céu limpo realmente se comporta à altura dos olhos.

### As nuvens (linhas 47-52)

```js
      float clouds = 0.0;

      if (direction.y > uCloudBand.x && direction.y < uCloudBand.y) {
         for (int i = 0; i < CLOUD_DISCS; i++) {
            clouds += puff(direction, uCloudDiscs[i].xyz, uCloudDiscs[i].w);
         }
```

Quatro linhas, e nenhuma geometria. Os discos chegam prontos em `uCloudDiscs`, montados uma vez no construtor por [`buildCloudDiscs`](#buildclouddiscs-linhas-337-398).

Antes isto era uma tabela de cinquenta vetores literais escrita à mão no shader. A troca por um laço veio de uma pergunta direta — "não daria para usar um `for` e uma seed?" — e a resposta tem três partes, porque cada uma mudou alguma coisa.

### Por que o laço calcula pouco

A tentação é derivar as posições **dentro** do shader: dois ângulos viram uma direção, monta-se um referencial local na esfera, aplicam-se cinco deslocamentos. Isso funcionaria e seria lindo de ler. Medido, custaria:

```
  por nuvem, se posicionar no shader:
    direcao (2 sin + 2 cos)              4 transcendentais,   3 ALU
    cima = normalize(Y - d*dot(d,Y))     1 transcendental,   12 ALU
    direita = normalize(cross(cima,d))   1 transcendental,   12 ALU
    5 discos (escala + soma + normalize) 5 transcendentais,  75 ALU

  total por fragmento, 10 nuvens:  110 transcendentais + 1020 ALU
  somar os discos (o que ja havia):                          900 ALU
  ~2360 ops contra ~900 hoje
```

Ou seja: **somar os discos é a parte barata, posicioná-los é a cara**. E traria de volta 110 `sin`/`cos`/`normalize` por fragmento, exatamente o que este arquivo foi limpo para não ter. Por isso o laço do shader só soma, e todo o posicionamento acontece uma vez no JavaScript.

O array entra como uniform, que é o mesmo padrão que o próprio three usa para as luzes:

```js
   uniform vec4 uCloudDiscs[CLOUD_DISCS];
```

`CLOUD_DISCS` chega como `#define`, não como uniform, porque GLSL exige que o tamanho de um array e o limite de um laço sejam constantes de compilação. O valor é tirado do próprio array no construtor, então os dois não têm como divergir.

### O teste de banda, que é onde está o ganho

```js
      if (direction.y > uCloudBand.x && direction.y < uCloudBand.y) {
```

Toda nuvem vive entre duas elevações, então para um fragmento que olha acima ou abaixo dessa faixa o laço inteiro é trabalho jogado fora. `uCloudBand` carrega o menor e o maior `y` que qualquer disco alcança, calculado junto com eles — de 0,229 a 0,841, ou seja, elevação de 13° a 57°.

Ramificação em fragment shader custa quando a *warp* diverge, mas esta divide a tela ao longo de duas linhas horizontais, então só os fragmentos nessas duas emendas pagam. Medida a fração de tela que entra no laço, com FOV 60° e 16:9:

```
  pitch -15 graus:   1% entra,  99% pula
  pitch  -5 graus:  18% entra,  82% pula
  pitch   0 graus:  26% entra,  74% pula
  pitch  20 graus:  57% entra,  43% pula
  pitch  35 graus:  77% entra,  23% pula
```

Olhando para o horizonte — que é a maior parte do tempo num pátio — **três quartos da tela não executam o laço**. É de longe a maior economia das três, e só é possível porque as nuvens são estáticas: a faixa pode ser calculada uma vez.

### O corte

```js
         clouds = smoothstep(uCloudCover, uCloudCover + 0.32, clouds);
```

Os discos do corpo empilham bem acima de 1,0 onde se sobrepõem, e uma corcova isolada chega a 1,0, então este corte é o que transforma o campo somado numa silhueta.

Ele tem efeito direto no formato, não só no tamanho: **subir** encolhe todas as nuvens e aprofunda o entalhe entre as corcovas; **descer** incha até as corcovas se fundirem no corpo e a nuvem voltar a ser um montículo. Em 0,28 o entalhe aparece sem as corcovas se descolarem.

A rampa é estreita (0,32) de propósito: nuvem de desenho tem contorno definido, não esfumaçado.

Note que o corte e o apagamento do horizonte ficam **dentro** do `if`. Fora da faixa `clouds` continua zero, e `smoothstep` de zero daria zero de qualquer jeito — então deixá-los lá dentro economiza mais dois `smoothstep` por fragmento fora da faixa, de graça.
### Brilho do sol

```js
      float alignment = max(dot(direction, uSunDirection), 0.0);
      color += uSunColor * pow(alignment, 24.0) * 0.25;
      color += uSunColor * pow(alignment, 4.0) * 0.08;
```

Isto é o brilho atmosférico, **não o sol**. O disco é um objeto separado (ver `BODY_*` e `_createBody`), porque ele precisa continuar em tela enquanto esta cúpula já está desaparecendo. O que fica aqui é só a parte que é genuinamente céu: luz espalhada pelo ar perto do sol.

São duas potências do produto escalar, não uma:

- `pow(alignment, 24.0)` é o halo apertado, logo em volta do disco;
- `pow(alignment, 4.0)` é o espalhamento largo, que cobre um quadrante inteiro do céu de forma fraca. É ele que avermelha a região do horizonte quando o sol mergulha nela, porque nessa hora o quadrante aquecido *é* o horizonte.

`uSunDirection` segue a trajetória do objeto sol, não a luz direcional da cena — às 10:00 as duas coincidem exatamente, e depois a elevação se separa.

### Saída e color space

```js
      gl_FragColor = vec4(color, 1.0);

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
```

Esses dois `#include` são obrigatórios e a razão não é óbvia. Conferido no build: `colorspace_fragment` é o trecho `gl_FragColor = linearToOutputTexel( gl_FragColor );`, e ele aparece **escrito dentro do código-fonte de cada material nativo** do three. Um `ShaderMaterial` customizado **não o recebe automaticamente** — o que o three fornece sozinho é apenas a função `linearToOutputTexel` no prefixo.

Sem esses `#include`, esta cúpula ficaria em espaço linear enquanto todo o resto da cena é convertido para sRGB na saída, e o céu renderizaria visivelmente **mais escuro e mais saturado** do que tudo ao redor. O `tonemapping_fragment` é no-op hoje (o renderer usa `NoToneMapping`) e está ali para o caso de alguém ligar tone mapping depois.

Os `#include` funcionam porque o three roda `resolveIncludes()` em todo material; a exceção seria um `RawShaderMaterial`, que também não receberia o prefixo com a função.

## `NIGHT_FRAGMENT_SHADER` (linhas 71-108)

A cúpula noturna: gradiente escuro, o campo de estrelas fixo e o brilho da lua. Transparente, e é a opacidade dela que faz o cruzamento das duas.

### `starField` (linhas 81-90)

```js
   float starField(vec3 direction) {
      vec3 p = direction * uStarDensity;

      float present = step(1.0 - uStarCoverage, hash31(floor(p)));

      float distanceToCentre = length(fract(p) - 0.5);
      float core = 1.0 - smoothstep(0.0, uStarSize, distanceToCentre);

      return present * core;
   }
```

Uma estrela por célula cúbica do espaço de direções, no **centro** da célula, e só nas células que o hash seleciona. **Nada é armazenado em lugar nenhum**: o campo é recalculado a partir da direção de visão em todo frame e sai idêntico sempre — que é exatamente o que torna as estrelas estáticas. Milhares delas pelo preço de um hash.

Linha por linha:

- `direction * uStarDensity` e `floor` identificam a célula. O céu visível atravessa cerca de `4 · π · densidade²` células, então `uStarDensity = 110` dá ~152 mil candidatas.
- `step(1.0 - uStarCoverage, hash31(floor(p)))` decide se **existe** estrela nessa célula. `step` em vez de um `if` por escolha: sem ramificação, todo fragmento segue o mesmo caminho, que é o que a GPU prefere. Com `uStarCoverage = 0.055`, sobram ~8 mil estrelas.
- `length(fract(p) - 0.5)` é a distância até o centro da célula, e `core` é o perfil radial com borda suave. A suavidade é necessária, não cosmética: uma estrela de ~1,7 pixel com borda dura cintilaria por *aliasing* em vez de por desenho.

Duas simplificações em relação à versão anterior:

- **a estrela fica no centro da célula**, em vez de num deslocamento sorteado. Isso é o que corta de cinco hashes para **um**. O espaçamento fica regular como efeito colateral, mas como só 5,5% das células têm estrela, a grade nunca se torna visível;
- **não há cintilação.** O termo `sin(uTime * ...)` com fase por estrela foi removido junto com o `uTime`.

### `main` (linhas 92-106)

```js
      vec3 color = mix(uHorizonColor, uZenithColor, pow(height, 0.6));

      color += vec3(starField(direction) * smoothstep(0.02, 0.25, direction.y));
```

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

## `BODY_VERTEX_SHADER` (linhas 110-117)

```js
   varying vec2 vUv;

   void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
   }
```

Trivial de propósito: só repassa a UV do quad. O `uv` vem como atributo padrão da `PlaneGeometry`, e o three liga atributos por nome mesmo num `ShaderMaterial`.

`vUv` é declarado tanto aqui quanto no fragment shader — isso é obrigatório para um `varying`, e é diferente do caso de `vDirection`, que aparece uma vez por *estágio* porque o `COMMON_GLSL` já o declara pelo lado do fragment.

## `BODY_FRAGMENT_SHADER` (linhas 119-139)

```js
      float d = length(vUv - 0.5) * 2.0;

      float disc = 1.0 - smoothstep(uDiscEdge * 0.92, uDiscEdge, d);

      float halo = pow(max(1.0 - d, 0.0), 2.5) * uGlow;

      gl_FragColor = vec4(uColor * (disc + halo) * uOpacity, 1.0);
```

Um disco macio com halo, e cada linha tem uma restrição por trás:

- `d` vale 0 no centro do quad e 1 no meio da aresta. Nos cantos passa de 1 (chega a √2), o que importa para a linha do halo.
- `disc` é 1 dentro do raio `uDiscEdge` e 0 fora, com uma rampa curta de 8% para a borda sofrer *antialiasing* em vez de mostrar a escadinha de pixels do próprio quad.
- `halo` usa `max(1.0 - d, 0.0)`, e esse `max` **é obrigatório**: ele força o halo a chegar a zero na aresta do quad. Sem isso, o contorno quadrado do quad ficaria visível contra o céu.
- a saída usa **blending aditivo**, então o alpha fica em 1 e a intensidade viaja na cor. Com alpha tradicional, o sol seria um disco chapado colado no céu; aditivo é o que o faz ler como fonte de luz. `uOpacity` é dirigido pela elevação do próprio corpo.

## `GOLDEN_ANGLE` (linhas 141-141)

```js
const GOLDEN_ANGLE = 137.50776405003785;
```

O passo de azimute entre uma nuvem e a seguinte, e **não** uma seed aleatória — deliberadamente.

Dez azimutes sorteados se agrupam. Medido sobre 2000 seeds, duas nuvens caem a menos de 10° uma da outra em **95% dos sorteios**, o que deixa as duas sobrepostas de um lado e uma área pelada do outro:

```
  angulo de ouro:  menor separacao 20.1 graus, sempre
  seed aleatoria:  menor separacao media 3.5 graus, pior caso 0.0
                   duas nuvens a menos de 10 graus em 95% das seeds
```

O ângulo de ouro é a rotação mais irracional que existe, então nunca repete e nunca agrupa — é o mesmo motivo pelo qual folhas e sementes crescem nesse ângulo. E é **reproduzível**, o que importa num céu que vai ser apresentado: seed aleatória significaria céu diferente a cada carregamento.

## `CLOUD_PROFILES` (linhas 143-158)

Os dois formatos, em unidades de escala: `u` na horizontal, `v` na vertical, `r` o raio. Estavam no shader como vetores literais; agora são dados em JavaScript, e é o `buildCloudDiscs` que os coloca na esfera.

A regra de construção e as duas silhuetas estão descritas na seção do shader do dia, acima.

## `buildCloudDiscs` (linhas 165-200)

```js
      CLOUD_UP.set(0, 1, 0).addScaledVector(CLOUD_CENTRE, -CLOUD_CENTRE.y).normalize();
      CLOUD_RIGHT.crossVectors(CLOUD_UP, CLOUD_CENTRE).normalize();
```

O laço que substituiu a tabela literal. Para cada nuvem: um azimute pelo ângulo de ouro, uma elevação e uma escala de sequências deterministas, um perfil alternado entre os dois, e um espelhamento a cada terceira.

As duas linhas acima são o miolo. Um perfil é desenhado num plano 2D, mas precisa ser colocado numa esfera — então é preciso de um **referencial tangente** no ponto da nuvem: "cima" é a parte do eixo Y do mundo perpendicular ao centro, "direita" é o produto vetorial dos dois. Sem isso os perfis seriam dispostos nos eixos do mundo e sairiam tortos em qualquer nuvem que não estivesse ao norte.

A função também devolve a **banda**: o menor e o maior `y` que qualquer disco alcança, com uma folga de 0,02 de cada lado para um disco na borda não ter a franja cortada pelo teste. É o que o shader usa para pular o laço.

Rodar isto aqui em vez de no shader é o argumento de desempenho inteiro, e está medido na seção do laço.

## `bodyDirection` (linhas 202-211)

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

A convenção esférica é **a mesma** de `DayNightSystem.sunPosition`, de propósito: é isso que permite comparar diretamente os números de `SHADERS.sky.bodies` com os de `LIGHTING`, e é por isso que a trajetória do sol começa exatamente nos 58°/52° da `LIGHTING.day`.

O vetor sai unitário sem precisar de `normalize()`, porque `cos²e·cos²a + sin²e + cos²e·sin²a = cos²e + sin²e = 1`. Escreve direto no `target` para não alocar.

## `SkyDome`: construtor (linhas 214-277)

### Material e malha do dia

```js
      const dayGeometry = new THREE.SphereGeometry(sky.radius, sky.segments, sky.segments / 2);
      this.dayMaterial = new THREE.ShaderMaterial({
         vertexShader: VERTEX_SHADER,
         fragmentShader: COMMON_GLSL + DAY_FRAGMENT_SHADER,
         side: THREE.BackSide,
         depthWrite: false,
      });
```

Cada propriedade está ali por um motivo:

- **`side: THREE.BackSide`** porque a câmera está *dentro* da esfera. Com o padrão `FrontSide`, as faces voltadas para o jogador seriam descartadas e o céu não apareceria.
- **`depthWrite: false`** para que a cúpula nunca possa ocultar geometria do mundo, independentemente de como o renderer ordene os objetos. O **teste** de profundidade continua ligado, então qualquer coisa mais próxima simplesmente desenha por cima. Na prática a cúpula opaca é desenhada por último no passe opaco (ordenado de perto para longe) e só preenche os pixels onde nada mais foi desenhado — o que também significa que **o custo do céu escala com quanto céu está em tela**, não com a resolução da janela.
- **`fragmentShader: COMMON_GLSL + DAY_FRAGMENT_SHADER`** — a concatenação simples é o que compartilha `hash31` e `puff` sem repetição; é também por isso que `vDirection` é declarado só em `COMMON_GLSL`.
- **`frustumCulled = false`** porque a esfera envolve a câmera. O teste de frustum do three usa a esfera envolvente do objeto, e um objeto que contém a câmera é um caso em que o teste não ajuda e pode descartar indevidamente.
- **`renderOrder = -2`** e `-1` para a noite: as duas cúpulas antes de tudo, e a noite depois do dia. A ordem já sairia correta pelo fato de a noite ser transparente, mas deixá-la explícita custa duas linhas e protege a intenção.
- **`segments: 48`** é baixo de propósito. Todo o detalhe visível é produzido no fragment shader.
- **nenhum `defines`.** Havia um `SKY_OCTAVES` quando existia fBm; com o ruído fora, não há mais nada para parametrizar em tempo de compilação.

O raio, lido de `SHADERS.sky.radius = 900`, tem **duas restrições** registradas no `config.js`: tem que ficar abaixo de `CAMERA.far` (1000), ou a cúpula é recortada; e acima da metade da extensão do plano de água, ou a borda distante da água aparece para fora do horizonte.

A cúpula noturna é igual, com `transparent: true`, raio `sky.radius * 0.995` (redundância contra empate no teste de profundidade) e `visible = false` no nascimento, já que o jogo começa às 10:00.

### Direções e corpos

```js
      this.sunDirection = new THREE.Vector3(0, 1, 0);
      this.moonDirection = new THREE.Vector3(0, -1, 0);

      this.sun = this._createBody(sky.bodies, sky.bodies.sun, 'Sun');
      this.moon = this._createBody(sky.bodies, sky.bodies.moon, 'Moon');
```

As direções de viagem são **campos**, não rascunho de módulo, porque o `update()` precisa delas em todo frame — inclusive nos frames em que a fase não mudou, que são a maioria.

Note o que **não** está aqui: nenhum acumulador de tempo. A versão anterior mantinha um `this.elapsed` próprio, de propósito, porque alimentava `uTime`. Sem animação nas cúpulas, não há relógio nenhum neste módulo.

## `_createBody` (linhas 279-304)

```js
      const discRadius = bodies.distance * Math.tan(body.angularRadius);
      const size = (2 * discRadius) / bodies.discEdge;
```

Essas duas linhas são a conversão que permite o `config.js` falar em **radianos** em vez de em unidades de mundo. O raciocínio invertido: o disco sólido do shader termina em `discEdge` da meia-largura do quad, e esse disco precisa subtender `angularRadius` visto de `distance` de distância.

Manter o config em radianos tem valor concreto: dá para comparar com o tamanho angular real do sol (~0,0047 rad) e ver de imediato que o nosso é deliberadamente ~10× maior, porque o real renderizaria como um pixel apagado.

```js
      mesh.renderOrder = 0;
```

Contra o `-2` e `-1` das cúpulas: dentro do passe transparente, os corpos são desenhados **depois** das duas. É exatamente isso que deixa o sol poente visível por cima do céu noturno que está entrando — o objetivo inteiro de ele ser um objeto separado.

## `setPhase` (linhas 306-323)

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

Chamado pelo `DayNightSystem` sempre que a hora muda — **não** a cada frame, porque a fase só muda durante a transição. Com as cúpulas estáticas, este método é o único lugar do módulo onde algo muda de aparência.

O argumento recebido é o termo `dusk` daquele sistema, que é `t * t`, e não o `t` cru. A escolha importa em dois lugares:

- **para as cores**, com a curva quadrática o céu mantém a luz do dia durante a primeira parte da transição e escurece depressa no fim, que é a mesma curva que a intensidade do sol e a cor ambiente já seguem;
- **para as trajetórias**, parametrizar pelo `dusk` em vez de pelo `t` é o que trava o poente na mesma curva das cores do céu, de modo que o sol encontra o horizonte exatamente no instante em que o céu noturno termina de chegar.

Sol e lua percorrem trajetórias **próprias**, independentes da luz que projeta sombra, porque nenhuma direção única consegue ao mesmo tempo se pôr no oeste e nascer no leste.

As duas opacidades têm regras diferentes, de propósito:

- o **sol** desvanece só pela elevação, então continua visível enquanto mergulha no horizonte mesmo com a cúpula diurna atrás dele já indo embora;
- a **lua** tem o fator `night` multiplicado por cima, porque uma lua não deveria estar pendurada num céu matinal claro.

As duas últimas linhas desligam a cúpula que não contribui nada, e valem milissegundos reais: durante a transição **as duas estão sombreando**, que é o maior custo sustentado do lapso.

O limiar do dia é `0.9`, não `0.99`. Nesse ponto a cúpula noturna já está 90% opaca por cima dela, então o último décimo da contribuição diurna é 10% de uma cor que já está quase coberta — desligar ali devolve o shader do dia inteiro para o trecho final da transição. Baixar muito além de 0,9 começa a aparecer como degrau.

## `_fadeBody` (linhas 325-330)

```js
   _fadeBody(mesh, height, bodies, extraFade) {
      const opacity = THREE.MathUtils.smoothstep(height, bodies.fadeFrom, bodies.fadeTo) * extraFade;

      mesh.material.uniforms.uOpacity.value = opacity;
      mesh.visible = opacity > 0.002;
   }
```

Apaga um corpo conforme ele se aproxima do horizonte, usando a componente `y` da direção (o seno da elevação) como entrada.

A faixa começa **abaixo** da elevação 0 de propósito, e a razão é concreta: lá a `bodies.distance` não existe terreno para esconder um corpo. Um corpo deixado numa elevação negativa ficaria pendurado visivelmente *embaixo* da linha do horizonte, em vez de ter se posto. Deixá-lo mergulhar um pouco abaixo da linha enquanto já está fraco lê como extinção atmosférica.

A faixa `-0.05 .. 0.10` corresponde a mais ou menos −2,9° a 5,7° de elevação. **Alargar essa faixa é o que torna o poente mais longo**, até o teto imposto por `LIGHTING.transitionDuration`.

## `update` (linhas 332-341)

```js
   update(camera) {
      camera.getWorldPosition(this.day.position);
      this.night.position.copy(this.day.position);

      const { distance } = SHADERS.sky.bodies;
      this.sun.position.copy(this.day.position).addScaledVector(this.sunDirection, distance);
      this.moon.position.copy(this.day.position).addScaledVector(this.moonDirection, distance);
      this.sun.lookAt(this.day.position);
      this.moon.lookAt(this.day.position);
   }
```

**Não recebe `delta`**, e é o resumo mais curto do que esta versão é: com nuvens e estrelas estáticas, nada nas cúpulas é animado, então não há relógio a avançar. O que sobra por frame é puramente geométrico.

`camera.getWorldPosition(...)` em vez de `camera.position.clone()` porque o `main.js` passa `cameraManager.getActiveCamera()` — e `getWorldPosition` responde certo tanto para a câmera em primeira pessoa quanto para a orbital, sem o módulo precisar saber a diferença. Também escreve direto no destino, sem alocar.

Os corpos celestes são reposicionados ao longo da própria direção, partindo da câmera, e giram para encará-la (`lookAt`, que alinha o +Z do plano com a câmera — a `PlaneGeometry` tem a normal em +Z, então isso é exatamente o *billboard* que se quer). As duas coisas precisam acontecer todo frame: andar invalida a posição, e virar a cabeça invalida o billboard.

## `dispose` (linhas 343-350)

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

### `dayNightSystem.js`

Ganhou o campo `onPhaseChange`, o método `setPhaseListener(listener)` e uma linha no fim de `_apply`. O método dispara o listener **imediatamente** ao assinar, e isso é necessário: o construtor do `DayNightSystem` roda `_apply()` antes de o `main.js` ter tido chance de conectar nada, então um listener que só esperasse a próxima mudança mostraria o céu errado até o jogador apertar `H` pela primeira vez.

O listener recebe `(dusk, sunPosition)`. A cúpula usa só o primeiro — ela tem as próprias trajetórias — e o segundo é consumido pelo [`waterSurface.js`](waterSurface.md).

### `main.js`

Um `import`, um `new SkyDome(scene)`, a linha que assina o listener, e `skyDome.update(cameraManager.getActiveCamera())` no laço de render — **sem `delta`**, porque não há mais o que animar.

### `config.js`

O bloco `SHADERS.sky`. Com a simplificação saíram `cloudOctaves`, `cloudScale`, `cloudSpeed`, `nebulaOctaves`, `nebulaColor` e `twinkleSpeed`; `cloudCover` mudou de significado (era corte sobre um campo de ruído, agora é corte sobre a soma dos discos).

---

## O que a simplificação custou e rendeu

Medido contra a versão anterior, por fragmento:

```
                     COM RUIDO     AGORA
  DIA    hash             24           0
         discos            0          50
  NOITE  hash              5           1

  operacoes escalares aproximadas (hash ~25, disco ~18)
  DIA        ~600  ->  ~900     1.5x MAIS CARO
  NOITE      ~125  ->   ~37     3.4x mais barato
  TRANSICAO  ~725  ->  ~937     1.3x mais caro
```

A conta da versão com ruído ignora a interpolação bilinear dentro do `valueNoise` (~15 operações por chamada), então é conservadora a favor dela — o ganho real é maior.

O shader do dia hoje é **mais caro** que a versão com ruído, e isso é resultado de escolhas sucessivas, não de descuido. O caminho foi:

```
  5 nuvens x 3 discos = 15    ~270 ops    (a simplificacao inicial)
 14 nuvens x 2 discos = 28    ~504 ops    (menores e mais numerosas)
 10 nuvens x 5 discos = 50    ~900 ops    (com o formato da referencia)
```

O formato de nuvem de desenho precisa de cinco discos — três para a base reta, dois para as corcovas — e isso multiplica o custo por nuvem. O céu da noite continua 3,4× mais barato, e o dia é desligado em `night < 0.9`, então o pior momento da transição não é tão ruim quanto a tabela sugere.

Se o desempenho apertar, **reduzir o número de nuvens é o ajuste mais direto que existe aqui**: cada uma vale ~90 operações, e a tabela é literal — apagar cinco linhas remove uma nuvem.

Outros números:

- `COMMON_GLSL` foi de **cinco funções para duas**: saíram `hash21`, `valueNoise`, `fbm` e `layerUv`;
- **zero `sin()`** no GLSL do arquivo, contra um antes e cinquenta antes disso;
- **zero `defines`**, contra o `SKY_OCTAVES` que o fBm exigia;
- o arquivo foi de 595 para 542 linhas.

O que se perdeu: nuvens que mudavam de forma e derivavam em duas camadas com paralaxe, estrelas cintilando com fase individual, e uma nebulosa lenta. Em troca, um shader que cabe numa página e que qualquer um do grupo explica sem decorar.

---

## Verificação feita

Além da checagem de sintaxe dos arquivos tocados, foi rodado um verificador específico do GLSL, porque erro de shader **não aparece como erro de JavaScript** — `node --check` aprova um fragment shader completamente quebrado.

- **Balanceamento de chaves, parênteses e colchetes** em cada bloco GLSL, descontando comentários.
- **O gerador foi comparado contra a tabela literal que ele substituiu**, importando o módulo de verdade em node: os 50 discos batem com diferença máxima de 7×10⁻⁴ na posição e 5×10⁻⁴ no raio, que é exatamente o arredondamento de três casas que a tabela tinha. De brinde, os vetores agora saem unitários com precisão de 10⁻¹², contra 6×10⁻⁴ antes.
- **A banda cobre todos os discos**: verificado que nenhum tem `y ± raio` fora de `uCloudBand`.
- **Cada `uniform` declarado no GLSL contra cada chave do objeto `uniforms` do material**, nas duas direções. Dia 8/8, noite 8/8, corpos 4/4. O verificador precisou ser corrigido nesta rodada: o regex dele não casava `uniform vec4 uCloudDiscs[CLOUD_DISCS]` por causa dos colchetes, e dava um falso positivo de "fornecido sem uso". Nenhum declarado sem valor, nenhum fornecido sem uso. Esse é exatamente o teste que pega o defeito do `seed` no shader de fogo.
- **Toda constante em maiúsculas usada no GLSL tem um `#define`** correspondente no material (hoje só `CLOUD_DISCS`).
- **`varying` duplicado** dentro de um mesmo fragment — nenhum — e **casando entre vertex e fragment** nos dois pares (`vec3 vDirection` nas cúpulas, `vec2 vUv` nos corpos).
- **Os nomes dos `#include`** existem de fato em `THREE.ShaderChunk`.
- **Nenhuma chave de config órfã**: as seis removidas saíram dos dois lados.
- **Dois erros meus foram pegos pela checagem de sintaxe** nesta rodada: um backtick dentro de um comentário GLSL, que fecha o template literal e derruba o módulo inteiro (o mesmo erro da primeira versão deste arquivo), e um `null` literal escrito no `config.js` por um script de substituição mal feito.

As trajetórias de sol e lua continuam verificadas numericamente: sol visível às 10:00 e invisível às 18:00, lua o inverso, sol do leste para o oeste, lua no leste ao aparecer, e os dois visíveis **ao mesmo tempo** por 1,97 s dos 4 s da transição.

O que **não** foi verificado, e só o navegador dirá: a compilação real dos shaders na GPU e a aparência. Os **dois perfis** foram verificados desenhando a silhueta em ASCII e comparando com a referência, então os formatos não são chute. Mas as **posições no céu** das dez nuvens saíram de fórmula (ângulo de ouro no azimute, sequências deterministas na elevação e na escala), não de observação — esperem ajustar algumas na primeira execução. `cloudCover` engrossa ou afina todas de uma vez e controla a profundidade do entalhe; acrescentar ou remover blocos de cinco linhas é o jeito de mexer na quantidade.
