# `dayNightSystem.js` — iluminação, materiais e o ciclo 10:00 / 18:00

Arquivo: [`T2/js/systems/dayNightSystem.js`](../js/systems/dayNightSystem.js)

Este módulo é a iluminação do jogo. Não existe mais a luz padrão de `initDefaultBasicLight`: [`sceneSetup.js`](../js/core/sceneSetup.js) só cria a cena, o renderer (com shadow map ligado) e o plano do chão. Sol, lua, luz de preenchimento e céu nascem aqui, para os dois horários não se somarem.

O enunciado pede dois estados. **10:00** é sol, céu claro, inimigos invisíveis. **18:00** é lua, céu escuro, inimigos visíveis. A tecla **H** (`KEY_BINDINGS.toggleDayNight`) não corta de um para o outro: em 4 segundos (`LIGHTING.transitionDuration`) a luz caminha no céu, a cor esfria e a cena escurece. Os números moram em `LIGHTING`, em [`config.js`](../js/config.js).

Há três luzes, com papéis diferentes:

| Luz | Tipo | Sombra | Função |
| --- | --- | --- | --- |
| `sun` | `DirectionalLight` | sim, em todo o cenário | sol às 10:00, lua às 18:00 |
| `hemi` | `HemisphereLight` | não (luz ambiente não projeta) | céu + chão, para a face que o sol não vê não ficar preta |
| `fill` | `DirectionalLight` | não | segunda direcional, mais fraca, vinda do lado oposto |

As chaves no chão e nos pedestais não são estas luzes. Cada esfera é `MeshPhongMaterial` com `emissive` (ver `createKeySphere` em [`keyManager.js`](../js/systems/keyManager.js)). Só quando a esfera pousa num pedestal é que nasce uma `PointLight` da cor dela — isso está em [`portalSystem.md`](portalSystem.md). Os inimigos têm a própria `PointLight` azul, de alcance curto, em `EnemyManager`.

---

## Cores prontas (linhas 1-16)

```js
const DAY_SUN = new THREE.Color(LIGHTING.day.sunColor);
const NIGHT_SUN = new THREE.Color(LIGHTING.night.sunColor);
// ... céu, hemisfério e fill, dia e noite
const SUN_POSITION = new THREE.Vector3();
const SKY_COLOR = new THREE.Color();
```

Cada par vira um `THREE.Color` uma vez só. `lerp` altera o objeto em que é chamado; ter o dia e a noite guardados à parte evita que a interpolação de um frame estrague o valor original do config. `SUN_POSITION` e `SKY_COLOR` são reutilizados todo frame, para não alocar um vetor ou uma cor novos a cada atualização.

## Construtor (linhas 30-73)

```js
this.t = 0;
this.target = 0;
```

`t` é o horário atual, de 0 (10:00) a 1 (18:00). `target` é para onde a transição está indo. O jogo nasce de manhã: os dois começam em 0, então `update` não anima nada até alguém apertar H.

### Luz principal e o mapa de sombra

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

Uma `DirectionalLight` não tem posição no sentido de "lâmpada num ponto": a posição só define a **direção** dos raios, todos paralelos, como o sol. O alvo fica em `(0, 4, 0)`, no meio da altura do castelo, e os raios apontam da posição do sol para esse ponto.

A sombra de uma direcional é uma câmera ortográfica. `shadowExtent` (60 m) abre essa câmera 120 m em X e em Z, o bastante para muralha, torres, calçada e pátio. `near`/`far` (0,5 m a 140 m) cobrem a distância da luz até o chão do lado oposto do castelo. `mapSize` 2048 é o compromisso do enunciado entre sombra nítida e custo: um mapa maior deixa a borda da sombra mais firme; um menor cabe melhor na GPU.

`bias` e `normalBias` afastam a sombra um pouco da superfície que a projeta. Sem isso, uma face ilumina a si mesma e aparece listrada (*shadow acne*). O renderer usa `PCFShadowMap` (filtragem percentual), ligado em `createScene`.

Quem **entra** nesse mapa é cada mesh com `castShadow = true`. Quem **mostra** a sombra tem `receiveShadow = true`. Isso está marcado na origem de cada peça, não aqui:

- primitivas do castelo, em `addMesh` de [`castleHelpers.js`](../js/world/castleHelpers.js);
- chão, só recebe (`sceneSetup.js`) — um plano de 400 m projetando sombra não acrescenta nada e pesa;
- inimigos, em `modelLoader.js`, já em `MeshLambertMaterial`;
- dardos em voo, em `dartFactory.js`;
- pedestais, tampa e aro do portal, em [`portalSystem.js`](../js/systems/portalSystem.js);
- a besta na câmera **não** projeta: um mesh colado no olho sujaria o mapa. O dardo só projeta depois que vira projétil.

### Preenchimento, sem sombra

```js
this.hemi = new THREE.HemisphereLight(DAY_HEMI_SKY, DAY_HEMI_GROUND, LIGHTING.day.hemiIntensity);
this.fill = new THREE.DirectionalLight(DAY_FILL, LIGHTING.day.fillIntensity);
this.fill.castShadow = false;
this.fill.target.position.set(0, 4, 0);
```

O enunciado aceita luz ambiente **ou** uma segunda direcional oposta, sem sombra. As duas estão aqui, de propósito. A hemisférica pinta o lado de cima com a cor do céu e o lado de baixo com a cor do chão: é o que impede uma parede de costas para o sol de virar um retângulo preto. A `fill` é direcional, mais fraca, e mais adiante é colocada no azimute contrário ao sol. `castShadow = false` nela é obrigatório: uma segunda sombra dobraria o custo e brigaria com a do sol.

`scene.add` inclui as luzes **e** os alvos. No three.js o alvo de uma direcional é um `Object3D` separado; se ele não estiver na cena, a luz não acompanha o ponto `(0, 4, 0)` de forma confiável.

`scene.background = SKY_COLOR` faz o céu ser essa cor, não o clear color do renderer. O relógio do canto (`Horário: 10:00`) é um `div` fixo, irmão do HUD de chaves, que fica embaixo à esquerda.

`_apply(this.t)` escreve o estado das 10:00 antes do primeiro frame.

## `toggle` (linhas 75-78)

```js
toggle() {
   this.target = this.target < 0.5 ? 1 : 0;
}
```

H não lê `t`, lê `target`. No meio de uma ida para as 18:00, apertar de novo inverte o destino e o sol volta. `main.js` escuta `keyup` e chama isto junto com o atalho K das chaves. Não passa pelo `InputManager`: é um toque, não uma tecla segurada.

## `update` (linhas 80-87)

```js
if (this.t !== this.target) {
   const step = delta / LIGHTING.transitionDuration;
   this.t = this.t < this.target ? Math.min(this.target, this.t + step) : Math.max(this.target, this.t - step);
   this._apply(this.t);
}
```

`step` é a fração de 4 segundos que este frame cobre. `t` anda na direção de `target` e para exatamente em 0 ou em 1 (`min`/`max`), sem oscilar. Fora da transição o método não faz nada: o sol não é recalculado todo frame parado.

## `_apply` — o que muda com o horário (linhas 92-116)

`t` linear move o sol. `dusk = t * t` escurece. O quadrado fica pequeno no começo e cresce perto de 1, então o fim da tarde escurece mais depressa do que a manhã clareia. Posição e escurecimento não usam a mesma curva de propósito: o disco anda em velocidade constante, a luz cai como um anoitecer.

### Posição e cor do sol / da lua

```js
sunPosition(t, SUN_POSITION);
this.sun.position.copy(SUN_POSITION);
this.sun.color.copy(DAY_SUN).lerp(NIGHT_SUN, t);
this.sun.intensity = THREE.MathUtils.lerp(LIGHTING.day.sunIntensity, LIGHTING.night.sunIntensity, dusk);
```

A cor interpola com `t` (branco quente → azul de lua). A intensidade interpola com `dusk` (2,8 → 0,55). Às 18:00 a mesma direcional continua sendo a única que projeta sombra; ela só ficou fria e fraca. A elevação desce de 58° para 36°. As duas são altas o bastante para a sombra no chão não virar uma faixa comprida: o comprimento da sombra é a altura do objeto vezes a cotangente da elevação (cerca de 0,6× de dia e 1,4× à noite).

`sunPosition` (linhas 124-135):

```js
const elevation = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(day.elevation, night.elevation, t));
const azimuth = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(day.azimuth, night.azimuth, t));
const radius = 48;
target.set(
   Math.cos(elevation) * Math.cos(azimuth) * radius,
   Math.sin(elevation) * radius,
   Math.cos(elevation) * Math.sin(azimuth) * radius,
);
```

