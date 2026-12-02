# `waterSurface.js` — explicação linha a linha

Arquivo: [`T3/js/shaders/waterSurface.js`](../js/shaders/waterSurface.js)

Segundo dos shaders da Etapa 3: a **água** do fosso, que o enunciado pede como "um material de água em volta do castelo". O critério de avaliação ali é **qualidade visual**, e o enunciado diz explicitamente que "detalhes de implementação interna do código não serão questionados".

Isso define a estratégia: usar o `Water` reflexivo dos *addons* do three que já vem neste repositório ([`build/jsm/objects/Water.js`](../../build/jsm/objects/Water.js)), e gastar o esforço em **dimensionar e integrar** em vez de reimplementar um shader de água. O módulo tem 154 linhas e nenhuma linha de GLSL própria.

Visualmente ele substitui o plano de chão recolorido que o [`environment.js`](environment.md) montava como *placeholder*. Esse plano continua na cena como piso de colisão invisível — ver o construtor.

---

## Como o shader funciona

Este é o parágrafo que o grupo precisa conseguir dizer na apresentação, já que o enunciado cobra "o correto entendimento de como eles são utilizados no trabalho".

A cada frame, **antes de a água ser desenhada**, ela renderiza a cena inteira uma segunda vez, a partir de uma câmera espelhada em relação ao plano d'água, para um alvo fora de tela de 512×512. O fragment shader então amostra essa textura de reflexão, deslocando a consulta por uma normal lida de um *normal map* que rola — e é esse deslocamento que entorta a reflexão em ondulações. Por fim mistura o resultado com uma cor de água chapada usando um termo de **Fresnel**, de modo que a superfície é quase toda reflexo em ângulos rasantes e quase toda cor própria quando olhada de cima para baixo.

Três consequências práticas disso, que valem saber antes de qualquer pergunta:

- **custa uma segunda passada de render por frame** — castelo, as duas cúpulas de céu, inimigos, tudo é desenhado de novo em 512×512. É o botão de custo do arquivo, e está em `SHADERS.water.textureSize`.
- o `Water` se protege de recursão infinita: no começo da passada de reflexão ele faz `scope.visible = false`, desliga `renderer.xr` e congela `shadowMap.autoUpdate`, restaurando tudo no fim.
- o material dele é declarado com `lights: true` e inclui os trechos `<shadowmap_pars_vertex>` e `<shadowmap_pars_fragment>`, chamando `getShadowMask()`. Ou seja: **a água participa da iluminação da cena e recebe sombra**, o que importa quando as ~20 tochas da fase 4 entrarem e o shader dela for recompilado junto com todos os outros.

---

## Decisões de projeto

- **O `Water` do `build/jsm`, não o de `assets/shaders/`.** O repositório tem duas cópias. A de `assets/shaders/Water.js` importa `RGBFormat`, que foi removido das versões modernas do three e **não existe** no `build/three.module.js` deste repositório — ela quebraria no `import`. A de `build/jsm/objects/` está em sincronia com o build (importa `HalfFloatType`, por exemplo).

- **Escrever um shader de água próprio foi descartado.** Seria defensável para o skybox, onde o enunciado exige entendimento do código; aqui ele diz o contrário, e reflexão planar com render target é bastante trabalho para um critério que é só qualidade visual.

- **O plano vai direto na `scene`, nunca no grupo `castle` ou `environment`.** `CollisionSystem.registerGroup` só é chamado nesses dois, então uma água adicionada aqui não tem como virar sólido e começar a parar dardos no ar.

- **O plano antigo é escondido, não removido.** Ele continua sendo o piso de colisão (`registerFloor` em `main.js`) e o `rescuePlayerFromMoat` depende dele. Conferido no three: `Box3.expandByObject` percorre os filhos sem consultar `visible`, então esconder o plano **não** afeta a caixa que a colisão calcula.

- **O `environment.js` não foi tocado.** O `createWater()` de lá continua recolorindo um plano que ninguém vê. Custa nada, e mantém um *fallback* coerente se este módulo for desligado algum dia.

- **A água segue o sol da *luz*, não o sol *visível*.** Esta é a diferença sutil em relação ao [`skyDome.js`](skyDome.md), e é deliberada — está explicada na seção do `setPhase`.

---

## Imports (linhas 1-3)

