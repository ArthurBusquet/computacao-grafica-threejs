# `skyDome.js` — explicação linha a linha

Arquivo: [`T3/js/shaders/skyDome.js`](../js/shaders/skyDome.js)

Primeiro dos shaders da Etapa 3: o **skybox**, que o enunciado pede como "duas skyboxes (ou skyspheres) animadas, representando tanto o dia quanto a noite", com a ressalva de que "o código utilizado para a criação desses objetos deve ser de entendimento do grupo".

O módulo cria **dois** objetos: duas esferas de céu com `ShaderMaterial` próprio — uma para o turno das 10:00 e outra para o das 18:00 — cruzadas pela **mesma curva de fase** que o [`dayNightSystem.js`](dayNightSystem.md) já usa para mover o sol e escurecer a luz ambiente.

O sol e a lua **não são objetos**. Eles são desenhados analiticamente dentro dos shaders das duas cúpulas, cada um na sua trajetória de elevação e azimute: o sol se põe no oeste enquanto a lua nasce no leste. Isso tem um custo visual medido, e há uma seção dedicada a ele mais abaixo.

Nenhuma das cúpulas usa textura — o céu é gerado no shader — e não há ruído, fBm nem relógio nenhum dentro dos shaders. A superfície de integração com o resto do jogo é mínima: uma linha de `import` e duas de uso no [`main.js`](main.md), e um callback no `DayNightSystem`. O módulo não cria luz nenhuma, não toca em material de ninguém e não conhece `enemyManager`, `collisionSystem` nem o carregador de modelos.

---

## Sobre "animadas" — leia antes da apresentação

O enunciado pede skyboxes **animadas**. Vale entrar na apresentação sabendo exatamente o que se move.

O que **se move**:

- o **sol atravessa o céu e se põe no oeste** (elevação 58° → −5°, azimute 52° → 232°), e a **lua nasce no leste** no mesmo instante (elevação −6° → 14°);
- as duas cúpulas **se cruzam** ao longo do lapso de 4 s, com o gradiente e as cores acompanhando;
- o **brilho atmosférico ao redor do sol** vai junto com ele, avermelhando a região do horizonte conforme ele mergulha;
- o sol e a lua **desvanecem ao encostar no horizonte**, pela banda `fadeFrom`..`fadeTo`.

O que **não se move**: as estrelas. Elas são geradas proceduralmente, mas em posições fixas e sem cintilação.

Foi uma troca consciente por um céu **muito mais simples e mais barato**. Se o grupo preferir recuperar o movimento interno, a versão anterior — nuvens analíticas de cinco discos distribuídas pelo ângulo de ouro, antes dela duas camadas de fBm derivando em velocidades opostas, estrelas cintilando com fase individual, nebulosa — existia e está no histórico do `git` desta etapa.

---

## Decisões de projeto

- **Duas esferas separadas, e não um shader único com um uniform de mistura.** Com dois shaders, cada um fica pequeno e com um único assunto, que é exatamente o que torna o código defensável em voz alta. E um fragmento diurno nunca paga pelo campo de estrelas que não aparece: o shader da noite simplesmente não está em execução durante o dia.

- **Céu procedural, não panorama equirretangular.** O repositório tem `assets/textures/skybox/*.jpg`, e usá-los seria mais simples ainda. Mas o céu procedural é o que permite as duas cúpulas compartilharem o mesmo gradiente controlado por config e casarem com as cores da iluminação, e mantém tudo em ~40 linhas de GLSL que o grupo consegue explicar.

- **`build/jsm/objects/Sky.js` foi descartado.** É o céu de Preetham, procedural e bonito, mas é um modelo de espalhamento atmosférico grande, **não tem modo noite**, e colide frontalmente com a exigência de o código ser de entendimento do grupo.

