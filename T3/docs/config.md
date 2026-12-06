# `config.js` — explicação linha a linha

Arquivo: [`T2/js/config.js`](../js/config.js)

`config.js` é a configuração central do protótipo FPAA: todo número ajustável e todo atalho de teclado usado em qualquer sistema do jogo (câmera, jogador, arma, projétil, castelo, inimigos, chaves, portal, ciclo dia/noite, escadas, portas) vive neste único arquivo, exportado como um conjunto de objetos `const` agrupados por assunto. A ideia é que ajustar o "feel" do jogo durante o desenvolvimento — velocidade de corrida, altura de um degrau, intensidade de uma luz — seja só editar um valor aqui, sem precisar caçar a lógica correspondente espalhada pelos sistemas que de fato a usam.

Vários blocos trazem comentários no próprio código explicando não só o quê um valor faz, mas por que aquele número específico foi escolhido (uma proporção com outra constante, uma decisão de "game feel", um requisito do enunciado do trabalho) — essas justificativas são preservadas e expandidas na prosa abaixo.

---

## `KEY_BINDINGS`

```js
export const KEY_BINDINGS = {
  moveForward: ['W', 'up'],
  moveBackward: ['S', 'down'],
  moveLeft: ['A', 'left'],
  moveRight: ['D', 'right'],
  toggleOrbitCamera: 'C',
  // Held to move at PLAYER.sprintMultiplier instead of PLAYER.walkSpeed.
  sprint: 'shift',
  // Edge-triggered (InputManager.isJumpRequested, not the held set) so one
  // press starts exactly one jump, instead of continuously requesting new
  // jumps for as long as the key is held.
  jump: 'space',
  // Debug aid so the portal can be tested without hunting down every
  // enemy first; pressing it again restores whatever the player actually
  // had collected.
  toggleDebugKeys: 'K',
  // Assignment shortcut: swaps 10:00 (sun) and 18:00 (moon). The switch is
  // animated as a time-lapse, not a cut - see DayNightSystem.
  toggleDayNight: 'H',
};
```

Mapeia cada ação do jogo para o(s) nome(s) de tecla que a aciona, nos termos produzidos por `InputManager.keyName` (letras em maiúsculas, setas como as strings `"left"`/`"right"`/`"up"`/`"down"`, além de `"shift"` e `"space"`). **moveForward/moveBackward/moveLeft/moveRight** aceitam duas teclas cada (WASD e as setas), cobrindo os dois esquemas de movimento mais comuns ao mesmo tempo. **toggleOrbitCamera** troca entre a câmera em primeira pessoa e a câmera orbital de inspeção. **sprint** é mantida pressionada (não alternada) para multiplicar a velocidade de andar por `PLAYER.sprintMultiplier` enquanto durar. **jump** é checada de forma "edge-triggered" (borda de subida, via `InputManager.isJumpRequested`, não o conjunto de teclas seguradas) justamente para que manter a tecla pressionada não dispare um pulo novo a cada frame — um único toque deve iniciar exatamente um pulo. **toggleDebugKeys** é um atalho de depuração que entrega instantaneamente todas as chaves ao jogador para testar o portal sem precisar derrotar os quatro inimigos; apertar de novo devolve o estado real (quantas chaves o jogador realmente tinha coletado). **toggleDayNight** é o atalho pedido pelo enunciado para alternar entre o sol das 10:00 e a lua das 18:00 — a troca é sempre animada como um time-lapse (ver `DayNightSystem`), nunca um corte abrupto.

## `MOUSE_BUTTONS`

```js
export const MOUSE_BUTTONS = {
  left: 0,
  right: 2,
};
```

Espelha os valores que o DOM usa em `MouseEvent.button` (0 = botão esquerdo, 2 = botão direito; o botão do meio, 1, não é usado no jogo). Existem como constantes nomeadas em vez de números mágicos espalhados pelo código do listener de clique, e ambos os botões disparam um tiro — o enunciado pede que clique esquerdo e direito sejam equivalentes.

## `CAMERA`

```js
export const CAMERA = {
  fov: 60,
  near: 0.1,
  far: 1000,
  initialPosition: new THREE.Vector3(0, 2, 38),
  orbitTarget: new THREE.Vector3(0, 5, 0),
  orbitPosition: new THREE.Vector3(35, 28, 45),
  orbitMinDistance: 10,
  orbitMaxDistance: 150,
  orbitTargetDistance: 10,
};
```