```js
import * as THREE from 'three';
import { Water } from '../../../build/jsm/objects/Water.js';
import { ENVIRONMENT, SHADERS } from '../config.js';
```

Três níveis acima para sair de `T3/js/shaders/` até a raiz do repositório — o mesmo padrão que o [`modelLoader.js`](modelLoader.md) usa para o `OBJLoader` e o [`csgTools.js`](csgTools.md) para o `CSGMesh`.

`ENVIRONMENT` entra só por `waterY`, para a água ficar exatamente na altura que o resto do ambiente já assume. `SHADERS` traz todo o resto; como no céu, **nenhuma constante numérica mora neste arquivo**.

## Construtor (linhas 29-99)

### Rampa de cores (linhas 40-48)

```js
      this.dayWater = new THREE.Color(water.day.waterColor);
      this.nightWater = new THREE.Color(water.night.waterColor);
      this.daySun = new THREE.Color(water.day.sunColor);
      this.nightSun = new THREE.Color(water.night.sunColor);
```

Os quatro extremos da interpolação dia/noite, construídos uma vez no construtor porque `setPhase` roda a cada mudança de hora e não deve alocar `Color` nova toda vez.

A água tem **par de cores próprio** em vez de ler o de `LIGHTING`. Dois motivos: a cor da água é escolha artística (um fosso é mais escuro e mais esverdeado que o céu que ele reflete), e manter separado garante que retocar a água nunca mexe na iluminação da cena, que é responsabilidade de outro integrante.

### Normal map (linhas 50-56)

```js
      const normals = new THREE.TextureLoader().load(water.normalMapUrl, (texture) => {
         texture.wrapS = THREE.RepeatWrapping;
         texture.wrapT = THREE.RepeatWrapping;
      });
```

O *wrapping* tem que ser `RepeatWrapping` porque o shader amostra a textura muitas vezes ao longo do plano; com o padrão (`ClampToEdgeWrapping`) só a primeira repetição teria padrão e o resto seria a borda esticada.

E tem que ser setado **no callback**, não no objeto devolvido: o `TextureLoader.load` é assíncrono, devolve uma `Texture` vazia de imediato e só preenche a imagem depois. O callback é o ponto em que a textura está realmente pronta.

A URL (`../assets/textures/NormalMapping/waternormals.jpg`) é relativa ao **documento**, `T3/T3.html`, não ao módulo — é a mesma convenção que `ENEMY.types.*.modelPath` já usa.

### Construção do `Water` (linhas 58-67)

```js
      this.water = new Water(new THREE.PlaneGeometry(water.size, water.size), {
         textureWidth: water.textureSize,
         textureHeight: water.textureSize,
         waterNormals: normals,
         sunDirection: new THREE.Vector3(0, 1, 0),
         sunColor: water.day.sunColor,
         waterColor: water.day.waterColor,
         distortionScale: water.distortionScale,
         fog: false,
      });
```

O `sunDirection` inicial é um vetor qualquer apontando para cima — ele é sobrescrito pela primeira chamada a `setPhase`, que acontece ainda no `main.js`, antes do primeiro frame.

`sunColor` e `waterColor` entram com os valores do dia porque o jogo começa às 10:00. O `Water` converte essas strings em `Color` próprias e as guarda nos uniforms, que é o que `setPhase` depois interpola no lugar.

`fog: false` porque a cena não tem névoa; se alguém adicionar, essa é a chave a trocar.

### Orientação e altura (linhas 69-72)

```js
      this.water.rotation.x = -Math.PI / 2;
      this.water.position.y = ENVIRONMENT.waterY;
```

`PlaneGeometry` nasce no plano XY, de pé; a água é horizontal, daí o quarto de volta em X. A altura vem de `ENVIRONMENT.waterY` (−1,5), a mesma que o plano *placeholder* já ocupava — não é número novo, é o número que já existia.

### Sombra (linhas 74-78)

```js
      this.water.receiveShadow = true;
```

Vale porque o shader do `Water` chama `getShadowMask()` e inclui os trechos de shadowmap que dão suporte a isso. A sombra do castelo cai de fato no fosso — mas só dentro de `LIGHTING.shadowExtent` (60) em torno da origem, que é exatamente onde o castelo está. Mais longe, a água fica sem sombra, o que não se nota porque lá não há nada projetando.

### `rippleScale` (linhas 80-83)

