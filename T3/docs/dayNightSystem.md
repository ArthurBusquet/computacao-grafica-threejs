# `dayNightSystem.js` — explicação linha a linha

Arquivo: [`T2/js/systems/dayNightSystem.js`](../js/systems/dayNightSystem.js)

`DayNightSystem` controla toda a iluminação de cena ligada ao relógio do jogo: um sol/lua direcional que lança sombra, uma luz hemisférica ambiente e uma luz de preenchimento direcional sem sombra. A tecla `H` (`KEY_BINDINGS.toggleDayNight` em [`config.js`](../js/config.js)) alterna entre 10:00 e 18:00, mas não corta instantaneamente: anima um "time-lapse" ao longo de `LIGHTING.transitionDuration` segundos, movendo a luz num arco pelo céu, escurecendo gradualmente o fundo, e — por avisar o `EnemyManager` recebido no construtor — fazendo os inimigos desaparecerem/aparecerem conforme a noite realmente chega.

---

## Imports e constantes de módulo (linhas 1-16)

```js
import * as THREE from 'three';
import { LIGHTING } from '../config.js';

const DAY_SUN = new THREE.Color(LIGHTING.day.sunColor);
const NIGHT_SUN = new THREE.Color(LIGHTING.night.sunColor);
const DAY_SKY = new THREE.Color(LIGHTING.day.skyColor);
const NIGHT_SKY = new THREE.Color(LIGHTING.night.skyColor);
const DAY_HEMI_SKY = new THREE.Color(LIGHTING.day.hemiSky);
const NIGHT_HEMI_SKY = new THREE.Color(LIGHTING.night.hemiSky);
const DAY_HEMI_GROUND = new THREE.Color(LIGHTING.day.hemiGround);
const NIGHT_HEMI_GROUND = new THREE.Color(LIGHTING.night.hemiGround);
const DAY_FILL = new THREE.Color(LIGHTING.day.fillColor);
const NIGHT_FILL = new THREE.Color(LIGHTING.night.fillColor);

const SUN_POSITION = new THREE.Vector3();
const SKY_COLOR = new THREE.Color();
```

- `THREE`: usado para `Color`, `Vector3`, `DirectionalLight`, `HemisphereLight` e as funções utilitárias de `THREE.MathUtils`.
- `LIGHTING`: bloco de configuração de [`config.js`](../js/config.js) com os dois presets de iluminação — `LIGHTING.day` (10:00) e `LIGHTING.night` (18:00) — mais `transitionDuration`, `shadowMapSize` e `shadowExtent`. O comentário acima desse bloco em `config.js` já explica a escolha das elevações: altas o bastante para que as sombras não fiquem extremamente longas, por exigência do enunciado do trabalho.
- As dez constantes `DAY_*`/`NIGHT_*`: convertem, **uma única vez** (no carregamento do módulo, fora da classe), cada string de cor hexadecimal/`rgb(...)` do config para um `THREE.Color`. Isso é necessário porque `Color.lerp(outraCor, t)` (usado repetidamente em `_apply`) exige dois objetos `THREE.Color`, não strings — fazer essa conversão uma vez e reaproveitar evita recriar objetos `Color` a cada frame.
- `SUN_POSITION` e `SKY_COLOR`: dois objetos mutáveis reaproveitados a cada chamada de `_apply`/`sunPosition` (o mesmo padrão de "scratch vector/color reutilizado" documentado em [`docs/collisionSystem.md`](collisionSystem.md) para `PLAYER_BOX` etc.) — evita alocar um `Vector3`/`Color` novo a cada frame só para descartá-lo imediatamente depois de copiar o resultado para o lugar definitivo.

## Comentário da classe (linhas 18-24)

```js
/**
 * One shadow-casting directional light (the sun at 10:00, the moon at
 * 18:00), a hemisphere ambient, and a second directional from roughly the
 * opposite direction that does not cast shadows. 'H' eases between the two
 * over LIGHTING.transitionDuration seconds: the light travels along the
 * arc, the sky darkens, and enemies fade in only as night arrives.
 */
```

Resume a composição de luzes (uma luz principal com sombra, uma ambiente hemisférica, e uma segunda direcional de preenchimento sem sombra) e o comportamento da tecla `H`: a transição é gradual (um *ease*, não um corte), e os inimigos só aparecem conforme a noite de fato se instala — não no instante em que a tecla é pressionada.

## Construtor (linhas 30-73)