Parâmetros das duas câmeras do jogo — a de primeira pessoa e a orbital de inspeção. **fov** (60°) é um campo de visão razoável para primeira pessoa, nem tão estreito que pareça um zoom, nem tão largo que distorça as bordas da tela. **near**/**far** definem o frustum de renderização: 0.1 m evita recortar a arma, que fica muito próxima do olho da câmera, e 1000 m é mais do que suficiente para o terreno de 400×400 (`WORLD.groundSize`) inteiro caber dentro do alcance de desenho. **initialPosition** é onde o jogador começa, fora do castelo, de frente para o portão (Z = 38, à frente da fachada em Z = 25). **orbitTarget**/**orbitPosition** definem, respectivamente, o ponto que a câmera orbital olha (um pouco acima do solo, Y = 5, aproximadamente a altura do castelo) e de onde ela começa a olhar (um ponto elevado e deslocado, dando uma visão geral de três quartos do cenário). **orbitMinDistance**/**orbitMaxDistance** (10 a 150 m) limitam o zoom dos controles orbitais para não deixar a câmera colar no alvo nem se afastar até perder o castelo de vista. **orbitTargetDistance** é a distância inicial entre a câmera orbital e seu alvo quando o modo é ativado.

## `PLAYER`

```js
export const PLAYER = {
  height: 1.7,
  radius: 0.35,
  walkSpeed: 6,
  // Multiplies walkSpeed while KEY_BINDINGS.sprint is held.
  sprintMultiplier: 1.8,
  stepHeight: 1.05,
  // walkSpeed * (STAIR.rise / STAIR.run): climbing one step takes about as
  // long as crossing its run, so the rise tracks the walk continuously
  // instead of snapping - the "ramp" feel required by the assignment.
  climbSpeed: 3.5,
  fallSpeed: 12,
  // Small, close to the player's own footprint, so the detected support is
  // the step actually underfoot - not one a run or two further up the
  // flight, which made the camera anticipate height changes early and feel
  // like it was popping between steps instead of rising continuously.
  supportRadius: 0.25,
  // Jump is a simple gravity arc (see CollisionSystem.resolveJump), not the
  // climb/fall snapping used elsewhere - jumpSpeed is the initial upward
  // speed (m/s) and gravity accelerates it back down (m/s^2). Total airtime
  // is 2 * jumpSpeed / gravity, so horizontal distance covered during a
  // jump (airtime * current move speed) scales linearly with jumpSpeed -
  // this value is the base 6 m/s increased by 25% per request, which is
  // exactly what raises that distance by 25%. Apex height ~= jumpSpeed^2 /
  // (2 * gravity) ~= 1.4 m as a side effect (height scales with the square).
  jumpSpeed: 7.5,
  gravity: 20,
};
```

Define a geometria e o movimento do jogador, consumidos principalmente por `CameraManager` e `CollisionSystem`. **height** (1,7 m) e **radius** (0,35 m) são as dimensões da cápsula de colisão: a altura é usada para converter entre a posição dos olhos (o que a câmera de fato guarda) e a posição dos pés, e o raio define a largura do "corpo" testado contra paredes. **walkSpeed** (6 m/s) é a velocidade base de andar; **sprintMultiplier** (1,8×) multiplica essa velocidade enquanto `KEY_BINDINGS.sprint` estiver pressionada. **stepHeight** (1,05 m) é a altura máxima que conta como "degrau alcançável num passo" em vez de uma parede de verdade — qualquer superfície mais alta que isso bloqueia o jogador horizontalmente ao invés de ser subida automaticamente. **climbSpeed** (3,5 m/s) é derivada deliberadamente de `walkSpeed * (STAIR.rise / STAIR.run)`: subir um degrau leva aproximadamente o mesmo tempo que atravessar seu piso (o "run"), então a altura da câmera acompanha o andar continuamente em vez de saltar de um degrau para o outro — é essa suavidade que dá a sensação de "rampa" pedida pelo enunciado. **fallSpeed** (12 m/s) é a velocidade com que a câmera desce ao perder o apoio (mais rápida que subir, intencionalmente). **supportRadius** (0,25 m) é o raio — menor que o próprio `radius` do jogador e propositalmente pequeno — usado só para achar qual superfície está embaixo dos pés; um raio maior fazia a detecção "antecipar" o degrau seguinte da escada antes da hora, dando a sensação de a câmera "pular" entre degraus em vez de subir de forma contínua. **jumpSpeed** (7,5 m/s) e **gravity** (20 m/s²) alimentam um arco de física simples e independente do sistema de subida/queda suave (ver `CollisionSystem.resolveJump`): `jumpSpeed` é a velocidade vertical inicial do salto e `gravity` a desaceleração constante que a traz de volta ao chão. O tempo total no ar é `2 * jumpSpeed / gravity`, e como a distância horizontal percorrida durante o salto é esse tempo multiplicado pela velocidade de movimento atual, ela escala linearmente com `jumpSpeed` — o valor 7,5 é exatamente a base de 6 m/s aumentada em 25%, o que aumenta essa distância em exatamente 25% também, como pedido. Como efeito colateral (a altura escala com o quadrado da velocidade, não linearmente), a altura máxima do salto fica em torno de 1,4 m (`jumpSpeed² / (2 * gravity)`).

## `WEAPON`

```js
export const WEAPON = {
  fireCooldown: 0.5,
  projectileSpeed: 40,
  // Rough hit-test radius for both the flying bolt and the "is this close
  // enough to count as a hit" check against an enemy - the bolt's actual
  // geometry (see DART below) is a thin composite shape, too fiddly to
  // box-test exactly, so this stands in for it.
  projectileRadius: 0.12,
  maxTravelDistance: 100,
  // Offset, in the camera's local space, where the weapon sits - slightly
  // right, below and in front of the eye, like a held weapon.
  crossbowOffset: new THREE.Vector3(0.32, -0.32, -0.55),
  // Where the loaded bolt rests, relative to the crossbow itself: on top of
  // the stock, a little ahead of the string's nock point.
  dartRestOffset: new THREE.Vector3(0, 0.099, -0.0825),
  crossbowColor: 'rgb(90, 60, 30)',
};
```

Ajustes da besta (crossbow) e de seus projéteis (bolts), consumidos por `weaponSystem.js` e pelo gerenciador de projéteis. **fireCooldown** (0,5 s) é o intervalo mínimo entre tiros, para impedir disparos "duplicados" ou uma metralhadora de bolts. **projectileSpeed** (40 m/s) é a velocidade de voo do bolt depois de disparado. **projectileRadius** (0,12 m) é um raio de colisão simplificado, usado tanto para testar o bolt voando contra sólidos quanto para decidir "isso está perto o bastante de um inimigo para contar como acerto?" — a geometria real do bolt (ver `DART`) é uma forma composta fina demais para testar com precisão caixa-a-caixa, então esse raio serve de aproximação. **maxTravelDistance** (100 m) é a distância máxima que um bolt pode percorrer antes de ser removido da cena mesmo sem acertar nada, evitando que projéteis perdidos voem para sempre. **crossbowOffset** é a posição, em espaço local da câmera, onde o modelo da besta é anexado — um pouco à direita, abaixo e na frente do olho, como uma arma realmente empunhada. **dartRestOffset** é a posição, relativa à própria besta, onde o bolt "carregado" (ainda não disparado) repousa visivelmente antes do tiro — em cima da coronha, um pouco adiante do ponto de encaixe da corda. **crossbowColor** é a cor sólida (um marrom-madeira) aplicada ao material da besta.

## `DART`

```js
export const DART = {
  shaftLength: 0.42,
  shaftRadius: 0.014,
  headLength: 0.09,
  headRadius: 0.028,
  fletchCount: 3,
  fletchLength: 0.1,
  fletchHeight: 0.05,
  fletchThickness: 0.006,
  shaftColor: 'rgb(90, 60, 30)',
  headColor: 'rgb(110, 110, 115)',
  fletchColor: 'rgb(180, 30, 30)',
};
```

Como o enunciado exige que o projétil seja modelado em three.js (e não um placeholder genérico), o bolt é construído a partir de primitivas em `js/systems/dartFactory.js`, tanto para a versão que voa quanto para a que fica "carregada" visivelmente sobre a besta. **shaftLength**/**shaftRadius** dimensionam a haste fina do bolt (0,42 m de comprimento por 0,014 m de raio). **headLength**/**headRadius** dimensionam a ponta cônica na frente (0,09 m por 0,028 m, mais larga que a haste). **fletchCount** (3) é o número de aletas de empenagem na traseira, dispostas em leque; **fletchLength**/**fletchHeight**/**fletchThickness** dão o comprimento, a altura (o quanto cada aleta se projeta para fora da haste) e a espessura de cada uma. **shaftColor**, **headColor** e **fletchColor** são as cores de cada parte — a haste em madeira (a mesma cor da besta, `WEAPON.crossbowColor`), a ponta em um metal acinzentado, e a empenagem em vermelho para contraste visual.

## `WORLD`

```js
export const WORLD = {
  backgroundColor: 'rgb(135, 206, 235)',
  defaultMaterialColor: 'rgb(180, 170, 150)',
  groundSize: 400,
};
```

Ajustes gerais da cena. **backgroundColor** é a cor de fundo (um azul-céu) usada quando nenhum outro céu está ativo — note que é o mesmo valor de `LIGHTING.day.skyColor`, já que de dia o céu deve ser esse azul. **defaultMaterialColor** é a cor-reserva aplicada a qualquer superfície que não receba uma cor explícita de `WORLD_COLORS`/`ENVIRONMENT`/etc. **groundSize** (400) é o lado do plano de chão quadrado que serve de terreno base — grande o suficiente para que o jogador não veja sua borda a partir de dentro do castelo.

## `WORLD_COLORS`

```js
export const WORLD_COLORS = {
  wallStone: 'rgb(150, 140, 120)',
  towerStone: 'rgb(140, 130, 110)',
  woodDoor: 'rgb(90, 60, 30)',
  buildingStone: 'rgb(165, 150, 128)',
  roofTile: 'rgb(120, 65, 50)',
  courtyard: 'rgb(186, 175, 150)',
  platform: 'rgb(125, 115, 95)',
};
```

Paleta de cores reservada para cada "material" do castelo, passada para `setDefaultMaterial` ao construir cada peça. **wallStone**/**towerStone** são tons de pedra ligeiramente diferentes para a muralha e as torres (a torre um pouco mais escura, para dar variação visual entre as duas superfícies de pedra mais extensas). **woodDoor** é o marrom de madeira usado nas portas e portões (mesmo valor de `WEAPON.crossbowColor`/`DART.shaftColor`, reaproveitando a mesma cor de "madeira" em todo o jogo). **buildingStone** é a pedra, um pouco mais clara, usada nas construções internas do pátio. **roofTile** é o marrom-avermelhado dos telhados. **courtyard** é a cor do piso do pátio interno. **platform** é usada em plataformas/bases diversas (por exemplo, as bases dos pedestais do portal).

