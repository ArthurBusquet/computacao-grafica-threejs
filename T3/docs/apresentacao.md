# Apresentação — iluminação, portal e inimigos

Texto de apoio para a apresentação do T2. Cobre só o que foi pedido para esta fala: o sistema de iluminação (sombras, 10:00 e 18:00), o portal com as chaves, e os inimigos. Os detalhes de implementação estão em [`dayNightSystem.md`](dayNightSystem.md), [`portalSystem.md`](portalSystem.md) e no código de [`enemyManager.js`](../js/systems/enemyManager.js). Este arquivo junta os três numa narrativa única, com os números e as decisões que sustentam cada escolha.

Sugestão de tempo: cerca de 10 minutos de fala e 3 de demonstração. A ordem da demo está no final, antes das perguntas.

---

## O que esta parte do trabalho faz

O jogo começa às **10:00**: sol alto, céu claro, inimigos ausentes. A tecla **H** leva a cena até as **18:00** em 4 segundos. O sol caminha no céu, a luz esfria, o céu escurece e os inimigos aparecem. Cada inimigo derrotado deixa uma esfera colorida. São quatro esferas, quatro cores e quatro pedestais em volta de uma escotilha no pátio. Colocar as quatro abre a tampa e acende uma coluna no vão.

Três teclas importam nesta fala:

| Tecla                      | Efeito                                                                                                                                                                      |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **H**                      | Inverte o destino do time-lapse (10:00 ↔ 18:00). Apertar no meio do caminho faz o sol voltar.                                                                               |
| **K**                      | Entrega as quatro cores de chave para testar o portal. Apertar de novo devolve o inventário que o jogador tinha de verdade. Pedestais já preenchidos continuam preenchidos. |
| Clique esquerdo ou direito | Dispara um dardo. De dia o dardo não acerta inimigo, porque o inimigo não está na cena.                                                                                     |

O relógio no canto (`Horário: HH:MM`) e o contador `Chaves: n/4` são o que a banca vê enquanto a fala acontece.

---

## 1. Sistema de iluminação

Arquivos: [`dayNightSystem.js`](../js/systems/dayNightSystem.js), `LIGHTING` em [`config.js`](../js/config.js), sombra ligada em [`sceneSetup.js`](../js/core/sceneSetup.js).

### O que existe na cena

Há uma única luz que projeta sombra, mais duas que só iluminam.

| Luz    | Tipo               | Sombra | Papel                                                                             |
| ------ | ------------------ | ------ | --------------------------------------------------------------------------------- |
| `sun`  | `DirectionalLight` | sim    | Sol às 10:00, lua às 18:00. É o mesmo objeto nos dois horários.                   |
| `hemi` | `HemisphereLight`  | não    | Céu por cima, chão por baixo. Mantém legível a face que a direcional não alcança. |
| `fill` | `DirectionalLight` | não    | Segunda direcional, mais fraca, no azimute oposto.                                |

Uma direcional manda raios paralelos. A posição dela não é uma lâmpada: só define de que lado os raios vêm. O alvo fica em `(0, 4, 0)`, no meio da altura do castelo, e os raios apontam da posição do sol para esse ponto. O alvo precisa estar na cena junto com a luz; no three.js ele é um `Object3D` separado.

A hemisférica e a fill existem porque uma direcional sozinha deixa preta toda parede de costas para ela. O enunciado aceita luz ambiente ou uma segunda direcional sem sombra. As duas estão no projeto, cada uma com função clara: a hemisférica é o ambiente (céu e chão), a fill é a direcional oposta.

Há ainda luzes pontuais que **não** pertencem a este sistema e **não** projetam sombra:

- uma luz azul-clara em cada inimigo, filha do grupo dele;
- uma luz da cor da chave, criada só quando a esfera pousa no pedestal.

### Os dois horários

`t = 0` é 10:00. `t = 1` é 18:00. `target` é para onde a transição está indo. O jogo nasce com os dois em 0.

|                   | 10:00                              | 18:00                            |
| ----------------- | ---------------------------------- | -------------------------------- |
| Elevação          | 58°                                | 36°                              |
| Azimute           | 52°                                | 228°                             |
| Cor da direcional | branco quente `rgb(255, 236, 210)` | azul de lua `rgb(170, 195, 255)` |
| Intensidade       | 2,8                                | 0,55                             |
| Céu               | `rgb(135, 206, 235)`               | `rgb(8, 12, 28)`                 |
| Hemisférica       | 0,85                               | 0,28                             |
| Fill              | 0,55                               | 0,14                             |