```js
      this.water.material.uniforms.size.value = water.rippleScale;
```

Não é opção de construtor, então tem que ser enfiado depois. E é **o valor mais importante de acertar neste arquivo**.

O shader amostra o normal map como `worldXZ * size / 103`, ou seja, o padrão se repete a cada `103 / size` metros. O exemplo do repositório ([`examples/exampleShaderWater.js`](../../examples/exampleShaderWater.js)) deixa em `1.0`, que dá uma repetição a cada **103 m** — correto para o oceano de 10000×10000 dele, e desastroso aqui: um fosso de poucos metros de largura caberia inteiro dentro de meia onda, a normal seria praticamente constante e a água pareceria vidro.

Os números, calculados:

```
  size=  1  ->  repete a cada 103.00 m
  size= 10  ->  repete a cada  10.30 m
  size= 28  ->  repete a cada   3.68 m
  size= 60  ->  repete a cada   1.72 m
```

`28` dá repetição a cada ~3,7 m, que é tamanho de ondulação na escala em que o jogador realmente vê a água.

### Inserção na cena e o plano escondido (linhas 85-98)

```js
      scene.add(this.water);

      groundPlane.visible = false;
```

Direto na `scene`, pelo motivo da seção de decisões: `registerGroup` só é chamado em `castle` e `environment`, então a água nunca entra na lista de sólidos.

O `groundPlane.visible = false` é obrigatório, não cosmético: os dois planos estão exatamente em `y = −1,5` e brigariam por profundidade (*z-fighting*) em cada pixel. Esconder um resolve, e como `Box3.expandByObject` não olha `visible`, o `registerFloor(groundPlane)` que o `main.js` faz logo depois continua produzindo a mesma caixa de colisão.

## `setPhase` (linhas 101-122)

```js
   setPhase(nightFactor, sunPosition) {
      const night = Math.min(1, Math.max(0, nightFactor));
      const uniforms = this.water.material.uniforms;

      uniforms.sunDirection.value.copy(sunPosition).normalize();
      uniforms.waterColor.value.copy(this.dayWater).lerp(this.nightWater, night);
      uniforms.sunColor.value.copy(this.daySun).lerp(this.nightSun, night);
   }
```

Chamado pelo `DayNightSystem` quando a hora muda, pelo **mesmo listener** que dirige o céu — ver a seção de integração.

O ponto que merece atenção é **qual sol cada módulo segue**:

- o [`skyDome.js`](skyDome.md) usa trajetórias próprias, porque o sol dele é um **objeto visível** que precisa se pôr no horizonte;
- a água usa a posição real da **luz direcional**, porque o sol dela é um fenômeno de **iluminação**: o brilho especular nas ondulações tem que vir de onde a luz de fato está. E a luz, por projeto, fica alta mesmo às 18:00 para as sombras continuarem legíveis — então a água mantém um reflexo plausível de luar em vez de ficar chapada.

Os três uniforms são mutados no lugar (`.copy().lerp()` sobre a `Color` que já está lá, `.copy().normalize()` sobre o `Vector3`), nunca substituídos por objetos novos: trocar a referência de um uniform funciona, mas alocar a cada mudança de fase é desnecessário.

## `update` (linhas 124-137)

```js
   update(delta) {
      this.water.material.uniforms.time.value += delta * SHADERS.water.flowSpeed;
   }
```

Uma linha, e ela corrige um defeito do exemplo em que se baseia. O [`exampleShaderWater.js`](../../examples/exampleShaderWater.js) faz `uniforms['time'].value += 0.01` uma vez por frame, o que é **dependente da taxa de quadros**: a mesma água corre quase duas vezes e meia mais rápido num monitor de 144 Hz do que num de 60 Hz. Integrar o `delta` do frame transforma a velocidade numa grandeza de verdade, em unidades por segundo.

Com `flowSpeed = 0.6` e `rippleScale = 28`, a camada de ruído dominante deriva a **0,13 m/s**. Um fosso é água parada, não um rio — o valor foi escolhido por essa conta, não por tentativa.

Note que, como o `skyDome`, este módulo **não toca no `THREE.Timer` compartilhado**; ele só consome o `delta` que recebe.

## `dispose` (linhas 139-153)

```js
   dispose() {
      this.scene.remove(this.water);
      this.water.geometry.dispose();
      this.water.material.dispose();
      this.groundPlane.visible = true;
   }
```