```js
export class DayNightSystem {
   /**
    * @param {THREE.Scene} scene
    * @param {import('./enemyManager.js').EnemyManager} enemyManager
    */
   constructor(scene, enemyManager) {
      this.scene = scene;
      this.enemyManager = enemyManager;

      /** 0 = 10:00, 1 = 18:00. Starts at morning. */
      this.t = 0;
      this.target = 0;
```

Recebido em `main.js` como `new DayNightSystem(scene, enemyManager)`:

- `this.scene`: usado para adicionar as luzes e definir `scene.background`.
- `this.enemyManager`: guardado para ser avisado a cada frame do quão "noturno" o momento atual é (`setNightFactor`, chamado em `_apply`) — é assim que `EnemyManager` sabe quando revelar/ocultar os inimigos (ver `enemyManager.js`, `setNightFactor`/`_applyOpacity`, que usa esse fator para controlar opacidade e intensidade da luz pontual de cada inimigo).
- `this.t`: a fase atual da transição, de `0` (10:00, totalmente dia) a `1` (18:00, totalmente noite). O comentário já documenta esse mapeamento. Começa em `0` — o jogo sempre inicia de manhã.
- `this.target`: para onde `this.t` está indo. Enquanto `this.t !== this.target`, `update()` continua avançando a transição a cada frame; quando eles se igualam, a transição parou (seja porque chegou ao destino, seja porque nunca havia saído dele).

```js
      this.sun = new THREE.DirectionalLight(DAY_SUN, LIGHTING.day.sunIntensity);
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(LIGHTING.shadowMapSize, LIGHTING.shadowMapSize);
      this.sun.shadow.camera.near = 0.5;
      this.sun.shadow.camera.far = 140;
      this.sun.shadow.camera.left = -LIGHTING.shadowExtent;
      this.sun.shadow.camera.right = LIGHTING.shadowExtent;
      this.sun.shadow.camera.bottom = -LIGHTING.shadowExtent;
      this.sun.shadow.camera.top = LIGHTING.shadowExtent;
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.normalBias = 0.04;
      this.sun.target.position.set(0, 4, 0);
```

A luz principal, chamada `sun` mesmo quando na verdade representa a lua à noite (o mesmo objeto é reaproveitado para os dois papéis, só mudando cor/posição/intensidade — ver `_apply`):

- `new THREE.DirectionalLight(DAY_SUN, LIGHTING.day.sunIntensity)`: criada já com a cor e intensidade do preset de dia (o estado inicial, já que `this.t` começa em `0`).
- `castShadow = true`: é a **única** luz do sistema que projeta sombra (ver o comentário da classe) — o castelo e os personagens recebem sombra só a partir dela.
- `shadow.mapSize.set(LIGHTING.shadowMapSize, LIGHTING.shadowMapSize)`: resolução do mapa de sombra (quadrado), lido do config — controla a nitidez da sombra projetada.
- `shadow.camera.near/far`: o alcance de profundidade da câmera de sombra (de `0.5` a `140` unidades) — qualquer coisa fora desse intervalo de distância da luz não lança/recebe sombra corretamente.
- `shadow.camera.left/right/bottom/top = ±LIGHTING.shadowExtent`: como `DirectionalLight` usa uma câmera **ortográfica** para renderizar o mapa de sombra, esses quatro valores definem o volume (uma caixa, não um frustum em perspectiva) que cobre toda a área do castelo — simétrico nos quatro lados, do tamanho de `shadowExtent`.
- `shadow.bias = -0.0004` e `shadow.normalBias = 0.04`: ajustes finos contra artefatos visuais comuns de mapas de sombra — "shadow acne" (padrões ruidosos em superfícies que deveriam estar uniformemente iluminadas) e "peter-panning" (sombra destacada do objeto). Valores pequenos e normalmente obtidos por tentativa e erro durante o ajuste visual da cena.
- `sun.target.position.set(0, 4, 0)`: `DirectionalLight` não tem posição que importe para a direção da luz por si só — o que importa é o vetor da posição da luz até a posição do seu `target`. Apontar o alvo para `(0, 4, 0)` (próximo ao centro do castelo, numa altura humana) garante que, conforme `this.sun.position` se move ao longo do arco do dia (em `_apply`), a luz continue sempre apontando para o mesmo ponto central da cena.