Azimute 0 aponta para +X. 52° coloca o sol na frente do portão (+Z, por onde o jogador entra) e um pouco a leste. A fachada acende e a sombra cai para dentro do pátio. 228° põe a lua a oeste. Entre os dois, o azimute é interpolado: o time-lapse é um arco, não um corte.

A elevação fica alta nos dois horários de propósito. Sombra no chão tem comprimento ≈ altura do objeto × cotangente da elevação: cerca de 0,6× de dia e 1,4× à noite. Baixar demais a lua esticaria a sombra da muralha para fora do mapa de sombra.

A posição é um ponto numa esfera de raio 48 em volta do alvo:

```text
x = cos(elevação) · cos(azimute) · 48
y = sin(elevação) · 48
z = cos(elevação) · sin(azimute) · 48
```

Numa direcional, 48 m não muda o brilho. Só afasta a luz o bastante para a câmera de sombra cobrir o castelo. O Y é sempre positivo: a luz não passa por baixo do horizonte.

A fill copia essa posição com X e Z trocados de sinal (`× 0,65`) e Y positivo (`|y| × 0,4 + 12`). Ela olha do lado contrário e continua vindo de cima.

### O time-lapse

H não troca o horário na hora. Em `keyup`, `toggle()` só inverte `target` (0 vira 1, 1 vira 0). Quem anda é `update`, no fim do frame:

```text
passo = delta / 4 segundos
t caminha em direção a target e para exatamente em 0 ou em 1
```

4 segundos é `LIGHTING.transitionDuration`. Fora da transição o sol não é recalculado.

Dentro de `_apply` existem duas curvas:

- `t` **linear** move o sol e interpola a cor da direcional (quente → azul) e a cor da fill.
- `dusk = t × t` escurece intensidade, céu e hemisférica. O quadrado fica pequeno no começo e cresce perto de 1, então o fim da tarde apaga mais depressa do que a manhã clareia.

O relógio faz a conta `10:00 + t × 8 horas`. No meio do arco, 14:00. Os minutos acompanham.

### Sombras

O renderer usa `THREE.PCFShadowMap` (filtragem percentual). O mapa tem **2048×2048**. A sombra de uma direcional é uma câmera ortográfica:

- extensão ±60 m em X e em Z (`shadowExtent`), 120 m no total, bastante para muralha, torres, calçada e pátio;
- `near = 0,5`, `far = 140`;
- `bias = -0,0004` e `normalBias = 0,04`.

Bias afasta a sombra um pouco da superfície que a projeta. Sem isso a face ilumina a si mesma e aparece listrada (shadow acne). Bias grande demais faz a sombra “descolar” da base do objeto (peter panning). Estes dois valores são o meio-termo usado no castelo.

Quem entra no mapa tem `castShadow = true`. Quem mostra a sombra tem `receiveShadow = true`. Isso é marcado na origem de cada peça:

- primitivas do castelo, em `addMesh` (`castleHelpers.js`);
- chão, só recebe — um plano de 400 m projetando sombra não acrescenta leitura e pesa;
- inimigos, no `modelLoader`, já em Lambert;
- dardos em voo;
- pedestais, tampa e aro do portal;
- esferas de chave.

A besta presa na câmera não projeta. Um mesh colado no olho sujaria o mapa. O dardo passa a projetar quando vira projétil. As luzes pontuais (inimigo e pedestal) também não projetam: a sombra do cenário continua sendo só a do sol ou da lua. Duas sombras dobrariam o custo e brigariam uma com a outra.

### Materiais

O enunciado separa dois materiais.

- **Lambert** em tudo que não é chave: muralha, torre, porta, pátio, laje, entorno, portal, besta e os modelos dos inimigos. `setDefaultMaterial` já devolve Lambert. O `modelLoader` troca o material que o OBJ traria por `MeshLambertMaterial` na cor do tipo (roxo ou verde) e liga sombra.
- **Phong com** `emissive` só nas esferas. `createKeySphere`: cor daquela chave, `emissive` da mesma família, `emissiveIntensity` 0,9, `shininess` 80. A esfera se lê de dia e de noite, antes mesmo da luz pontual do pedestal.

Lambert não tem `emissive`. O poço violeta do portal só “acende” quando a lua e as luzes das chaves o alcançam. O contorno do pedestal também não é Lambert: é `LineBasicMaterial` desenhado por cima da pedra.

A barra de vida é `MeshBasicMaterial`. É um mostrador. Lambert a deixaria sumir na sombra e ilegível às 18:00.

### Inimigos acoplados à luz

No fim de `_apply`:

```text
night = smoothstep(t, 0,42, 0,92)
enemyManager.setNightFactor(night)
```