Libera o que dá, e devolve o plano *placeholder* à visibilidade.

Há uma lacuna honesta aqui: o `Water` guarda o `WebGLRenderTarget` da reflexão numa closure e **nunca o expõe**, então não existe como liberá-lo de fora. Nada no jogo chama este método hoje, então o vazamento é teórico — mas é bom saber antes de alguém começar a criar e destruir água em tempo de execução.

---

## Integração: o que mudou fora deste arquivo

### `main.js`

Um `import`, um construtor, a linha no laço de render, e uma reorganização pequena mas necessária.

A reorganização: a chamada a `dayNightSystem.setPhaseListener(...)` **desceu** no arquivo. Ela ficava logo depois da criação dos sistemas, mas a água precisa ser construída **depois** de `buildEnvironment` (é ele que monta o plano que ela esconde), e o `DayNightSystem` só tem um slot de listener. A solução foi mover a inscrição para depois das duas construções e fazer um listener só dirigir os dois:

```js
dayNightSystem.setPhaseListener((dusk, sunPosition) => {
   skyDome.setPhase(dusk);
   waterSurface.setPhase(dusk, sunPosition);
});
```

É também onde o segundo argumento do listener, que a fase 1 deixou na assinatura sem usar, finalmente ganha um consumidor.

### `config.js`

O bloco `SHADERS.water` novo, ao lado de `SHADERS.sky`. Nenhum bloco existente foi tocado.

### `environment.js`, `collisionSystem.js`, `sceneSetup.js`

Nada. O plano continua sendo criado, posicionado, recolorido e registrado como piso exatamente como antes.

---

## Verificação feita

Como não há GLSL próprio aqui, a verificação é de integração — que é onde um módulo assim costuma quebrar em silêncio.

- **Sintaxe** dos três arquivos tocados, como ES module: OK.
- **Todo uniform que o módulo escreve existe no `Water`.** Os cinco (`size`, `time`, `sunDirection`, `waterColor`, `sunColor`) foram conferidos contra a lista real extraída de `build/jsm/objects/Water.js`. Um nome errado aqui não daria erro nenhum — escreveria numa propriedade inexistente e a água simplesmente ignoraria o ajuste.
- **Toda opção passada ao construtor é reconhecida pelo `Water`.** As oito foram conferidas contra os `options.X !== undefined` do próprio arquivo. Mesma armadilha: uma opção com nome errado é silenciosamente ignorada e o valor padrão prevalece.
- **Todas as chaves de `SHADERS.water` lidas pelo módulo existem**, e nenhuma chave definida no config ficou sem uso. Esse teste foi feito **avaliando o literal do config de verdade** (ele só tem números e strings), não por regex — a primeira tentativa por regex deu dez falsos positivos ao confundir `this.water.geometry` com uma chave de configuração.
- **Os dois caminhos resolvem**: o `import` do `Water` (relativo ao módulo) e a URL do normal map (relativa ao documento `T3.html`). São resolvidos contra bases diferentes, o que é exatamente o tipo de coisa que se erra.
- **As restrições geométricas**: meia-extensão da água (750) < raio do domo (900) < `CAMERA.far` (1000). Se a primeira falhasse, a borda distante da água apareceria para fora do horizonte; se a segunda falhasse, a cúpula seria recortada.
- **`Box3.expandByObject` ignora `visible`**, conferido no `build/three.core.js` — é o que garante que esconder o plano não desliga o piso de colisão.

O que **não** foi verificado, e só o navegador dirá: a aparência, e o custo real da segunda passada de render. `rippleScale`, `flowSpeed` e `distortionScale` foram dimensionados por cálculo a partir das fórmulas do shader, não por observação:

```
  onda repete a cada 3.68 m, deriva 0.130 m/s
  distorcao da reflexao a 2 m: 0.361 UV | a 5 m: 0.145 | a 10 m: 0.073
```

O `distortionScale` merece um aviso: o termo no shader é `normal.xz * (0.001 + 1 / distância) * distortionScale`, então ele **cresce muito de perto**. O `3.7` do exemplo é calibrado para um oceano visto de longe e vira ruído nos 2–5 m de que o jogador olha um fosso; por isso aqui está em `1.8`. Se a água ainda parecer agitada demais na primeira execução, esse é o primeiro número a baixar.