```js
      this.hemi = new THREE.HemisphereLight(DAY_HEMI_SKY, DAY_HEMI_GROUND, LIGHTING.day.hemiIntensity);

      this.fill = new THREE.DirectionalLight(DAY_FILL, LIGHTING.day.fillIntensity);
      this.fill.castShadow = false;
      this.fill.target.position.set(0, 4, 0);

      scene.add(this.sun, this.sun.target, this.hemi, this.fill, this.fill.target);
      scene.background = SKY_COLOR;
```

- `this.hemi = new THREE.HemisphereLight(DAY_HEMI_SKY, DAY_HEMI_GROUND, LIGHTING.day.hemiIntensity)`: luz ambiente que simula luz indireta vinda do céu (primeira cor) e do solo (segunda cor), suavizando sombras totalmente pretas sem precisar de iluminação global de verdade.
- `this.fill = new THREE.DirectionalLight(DAY_FILL, LIGHTING.day.fillIntensity)`: a segunda luz direcional, de preenchimento — o comentário da classe já diz que vem de aproximadamente a direção oposta ao sol/lua, e `fill.castShadow = false` confirma que ela nunca projeta sombra (só suaviza o lado "escuro" dos objetos, sem o custo de uma segunda câmera de sombra).
- `fill.target.position.set(0, 4, 0)`: mesmo alvo central que `sun.target`, pela mesma razão.
- `scene.add(this.sun, this.sun.target, this.hemi, this.fill, this.fill.target)`: adiciona todas as luzes **e** os dois objetos `target` à cena — em three.js, o `target` de uma `DirectionalLight`/`SpotLight` só é respeitado se também estiver na cena (ou num ancestral dela); esquecer de adicioná-lo é um erro comum que faz a luz sempre apontar para a origem `(0,0,0)` independente de `target.position`.
- `scene.background = SKY_COLOR`: a cor de fundo da cena passa a ser a constante mutável `SKY_COLOR` (ainda preta/zero neste ponto) — `_apply` vai mutá-la (`.copy(...).lerp(...)`) a cada frame em vez de trocar o objeto de referência, o que funciona porque `scene.background` só precisa de um objeto `Color` cujo **conteúdo** é lido no momento da renderização.

```js
      this.clockLabel = document.createElement('div');
      this.clockLabel.style.position = 'fixed';
      this.clockLabel.style.top = '12px';
      this.clockLabel.style.left = '12px';
      this.clockLabel.style.padding = '6px 12px';
      this.clockLabel.style.backgroundColor = 'rgba(0, 0, 0, 0.35)';
      this.clockLabel.style.color = 'white';
      this.clockLabel.style.fontFamily = 'sans-serif';
      this.clockLabel.style.fontSize = '18px';
      this.clockLabel.style.userSelect = 'none';
      document.body.appendChild(this.clockLabel);

      this._apply(this.t);
   }
```

- Monta à mão um elemento HTML (`<div>`) fixo no canto superior esquerdo da tela, com fundo semitransparente preto e texto branco, para mostrar o horário atual (`"Horário: 10:00"`, etc.) — ao contrário de `KeyManager`, que reaproveita o widget pronto `SecondaryBox` (ver [`docs/keyManager.md`](keyManager.md)), aqui o elemento é construído manualmente, provavelmente porque o posicionamento (`top`/`left`) e o papel (um relógio, não um contador qualquer) são diferentes do padrão daquele widget.
- `userSelect = 'none'`: impede que o texto do relógio seja selecionável (arrastar o mouse sobre a tela do jogo não deveria selecionar texto de HUD).
- `document.body.appendChild(this.clockLabel)`: insere o elemento na página.
- `this._apply(this.t)`: por fim, aplica imediatamente o estado inicial (`t = 0`, ou seja, 10:00) a todas as luzes, ao céu e ao relógio — sem essa chamada, o construtor deixaria todas as luzes na cor/intensidade "zero" default e o relógio em branco até o primeiro `update()`.

## `toggle()` (linhas 75-78)

```js
   /** 'H': start the lapse toward whichever hour is not the current target. */
   toggle() {
      this.target = this.target < 0.5 ? 1 : 0;
   }
```

Chamado por `main.js` quando a tecla `H` é pressionada (`if (key === KEY_BINDINGS.toggleDayNight) dayNightSystem.toggle();`). Não altera `this.t` diretamente — só muda **para onde** a transição deveria ir (`this.target`), e é `update()` quem efetivamente faz `this.t` caminhar até lá a cada frame. Comparar com `0.5` (em vez de, por exemplo, igualdade exata com `0` ou `1`) significa que pressionar `H` **no meio** de uma transição em andamento inverte a direção a partir do ponto atual, em vez de esperar a transição em curso terminar primeiro.