## `CASTLE`

```js
export const CASTLE = {
  width: 40,
  depth: 50,
  wallHeight: 8,
  wallThickness: 1.5,
  towerDiameter: 6,
  towerHeight: 10,
  towerFloorThickness: 0.2,
  towerParapetHeight: 1.1,
  towerParapetThickness: 0.35,
  // How much of each tower sits inside the curtain wall (meters). The rest projects outward.
  towerOverlapCorners: 2,
  towerOverlapSide: 1.2,
  gateWidth: 4,
  gateHeight: 5,
  gateThickness: 0.4,
  wallWalkThickness: 0.12,
  buildingSlabThickness: 0.25,
  // Outer edge of each side-curtain half (X = in/out, Z = how far along the depth).
  frontLeftX: -22,
  frontRightX: 20,
  frontLeftZ: 25,
  frontRightZ: 25,
  // Z of the left-side jog that steps out from the front tower's inner alignment.
  leftFrontJogZ: 18,
  rearLeftX: -20,
  rearRightX: 20,
  rearZ: -25,
  rearTowerWidth: 8,
  rearTowerDepth: 6,
  towerOverlapRear: 1.2,
  // Gatehouse: two L-shaped flanking towers + one rear tower over the gate (plan view).
  gateTowerHeight: 10,
  gateTowerBodyWidth: 6,
  gateTowerWingWidth: 4,
  gateTowerBodyDepth: 4,
  gateTowerWingDepth: 6,
  gateTowerRearWidth: 6,
  gateTowerRearDepth: 6,
};
```

O bloco mais extenso do arquivo: todas as dimensões do blockout do castelo, inspirado em Bodiam Castle, com 1 unidade do mundo equivalendo a 1 metro. O comentário do próprio bloco é explícito: as proporções foram ajustadas para jogabilidade em primeira pessoa (passagens largas o bastante para andar confortavelmente, torres na escala certa para o jogador), não para exatidão histórica.

**width**/**depth** (40×50) são as dimensões gerais em planta do castelo. **wallHeight** (8 m) é a altura da muralha (cortina); **wallThickness** (1,5 m) é sua espessura. **towerDiameter**/**towerHeight** (6 m / 10 m) dimensionam as torres redondas, mais altas que a muralha para se destacarem no perfil do castelo. **towerFloorThickness** (0,2 m) é a espessura de cada piso dentro de uma torre; **towerParapetHeight**/**towerParapetThickness** (1,1 m / 0,35 m) dimensionam o parapeito (mureta) no topo de cada torre. **towerOverlapCorners**/**towerOverlapSide** (2 m / 1,2 m) controlam quanto de cada torre fica embutido dentro da linha da muralha — mais nas torres de canto, menos nas laterais — com o restante projetando-se para fora, dando a leitura clássica de torre semicircular saliente. **gateWidth**/**gateHeight**/**gateThickness** (4 m / 5 m / 0,4 m) são as dimensões do vão e da espessura das folhas do portão principal. **wallWalkThickness** (0,12 m) é a espessura do piso da passagem no topo da muralha (o "wall-walk" percorrível). **buildingSlabThickness** (0,25 m) é a espessura da laje de piso das construções internas do pátio.