`smoothstep` devolve 0 até `t = 0,42`, 1 a partir de `0,92`, e uma curva suave no meio. Os inimigos ficam escondidos na primeira metade do anoitecer e só aparecem quando o céu já está escuro. De dia, `nightFactor` é 0: o grupo some (`visible` abaixo de opacidade 0,02), a luz pontual apaga junto (ela é filha do grupo) e nem tiro nem corpo bloqueiam o jogador. O limiar de interação é `nightFactor < 0,5`.

`dayNightSystem.update` roda **depois** de `enemyManager.update` no loop. O fator escrito neste frame é o que o próximo desenho e o próximo teste de tiro vão usar.

---

## 2. Sistema do portal e das chaves

Arquivos: [`portalSystem.js`](../js/systems/portalSystem.js), [`keyManager.js`](../js/systems/keyManager.js), `KEY` e `PORTAL` em [`config.js`](../js/config.js).

### De onde a chave vem

Há quatro inimigos e quatro cores. A cor não está presa ao tipo do inimigo: a primeira morte larga vermelho, a segunda azul, a terceira verde, a quarta âmbar (`nextColor % 4`).

| Índice | Cor                 | Emissive            |
| ------ | ------------------- | ------------------- |
| 0      | `rgb(255, 64, 64)`  | `rgb(255, 40, 40)`  |
| 1      | `rgb(64, 140, 255)` | `rgb(40, 110, 255)` |
| 2      | `rgb(64, 220, 110)` | `rgb(30, 190, 70)`  |
| 3      | `rgb(255, 196, 48)` | `rgb(255, 160, 20)` |

Quando o inimigo começa a morrer, `onEnemyDefeated` chama `spawnKeyAt` na posição da morte. A esfera não usa a altura do inimigo às cegas: um fantasma pode morrer no ar. `findGroundY` acha a superfície debaixo daquele XZ e a esfera descansa em `chão + raio + amplitude do balanço + 5 cm`. O ponto mais baixo do balanço continua acima do piso.

No chão ela oscila ±0,15 m (`bobAmplitude`) com velocidade 2 rad/s, cada uma com uma fase aleatória. A coleta é por distância 3D de **1,6 m** entre o olho da câmera e o centro da esfera. Ao coletar, o mesh sai da cena, a geometria e o material são descartados, e o índice da cor entra numa pilha (`carriedKeys`). O HUD mostra `Chaves: n/4`.

`takeCarriedKey` tira o **último** índice (pilha, não fila). O pedestal recebe `{ colorIndex, color, emissive }`. A esfera do chão e a esfera do pedestal são as duas criadas por `createKeySphere`: Phong, brilho, sombra.

A esfera caída não é um sólido. Ela não entra em `CollisionSystem`. O jogador passa por ela; a coleta é só proximidade.

**K** guarda o inventário atual e substitui por `[0, 1, 2, 3]`. Outro K restaura o que foi guardado. Serve para mostrar o portal sem caçar os quatro inimigos. Não tira chave de pedestal já ocupado e não apaga esfera que ainda está no chão.

### Onde o portal está

O grupo nasce em `(-6, 0, 10)`, filho do castelo, no trecho aberto do pátio: longe dos dois prédios e da escada do adarve. `main.js` faz `new PortalSystem(castle)` **antes** de `collisionSystem.registerGroup(castle)`. A varredura da colisão só vê o que já está na hierarquia. Construir o portal depois deixaria o jogador atravessar a pedra.

O que é sólido e o que não é:

| Peça                                                       | Colide                                                                          | Por quê                                                                                                                                                                 |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base do pedestal (caixa 0,72 × 1,2 × 0,58)                 | sim                                                                             | Altura 1,2 m passa de `PLAYER.stepHeight` (1,05 m). O jogador esbarra, não sobe.                                                                                        |
| Prisma, contorno, esfera pousada, luz                      | a geometria do prisma entra com a base; linhas e luz não são sólidos de jogador | O contorno é `LineSegments`. A esfera é adicionada depois do registro.                                                                                                  |
| Disco do piso, aro, folhas da tampa, disco do poço, coluna | não (`userData.noCollision`)                                                    | A caixa alinhada de um cilindro ou de um toro do tamanho do círculo viraria um bloco no meio do pátio. A caixa da folha é calculada uma vez e não acompanha a abertura. |

### A forma do pedestal

Quatro pedestais nas diagonais, a 2,55 m do centro (`ângulo = π/4 + i · π/2`). `lookAt` num objeto que não é câmera aponta o **+Z local** para o centro da escotilha. A hipotenusa, construída para cair em +Z, fica virada para o vão.

A base é o retângulo: caixa com centro em `y = 0,6`, então a base toca o chão do grupo.

O prisma é um triângulo retângulo extrudado:

1. `Shape` no plano XY: `(0, 0)` → `(profundidade, 0)` → `(profundidade, subida)`. Ângulo reto em `(profundidade, 0)`, hipotenusa entre a origem e o ponto alto.
2. Extrusão ao longo de Z pela largura da caixa (0,72 m), sem bevel.
3. Centraliza e gira `rotateY(+π/2)`. Depois da rotação, a ponta baixa vai para **+Z** (o lado do vão) e a perna vertical do ângulo reto vai para **−Z**.

`wedgeRise` é 0,75 m. Alto o bastante para a rampa se ler de longe no pátio.

A esfera não encosta na rampa. O meio da hipotenusa está em `z = 0`, `y = baseHeight + rise/2`. A normal dessa face, com Y positivo e componente para +Z, é `(rise, depth)` em `(z, y)`, dividida pelo comprimento `L = hypot(depth, rise)`. O centro da esfera sobe essa normal por `raio + keyClearance` (0,22 + 0,22 m). A superfície da esfera fica 22 cm longe da pedra.

A corda entre pedestais vizinhos é `2,55 × √2 ≈ 3,6 m`. O raio de aproximação é 1,75 m, só na horizontal (a altura dos olhos não entra). A metade da corda (1,8 m) é maior que 1,75 m, então parado no centro o jogador não entrega chave nenhuma: precisa chegar em cada pedestal. Um frame pousa no máximo uma chave, no pedestal vazio mais perto.

### O que acontece quando a chave pousa

1. O pedestal marca `occupied`. Não aceita outra esfera.
2. Uma esfera nova, da cor retirada do inventário, entra como filha do pedestal, no ponto da hipotenusa. Ela gira com o `lookAt`.
3. Nasce uma `PointLight` na cor `emissive`, intensidade 2,4, alcance 7, `decay` 2, sem sombra.
4. Os dois contornos (caixa e prisma) ficam visíveis. O fio usa `color`; o halo usa `emissive`.

O contorno é `EdgesGeometry` com limiar de 20°: só as quinas, não cada aresta de um cilindro liso. Escala 1,015 afasta o fio da pedra para não brigar com ela (z-fighting). Um segundo `LineSegments`, escala 1,045, `AdditiveBlending`, `depthWrite: false`, `toneMapped: false`, faz o halo. Lambert não emite luz; o brilho pedido é este fio mais a luz pontual, que pinta a pedra Lambert na cor da esfera.

Enquanto ocupado, um seno (`elapsed × 3`, fase `i × 1,3`) pulsa a opacidade do fio e do halo, a intensidade da luz (em torno de 2,4) e a altura da esfera (±3,5 cm). As quatro não piscam juntas. No ponto mais baixo a esfera continua acima da hipotenusa.

### A escotilha

Quando os quatro estão ocupados, `opening` vira verdadeiro. `openAmount` sobe no máximo `delta / 2,2` por frame: a abertura leva 2,2 segundos. `smoothstep` (`t² (3 − 2t)`) acelera no começo e freia no fim.

A tampa são dois semicírculos extrudados, deitados com `rotateX(−π/2)`, corpo para **−Z**. A segunda folha tem `rotation.y = π`, então cobre a outra metade. Rotação **positiva** em X levanta o −Z. As duas dobradiças recebem o mesmo ângulo, até cerca de 1,2 rad (~69°). A tampa sobe; não fica de pé.

Por baixo: um disco violeta (`rgb(186, 120, 255)`) e uma coluna sem tampas. A geometria da coluna é transladada para o pivô ficar na base, então `scale.y` cresce para cima. Durante a abertura a escala vai até cerca de 2,55 e a opacidade do violeta vai de 0,15 a 0,85. A coluna usa um **clone** do material do disco. Se compartilhasse, o disco sumiria junto com a coluna fechada. O disco permanece.

O piso que une os pedestais é um cilindro fino (altura 5 cm) em `y = 0,055`, acima do pátio (`y = 0,02`), para os dois planos não brigarem. O aro é um toro deitado em volta do círculo.

---

## 3. Sistema dos inimigos

Arquivo: [`enemyManager.js`](../js/systems/enemyManager.js). Modelos em `T3/models/enemies/`, carregados por [`modelLoader.js`](../js/systems/modelLoader.js). Números em `ENEMY`.

### Quem são

Quatro inimigos, dois de cada tipo, como o enunciado pede: um no adarve, um dentro de um prédio, dois no pátio.

