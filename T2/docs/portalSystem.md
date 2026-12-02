# `portalSystem.js` — escotilha, pedestais e chaves

Arquivo: [`T2/js/systems/portalSystem.js`](../js/systems/portalSystem.js)

Monta, dentro do castelo, o portal do pátio: uma escotilha circular no chão e quatro pedestais ao redor. Cada pedestal é um paralelepípedo com um prisma de triângulo retângulo em cima. A esfera da chave não encosta na rampa: fica elevada acima da hipotenusa, ao longo da normal da face. Quando a chave pousa, o contorno do pedestal acende na cor daquela esfera e uma luz pontual da mesma cor liga. Com as quatro no lugar, as duas metades da tampa sobem e uma coluna de luz sai do vão.

O grupo é filho do castelo, criado em `main.js` **antes** de `collisionSystem.registerGroup(castle)`. Por isso os pedestais entram na colisão junto com as muralhas. Tampa, aro e disco do poço marcam `userData.noCollision`: a caixa alinhada de um cilindro ou de um toro do tamanho do círculo inteiro viraria um bloco sólido no meio do pátio. A altura da base (`baseHeight` 1,2 m) passa de `PLAYER.stepHeight` (1,05 m), então o jogador esbarra no pedestal em vez de subir nele.

As medidas estão em `PORTAL`, em [`config.js`](../js/config.js). O centro fica em `(-6, 0, 10)`, trecho aberto do pátio, longe dos dois prédios e da escada do adarve.

As quatro cores das esferas estão em `KEY.colors`: vermelho, azul, verde e âmbar. A mesma cor vale para o Phong da esfera, o contorno e a luz pontual. Quem entrega a cor é `KeyManager.takeCarriedKey()`; quem desenha a esfera é `createKeySphere` (Phong + `emissive`). A pedra do pedestal é Lambert, como o resto do cenário — ver [`dayNightSystem.md`](dayNightSystem.md).

---

## Construtor (linhas 15-39)

```js
this.group = new THREE.Group();
this.group.name = 'Portal';
this.group.position.copy(PORTAL.position);
parent.add(this.group);
```

Tudo o que vem depois é filho desse grupo, em coordenadas locais. O mundo só aparece na hora de medir a distância até o jogador (`getWorldPosition`).

Três materiais Lambert:

- `stone`: `WORLD_COLORS.platform`, a tampa circular e os pedestais;
- `hatchStone`: `rgb(98, 90, 76)`, as duas folhas da escotilha, um pouco mais escuras que o piso para o círculo se ler no chão;
- `well`: violeta `rgb(186, 120, 255)`, transparente. O disco do fundo usa este. A coluna clona (`columnMaterial`) para poder mudar a opacidade sozinha — se compartilhasse o material, o disco sumiria junto com a coluna fechada. A coluna é `DoubleSide`, para ser vista de fora e de cima. Nasce com opacidade 0.

`openAmount` vai de 0 (tampa fechada) a 1 (aberta). `opening` só vira verdadeiro quando os quatro pedestais estão ocupados.

## `update` (linhas 46-50)

```js
update(delta, playerPosition, keyManager) {
   this.elapsed += delta;
   this._tryPlaceKey(playerPosition, keyManager);
   this._animate(delta);
}
```

Primeiro tenta pousar uma chave (o jogador já se moveu neste frame, porque `cameraManager.update` rodou antes). Depois anima tampa, coluna e o pulso do contorno. `elapsed` é o relógio do seno desse pulso.

## Piso e aro — `_addPad` (linhas 53-69)

```js
const pad = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.05, 32), stone);
pad.position.y = 0.055;
pad.userData.noCollision = true;
```

`radius` é `pedestalDistance + 0,85` (3,4 m): um disco fino que une os quatro pedestais. `y = 0,055` com altura 0,05 deixa a base em 0,03, acima do pátio (`y = 0,02`), para não brigar com o plano do chão (*z-fighting*).

O aro é um `TorusGeometry` deitado (`rotation.x = π/2`), raio interno o da escotilha, tubo de 7 cm, em `y = 0,1`. Os dois projetam e recebem a sombra do sol, mas não são sólidos.

## Escotilha — `_addHatch` (linhas 77-109)

Três peças, de baixo para cima:

1. **Disco** (`CircleGeometry`, 96% do raio), deitado em `y = 0,07`, material violeta. É o fundo que aparece quando a tampa abre.
2. **Coluna** (`CylinderGeometry` sem tampas, `openEnded: true`). `geometry.translate(0, 0.5, 0)` põe o pivô na base, então `scale.y` cresce para cima em vez de para os dois lados. Começa com `scale.y = 0,001` (escala 0 quebra a matriz). Também `noCollision`.
3. **Duas folhas**. `createHatchLeaf` faz um semicírculo extrudado:

```js
shape.absarc(0, 0, radius, 0, Math.PI, false);
geometry.translate(0, 0, -thickness / 2);
geometry.rotateX(-Math.PI / 2);
```

O arco de 0 a π no plano XY é a metade de cima. `rotateX(-π/2)` deita essa metade no plano XZ, com o corpo para **−Z** e o diâmetro em X. A espessura (7 cm) fica centrada em Y.

`leafA` usa essa geometria como está: cobre o semicírculo −Z. `leafB.rotation.y = π` gira o mesmo mesh 180°, então o −Z local aponta para +Z e cobre a outra metade. As duas dobradiças ficam em `y = 0,12`, um pouco acima do disco, para a tampa fechada esconder o violeta. As folhas projetam sombra e também são `noCollision`: a caixa delas, calculada uma vez no registro, não acompanha a abertura, e uma caixa alta no meio do círculo travaria o jogador.

## Pedestais — `_addPedestals` (linhas 115-159)

```js
const angle = Math.PI / 4 + i * (Math.PI / 2);
pedestal.position.set(
   Math.cos(angle) * PORTAL.pedestalDistance,
   0,
   Math.sin(angle) * PORTAL.pedestalDistance,
);
this.group.add(pedestal);
this.group.getWorldPosition(PEDESTAL_ANCHOR);
pedestal.lookAt(PEDESTAL_ANCHOR);
```

Quatro ângulos a partir de 45°, de 90° em 90°: os pedestais ficam nas diagonais, a 2,55 m do centro. `lookAt` num `Object3D` que não é câmera aponta o **+Z local** para o alvo. O alvo é a posição mundial do grupo, o centro da escotilha. A hipotenusa, construída para cair na direção +Z, fica virada para o vão.

A corda entre vizinhos é `2,55 × √2 ≈ 3,6 m`. O raio de aproximação é 1,75 m. Dois círculos de 1,75 m não se encontram no meio (a metade da corda é 1,8 m), então parado no centro o jogador não entrega chave nenhuma: precisa chegar em cada pedestal.

### A base

```js
const base = new THREE.Mesh(
   new THREE.BoxGeometry(PORTAL.baseWidth, PORTAL.baseHeight, PORTAL.baseDepth),
   stone,
);
base.position.y = PORTAL.baseHeight / 2;
```

Caixa de 0,72 × 1,2 × 0,58 m, centro em `y = 0,6`, base no chão do grupo. É o retângulo do perfil. Projeta e recebe sombra, e **não** tem `noCollision`: entra como sólido.

### O prisma — `createWedgeGeometry` (linhas 270-281)

```js
shape.moveTo(0, 0);
shape.lineTo(depth, 0);
shape.lineTo(depth, rise);
shape.closePath();
const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
geometry.translate(-depth / 2, 0, -width / 2);
geometry.rotateY(Math.PI / 2);
```

O `Shape` é o triângulo retângulo no plano XY: ângulo reto em `(depth, 0)`, hipotenusa de `(0, 0)` até `(depth, rise)`. `ExtrudeGeometry` empurra essa face ao longo de Z pela largura do pedestal (`baseWidth`). O `translate` centra o prisma. `rotateY(π/2)` troca os eixos: `(x, y, z)` vira `(z, y, −x)`. A ponta baixa, que estava em X negativo, vai para **+Z**; a perna vertical do ângulo reto vai para **−Z**.

O mesh sobe para `y = baseHeight`, sentado no topo da caixa. De lado, o desenho é o retângulo com o triângulo em cima. `wedgeRise` é 0,75 m, alto o bastante para a rampa se ler de longe, não um chanfro.

`createGlowOutline` (mais abaixo) é chamado nos dois meshes **antes** de `pedestal.add`. As linhas já são filhas da caixa e do prisma; entram no grupo junto com eles, invisíveis.

## Onde a esfera fica — `keySpotAboveHypotenuse` (linhas 252-262)

```js
const length = Math.hypot(baseDepth, wedgeRise);
const lift = KEY.radius + keyClearance;
return new THREE.Vector3(
   0,
   baseHeight + wedgeRise / 2 + (baseDepth / length) * lift,
   (wedgeRise / length) * lift,
);
```

A hipotenusa liga a ponta baixa (`z = +depth/2`, `y = baseHeight`) à ponta alta (`z = −depth/2`, `y = baseHeight + rise`). O meio está em `z = 0`, `y = baseHeight + rise/2`.