**frontLeftX**/**frontRightX**/**frontLeftZ**/**frontRightZ** marcam a borda externa de cada metade da cortina frontal (X é a posição lateral dentro/fora, Z é até onde ao longo da profundidade ela se estende) — os dois lados não são simétricos (-22 à esquerda contra 20 à direita) porque o gatehouse desloca ligeiramente o eixo do portão. **leftFrontJogZ** (18) é o Z onde o lado esquerdo da fachada frontal dá um "jogo" (recuo/saliência) que se desalinha do alinhamento interno da torre frontal, uma irregularidade deliberada de planta, como em castelos reais. **rearLeftX**/**rearRightX**/**rearZ** definem a cortina dos fundos, com **rearTowerWidth**/**rearTowerDepth** (8×6) dimensionando as torres (retangulares, não redondas) dos fundos, e **towerOverlapRear** (1,2 m) controlando o quanto delas se embute na cortina, no mesmo espírito de `towerOverlapCorners`/`towerOverlapSide`.

O restante do bloco (**gateTowerHeight**, **gateTowerBodyWidth/Depth**, **gateTowerWingWidth/Depth**, **gateTowerRearWidth/Depth**) dimensiona o gatehouse (o conjunto arquitetônico sobre o portão): duas torres em L que flanqueiam a entrada (cada uma com um "corpo" e uma "ala" de dimensões próprias) mais uma torre traseira por cima do próprio portão, como o comentário do bloco resume em planta.

## `WALL_WALK`

```js
export const WALL_WALK = {
  ledgeWidth: 1.3,
  ledgeThickness: 0.5,
  stairClearance: 0.65,
};
```

Dimensões específicas da passagem percorrível no topo da muralha (o "wall-walk"). **ledgeWidth** (1,3 m) é a largura útil dessa passagem — larga o bastante para o jogador andar, mas estreita o suficiente para ser uma corda-bamba perigosa, condizente com o patrulhamento estreito de um inimigo nela (ver `ENEMY.spawns`). **ledgeThickness** (0,5 m) é a espessura vertical dessa borda/parapeito que forma a passagem. **stairClearance** (0,65 m) é o espaço livre deixado onde uma escada encontra o wall-walk, para a escada não colidir com a própria estrutura da passagem.

## `ARROW_SLIT`

```js
export const ARROW_SLIT = {
  width: 0.5,
  straightHeight: 1.5,
  wallBaseY: 4.2,
  towerBaseYs: [2.8, 6.2],
  towerCutterDepth: 1.6,
};
```

Dimensões das frestas de tiro (arrow slits) recortadas na muralha e nas torres. **width** (0,5 m) é a largura da fresta. **straightHeight** (1,5 m) é a altura do trecho reto/vertical da fresta (acima/abaixo dele a abertura normalmente se afunila). **wallBaseY** (4,2 m) é a altura, a partir da base, onde a fresta é centrada na muralha. **towerBaseYs** é uma lista com duas alturas (2,8 m e 6,2 m) — as torres recebem frestas em dois níveis diferentes, um perto da base e outro mais alto, em vez de um único nível como na muralha reta. **towerCutterDepth** (1,6 m) é a profundidade da geometria usada para "cortar" (subtrair) a fresta da parede da torre, precisando ser funda o suficiente para atravessar toda a espessura da parede curva.

## `ROUND_TOWER`

```js
export const ROUND_TOWER = {
  wallThickness: 0.4,
  floorOffset: 0.04,
  stepCount: 12,
  stepRise: 0.25,
  stepRun: 0.36,
  stairWidth: 1.4,
  stairOffset: -0.5,
  wellStart: 1.5,
  wellMargin: 0.65,
  deckThickness: 0.2,
  parapetHeight: 1.25,
  crenelCount: 8,
  crenelWidth: 0.8,
  crenelHeight: 0.55,
  doorWidth: 1.4,
  doorStraightHeight: 1.5,
  cutterDepth: 1.6,
  slitAngles: [-0.9, 0, 0.9],
  lowerSlitY: 3.4,
  upperSlitOffset: 0.7,
  wallColliderCount: 36,
  wallColliderSize: 0.4,
  doorGapAngle: 0.35,
};
```

Geometria detalhada das torres redondas (interior, escada em caracol, topo com ameias). **wallThickness** (0,4 m) é a espessura da casca cilíndrica da torre. **floorOffset** (0,04 m) é um pequeno deslocamento vertical do piso interno, provavelmente para evitar z-fighting entre o piso e a base da parede. **stepCount**/**stepRise**/**stepRun** (12 degraus de 0,25 m de subida por 0,36 m de piso cada) definem a escada em caracol interna — a proporção rise/run aqui é mais íngreme que a das escadas retas (`STAIR`), condizente com uma escada de torre apertada. **stairWidth** (1,4 m) é a largura útil dessa escada; **stairOffset** (-0,5 m) desloca seu eixo em relação ao centro da torre. **wellStart**/**wellMargin** (1,5 m / 0,65 m) dimensionam o "poço" central vazio ao redor do qual a escada em caracol gira. **deckThickness** (0,2 m) é a espessura do piso do terraço no topo da torre. **parapetHeight** (1,25 m) é a altura do parapeito desse terraço, e **crenelCount**/**crenelWidth**/**crenelHeight** (8 ameias de 0,8×0,55 m) definem os recortes (as "ameias") no topo desse parapeito, no padrão clássico de muralha medieval.

**doorWidth**/**doorStraightHeight** (1,4 m / 1,5 m) dimensionam o vão da porta de entrada da torre, e **cutterDepth** (1,6 m) é a profundidade da geometria usada para recortar esse vão na casca cilíndrica (mesma lógica de `ARROW_SLIT.towerCutterDepth`). **slitAngles** é uma lista de três ângulos (-0,9, 0, 0,9 radianos) ao redor do cilindro onde frestas de tiro são posicionadas, com **lowerSlitY**/**upperSlitOffset** (3,4 m de altura base, mais um deslocamento de 0,7 m) definindo os dois níveis verticais em que essas frestas aparecem — o mesmo padrão de dois níveis de `ARROW_SLIT.towerBaseYs`, mas parametrizado aqui como uma base mais um deslocamento. **wallColliderCount**/**wallColliderSize** (36 segmentos de 0,4 m) definem quantos pedaços retos a parede curva da torre é dividida em para fins de colisão — como o sistema de colisão trabalha com caixas (AABBs), um cilindro precisa ser aproximado por um polígono de muitos segmentos retos para que o jogador não atravesse a curva. **doorGapAngle** (0,35 rad) é o vão angular deixado sem collider bem na posição da porta, para que o jogador consiga de fato entrar e saír pela abertura sem ser bloqueado pelos colliders da parede.