| Spawn                                 | Tipo                   | Onde                               | Patrulha                            |
| ------------------------------------- | ---------------------- | ---------------------------------- | ----------------------------------- |
| `(8, topo da muralha de trás, rearZ)` | Fantasma roxo, flutua  | Adarve dos fundos, faixa de ~1,5 m | eixo X, raio 1,5 m, velocidade 0,5  |
| `(-3, 0,2, -16)`                      | Monstro verde, rasteja | Interior do prédio oeste           | eixo X, raio 2 m, velocidade 0,4    |
| `(6, ~0,57, 12)`                      | Fantasma roxo, flutua  | Pátio, ao lado do prédio leste     | eixo Z, raio 1,2 m, velocidade 0,4  |
| `(-13, 0,2, 7)`                       | Monstro verde, rasteja | Pátio aberto                       | eixo Z, raio 2,5 m, velocidade 0,35 |

Os raios foram medidos contra a geometria real (largura do adarve, interior do prédio, torres) para a patrulha não enfiar o modelo na parede.

|                      | Fantasma                        | Monstro                |
| -------------------- | ------------------------------- | ---------------------- |
| Arquivo              | `floating-ghost.obj`            | `dragging-monster.obj` |
| Cor (Lambert)        | `rgb(150, 70, 190)`             | `rgb(60, 170, 80)`     |
| Tamanho (maior eixo) | 1,6 m                           | 1,9 m                  |
| Tiros para morrer    | 3                               | 5                      |
| Movimento vertical   | balanço ±0,25 m, velocidade 1,4 | no chão                |
| `facingOffset`       | π                               | π                      |

Os dois modelos foram autorados olhando para −Z. A fórmula de direção assume +Z. Somar π corrige, e o modelo anda para a frente.

O loader baixa cada OBJ uma vez, pinta todo material de Lambert na cor do tipo, escala para o maior eixo bater em `scale` e senta a base em `y = 0` local. Cada inimigo recebe um **clone com material próprio**. A geometria é compartilhada; o material não. O fade de morte de um não apaga o outro da mesma espécie. Se o arquivo faltar, entra um octaedro da mesma cor, para o spawn não ficar invisível.

### O que cada inimigo carrega

Tudo é filho de um `Group` na cena:

- o modelo;
- uma `PointLight` azul-clara `rgb(150, 190, 255)`, intensidade 2,5, alcance 10, sem sombra, em `y = escala × 1,05` — **acima** do corpo. Uma luz dentro do mesh deixa as faces de fora escuras, porque a normal aponta para longe dela. O chão em volta acende e o inimigo continua legível;
- uma barra de vida em `y = 2`: fundo `1,1 × 0,14` cinza, preenchimento vermelho com pivô na borda esquerda. `scale.x = hp / hpMáximo` encolhe da direita para a esquerda. `renderOrder` 10 e 11 mantém o preenchimento na frente do fundo. Os dois são `MeshBasicMaterial` e não projetam nem recebem sombra.

A barra é um billboard. O grupo do inimigo gira para a patrulha, então copiar o quaternion da câmera direto herdaria essa rotação. O código inverte o quaternion do pai e premultiplica o da câmera: no mundo, a barra olha para a câmera qualquer que seja a direção do modelo. O teste de profundidade continua o normal: uma muralha entre a câmera e o inimigo esconde a barra.

### Patrulha e bloqueio

Sem `patrol`, o inimigo ficaria no spawn. Com `patrol`, a posição horizontal é um seno:

```text
deslocamento = sin(tempo × velocidade + fase) × raio
```

A fase é aleatória, então os quatro não invertem o passo no mesmo instante. A direção do olhar amostra o mesmo seno 0,05 s à frente. A diferença desse ponto dá o ângulo `atan2(dx, dz)`. A rotação anda no máximo `1,5π` radianos por segundo. Sem esse teto, a volta do seno giraria o modelo 180° num único frame.

Inimigos **não** são registrados no `CollisionSystem`. Um fantasma flutuando não vira uma caixa de muralha, e o tiro precisa de um teste barato. O teste de tiro é uma esfera: o ponto do dardo contra `posição do grupo + hitRadius` no Y, com `hitRadius = escala × 0,5` (0,8 m no fantasma, 0,95 m no monstro). O primeiro inimigo vivo dentro do raio leva o dano. Eles não se sobrepõem, então no máximo um está no alcance.

O jogador é barrado num segundo passe, depois das paredes: cada inimigo é um círculo horizontal de raio `hitRadius + PLAYER.radius` (0,35 m). O deslize é por eixo, o mesmo esquema das muralhas. Dá para escorregar ao longo do corpo.

De dia (`nightFactor < 0,5`) os dois testes devolvem “não há inimigo”. O dardo segue até bater numa parede ou esgotar o alcance. O jogador atravessa o ponto onde o inimigo vai aparecer à noite.