## `update(delta)` (linhas 80-87)

```js
   /** @param {number} delta seconds */
   update(delta) {
      if (this.t !== this.target) {
         const step = delta / LIGHTING.transitionDuration;
         this.t = this.t < this.target ? Math.min(this.target, this.t + step) : Math.max(this.target, this.t - step);
         this._apply(this.t);
      }
   }
```

Chamado uma vez por frame a partir de `main.js` (`dayNightSystem.update(delta)`):

- `if (this.t !== this.target)`: só faz trabalho se a transição ainda não chegou ao destino — quando já está no alvo (a maior parte do tempo de jogo, entre dois toques de `H`), `update()` não faz nada.
- `step = delta / LIGHTING.transitionDuration`: a fração de `[0,1]` percorrida neste frame, calculada para que a transição inteira (de `0` a `1`, ou vice-versa) dure exatamente `LIGHTING.transitionDuration` segundos **no total**, não por frame — dividir o tempo decorrido (`delta`) pela duração total converte "segundos reais" em "fração do progresso". Diferente da suavização exponencial usada por `doorSystem.js` (ver [`docs/doorSystem.md`](doorSystem.md), que nunca chega exatamente ao alvo), esta é uma interpolação **linear**, com destino alcançado em tempo finito e previsível — apropriado para uma transição de tempo de jogo que deveria ter uma duração fixa e conhecida, não "desacelerar perto do fim".
- `this.t = this.t < this.target ? Math.min(this.target, this.t + step) : Math.max(this.target, this.t - step)`: avança `t` na direção do alvo por `step`, usando `Math.min`/`Math.max` para **grampear** (clamp) o resultado exatamente no alvo, nunca ultrapassando-o (sem isso, o último frame de uma transição poderia sobrepassar `0` ou `1` por uma fração de `step`, dependendo do `delta` daquele frame).
- `this._apply(this.t)`: com o novo `t` calculado, reaplica todo o estado visual (luzes, céu, inimigos, relógio) para esse ponto da transição.

## `_apply(t)` (linhas 89-115)

```js
   /**
    * @param {number} t 0 at 10:00, 1 at 18:00
    */
   _apply(t) {
      const dusk = t * t;
      sunPosition(t, SUN_POSITION);
      this.sun.position.copy(SUN_POSITION);
      this.sun.color.copy(DAY_SUN).lerp(NIGHT_SUN, t);
      this.sun.intensity = THREE.MathUtils.lerp(LIGHTING.day.sunIntensity, LIGHTING.night.sunIntensity, dusk);
```

Método privado que traduz um valor de `t` (fase da transição) em todo o estado visual da cena. Chamado tanto pelo construtor (com `t = 0`) quanto por `update()` (a cada frame durante uma transição ativa).

- `dusk = t * t`: uma segunda curva, derivada de `t` mas **não** igual a ela — elevar ao quadrado faz `dusk` crescer mais lentamente que `t` no início da transição e acelerar perto do fim. É usada abaixo só para as grandezas que devem "demorar mais para escurecer de verdade" (intensidades de luz, cores da hemisfera) — a posição e a cor do sol/lua em si seguem `t` linearmente, mas o quão **escuro** o ambiente parece atrasa um pouco em relação a isso, o que combina com a ideia de "o sol ainda está visivelmente alto no céu, mas o ambiente ainda não escureceu tanto".
- `sunPosition(t, SUN_POSITION)`: calcula a posição no arco celeste para esta fase `t` (ver a função auxiliar abaixo), escrevendo o resultado dentro do vetor reaproveitado `SUN_POSITION`.
- `this.sun.position.copy(SUN_POSITION)`: aplica essa posição à luz de verdade.
- `this.sun.color.copy(DAY_SUN).lerp(NIGHT_SUN, t)`: começa a partir da cor de dia (`.copy(DAY_SUN)`) e interpola linearmente (`.lerp(outra, fração)`, método nativo de `THREE.Color`) em direção à cor de noite, usando `t` diretamente — a transição de cor do sol/lua acompanha `t` linearmente, não `dusk`.
- `this.sun.intensity = THREE.MathUtils.lerp(dia, noite, dusk)`: já a **intensidade** usa `dusk` (a curva quadrática) em vez de `t` — reforçando a ideia de que a luz "parece" brilhante por mais tempo durante a transição antes de de fato escurecer.