Azimute 0 aponta para +X. Às 10:00 o azimute é 52°: a luz vem da frente do portão (+Z, por onde o jogador entra) e um pouco do leste. A fachada acende e a sombra cai para dentro do pátio. Às 18:00 o azimute é 228°: a lua está a oeste. Entre os dois, o azimute é interpolado, então o time-lapse é um arco, não um teleporte. `radius` 48 só afasta a luz do alvo; numa direcional a distância não muda o brilho, só garante que a câmera de sombra englobe o castelo. `y = sin(elevação) * 48` mantém a luz acima do horizonte nos dois horários.

### Fill oposta

```js
this.fill.position.set(-SUN_POSITION.x * 0.65, Math.abs(SUN_POSITION.y) * 0.4 + 12, -SUN_POSITION.z * 0.65);
```

X e Z trocam de sinal: a fill olha do lado contrário. O Y continua positivo (`abs` + 12), para ela também vir de cima e não de baixo do chão. A cor interpola com `t` (azul claro → azul noite). A intensidade interpola com `dusk`, de 0,55 até 0,14.

### Hemisfério e céu

```js
this.hemi.color.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, dusk);
this.hemi.groundColor.copy(DAY_HEMI_GROUND).lerp(NIGHT_HEMI_GROUND, dusk);
this.hemi.intensity = THREE.MathUtils.lerp(LIGHTING.day.hemiIntensity, LIGHTING.night.hemiIntensity, dusk);
this.scene.background.copy(SKY_COLOR.copy(DAY_SKY).lerp(NIGHT_SKY, dusk));
```

Céu de `rgb(135, 206, 235)` até `rgb(8, 12, 28)`. A hemisférica cai de 0,85 para 0,28. Junto com a fill, é o que ainda deixa muralha e pátio legíveis às 18:00, quando a lua sozinha deixaria o lado oposto preto.

### Inimigos só à noite

```js
const night = THREE.MathUtils.smoothstep(t, 0.42, 0.92);
this.enemyManager.setNightFactor(night);
```

`smoothstep` devolve 0 até `t = 0,42`, 1 a partir de `0,92`, e uma curva suave no meio. Os inimigos ficam escondidos na primeira metade do anoitecer e só aparecem quando o céu já está escuro. `setNightFactor` (em `enemyManager.js`) grava esse número e, para cada inimigo:

- opacidade = fator da noite × fade de morte (se estiver morrendo);
- `group.visible` desliga por completo abaixo de 0,02, o que também apaga a luz pontual, porque ela é filha do grupo;
- a intensidade dessa luz é `ENEMY.pointLight.intensity` vezes a opacidade;
- os materiais do modelo e da barra de vida ficam `transparent` só enquanto a opacidade é menor que 0,99. De noite, opacidade 1, eles voltam a ser opacos e a sombra do corpo fica sólida.

`checkHit` e o bloqueio do jogador ignoram inimigos enquanto `nightFactor < 0,5`. De dia não dá para acertar nem esbarrar no que não está na cena.

### Relógio

```js
function formatClock(t) {
   const minutes = Math.round((10 * 60 + t * 8 * 60) % (24 * 60));
   // ...
}
```

`t = 0` → 10:00. `t = 1` → 18:00. No meio, 14:00, e os minutos acompanham o arco. O texto vai para o `div` do canto.

## Materiais, fora deste arquivo

O enunciado separa dois materiais. Lambert em tudo que não é chave; Phong com `emissive` nas chaves.

- `setDefaultMaterial` (`libs/util/util.js`) já devolve `MeshLambertMaterial`. Muralha, torre, porta, pátio, laje e besta passam por ela.
- O entorno (água, areia, grama) e o portal criam `MeshLambertMaterial` direto.
- `modelLoader.js` troca o material que o OBJ/MTL traria (em geral Phong) por Lambert, e liga sombra.
- `createKeySphere` é o único `MeshPhongMaterial`: `color` daquela chave, `emissive` da mesma família, `emissiveIntensity` 0,9, `shininess` 80. A esfera brilha sozinha, de dia ou de noite, antes mesmo da luz pontual do pedestal.
- A barra de vida continua `MeshBasicMaterial`. É um mostrador, não um objeto da cena: Lambert a deixaria sumir na sombra e ilegível à noite.

Lambert não tem `emissive`. Por isso o poço do portal, mesmo violeta, só acende de verdade quando as luzes pontuais das chaves e a lua o alcançam. O contorno do pedestal não é Lambert nem Phong: é `LineBasicMaterial`, desenhado por cima da pedra. Isso está explicado em [`portalSystem.md`](portalSystem.md).