### Dano, morte e a chave

Cada acerto tira 1 de `hp` e atualiza `scale.x` da barra. Em 0:

1. `fading = true`. Novo tiro nesse inimigo é ignorado.
2. A luz pontual é removida na hora, para o brilho não ficar no chão durante o fade.
3. `onEnemyDefeated` solta a chave na posição atual.
4. Durante 1 segundo (`fadeOutDuration`) a opacidade é `(1 − tempo/1) × nightFactor`. Corpo e barra somem juntos.
5. O grupo sai da cena e do array.

A opacidade de quem está vivo é só `nightFactor`. A de quem está morrendo é o produto dos dois, então um inimigo ferido no fim do amanhecer continua sumindo com o dia.

---

## Como os três se encontram

A cadeia que a banca pode pedir para repetir de cor:

1. **H** muda `target`. Em até 4 s, `t` vai de 0 a 1. Céu, sol e sombras acompanham.
2. `smoothstep` sobe `nightFactor`. Inimigos, barras e luzes azuis aparecem. Abaixo de 0,5 eles não tomam tiro e não barram o jogador.
3. O dardo chama `checkHit` e depois `damage`. No último tiro, a chave da próxima cor cai no chão debaixo do corpo.
4. A 1,6 m a esfera entra na pilha e o HUD sobe.
5. A 1,75 m (horizontal) de um pedestal vazio, a última chave da pilha pousa acima da hipotenusa, o contorno acende na cor dela e a luz pontual liga.
6. Na quarta, a tampa abre em 2,2 s e a coluna violeta sobe.

No loop de `main.js` a ordem deste trecho é: câmera, arma, projétil, inimigo, chave, portal, dia/noite, desenhar. O portal vê a posição e o inventário já atualizados neste frame. O dia/noite escreve o `nightFactor` depois da animação do inimigo, e o `render` desenha com esse valor.

---

## Roteiro da demonstração

Fazer nesta ordem. Cada passo mostra uma decisão da seção anterior.

1. Abrir de dia, olhar o portão. A fachada está clara e a sombra da torre cai para o pátio. Dizer: azimute 52°, elevação 58°, uma direcional só projeta sombra.
2. Entrar no pátio. Mostrar a escotilha fechada e os quatro prismas, sem contorno. Dizer: Lambert na pedra, chave ainda não pousou, então não há luz pontual colorida.
3. Apertar **H** e deixar os 4 segundos correrem. Acompanhar o relógio de 10:00 a 18:00, o céu e a cor da sombra (quente → azul). No meio, apontar que os inimigos ainda não estão visíveis (`smoothstep` só abre depois de `t = 0,42`).
4. Às 18:00, achar o fantasma do adarve e o monstro do pátio. Mostrar a poça azul no chão e a barra vermelha virada para a câmera. Atirar: a barra encolhe da direita. Fantasma cai em 3 tiros, monstro em 5.
5. Pegar a esfera. O HUD vai a `Chaves: 1/4`. Mostrar que ela é Phong (brilho próprio) e que balança acima do chão.
6. Se o tempo apertar, **K** completa as quatro cores. Andar até cada pedestal — não parar no centro. A cada pouso: fio na cor da esfera, halo, luz pontual, esfera acima da rampa.
7. Na quarta, a tampa sobe e a coluna aparece. Dizer: 2,2 s, `smoothstep`, material da coluna é um clone para o disco do fundo não sumir.

Voltar com **H** no fim, se sobrar tempo: os inimigos que ainda estão vivos somem de novo, e um dardo disparado de dia não os acerta.

---

## Perguntas que a banca pode fazer

### Iluminação

**Por que uma direcional e não um ponto de luz para o sol?**
O sol está tão longe que os raios chegam paralelos. `DirectionalLight` é esse modelo. A posição só dá a direção. Um ponto de luz faria a intensidade cair com a distância e a sombra seria uma câmera perspectiva, inadequada para cobrir o castelo inteiro com uma única fonte.

**Por que a mesma luz serve de sol e de lua?**
O enunciado pede um estado de cada vez. Duas direcionais ligadas ao mesmo tempo somariam intensidade e duas sombras. `t` interpola cor, intensidade, elevação e azimute do mesmo objeto.

**Por que** `dusk = t²` **e a posição usa** `t` **linear?**
O disco anda em velocidade constante no arco. O escurecimento acelera no fim da tarde. São duas leituras diferentes do mesmo horário, de propósito.

**Por que o azimute de manhã é 52° e não 0°?**
Azimute 0 é +X, a lateral do castelo. 52° ilumina a fachada do portão (+Z) e joga a sombra para dentro. Um azimute negativo na frente do portão deixava a fachada escura na primeira versão; 52° foi o ajuste que acende a entrada.