## `PORTICO`

```js
export const PORTICO = {
  width: 5.2,
  height: 9.9,
  depth: 1.2,
  centerZ: 29.2,
  openingWidth: 3.4,
  openingSpringY: 3.2,
  openingBaseY: -1,
  frameWidth: 4,
  frameDepth: 0.6,
  slitBaseY: 6.6,
};
```

Dimensões do pórtico de entrada (a estrutura arquitetônica em frente ao portão principal). **width**/**height**/**depth** (5,2 × 9,9 × 1,2 m) são as dimensões gerais do volume do pórtico. **centerZ** (29,2) é a posição Z do seu centro, logo na frente da linha da fachada (Z = 25 em `CASTLE.frontLeftZ`/`frontRightZ`). **openingWidth** (3,4 m) é a largura do vão em arco da passagem; **openingSpringY** (3,2 m) é a altura onde o arco começa a curvar (o "ponto de arranque" do arco, abaixo do qual as laterais são retas) e **openingBaseY** (-1) é a base desse vão, ligeiramente abaixo do zero — provavelmente para garantir sobreposição sólida com o terreno/fundação abaixo. **frameWidth**/**frameDepth** (4 m / 0,6 m) dimensionam a moldura decorativa ao redor da abertura. **slitBaseY** (6,6 m) é a altura de uma fresta de tiro posicionada no próprio pórtico.

## `ENVIRONMENT`

```js
export const ENVIRONMENT = {
  waterColor: 'rgb(22, 48, 58)',
  foundationColor: 'rgb(125, 115, 95)',
  stoneColor: 'rgb(150, 122, 88)',
  grassColor: 'rgb(86, 135, 48)',
  sandColor: 'rgb(210, 175, 125)',
  waterY: -1.5,
  rescueY: -1,
  foundationTopY: -0.05,
  pathBottomY: -0.1,
  stoneTopY: 0.18,
  grassTopY: 0.24,
  sandTopY: 0.3,
  stoneMargin: 0.3,
  foundationWidth: 52,
  foundationMinZ: -31,
  foundationMaxZ: 30,
  pathWidth: CASTLE.gateWidth,
  pathMinZ: 25,
  pathMaxZ: 75,
  embankmentWidth: 13,
  embankmentMinZ: 29.8,
  embankmentMaxZ: 47,
  neckWidth: 4.6,
  neckMaxZ: 52,
  islandCenterZ: 60,
  islandRadius: 11,
  islandBaseFlare: 0.8,
  islandRotation: Math.PI / 8,
  islandScaleX: 1.25,
  islandScaleZ: 0.85,
  ruin: {
    x: 8.6,
    z: 43,
    radius: 2.8,
    wallThickness: 0.7,
    height: 8.5,
    doorWidth: 1.2,
    doorStraightHeight: 1.8,
    breakY: 6,
    breakAngle: 0.35,
  },
};
```

Configura o terreno ao redor do castelo: fundação de pedra, trilha de acesso, água, areia e uma ilha com uma ruína, formando camadas concêntricas de material conforme a altura/distância. As cores (**waterColor**, **foundationColor**, **stoneColor**, **grassColor**, **sandColor**) definem a paleta de cada camada: água escura azul-petróleo, fundação e pedra em tons terrosos, grama verde e areia clara. As alturas (**waterY** a **sandTopY**) formam um perfil de "degraus" na vertical — a água no nível mais baixo (-1,5), subindo pela fundação (-0,05), pedra (0,18), grama (0,24) até a areia (0,3) no nível mais alto — simulando uma margem natural que se eleva da água em direção ao castelo. **rescueY** (-1) é provavelmente a altura de "resgate" usada para reposicionar o jogador caso ele caia para fora do terreno jogável. **pathBottomY** (-0,1) é a altura da base da trilha de pedra que liga a margem ao portão. **stoneMargin** (0,3) é uma margem extra adicionada à faixa de pedra, provavelmente para evitar uma costura visível entre materiais vizinhos.

**foundationWidth**/**foundationMinZ**/**foundationMaxZ** (52 m de largura, de Z = -31 a Z = 30) definem a extensão da fundação de pedra que sustenta o castelo. **pathWidth** reaproveita diretamente `CASTLE.gateWidth` — a trilha de acesso tem exatamente a largura do portão, para que ela se alinhe perfeitamente com a entrada em vez de ser mais larga ou mais estreita que o vão que leva até ela; **pathMinZ**/**pathMaxZ** (25 a 75) é sua extensão ao longo da profundidade, partindo bem na fachada do castelo. **embankmentWidth**/**embankmentMinZ**/**embankmentMaxZ** (13 m de largura, Z de 29,8 a 47) dimensionam o aterro/talude que ladeia a trilha. **neckWidth**/**neckMaxZ** (4,6 m, até Z = 52) formam um "gargalo" mais estreito da trilha antes de alcançar a ilha, criando um istmo. **islandCenterZ**/**islandRadius** (centro em Z = 60, raio 11 m) definem a ilha no fim da trilha; **islandBaseFlare** (0,8) é o quanto a base da ilha se alarga (flare) em relação ao topo; **islandRotation** (π/8) gira a elipse da ilha para parecer menos artificialmente alinhada aos eixos; **islandScaleX**/**islandScaleZ** (1,25 / 0,85) a esticam para uma forma elíptica em vez de um círculo perfeito.

O subobjeto **ruin** dimensiona uma construção em ruínas na ilha: **x**/**z** (8,6 / 43) é sua posição (nota-se que fica antes da ilha propriamente, dentro da faixa do aterro); **radius** (2,8 m) e **wallThickness** (0,7 m) são o raio e a espessura da parede circular da ruína; **height** (8,5 m) sua altura; **doorWidth**/**doorStraightHeight** (1,2 m / 1,8 m) o vão de uma porta nela; **breakY**/**breakAngle** (6 m de altura, 0,35 rad de abertura angular) descrevem onde e o quão larga é uma brecha/quebra na parede, dando o aspecto de ruína parcialmente destruída.