```js
      this.fill.position.set(-SUN_POSITION.x * 0.65, Math.abs(SUN_POSITION.y) * 0.4 + 12, -SUN_POSITION.z * 0.65);
      this.fill.color.copy(DAY_FILL).lerp(NIGHT_FILL, t);
      this.fill.intensity = THREE.MathUtils.lerp(LIGHTING.day.fillIntensity, LIGHTING.night.fillIntensity, dusk);
```

A luz de preenchimento é posicionada **derivada** da posição do sol, nunca calculada de forma independente:

- `-SUN_POSITION.x * 0.65` / `-SUN_POSITION.z * 0.65`: espelha a posição X/Z do sol (sinal invertido) e a encolhe a 65% da distância — fica aproximadamente do lado oposto do sol/lua, mais perto do centro, exatamente como o comentário da classe descreve ("from roughly the opposite direction").
- `Math.abs(SUN_POSITION.y) * 0.4 + 12`: a altura do fill nunca é negativa (`Math.abs`) e tem um piso de `12` — mesmo quando o sol está baixo no horizonte (`SUN_POSITION.y` pequeno), o fill continua relativamente alto, iluminando de cima.
- Cor e intensidade seguem o mesmo padrão do sol: cor interpolada por `t`, intensidade por `dusk`.

```js
      this.hemi.color.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, dusk);
      this.hemi.groundColor.copy(DAY_HEMI_GROUND).lerp(NIGHT_HEMI_GROUND, dusk);
      this.hemi.intensity = THREE.MathUtils.lerp(LIGHTING.day.hemiIntensity, LIGHTING.night.hemiIntensity, dusk);

      this.scene.background.copy(SKY_COLOR.copy(DAY_SKY).lerp(NIGHT_SKY, dusk));
```

- As duas cores da luz hemisférica (`color` = céu, `groundColor` = solo) e sua intensidade usam `dusk`, não `t` — assim como a cor de fundo do céu (`scene.background`). Ou seja: tudo relacionado a "quão escuro o ambiente realmente está" (hemisfera + céu + intensidades) usa a curva quadrática mais lenta no início; só a posição/cor do próprio disco do sol/lua segue `t` linear.
- `this.scene.background.copy(SKY_COLOR.copy(DAY_SKY).lerp(NIGHT_SKY, dusk))`: uma linha um pouco densa — de dentro para fora: `SKY_COLOR.copy(DAY_SKY)` reseta a constante reaproveitada `SKY_COLOR` para a cor de dia; `.lerp(NIGHT_SKY, dusk)` interpola essa mesma instância em direção à cor de noite; o resultado (ainda o próprio objeto `SKY_COLOR`, mutado) é então copiado (`this.scene.background.copy(...)`) para dentro do objeto `Color` que já está atribuído a `scene.background` desde o construtor. Como notado acima, `scene.background` nunca é reatribuído a um objeto novo — só seu conteúdo é sobrescrito a cada frame.

```js
      // Enemies exist only in the night turn: they stay hidden through the
      // first part of the lapse and fade in as the sky actually darkens.
      const night = THREE.MathUtils.smoothstep(t, 0.42, 0.92);
      this.enemyManager.setNightFactor(night);

      this.clockLabel.textContent = `Horário: ${formatClock(t)}`;
   }
```

- O comentário já explica a intenção de jogo: inimigos só existem no turno noturno, então eles devem ficar ocultos durante a primeira parte do time-lapse e só emergir conforme o céu realmente escurece — não aparecer de repente no instante em que `H` é pressionado.
- `THREE.MathUtils.smoothstep(t, 0.42, 0.92)`: mapeia `t` para um terceiro valor, `night`, usando uma curva suave em formato de "S" que vale `0` para `t <= 0.42`, `1` para `t >= 0.92`, e interpola suavemente (não linearmente) entre esses dois limites. Isso é uma terceira curva distinta de `t` e `dusk`: ela zera a transição completamente até quase a metade do caminho (`0.42`), concentrando toda a aparição dos inimigos na segunda metade/final do time-lapse, condizente com a ideia de "só aparecem quando já está bem de noite".
- `this.enemyManager.setNightFactor(night)`: passa esse fator para o `EnemyManager`, que o usa (em `_displayedOpacity`/`_applyOpacity`, dentro de `enemyManager.js`) para controlar a opacidade de cada inimigo e a intensidade de sua luz pontual — multiplicando esse `night` por um segundo fator (`death`, relacionado à animação de desaparecimento ao morrer). É essa chamada que conecta o sistema de dia/noite ao sistema de inimigos, como a descrição da tarefa já antecipava.
- `this.clockLabel.textContent = ...`: por fim, atualiza o texto do relógio na tela com o horário formatado (ver `formatClock` abaixo) correspondente ao `t` atual — sempre reflete a fase exata da transição, não só os extremos 10:00/18:00.