**Por que a elevação da lua ainda é 36°?**
Para a sombra não ficar comprida demais. 36° dá sombra de cerca de 1,4× a altura do objeto, ainda dentro do mapa de ±60 m.

**O que é o mapa de sombra e por que 2048?**
A direcional rende a cena numa textura de profundidade, vista da câmera ortográfica. 2048 é o tamanho dessa textura. Maior deixa a borda mais firme e custa mais GPU. A câmera cobre ±60 m, perto 0,5, longe 140.

**O que são bias e normalBias?**
Empurram a sombra para fora da superfície que a gerou. Sem eles aparece a listra de shadow acne. Demais, a sombra solta da base do muro.

**Por que PCF?**
`PCFShadowMap` filtra a comparação de profundidade e amacia a borda. Nesta build do three.js do curso, `PCFSoftShadowMap` cai de volta em PCF e avisa no console. O projeto pede PCF direto.

**Por que a fill e a hemisférica não projetam sombra?**
O enunciado pede a sombra da luz principal. Uma segunda sombra custa outro mapa e escurece a face que a fill existe para salvar. `castShadow = false` na fill é explícito.

**Por que Lambert no castelo e Phong só na chave?**
É a divisão do enunciado. Lambert reage à luz sem specularity: serve para pedra. Phong com `emissive` e `shininess` 80 faz a esfera brilhar sozinha e ainda receber o sol. A barra de vida fica em `MeshBasicMaterial` porque é interface, não pedra: precisa ser lida dentro da sombra e às 18:00.

**A chave projeta sombra?**
Sim. `createKeySphere` liga `castShadow` e `receiveShadow`. No pedestal ela continua projetando a sombra do sol/lua. A `PointLight` do pedestal não projeta.

**O que acontece se eu apertar H no meio?**
`target` inverte. `t` passa a andar para o outro extremo. Não há corte.

**O relógio é o tempo real?**
Não. É `10:00 + t × 8 h`. Quatro segundos de animação cobrem oito horas de jogo.

### Portal e chaves

**Por que o pedestal é caixa mais prisma, e não um cilindro?**
O enunciado pede um perfil poligonal: retângulo com triângulo retângulo em cima. A caixa é o retângulo. O `ExtrudeGeometry` do `Shape` de três pontos é o prisma. A esfera fica na normal da hipotenusa, não no topo plano.

**A esfera encosta na rampa?**
Não. O centro está a `raio + 0,22 m` ao longo da normal. Há 22 cm entre a superfície da esfera e a pedra, e o balanço de ±3,5 cm não come esse vão.

**Por que** `lookAt` **e não um ângulo na mão?**
Os quatro ângulos já posicionam o pedestal na diagonal. `lookAt` no centro do grupo garante que o +Z local (a ponta baixa do prisma) aponte para a escotilha, mesmo que o portal seja movido no config.

**Por que no centro do círculo eu não coloco as quatro de uma vez?**
A distância entre vizinhos é ~3,6 m. Cada pedestal só aceita o jogador a menos de 1,75 m, medidos na horizontal. Os círculos não se encontram. E cada frame gasta no máximo uma chave, a do pedestal mais perto.

**Por que a tampa e o aro não bloqueiam?**
A colisão do jogo é caixa alinhada aos eixos, calculada no registro. Um cilindro de 3,4 m de raio viraria um quadrado enorme. A folha, ao abrir, sai da caixa que foi medida fechada. `noCollision` tira essas peças da lista. A base do pedestal fica, e 1,2 m de altura passa do degrau que o jogador consegue subir (1,05 m).

**Posso colocar duas chaves no mesmo pedestal?**
Não. `occupied` rejeita o pedestal na busca. A cor que está nele é a que saiu do inventário naquele pouso.

**A ordem das cores é a ordem dos pedestais?**
Não. A cor segue a ordem das mortes (ou a pilha que K montou: vermelho, azul, verde, âmbar, e `pop` entrega âmbar primeiro). O pedestal é o vazio mais perto dos pés.

**K desfaz o portal?**
Não. Só troca o conteúdo da pilha. Esfera no chão continua no chão. Pedestal ocupado continua ocupado.

**A chave no chão bloqueia o tiro ou o pé?**
Não. Ela não é registrada como sólido. A coleta é distância ≤ 1,6 m.

**Por que a coluna não apaga o disco violeta?**
São materiais diferentes. A coluna usa `well.clone()`. Opacidade 0 na coluna fechada não altera o disco, que permanece no material original.