O vetor ao longo da rampa, da ponta baixa para a alta, é `(dz, dy) = (−depth, rise)`. Um perpendicular com Y positivo e componente para +Z (para fora da pedra, na direção do vão) é `(rise, depth)` em `(z, y)`. Dividir pelo comprimento `L = hypot(depth, rise)` normaliza.

`lift` é o raio da esfera (0,22 m) mais `keyClearance` (0,22 m). Somar `normal × lift` ao meio da hipotenusa afasta o **centro** da esfera da face exatamente o bastante para a superfície da esfera não tocar a rampa, e ainda sobrar 22 cm de vão. A esfera flutua acima da hipotenusa; não descansa nela.

## Contorno — `createGlowOutline` (linhas 307-334)

```js
const edges = new THREE.EdgesGeometry(mesh.geometry, 20);
const lines = new THREE.LineSegments(edges, material);
lines.visible = false;
lines.scale.setScalar(1.015);
```

`EdgesGeometry` com limiar de 20° guarda só as quinas (as do paralelepípedo e as do prisma), não cada aresta de um cilindro liso. O contorno nasce invisível e branco. A escala 1,015 afasta as linhas um pouco da superfície, para não brigarem com a pedra (*z-fighting*).

Há um segundo `LineSegments`, filho do primeiro, escala 1,045, com `AdditiveBlending` e `depthWrite: false`. É o halo. `toneMapped: false` nos dois impede o mapeamento de tom do renderer de lavar a cor. `lines.halo` guarda o filho para o pulso mudar a opacidade dele sem procurar na hierarquia.

Lambert não emite luz. O "brilho" pedido é este contorno mais a `PointLight` da chave, que pinta a pedra Lambert na cor da esfera.

## Pousar a chave — `_tryPlaceKey` e `_placeOn` (linhas 165-217)

```js
pedestal.group.getWorldPosition(PEDESTAL_ANCHOR);
const distance = Math.hypot(playerPosition.x - PEDESTAL_ANCHOR.x, playerPosition.z - PEDESTAL_ANCHOR.z);
```

A distância é só horizontal. A altura dos olhos não entra na conta: o jogador está sempre de pé. Entre os pedestais vazios dentro de `approachDistance` (1,75 m), vale o mais perto. Um frame pousa no máximo uma chave.

`takeCarriedKey` tira o último índice de cor do inventário e devolve `{ colorIndex, color, emissive }`. Sem chave carregada, a função sai antes. **K** enche o inventário com as quatro cores (e devolve o inventário anterior se for apertado de novo); os pedestais já preenchidos não se desfazem.

`_placeOn`:

- marca `occupied`, para este pedestal não aceitar outra esfera;
- cria a esfera com `createKeySphere(colorIndex)` e a põe no ponto da hipotenusa, filha do pedestal — assim ela gira com o `lookAt` e acompanha o grupo;
- guarda `restY` para o balanço não perder a altura calculada;
- cria `PointLight(emissive, 2,4, distância 7, decay 2)`. `castShadow = false`: a sombra do cenário continua sendo só a do sol/lua. A luz senta no mesmo ponto da esfera;
- liga os dois contornos (caixa e prisma) e pinta o fio com `color` e o halo com `emissive`.

Se os quatro estão `occupied`, `opening = true`.

## Animação — `_animate` (linhas 220-242)

```js
const swung = 1.2 * smoothStep(this.openAmount);
this.leafA.rotation.x = swung;
this.leafB.rotation.x = swung;
```

`openAmount` sobe no máximo `delta / 2,2` por frame, então a abertura leva `openDuration` segundos. `smoothStep` (`t² (3 − 2t)`) acelera no começo e freia no fim.

A folha estende-se para −Z local. Rotação **positiva** em X levanta esse −Z (regra da mão direita). `leafB` já está girado 180° em Y, então o +X local dele levanta a metade oposta. As duas tampas sobem como uma escotilha, cerca de 1,2 rad (~69°), sem chegar a ficar de pé.

A coluna cresce com o mesmo `smoothStep`: `scale.y` vai de quase 0 até cerca de 2,55. A opacidade do clone violeta vai de 0,15 a 0,85. O disco de baixo, no material original, permanece.

Em cada pedestal ocupado:

```js
const pulse = 0.55 + 0.45 * Math.sin(this.elapsed * 3 + pedestal.phase);
```

`phase = i * 1,3` desfasa os quatro, para não piscarem juntos. A opacidade do fio vai de cerca de 0,45 a 1; a do halo, mais baixa. A esfera oscila ±3,5 cm em Y em torno de `restY` — continua acima da hipotenusa no ponto mais baixo. A luz copia esse Y e a intensidade oscila em torno de `placedLightIntensity` (2,4 × entre 0,75 e 1), no mesmo ritmo do contorno.