---

## `sunPosition(t, target)` (linhas 118-135)

```js
/**
 * Arc from the morning sun (east, high) to the evening moon (west, still
 * high enough that cast shadows stay readable).
 * @param {number} t
 * @param {THREE.Vector3} target
 */
function sunPosition(t, target) {
   const day = LIGHTING.day;
   const night = LIGHTING.night;
   const elevation = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(day.elevation, night.elevation, t));
   const azimuth = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(day.azimuth, night.azimuth, t));
   const radius = 48;
   target.set(
      Math.cos(elevation) * Math.cos(azimuth) * radius,
      Math.sin(elevation) * radius,
      Math.cos(elevation) * Math.sin(azimuth) * radius,
   );
}
```

Função livre (fora da classe, não exportada) que converte a fase da transição `t` numa posição 3D no "céu" ao redor da origem, escrevendo o resultado no vetor `target` recebido (o padrão de "vetor de saída mutável" para evitar alocação, igual às constantes de módulo no topo do arquivo).

- `day`/`night`: atalhos para os dois presets do config.
- `elevation`/`azimuth`: interpola linearmente (`THREE.MathUtils.lerp`, sobre `t`) o ângulo de elevação e o de azimute entre o preset de dia e o de noite, depois converte graus para radianos (`degToRad`) antes de usar nas funções trigonométricas — `LIGHTING.day.elevation`/`azimuth` e os equivalentes de `night` são armazenados em graus no config (mais legível ao ajustar manualmente), mas `Math.sin`/`Math.cos` exigem radianos.
- `radius = 48`: a distância fixa da luz à origem (um valor arbitrário, grande o suficiente para que a luz fique bem longe de qualquer geometria do castelo, já que é uma `DirectionalLight` — para ela, só a *direção* da posição ao alvo importa, não a distância real, mas ainda assim precisa ficar fora do volume de sombra `shadowExtent` configurado no construtor).
- `target.set(x, y, z)`: a conversão padrão de coordenadas esféricas (elevação + azimute + raio) para cartesianas:
  - `x = cos(elevation) * cos(azimuth) * radius`
  - `y = sin(elevation) * radius` (a altura, controlada só pela elevação)
  - `z = cos(elevation) * sin(azimuth) * radius`

O comentário da função resume o resultado visual: um arco do sol da manhã (a leste, alto) até a lua do fim de tarde (a oeste, mas ainda alta o bastante — ver o comentário em `config.js` sobre as elevações — para que a sombra projetada continue legível, em vez de esticadíssima rente ao chão).

## `formatClock(t)` (linhas 137-143)

```js
/** @param {number} t @returns {string} */
function formatClock(t) {
   const minutes = Math.round((10 * 60 + t * 8 * 60) % (24 * 60));
   const hours = Math.floor(minutes / 60);
   const mins = minutes % 60;
   return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}
```

Converte `t` (fase `0`..`1`) num texto de horário `"HH:MM"` para o relógio na tela:

- `10 * 60`: 10:00 da manhã em minutos desde meia-noite (600).
- `t * 8 * 60`: quantos minutos já se passaram dentro da janela de 8 horas entre 10:00 e 18:00 (`t = 0` → 0 minutos adicionais; `t = 1` → 480 minutos, ou seja, exatamente 18:00).
- `% (24 * 60)`: módulo pelo total de minutos num dia — redundante enquanto `t` fica em `[0, 1]` (o resultado nunca chega a ultrapassar 24h), mas protege contra qualquer valor de `t` fora desse intervalo (por exemplo, por uma folga de ponto flutuante) virando um horário inválido como "25:00".
- `Math.round(...)`: arredonda para o minuto inteiro mais próximo (a fase contínua de `t` produziria minutos fracionários).
- `hours = Math.floor(minutes / 60)` e `mins = minutes % 60`: separa o total de minutos em horas e minutos restantes.
- `String(hours).padStart(2, '0')` / `String(mins).padStart(2, '0')`: formata cada parte com dois dígitos, preenchendo com zero à esquerda quando necessário (`9` → `"09"`), produzindo o formato final `"10:00"`, `"13:42"`, `"18:00"`, etc.