## `ENEMY`

```js
// How far above a surface a floating-type enemy's spawn `y` (its resting/
// bobbing center) must sit so the vertical bob below never dips back into
// that surface. Kept outside the ENEMY object so the spawn list below can
// reference it while building that same object's literal.
const ENEMY_FLOAT_CLEARANCE = 0.55;

export const ENEMY = {
  pointLight: {
    color: 'rgb(150, 190, 255)',
    // The assignment asks for a *low intensity* light that is nonetheless
    // *easily identifiable*. At 0.72/7 the pool on the ground was barely
    // readable against the night lighting; this is the smallest setting
    // where the glow around each enemy reads at a few meters without
    // turning into a floodlight that lights the whole courtyard.
    intensity: 2.5,
    distance: 10,
    // Sits just above the model instead of buried inside it: a light
    // inside the body leaves every outward-facing surface unlit (their
    // normals point away from it), which is why the enemy itself used to
    // stay dark while only the floor caught the glow.
    heightFactor: 1.05,
  },
  hpBar: {
    width: 1.1,
    height: 0.14,
    // Height above the enemy's own base (y = 0 of its model) the bar floats at.
    yOffset: 2,
    backgroundColor: 'rgb(35, 35, 35)',
    fillColor: 'rgb(200, 40, 40)',
  },
  fadeOutDuration: 1,
  float: {
    amplitude: 0.25,
    speed: 1.4,
  },
  // Max turn speed (radians/second) when rotating to face the patrol
  // direction - without a cap, reversing direction mid-patrol (the 'line'
  // shape) snaps the facing 180 degrees in a single frame, which reads as
  // an unnatural instant spin rather than an actual turn.
  turnRate: Math.PI * 1.5,
  types: {
    floating: {
      modelPath: 'models/enemies/floating-ghost.obj',
      hitsToKill: 3,
      scale: 1.6,
      floats: true,
      // Applied to every material the model comes with (and to the
      // placeholder shape, if that's what ends up being used) so the
      // ghost always reads as purple regardless of its own texture/color.
      color: 'rgb(150, 70, 190)',
      // Extra rotation added on top of the computed heading, to correct
      // for whichever way the imported model itself was authored facing.
      // This model's front turned out to be authored facing -Z, the
      // opposite of the assumed default - without this it walks backwards.
      facingOffset: Math.PI,
    },
    dragging: {
      modelPath: 'models/enemies/dragging-monster.obj',
      hitsToKill: 5,
      scale: 1.9,
      floats: false,
      color: 'rgb(60, 170, 80)',
      // This model's front turned out to be authored facing -Z, the
      // opposite of the assumed default - without this it walks backwards.
      facingOffset: Math.PI,
    },
  },
  spawns: [ /* ver abaixo */ ],
};
```

Configura os inimigos: dois tipos de modelo importado (um que flutua, um que se arrasta pelo chão), dois de cada tipo espalhados pelo castelo. Os arquivos `.obj` ficam em `T2/models/enemies/` e são carregados por `js/systems/modelLoader.js`, que pinta cada um na cor do seu tipo.

**ENEMY_FLOAT_CLEARANCE** (0,55, fora do objeto `ENEMY` para poder ser referenciada dentro da própria construção do literal de `spawns`) é a distância mínima que o centro de repouso/oscilação (`y`) de um inimigo flutuante precisa ficar acima da superfície, garantindo que o ponto mais baixo do seu balanço vertical nunca volte a mergulhar nessa superfície.

**pointLight** configura a luz pontual que cada inimigo emite: **color** é um azul claro; **intensity** (2,5) e **distance** (10) foram ajustados especificamente porque o enunciado pede uma luz de *baixa intensidade* mas ainda assim *facilmente identificável* — um valor mais baixo testado (0,72/7) deixava o brilho no chão quase ilegível contra a iluminação noturna, então 2,5/10 é o menor ajuste em que o brilho ao redor de cada inimigo ainda é identificável a alguns metros de distância sem virar um holofote que ilumina o pátio inteiro. **heightFactor** (1,05) posiciona a luz um pouco *acima* do modelo em vez de dentro dele — colocá-la dentro do corpo deixava toda superfície voltada para fora sem luz (porque as normais apontam para longe da fonte), fazendo o próprio inimigo ficar escuro enquanto só o chão captava o brilho.

**hpBar** configura a barrinha de vida flutuante sobre cada inimigo: **width**/**height** (1,1 × 0,14) são suas dimensões; **yOffset** (2 m) é a altura acima da base do modelo (y = 0) onde ela flutua; **backgroundColor**/**fillColor** são, respectivamente, o fundo cinza-escuro e o preenchimento vermelho que mostra a vida restante.

**fadeOutDuration** (1 s) é quanto tempo um inimigo leva para desaparecer gradualmente (fade) depois de derrotado, em vez de ser removido instantaneamente. **float** configura o balanço vertical dos inimigos flutuantes: **amplitude** (0,25 m) é o quanto eles sobem/desem a partir do centro de repouso, e **speed** (1,4) é a velocidade angular dessa oscilação. **turnRate** (π × 1,5 rad/s) limita a velocidade de rotação ao virar para encarar a direção do patrulhamento — sem esse limite, inverter de direção no meio de um patrulhamento em linha giraria a face do inimigo 180° em um único frame, lendo como um giro instantâneo e artificial em vez de uma virada real.