**O contorno é luz?**
O fio é geometria de aresta com `LineBasicMaterial`, mais um halo aditivo. A luz de verdade é a `PointLight` da mesma cor, alcance 7, sem sombra. Juntas, a pedra Lambert fica tingida e a quina lê como brilho.

**Quanto tempo a tampa leva, e ela abre para qual lado?**
2,2 segundos, com smoothstep. A folha estende-se para −Z local; rotação positiva em X levanta esse lado. A segunda folha já está girada 180° em Y, então sobe para o outro lado. O ângulo final é 1,2 rad.

**E se eu chegar no pedestal sem chave?**
`hasCarriedKey` falha e a função sai antes de medir distância.

### Inimigos

**Por que de dia eles não estão lá?**
O enunciado mostra inimigos no turno da noite. `nightFactor` 0 zera a opacidade, desliga `visible` e, abaixo de 0,5, anula tiro e bloqueio. Eles não são destruídos: o mesmo objeto volta no próximo anoitecer, com o HP que tinha, a menos que já tenha morrido e saído da cena.

**Por que o smoothstep começa em 0,42 e não junto com o céu?**
Para o corpo só aparecer quando o céu já escureceu. Antes disso um fantasma roxo no sol do meio-dia quebraria a leitura do enunciado.

**Quantos tiros, e o tiro atravessa?**
Fantasma: 3. Monstro: 5. Cada acerto é 1. O dardo é removido no primeiro inimigo que o teste alcança; não atravessa. Parede e alcance máximo também removem o dardo, e o teste do inimigo vem antes do teste do mundo.

**Por que a luz do inimigo é fraca e azul, e fica acima da cabeça?**
O enunciado pede uma luz de baixa intensidade e ainda assim identificável. Intensidade 2,5 e alcance 10 desenham uma poça de uns poucos metros sem lavar o pátio. A cor `rgb(150, 190, 255)` separa essa poça da lua. A altura `escala × 1,05` deixa a luz fora do volume: dentro do mesh, as normais apontam para fora e o corpo ficaria escuro.

**A luz do inimigo projeta sombra?**
Não. Sombra continua sendo a da direcional principal.

**A barra some atrás da parede?**
Sim. Ela usa o depth test padrão. `renderOrder` só ordena a barra contra o próprio fundo, não contra a muralha. O quaternion cancela a rotação do pai para a barra encarar a câmera.

**Eles são parede?**
De noite, sim, como círculo no plano XZ: raio do inimigo mais 0,35 m do jogador. Não entram na lista de caixas do castelo. De dia o círculo não é testado. Inimigo em fade também não bloqueia e não recebe tiro.

**Como eles não entram na parede?**
A patrulha é um seno de raio escolhido à mão para caber no adarve, no prédio ou no pátio. Não há desvio dinâmico. Se o raio fosse maior que o corredor, o modelo atravessaria a geometria visualmente; a colisão do jogador com a muralha continuaria valendo, a do inimigo não.

**Por que o modelo anda de frente?**
`facingOffset = π` nos dois. O OBJ olha para −Z; a conta de direção olha para +Z.

**Dois fantasma compartilham malha. O fade de um apaga o outro?**
A geometria é a mesma, em cache. O material é clonado por instância. Opacidade é do material daquele clone.

**O que cai no chão é a chave da cor do inimigo?**
A cor segue a ordem das mortes, não o tipo. O primeiro a morrer larga vermelho, seja fantasma ou monstro. Há uma chave por inimigo e um pedestal por chave: quatro e quatro.

**O inimigo morre no ar. A chave fica flutuando?**
Não. `findGroundY` apoia a esfera na superfície abaixo, com folga para o balanço de 0,15 m.

**Dá para matar de dia, se eu souber onde ele está?**
Não. `checkHit` retorna nulo enquanto `nightFactor < 0,5`. O grupo também está invisível.

### Ligação entre os três

**Qual é o menor caminho para abrir o portal numa banca curta?**
H até as 18:00, quatro abates, quatro coletas, quatro aproximações. Ou H, depois K, e só as quatro aproximações. K não substitui a explicação da morte: vale mostrar pelo menos um abate antes, para a chave “de verdade” aparecer.

**O que quebra se o portal for criado depois do** `registerGroup`**?**
Os pedestais não entram na lista de sólidos. O jogador atravessa a caixa de 1,2 m. A tampa já nasce com `noCollision`, então esse erro só apareceria na base.

**O dia/noite no fim do loop muda alguma coisa visível no mesmo frame?**
O `render` vem em seguida, então o céu e o `visible` dos inimigos deste `_apply` já saem na tela. A animação de patrulha deste frame ainda usou o fator anterior; a opacidade é reescrita por `setNightFactor` antes do desenho.