- **Sol e lua dentro dos shaders, não como billboards.** Dois objetos a menos na cena, duas `PlaneGeometry` a menos, dois `lookAt` por quadro a menos, e nenhum material extra. O preço está na seção [O custo de não ter corpos separados](#o-custo-de-não-ter-corpos-separados).

- **Nada de `THREE.Timer`.** O módulo não tem acumulador de tempo e não chama `Timer.update()`. Isso evita a armadilha que o [`torchSystem.js`](torchSystem.md) teve que contornar: `Timer.update()` move `_previousTime`, então um segundo chamador por quadro encurta o `delta` de todo mundo.

---

## Imports (linhas 1-2)

```js
import * as THREE from 'three';
import { SHADERS } from '../config.js';
```

`'three'` é um *bare specifier* resolvido pelo import map do `index.html`, não pelo sistema de arquivos — não há bundler neste projeto. Todo número ajustável vive em `SHADERS.sky`; o módulo não guarda constante solta nenhuma.

---

## `COMMON_GLSL` (linhas 4-15)

```js
const COMMON_GLSL = `
   varying vec3 vDirection;
```

Este não é um conceito de GLSL — é invenção nossa. **GLSL ES não tem módulos, nem bibliotecas, nem `#include` de usuário**: um shader é um único texto monolítico. Mas `body` é usada pelas duas cúpulas, e a única forma de reuso disponível é concatenação de string, que é literalmente o que o construtor faz:

```js
         fragmentShader: COMMON_GLSL + DAY_FRAGMENT_SHADER,
```

A GPU nunca vê duas partes; vê um texto só. Daí duas consequências:

- **a ordem importa**, porque GLSL exige declarar antes de usar e não faz *forward declaration* automática — `COMMON_GLSL` tem que vir primeiro, senão `body` é desconhecida dentro de `main`;
- **`varying vec3 vDirection` aparece duas vezes** no arquivo, aqui e no `VERTEX_SHADER`, e isso está certo. Vertex e fragment são duas compilações separadas que depois são *linkadas* num *program*; cada uma precisa da sua declaração, e o linker confere que nome e tipo batem.

Os `#include <tonemapping_fragment>` que aparecem adiante, por outro lado, **são** reais — mas não são do driver: são do three. O `WebGLProgram` substitui cada um pelo trecho correspondente do `ShaderChunk` antes de enviar o texto à GPU.

E o bloco contém só o que o nome promete: o `varying` e `body`. O `hash31` morava aqui e foi movido para o shader da noite, que é o único a chamá-lo — função não chamada não custa nada em execução, mas um bloco chamado "comum" com um terço de conteúdo não compartilhado custa na leitura.

### `body` (linhas 7-14)

```js
   float body(vec3 direction, vec3 towards, float radius, float glow) {
      float chord = length(direction - towards);

      float disc = 1.0 - smoothstep(radius * 0.88, radius, chord);
      float halo = pow(max(1.0 - chord / (radius * 2.4), 0.0), 2.5) * glow;

      return disc + halo;
   }
```

É o sol e a lua inteiros, em seis linhas. Recebe a direção do fragmento, a direção do corpo, o raio e a força do halo, e devolve um escalar que o shader multiplica pela cor.

O ponto fino é **por que a comparação é por corda, e não por cosseno**. O reflexo seria usar `dot(direction, towards)`, que para vetores unitários dá o cosseno do ângulo entre eles. O problema é a escala: o raio angular do sol é 0,045 rad, e `cos(0,045) = 0,998987`. Um `smoothstep` cujas duas bordas ficam a cinco dígitos decimais de distância de 1,0 gasta toda a mantissa do `float` na parte que não interessa, e a borda do disco começa a serrilhar.

A corda resolve isso de graça. Entre dois vetores unitários separados por um ângulo θ, a distância euclidiana vale exatamente `2·sen(θ/2)` — que para ângulos pequenos é praticamente θ. Então `length(direction - towards)` é, em todos os efeitos, o ângulo em radianos, bem condicionado e centrado perto de zero em vez de perto de um.

- `disc` é o corpo sólido: 1,0 no centro, caindo a 0 na borda, com os últimos 12% do raio como transição para não serrilhar.
- `halo` é o brilho ao redor, estendido a 2,4 vezes o raio. Esse 2,4 não é arbitrário: é `1 / discEdge` da versão com billboard, onde o halo ia do disco até a borda do *quad*. Com ele, no exato limite do disco o halo contribui `pow(0.5833, 2.5) ≈ 0,26 · glow` — o mesmo valor da versão anterior, então a aparência do contorno foi preservada na troca.

O resultado é somado, não misturado, porque o billboard antigo usava `AdditiveBlending`. Dentro do disco a soma satura para branco, que é o que se espera de olhar para o sol.

---

## `VERTEX_SHADER` (linhas 17-24)

```js
   void main() {
      vDirection = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
   }
```

A obrigação de um vertex shader é uma só: escrever `gl_Position`, a posição do vértice em *clip space*. A cadeia é a de sempre — `position` está em espaço do objeto, `modelViewMatrix` leva ao espaço da câmera, `projectionMatrix` aplica a perspectiva.

Nem `position` nem as matrizes são declaradas aqui: o three injeta um prólogo em todo shader de `ShaderMaterial`, com os *attributes* da geometria e as matrizes da câmera.

A primeira linha é o que o shader faz de útil além da obrigação. A esfera é construída **centrada na origem**, então o vetor posição de um vértice *é*, a menos de escala, a direção em que ele aponta; `normalize` tira o raio e sobra direção pura. Nenhuma trigonometria, nenhum uniform.

Entre o vertex e o fragment, o **rasterizador interpola**: os 1225 vértices da esfera (48×24 segmentos) viram ~2 milhões de fragmentos, e para cada pixel dentro de um triângulo o hardware mistura os `vDirection` dos três vértices. Esse fator de ~1600 entre as duas etapas é a razão de toda a otimização deste arquivo estar no fragment.

Vale notar a **dependência escondida** entre esta linha e o `update()`: o centro da esfera é a origem do objeto, não o olho. Os dois coincidem porque `update()` crava a cúpula na câmera todo quadro. Sem isso apareceria paralaxe — o céu escorregaria conforme o jogador andasse pelo pátio. É também por isso que o shader não precisa de `cameraPosition`.

---

## `DAY_FRAGMENT_SHADER` (linhas 26-51)

### Uniforms (linhas 27-33)

```js
   uniform vec3 uHorizonColor;
   uniform vec3 uZenithColor;
   uniform vec3 uSunDirection;
   uniform vec3 uSunColor;
   uniform float uSunRadius;
   uniform float uSunGlow;
   uniform float uSunOpacity;
```

Sete, e três deles mudam por quadro: direção, opacidade e nada mais. `uSunRadius` e `uSunGlow` são escritos uma vez no construtor e nunca mais.

### Gradiente

```js
      vec3 direction = normalize(vDirection);
      float height = clamp(direction.y, 0.0, 1.0);

      vec3 color = mix(uHorizonColor, uZenithColor, pow(height, 0.55));
```

O `normalize` aparece **de novo**, e não é redundância. Interpolar entre vetores unitários dá um ponto da corda, mais curto que o raio: medido para a tesselação de 48×24, o vetor encurta 0,214% no meio de uma aresta e 0,380% no centro de um triângulo. Para o gradiente isso é desprezível, mas `direction` também alimenta a comparação de raio do `body`, onde um erro absoluto de 0,0038 já é visível numa borda — e sai mais barato um `normalize` por fragmento do que subir `segments`.

`direction` é unitário, então `direction.y = sen(elevação)`, de −1 no nadir a +1 no zênite. O `clamp` corta a metade negativa — e **não é cosmético**: a cúpula é uma esfera inteira desenhada com `side: THREE.BackSide`, então o hemisfério de baixo também é visível, e em GLSL `pow(x, y)` é **undefined para x < 0**. Sem o clamp, metade da cúpula renderizaria lixo dependente de driver. O efeito colateral é que todo o hemisfério inferior fica chapado em `uHorizonColor`, o que é aceitável porque a água de 1500×1500 e o terreno cobrem essa metade.

O expoente `0.55` distorce a interpolação de propósito. Com expoente menor que 1 os valores baixos sobem: a 30° de elevação `y = 0,5`, mas `0,5^0,55 ≈ 0,68`, ou seja já 68% do caminho até a cor do zênite. O efeito é **comprimir o pálido numa faixa fina rente ao horizonte** em vez de deixá-lo subir metade do céu — que é como a atmosfera de verdade se comporta, porque olhar para o horizonte atravessa muito mais ar e o espalhamento lava o azul.

### O sol

```js
      color += uSunColor * body(direction, uSunDirection, uSunRadius, uSunGlow) * uSunOpacity;

      float alignment = max(dot(direction, uSunDirection), 0.0);
      color += uSunColor * pow(alignment, 4.0) * 0.08;
```

Duas contribuições com papéis distintos. A primeira é o **corpo**: disco mais halo próximo, apagado pela banda de horizonte via `uSunOpacity`.

A segunda é o **espalhamento atmosférico largo**. `pow(alignment, 4.0)` cai à metade a uns 60° do sol, ou seja cobre um quadrante inteiro do céu com um banho quente de 8%. É o que faz a região em volta do sol esquentar quando ele desce, e ele **não** é multiplicado por `uSunOpacity`: o brilho no céu persiste um instante depois de o disco desaparecer, que é o comportamento certo para um crepúsculo.

### Saída e color space

```js
      gl_FragColor = vec4(color, 1.0);

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
```

Estes dois `#include` são **obrigatórios e fáceis de esquecer**. `ShaderMaterial` não os insere sozinho, ao contrário dos materiais embutidos do three. Sem eles o céu sairia em espaço linear enquanto o resto da cena passa pela conversão para sRGB, e o resultado é um céu visivelmente mais escuro e dessaturado que tudo em volta — um bug que aparece como "escolhi a cor errada no config" e manda a pessoa ajustar o número errado por meia hora.

---

## `NIGHT_FRAGMENT_SHADER` (linhas 53-98)

Mesma estrutura, mais quatro uniforms: `uOpacity`, que é o alfa da cúpula inteira, e os três parâmetros do campo de estrelas.

### `hash31` (linhas 66-70)

```js
   float hash31(vec3 p) {
      vec3 p3 = fract(p * 0.1031);
      p3 += dot(p3, p3.zyx + 31.32);
      return fract((p3.x + p3.y) * p3.z);
   }
```

Ruído pseudoaleatório de três entradas para uma saída. Fica aqui, e não no `COMMON_GLSL`, porque só o campo de estrelas o chama — o shader do dia não o carrega.

A versão clássica deste hash multiplica por um vetor grande e tira o `fract` de um `sin` — e `sin` de argumento gigante é justamente onde drivers divergem, porque a precisão do seno se degrada longe da origem e cada fabricante degrada de um jeito diferente. Esta variante **não usa `sin` nenhum**: só `fract`, `dot` e multiplicação.

O requisito aqui não é qualidade estatística, é **determinismo**: a mesma célula do céu tem que devolver o mesmo número em qualquer máquina, ou as estrelas aparecem em lugares diferentes na banca e no laptop de quem escreveu.

### `starField` (linhas 72-81)

```js
   float starField(vec3 direction) {
      vec3 p = direction * uStarDensity;

      float present = step(1.0 - uStarCoverage, hash31(floor(p)));

      float distanceToCentre = length(fract(p) - 0.5);
      float core = 1.0 - smoothstep(0.0, uStarSize, distanceToCentre);

      return present * core;
   }
```

A técnica é **grade de células**, que é como se faz campo de estrelas sem guardar lista nenhuma. Multiplicar a direção por `uStarDensity` (110) divide a esfera numa grade; `floor(p)` dá o índice da célula e `fract(p)` dá a posição dentro dela.

- `present` decide se aquela célula tem estrela: o hash do índice é um número fixo em [0,1), e `step` o compara com `1 - uStarCoverage`. Com `starCoverage: 0.055`, 5,5% das células passam. A esfera visível cruza cerca de `4π·110² ≈ 152 mil` células, o que dá ~8000 estrelas.
- `core` desenha a estrela: distância ao centro da célula, invertida por `smoothstep`. Com uma célula abrangendo `1/110` rad (~0,52°), `starSize: 0.18` dá cerca de 1,7 pixel a 1080p com FOV de 60° — pequeno o bastante para ler como estrela, grande o bastante para não serrilhar e piscar.

Note que a estrela fica sempre no **centro** da célula, não num ponto sorteado dentro dela. Isso deixa um padrão de grade levemente perceptível se você procurar, e foi aceito: sortear a posição custaria mais dois hashes por fragmento, e a 0,52° de célula a regularidade não se lê.

### `main` (linhas 83-97)

```js
      color += vec3(starField(direction) * smoothstep(0.02, 0.25, direction.y));

      color += uMoonColor * body(direction, uMoonDirection, uMoonRadius, uMoonGlow) * uMoonOpacity;
```

As estrelas apagam perto do horizonte pelo `smoothstep(0.02, 0.25, direction.y)`, usando `direction.y` **cru**, sem passar pelo `height`. Ali o clamp seria inútil, porque `smoothstep` já devolve 0 abaixo da borda inferior — quem precisa do clamp é o `pow`, não o `smoothstep`.

A lua usa a mesma função `body` do sol, com a sua própria direção, raio e halo.

```js
      gl_FragColor = vec4(color, uOpacity);
```

A diferença estrutural em relação ao dia: a cúpula noturna é **transparente**, e `uOpacity` é o que faz o cruzamento. O material tem `transparent: true` e `renderOrder = -1` contra o `-2` do dia, então a noite é composta **por cima** do dia. Toda a transição dia/noite é esta linha.

---

## `chordRadius` (linhas 100-102)

```js
function chordRadius(angularRadius) {
   return 2 * Math.sin(angularRadius / 2);
}
```

Converte o raio angular do config no raio de corda que o `body` compara, pela identidade `corda = 2·sen(θ/2)`. Chamada duas vezes no construtor e nunca mais.

A conversão foi verificada contra a versão com billboard, que dimensionava o *quad* por `distance * tan(angularRadius)`: os dois caminhos dão **2,5783°** para o sol e **2,8648°** para a lua, com erro de 0,0e+0 rad. O tamanho aparente dos corpos é idêntico ao da versão anterior.

---

## `bodyDirection` (linhas 104-113)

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

Interpola elevação e azimute linearmente ao longo da fase e converte de esférico para cartesiano. Escreve num `target` recebido de fora em vez de devolver um `Vector3` novo, para não alocar duas vezes por quadro.

A escolha de **interpolar os ângulos, e não os vetores**, é o que mantém o movimento uniforme: `lerp` entre dois vetores unitários passaria por dentro da esfera e aceleraria no meio do arco.

Os arcos foram verificados ponta a ponta contra o `config.js`, com erro menor que 1e-9 nas seis extremidades, e ao longo de 2000 passos o sol **só desce** (zero subidas) com passo máximo de 1,66e-3 entre quadros consecutivos — sem salto.

---

## `SkyDome`: construtor (linhas 116-173)

Monta as duas malhas. Os pontos que não são óbvios:

- **`side: THREE.BackSide`** nas duas. A câmera está *dentro* da esfera, então é a face interna que precisa ser desenhada.

- **`depthWrite: false`** nas duas. O céu não deve escrever no *depth buffer*, ou passaria a ocluir geometria legítima por estar a 900 unidades.

- **`frustumCulled = false`** nas duas. A esfera tem 900 de raio e segue a câmera; o teste de *frustum* do three só gastaria tempo para sempre responder "visível".

- **`renderOrder = -2` para o dia e `-1` para a noite**, nessa ordem, porque a noite é transparente e tem que ser composta depois.

- **A esfera da noite tem raio `sky.radius * 0.995`**, ligeiramente menor. Se as duas tivessem o mesmo raio, as faces coincidiriam e o *z-fighting* apareceria como manchas piscando na transição. Meio por cento a menos resolve sem efeito visual, já que ambas estão longe demais para a diferença se ler.

- **`this.night.visible = false`** de saída: o jogo começa de dia.

- **`uSunColor` vem de `bodies.sun.color`**, não de uma cor separada no bloco `day`. Com o disco dentro do shader diurno, a mesma cor serve ao corpo e ao brilho atmosférico, e manter cor, raio angular e halo juntos em `bodies.sun` deixa um único lugar que define o sol.

---

## `setPhase` (linhas 175-191)

```js
   setPhase(nightFactor) {
      const night = THREE.MathUtils.clamp(nightFactor, 0, 1);
      const { bodies } = SHADERS.sky;
```

Único ponto de entrada da fase, chamado pelo `DayNightSystem` via `setPhaseListener`. O `clamp` é defensivo: o chamador já entrega `t²` em [0,1], mas um uniform com `NaN` apaga o céu inteiro de um jeito difícil de diagnosticar.

```js
      const sun = bodyDirection(bodies.sun, night, dayUniforms.uSunDirection.value);
      dayUniforms.uSunOpacity.value = THREE.MathUtils.smoothstep(sun.y, bodies.fadeFrom, bodies.fadeTo);
```

`bodyDirection` escreve **direto no `Vector3` do uniform**. Antes havia um campo `this.sunDirection` que recebia a direção e era copiado para o uniform logo depois — dois lugares guardando a mesma coisa, mantidos em sincronia por um `.copy()`. Como `Vector3.set` devolve o próprio vetor, o `const sun` sai de graça como apelido curto para ler o `.y` na linha seguinte.

A banda `fadeFrom = -0.05` até `fadeTo = 0.10` desvanece o corpo ao encostar no horizonte, em termos do `y` da direção — cerca de −2,9° a 5,7°. Ela desce **abaixo de zero** de propósito: nada na cena esconde um corpo na linha do horizonte, então o apagamento é o que tem de removê-lo, e deixá-lo afundar um pouco já fraco lê como extinção atmosférica em vez de um disco sendo desligado.

```js
      this.night.visible = night > 0.01;
      this.day.visible = night < 0.98;
```

Estes dois testes são **otimização de verdade, não arrumação**. Sem eles, as duas cúpulas sombreiam a tela cheia durante todo o jogo, e o fragment shader de uma delas está sempre produzindo cor que o blend vai descartar. Com eles, só uma das duas roda fora da janela de transição.

O limite de `0.98` no dia — e não `0.9`, que seria o bastante — existe porque o sol agora mora dentro da cúpula diurna. Em `night = 0.9` o disco ainda tem 47,7% de opacidade própria; cortar a cúpula ali apagaria o que resta dele de um quadro para o outro. Em `0.98` o salto residual fica abaixo do perceptível.

---

## `update` (linhas 193-196)

```js
   update(camera) {
      camera.getWorldPosition(this.day.position);
      this.night.position.copy(this.day.position);
   }
```

Quatro linhas, e são o que mantém a ilusão. As cúpulas são cravadas na posição da câmera todo quadro, então o céu nunca se aproxima: andar 50 metros pelo pátio não muda nada, porque o jogador está sempre no centro exato da esfera.

`getWorldPosition` em vez de `camera.position` porque a câmera pode estar dentro de um grupo pai, e o que importa é a posição no mundo.

Note que **não recebe `delta`**. Não há nada neste módulo que dependa de tempo decorrido — a fase vem de fora, por `setPhase`.

---

## `dispose` (linhas 198-205)

```js
   dispose() {
      this.scene.remove(this.day, this.night);

      for (const mesh of [this.day, this.night]) {
         mesh.geometry.dispose();
         mesh.material.dispose();
      }
   }
```

Remove da cena e libera geometria e material. Não é chamado no jogo — existe para o módulo ser testável e para não deixar vazamento se alguma hora o nível for recarregado.

---

## O custo de não ter corpos separados

Esta é a decisão mais discutível do arquivo, e os números estão medidos.

A cúpula noturna é composta **por cima** da diurna com alfa crescente. Como o disco do sol mora dentro da cúpula diurna, ele é progressivamente **encoberto** conforme a noite entra. O que sobra do brilho do sol na tela é a opacidade dele multiplicada por `(1 − night)`:

```
  night   elev    opacidade propria   o que chega na tela
   0.00   58.0         1.000                1.000
   0.25   42.3         1.000                0.750
   0.50   26.5         1.000                0.500
   0.80    7.6         1.000                0.200
   0.90    1.3         0.477                0.048
   1.00   -5.0         0.000                0.000
```

No pior ponto, a 3,2 s de um lapso de 4 s, **o sol está a 20% do brilho que teria como billboard**. O efeito é que ele não se põe: ele se dissolve no meio do céu. Quem conhece a versão anterior nota.

A **lua não perde nada**. Como billboard ela precisava de um fator `extraFade = night` próprio; dentro da cúpula noturna o alfa da própria cúpula faz exatamente esse papel, e a diferença medida entre as duas versões ao longo de toda a transição é 0,0e+0.

O que a troca rendeu, do lado diurno:

- **custo por fragmento: ~798 → ~55 operações** (−93,1%), contando a remoção das nuvens junto;
- **uniform vectors no fragment: 56 → 7** — o mínimo garantido em WebGL2 é 224, então os 56 nunca foram um problema aqui, mas a folga passou a ser grande;
- **objetos de céu na cena: 4 → 2**, e portanto até dois *draw calls* a menos, mais dois `lookAt` por quadro a menos.

Se o apagamento do poente incomodar, o caminho é trazer **só o sol** de volta como billboard e deixar a lua dentro da cúpula noturna, onde ela não paga nada.

---

## Integração: o que mudou fora deste arquivo

### `dayNightSystem.js`

Ganhou `onPhaseChange`, `setPhaseListener(listener)` e uma chamada ao fim de `_apply`. O listener é disparado imediatamente no registro, para o céu já nascer na fase correta em vez de esperar o primeiro quadro de transição.

### `main.js`

Uma linha de `import`, um `new SkyDome(scene)`, um `skyDome.setPhase(dusk)` dentro do listener e um `skyDome.update(cameraManager.getActiveCamera())` no laço.

### `config.js`

O bloco `SHADERS.sky`. Na promoção desta versão saíram as chaves que ninguém mais lê — `cloudCount`, `day.cloudColor`, `day.cloudCover`, `day.sunColor`, `night.moonColor`, `bodies.distance` e `bodies.discEdge` — e o comentário do bloco `bodies` foi reescrito, porque o anterior afirmava que os corpos eram billboards separados e explicava por que **tinham** que ser.

---

## Verificação feita

Nada foi executado em navegador. O que foi verificado, e como:

- **Uniforms cruzados nos dois sentidos**: todo `uniform` declarado no GLSL tem valor no JS e todo valor no JS é usado pelo GLSL — 7/7 no dia e 11/11 na noite.
- **Balanceamento** de chaves, parênteses e colchetes em cada bloco GLSL, ignorando comentários.
- **Varyings** sem duplicação e coerentes entre vertex e fragment.
- **Instanciação real** contra o `build/three.module.js`: as duas cúpulas entram na cena, nenhum uniform fica com `value` nulo, `setPhase` + `update` rodam de 0 a 1 em 2000 passos sem exceção, `setPhase` aceita −3, 7 e `NaN` sem lançar, e `dispose` limpa a cena.
- **Arcos conferidos contra o config** nas seis extremidades, com erro < 1e-9; monotonicidade do sol (zero subidas) e passo máximo de 1,66e-3 entre quadros.
- **Tamanho angular dos corpos** conferido contra a fórmula do billboard: erro 0,0e+0 rad.
- **Encurtamento da interpolação** do `vDirection` medido numericamente para a tesselação 48×24.
- **Regressão da última simplificação**: as duas versões do arquivo foram instanciadas lado a lado e comparadas ao longo de 2001 passos da transição, achatando todo uniform dos dois materiais mais a visibilidade das malhas em 20 grandezas observáveis. **Idênticas bit a bit**, incluindo `setPhase` fora de faixa (−5, −0,001, 0, 1, 1,001, 7).

O que **não** foi verificado, e só o navegador diz: se o `0.995` do raio noturno é suficiente em todas as placas, se a grade das estrelas se lê como padrão em telas maiores, e se o apagamento do sol descrito acima incomoda de fato em jogo.