**types** descreve os dois tipos de inimigo. Cada entrada tem **modelPath** (caminho do `.obj`), **hitsToKill** (quantos acertos de bolt o derrotam — 3 para o `floating`, 5 para o `dragging`, tornando o segundo tipo mais resistente), **scale** (fator de escala aplicado ao modelo importado — 1,6 e 1,9 respectivamente), **floats** (booleano que determina se o sistema aplica a lógica de balanço vertical de `float` ou o mantém preso ao chão) e **color** (a cor aplicada a todo material do modelo — e ao placeholder, se for o que acaba sendo usado — para que o tipo sempre seja reconhecível visualmente independente da textura/cor original do arquivo importado: roxo para o fantasma flutuante, verde para o monstro rastejante). Ambos os tipos também definem **facingOffset** (π, ou seja, 180°): uma rotação extra somada por cima do heading calculado pelo sistema de patrulha, necessária porque a frente de ambos os modelos foi modelada apontando para -Z, o oposto do padrão assumido pelo código — sem essa correção os dois andariam de costas.

**spawns** é a lista dos quatro inimigos (dois de cada tipo, como pede o enunciado): um sobre o topo percorrível de uma muralha, um dentro de uma construção interna, dois soltos pelo pátio. Cada entrada do array segue o mesmo formato: `type` (qual entrada de `types` usar), `position` (um `THREE.Vector3` em espaço de mundo, onde `y` é a altura da **base** do modelo — não do seu centro; para o tipo `floating` essa base já vem elevada por `float.amplitude + ENEMY_FLOAT_CLEARANCE`, já que o ponto mais baixo da oscilação não pode voltar a tocar a superfície) e `patrol` (o padrão de movimento: um vaivém ao longo de um único eixo do mundo, `axis: 'x'` ou `'z'`, até `radius` metros para cada lado do ponto de spawn, na velocidade angular `speed` radianos/segundo da oscilação subjacente). Cada `radius` foi calibrado manualmente contra a geometria real do castelo (largura do wall-walk, interior de cada construção, torres/prédios próximos) para que o patrulhamento nunca empurre o inimigo contra uma parede — os comentários junto a cada spawn documentam esse raciocínio: o primeiro inimigo (`floating`) percorre a muralha dos fundos, estreita (~1,5 m), por isso patrulha no eixo X (o próprio sentido da muralha) e nunca se desvia para os lados; o segundo (`dragging`) fica dentro da "Construção A", cujo interior vai de x = -7,5 a 1,5, patrulhando em X para longe da porta no muro sul; o terceiro (`floating`) fica na "Construção B" (x: [7,15], z: [-2,10]), patrulhando em Z para longe de sua borda mais próxima; o quarto (`dragging`) está num trecho aberto do pátio, vários metros de distância de qualquer obstáculo, por isso recebe o raio de patrulha mais largo do grupo (2,5 m).

## `KEY`

```js
export const KEY = {
  radius: 0.22,
  emissiveIntensity: 0.9,
  pickupDistance: 1.6,
  bobAmplitude: 0.15,
  bobSpeed: 2,
  // One color per key, so the four can be told apart - and, since there is
  // one key per enemy and one pedestal per key, this list's length is also
  // how many keys exist in the game.
  colors: [
    { color: 'rgb(255, 64, 64)', emissive: 'rgb(255, 40, 40)' },
    { color: 'rgb(64, 140, 255)', emissive: 'rgb(40, 110, 255)' },
    { color: 'rgb(64, 220, 110)', emissive: 'rgb(30, 190, 70)' },
    { color: 'rgb(255, 196, 48)', emissive: 'rgb(255, 160, 20)' },
  ],
};
```

Configura as chaves: esferas que caem de um inimigo derrotado, são coletadas por proximidade e depois gastas uma a uma nos pedestais do portal. **radius** (0,22 m) é o raio de cada esfera-chave. **emissiveIntensity** (0,9) é a intensidade do brilho emissivo do material, fazendo a chave se destacar mesmo em áreas escuras. **pickupDistance** (1,6 m) é a distância horizontal máxima para a coleta automática por proximidade. **bobAmplitude**/**bobSpeed** (0,15 m / 2) controlam o balanço vertical de flutuação da chave enquanto ela espera para ser coletada ou enquanto repousa sobre um pedestal.

**colors** é uma lista de quatro pares `{ color, emissive }` — uma cor sólida e sua cor emissiva correspondente — uma entrada por chave, para que as quatro possam ser distinguidas visualmente (vermelho, azul, verde e amarelo/dourado). Como existe uma chave por inimigo e um pedestal por chave, o comprimento dessa lista é também o que determina quantas chaves (e portanto quantos inimigos e pedestais) existem no jogo — hoje, quatro. A mesma cor de cada entrada é reaproveitada no contorno do pedestal correspondente e na luz pontual acesa quando aquela chave é depositada.

## `PORTAL`

```js
export const PORTAL = {
  // Open stretch of courtyard, clear of both interior buildings and the
  // wall-walk stair (which climbs +Z along the west wall from the rear).
  position: new THREE.Vector3(-6, 0, 10),
  hatchRadius: 1.15,
  // Distance from the hatch center to each pedestal's center.
  pedestalDistance: 2.55,
  // How close the player must walk (horizontal) to set a carried key down.
  approachDistance: 1.75,
  baseWidth: 0.72,
  baseHeight: 1.2,
  baseDepth: 0.58,
  wedgeRise: 0.75,
  // Extra gap, along the slope normal, between the hypotenuse and the
  // sphere's surface - the key floats above the slope, it does not rest on it.
  keyClearance: 0.22,
  openDuration: 2.2,
  // Point light each placed key turns on. Colored copies of the sphere.
  placedLightIntensity: 2.4,
  placedLightDistance: 7,
};
```

Configura o portal no pátio: uma escotilha (hatch) circular no piso com quatro pedestais ao redor, cada pedestal sendo uma caixa com uma cunha triangular retangular no topo; a chave flutua acima da hipotenusa dessa cunha, e as quatro chaves juntas abrem a escotilha. **position** (-6, 0, 10) foi escolhida por ser um trecho aberto do pátio, livre tanto das construções internas quanto da escada do wall-walk (que sobe em +Z ao longo do muro oeste, pelos fundos). **hatchRadius** (1,15 m) é o raio da escotilha circular. **pedestalDistance** (2,55 m) é a distância do centro da escotilha até o centro de cada pedestal. **approachDistance** (1,75 m) é a distância horizontal que o jogador precisa se aproximar de um pedestal para depositar uma chave que está carregando. **baseWidth**/**baseHeight**/**baseDepth** (0,72 × 1,2 × 0,58 m) dimensionam a caixa-base de cada pedestal. **wedgeRise** (0,75 m) é a altura da cunha triangular no topo da base. **keyClearance** (0,22 m) é o espaço extra, medido ao longo da normal da rampa inclinada, entre a hipotenusa da cunha e a superfície da esfera-chave — a chave flutua acima da inclinação, não repousa encostada nela. **openDuration** (2,2 s) é quanto tempo a animação de abertura da escotilha leva depois que a última chave é depositada. **placedLightIntensity**/**placedLightDistance** (2,4 / 7 m) configuram a luz pontual que cada chave já depositada acende — uma cópia colorida da própria esfera, na cor daquela chave específica.

## `LIGHTING`

```js
export const LIGHTING = {
  transitionDuration: 4,
  shadowMapSize: 2048,
  shadowExtent: 60,
  day: {
    // Azimuth 0 is +X. ~50° puts the 10:00 sun in front of the gate (the
    // +Z approach) and a little to the east, so the entrance is lit and
    // shadows fall back into the courtyard instead of across the facade.
    elevation: 58,
    azimuth: 52,
    sunColor: 'rgb(255, 236, 210)',
    sunIntensity: 2.8,
    skyColor: 'rgb(135, 206, 235)',
    hemiSky: 'rgb(198, 220, 255)',
    hemiGround: 'rgb(140, 120, 95)',
    hemiIntensity: 0.85,
    fillColor: 'rgb(210, 220, 255)',
    fillIntensity: 0.55,
  },
  night: {
    elevation: 36,
    azimuth: 228,
    sunColor: 'rgb(170, 195, 255)',
    sunIntensity: 0.55,
    skyColor: 'rgb(8, 12, 28)',
    hemiSky: 'rgb(40, 55, 100)',
    hemiGround: 'rgb(12, 14, 22)',
    hemiIntensity: 0.28,
    fillColor: 'rgb(110, 130, 180)',
    fillIntensity: 0.14,
  },
};
```

Define o ciclo dia/noite: sol às 10:00 e lua às 18:00 (reaproveitando a mesma luz direcional para ambos, só trocando seus parâmetros), com elevações sempre altas o bastante para que as sombras não fiquem extremamente longas, como pede o enunciado. Uma luz de preenchimento (`fill`) complementa a luz principal de cada período, posicionada aproximadamente no lado oposto e nunca projetando sombra própria — só suaviza o lado escuro das superfícies.

**transitionDuration** (4 s) é a duração da animação de time-lapse ao alternar entre dia e noite (disparada por `KEY_BINDINGS.toggleDayNight`), controlada pelo `DayNightSystem`. **shadowMapSize** (2048, ou seja, um mapa de sombra 2048×2048) é a resolução do mapa de sombras da luz principal — alta o bastante para sombras nítidas no castelo sem custar demais em desempenho. **shadowExtent** (60) é o tamanho (metade da largura) do frustum ortográfico da câmera de sombra, dimensionado para cobrir toda a área do castelo onde sombras precisam ser desenhadas.

Os subobjetos **day** e **night** compartilham os mesmos campos: **elevation**/**azimuth** posicionam a luz direcional (sol ou lua) no céu, em graus — azimute 0 é o eixo +X; de dia, elevação 58° e azimute ≈52° colocam o sol das 10:00 na frente do portão (do lado da aproximação em +Z) e um pouco a leste, iluminando a entrada e lançando sombras para dentro do pátio em vez de atravessar a fachada; de noite, elevação 36° e azimute 228° posicionam a lua num ângulo bem diferente, do lado oposto. **sunColor**/**sunIntensity** são a cor e a intensidade da luz direcional principal — de dia, um branco-amarelado quente e intenso (2,8); de noite, um azul pálido e bem mais tênue (0,55), simulando luz de lua. **skyColor** é a cor de fundo da cena nesse período (o mesmo azul-céu de `WORLD.backgroundColor` de dia; um azul quase preto de noite). **hemiSky**/**hemiGround**/**hemiIntensity** configuram a luz hemisférica (ambiente, vindo do "céu" e do "chão") de cada período — mais intensa e mais clara de dia, bem mais tênue e escura de noite. **fillColor**/**fillIntensity** configuram essa luz de preenchimento complementar — de dia um azulado suave e moderado (0,55), de noite quase imperceptível (0,14), só o suficiente para o lado escuro das superfícies não ficar completamente negro.

## `STAIR`

```js
export const STAIR = {
  rise: 0.25,
  run: 0.45,
  width: 1.8,
};
```

Proporção compartilhada por toda escada reta do castelo (as escadas em caracol das torres têm sua própria proporção em `ROUND_TOWER`). **rise** (0,25 m) e **run** (0,45 m) dão um ângulo de aproximadamente 29° (como o comentário do bloco já calcula), suave o bastante para ser andado em primeira pessoa sem parecer uma escalada — é essa mesma razão `rise/run` que `PLAYER.climbSpeed` usa para sincronizar a velocidade de subida com a de andar. **width** (1,8 m) é a largura de cada lance de escada reta.

## `DOOR`

```js
export const DOOR = {
  triggerDistance: 4,
  gateTriggerDistance: 6,
  openSpeed: 6,
  leafThickness: 0.14,
  openAngle: Math.PI / 2,
};
```

Configura o gatilho de proximidade e a animação de abertura das portas (as portas internas "francesas" e o portão principal). **triggerDistance** (4 m) é a distância em que uma porta comum começa a abrir quando o jogador se aproxima. **gateTriggerDistance** (6 m), maior, é a distância equivalente para o portão principal — maior porque o portão é a peça maior e mais visível do castelo, então abrir de mais longe evita que o jogador o veja travado bem em cima da entrada. **openSpeed** (6, em radianos/segundo) é a velocidade angular com que cada folha gira ao abrir/fechar. **leafThickness** (0,14 m) é a espessura de cada folha da porta. **openAngle** (π/2, ou seja, 90°) é o ângulo total que cada folha gira entre fechada e totalmente aberta.
