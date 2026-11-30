# `torchPlacements.js` — explicação linha a linha

Arquivo: [`T3/js/shaders/torchPlacements.js`](../js/shaders/torchPlacements.js)

Onde cada tocha fica, e para onde ela aponta. É o arquivo que responde à lista do enunciado — "tochas em todas as partes internas (construções internas, torres cilíndricas, torres centrais), no pórtico de entrada (duas) e em cada um dos pedestais" — e responde **em dados**: acrescentar uma tocha é acrescentar uma entrada, sem tocar no [`torchSystem.js`](torchSystem.md).

São 17 no total: 4 nos prédios internos, 4 nas torres cilíndricas, 3 nas torres centrais, 2 no pórtico e 4 nos pedestais.

---

## Duas decisões que moldam o arquivo

**A maioria das âncoras é derivada do config do castelo, não digitada como coordenada de mundo.** O castelo é arquivo de outro integrante; uma tocha com coordenada fixa acabaria dentro de uma parede na primeira vez que alguém mexesse numa torre, e sem erro nenhum aparecer. Só os dois prédios internos são posicionados à mão, porque "um bom ponto naquela parede" é um julgamento que nenhuma fórmula faz.

**A convenção de orientação.** A tocha é autorada com o braço ao longo do **+Z local**, então `rotationY` é o ângulo que leva +Z para a direção em que o braço deve se projetar. Rotacionar por `t` em torno de Y leva +Z para `(sin t, 0, cos t)` — é essa identidade que todas as contas do arquivo usam. O modelo de tocha fornecido já é autorado assim, então não precisa de rotação corretiva.

**O que o `y` significa.** É a **base do suporte**, não o ponto em que ele encosta na parede: o `loadObjModel` deixa o modelo importado em pé sobre o próprio `y = 0` local. Com `SHADERS.torch.height` em 0,6, a placa toca a parede entre `y + 0,09` e `y + 0,36`, e a cesta acaba em `y + 0,56`. Foi por isso que todas as alturas deste arquivo baixaram cerca de 0,45 quando o asset modelado por primitivas foi trocado pelo `.obj`.

---

## Imports e constantes derivadas (linhas 1-55)

```js
import { CASTLE, PORTAL, PORTICO, ROUND_TOWER } from '../config.js';
```

```js
const TOWER_RADIUS = CASTLE.towerDiameter / 2;
const TOWER_INNER_RADIUS = TOWER_RADIUS - ROUND_TOWER.wallThickness;
const TOWER_FLOOR_Y = CASTLE.wallHeight + CASTLE.wallWalkThickness + ROUND_TOWER.floorOffset;

const TOWER_ROOF_Y = CASTLE.towerHeight + CASTLE.towerFloorThickness;
```

As quatro grandezas da geometria do castelo que o arquivo precisa, montadas das mesmas constantes que o [`roundTower.js`](roundTower.md) usa para construir as torres. `TOWER_FLOOR_Y` dá 8,16 e `TOWER_ROOF_Y` dá 10,2 — mas os números não aparecem no arquivo, o que é o ponto.

Os três `Vector3` de escopo de módulo (`PORTAL_CENTER`, `PEDESTAL_CENTER`, `OUTWARD`) são rascunho reaproveitado pela função dos pedestais.

## `buildTorchPlacements` (linhas 66-74)

```js
export function buildTorchPlacements(portalSystem) {
   return [
      ...interiorBuildingTorches(),
      ...roundTowerTorches(),
      ...centralTowerTorches(),
      ...porticoTorches(),
      ...pedestalTorches(portalSystem),
   ];
}
```

Uma função por grupo do enunciado, concatenadas na ordem em que ele as lista. Recebe o portal porque as quatro tochas de pedestal são lidas das posições de mundo reais dos pedestais, não re-derivadas de `PORTAL.position`.

## `interiorBuildingTorches` (linhas 86-95)

```js
      // Building A - interior spans x [-7.55, 1.55], z [-19.55, -8.45].
      { x: -3, y: 1.95, z: -19.3, rotationY: 0 },
      { x: 1.3, y: 1.95, z: -14, rotationY: -Math.PI / 2 },
```

Duas por prédio, nas faces internas das paredes norte e leste. As coordenadas vêm das duas chamadas a `createBuilding` em [`castleInterior.js`](castleInterior.md): prédio A em (−3, −14), 10 × 12; prédio B em (11, 4), 8 × 12; paredes de 0,45.

`rotationY: 0` na parede norte manda o braço para +Z, isto é, para dentro da sala. `-Math.PI / 2` na parede leste leva +Z para −X, também para dentro. Com a base em 1,95, a cesta fica em 2,51 e o topo da chama em 2,84 — acima da cabeça (o jogador tem 1,7) e abaixo da laje de 5 m.

## `roundTowerTorches` (linhas 105-133)

Uma dentro de cada torre de canto, na parede da câmara **em frente à porta**, para ser a primeira coisa iluminada quando o jogador entra em vez de algo às costas dele.

```js
      const doorAngle = Math.atan2(-Math.sign(x), -Math.sign(z));
      const wallAngle = doorAngle + Math.PI + TOWER_SLIT_CLEARANCE;

      return {
         x: x + Math.sin(wallAngle) * wallRadius,
         y: TOWER_FLOOR_Y + 1.75,
         z: z + Math.cos(wallAngle) * wallRadius,
         rotationY: doorAngle + TOWER_SLIT_CLEARANCE,
      };
```

Reproduz a matemática de posicionamento do [`roundTower.js`](roundTower.md): os mesmos quatro centros, o mesmo `doorAngle` derivado de qual canto a torre ocupa.

### Por que não exatamente de frente para a porta

A primeira versão usava `wallAngle = doorAngle + π` — de frente para a porta, e aparentemente óbvio. Na prática a tocha aparecia **flutuando dentro da janela**, e o motivo é geométrico:

- o `roundTower.js` abre as seteiras em `doorAngle + π + ROUND_TOWER.slitAngles`, que é `{−0,9, 0, +0,9}`. O offset **0** é exatamente `doorAngle + π`;
- o trio superior vai de `y = 8,86` a `10,61`, e a tocha estava em `9,91` com a placa em 10,00–10,27 e a cesta em 10,47.

Ou seja: coincidia com a seteira nos dois eixos de uma vez, e o suporte ficava montado no vão. Não havia como resolver pela altura — entre o piso (8,16) e a base do vão (8,86) sobram 0,70 m, e entre o topo do vão (10,61) e a laje (11,16) sobram 0,55, contra os 0,92 que a tocha mais a chama ocupam.

A correção é angular. `TOWER_SLIT_CLEARANCE = 0.45` põe a tocha a meio caminho entre a seteira do meio e a seguinte: **0,81 m de arco** livre de qualquer uma das três, verificada fora do retângulo da escada nas quatro torres, e ainda praticamente de frente para quem entra.

### A soma dos ângulos

O `rotationY` não é arbitrário. O braço tem que apontar de volta para o centro da torre, ou seja, na direção oposta à da parede: `wallAngle + π`. Com `wallAngle = doorAngle + π + 0,45`, isso dá `doorAngle + 2π + 0,45` — os dois π se cancelam e sobra `doorAngle + TOWER_SLIT_CLEARANCE`. Verificado por produto escalar: 1,000 nas quatro torres.

## `centralTowerTorches` (linhas 151-168)

```js
   const squareInset = CASTLE.towerDiameter / 2 - CASTLE.towerParapetThickness;
   const rearInset = CASTLE.rearTowerDepth / 2 - CASTLE.towerParapetThickness;
```

```js
      { x: CASTLE.rearLeftX - sideOut - squareInset, y, z: 0, rotationY: Math.PI / 2 },
      { x: CASTLE.rearRightX + sideOut + squareInset, y, z: 0, rotationY: -Math.PI / 2 },
      { x: 0, y, z: CASTLE.rearZ - rearOut - rearInset, rotationY: 0 },
```

As três torres que não são de canto: duas quadradas no meio das cortinas laterais e a traseira.

O detalhe que decide o posicionamento: **essas torres são blocos maciços**, sem câmara interna — `createSquareTower` e `createRearTower` criam um bloco esculpido com seteiras, mais um piso e um parapeito no topo. Então o único "dentro" que elas têm é a plataforma do telhado.

A primeira versão punha a tocha no **centro** do telhado, e isso tinha o mesmo problema das torres redondas por outro caminho: o asset é um suporte de parede, e no meio de uma plataforma aberta a placa de fixação não encosta em nada — lê como flutuando.

A correção é encostar no **parapeito**. O `addRectParapet` do [`castleExterior.js`](castleExterior.md) o constrói com 0,35 de espessura em volta da borda, indo de `y = 10,20` a `11,30`; uma tocha em pé no telhado a 10,20 tem a placa em 10,29–10,56, dentro dessa faixa. Os dois `inset` acima são a distância do centro da torre até a face interna do parapeito: 2,65 nas duas geometrias.

A face escolhida é a **externa**, para o braço alcançar para dentro, sobre o pátio, em vez de para fora sobre o vazio. Os três `rotationY` seguem sendo as três direções "para dentro": +X para a torre oeste, −X para a leste, +Z para a traseira.

## `porticoTorches` (linhas 174-182)

```js
   const x = PORTICO.openingWidth / 2 + 0.45;
   const z = PORTICO.centerZ + PORTICO.depth / 2 + 0.1;
```

As duas que o enunciado pede nominalmente, flanqueando o arco de entrada na **face externa** para que apareçam na aproximação pela ponte. O `x` sai de meia abertura mais uma folga, o que as põe nos pilares e dentro da largura do pórtico (±2,15 contra 5,2 de largura total).

## `pedestalTorches` (linhas 202-229)

O enunciado diz "pensem no melhor posicionamento neste caso", e esta é a resposta.

```js
      OUTWARD.subVectors(PEDESTAL_CENTER, PORTAL_CENTER).setY(0).normalize();

      const offset = PORTAL.baseDepth / 2 + 0.02;

      return {
         x: PEDESTAL_CENTER.x + OUTWARD.x * offset,
         y: PORTAL_CENTER.y + 0.48,
         z: PEDESTAL_CENTER.z + OUTWARD.z * offset,
         rotationY: Math.atan2(OUTWARD.x, OUTWARD.z),
      };
```

O suporte é fixado na **face externa do próprio pedestal** — o lado que aponta para longe do alçapão. Três lugares foram descartados por motivo concreto:

- **em cima da cunha** é onde a chave fica apoiada; uma chama ali cobriria justamente o objeto que o jogador precisa ver;
- **no lado do pátio** é de onde o jogador se aproxima, e `PORTAL.approachDistance` é só 1,75 m — a tocha atrapalharia a chegada;
- **na face externa**, a chama ilumina a chave por baixo, não obstrui nada, e as quatro juntas desenham o círculo do portal no chão.

Montado no pedestal e não num poste solto ao lado por um motivo que vem do asset: ele é um **suporte de parede**, e a placa de fixação precisa de uma superfície real para encostar. Aqui fora, a caixa do pedestal é a única que existe.

O deslocamento é `PORTAL.baseDepth / 2 + 0.02` = 0,31 m do centro do pedestal, que põe a placa rente à face. Isso funciona porque o `portalSystem` faz `lookAt` apontando o +Z de cada pedestal para o alçapão — então a face externa é exatamente a direção radial calculada acima.

A altura `+0.48` é baixa na base de 1,2 m: a cesta fica em 1,04, **abaixo** da chave, iluminando-a de baixo em vez de ficar na frente dela.

E o `rotationY` aponta o braço para **fora** (`atan2(OUTWARD.x, OUTWARD.z)`), como em todo suporte: longe da superfície de fixação. A chama acaba do lado de fora do pedestal, não sobre ele.

A posição vem de `getWorldPosition` dos pedestais reais, não de recalcular ângulos a partir de `PORTAL.pedestalDistance`. É mais robusto: se alguém mover o portal, as tochas vão atrás.

---

## Verificação feita

As 17 posições foram validadas **importando este módulo de verdade** em node — com o import de `three` reescrito para o build do repositório e um portal falso reproduzindo o que `portalSystem._addPedestals` monta. Não é inspeção visual; é teste.

O que foi conferido:

- **As 4 tochas de prédio** estão dentro do interior de cada prédio (descontada a espessura de parede) e abaixo da laje de 5 m.
- **As 4 de torre redonda** estão na parede da câmara, com **0,81 m de arco de folga** da seteira mais próxima, **fora do retângulo da escada** nas quatro, e o **braço aponta para o centro** da torre (cosseno 1,000 por produto escalar). Esta é a checagem que faltava na primeira versão, quando as quatro estavam montadas dentro da seteira superior.
- **As 3 de torre central** estão exatamente na face interna do parapeito (±24,45 em X, −29,45 em Z) e com a placa dentro da faixa vertical dele (10,29–10,56 contra 10,20–11,30).
- **As 2 do pórtico** flanqueiam o vão em ±2,15 e caem dentro da largura de 5,2.
- **As 4 de pedestal** estão exatamente a 0,31 m do centro do pedestal (rente à face externa), com o **braço apontando para fora** por produto escalar, e a cesta abaixo da altura da chave.

A tabela completa que o teste imprime:

```
#   local            x       y       z     rotY  braco(x,z)     cesta
 1  predio A n       -3.00   1.95  -19.30     0  (0.00, 1.00)    2.51
 2  predio A e        1.30   1.95  -14.00   -90  (-1.00, 0.00)   2.51
 3  predio B n       11.00   1.95   -1.30     0  (0.00, 1.00)    2.51
 4  predio B e       14.30   1.95    4.00   -90  (-1.00, 0.00)   2.51
 5  torre red 1     -21.77   9.91   28.22   161  (0.33, -0.94)  10.47
 6  torre red 2      23.22   9.91   26.77  -109  (-0.94, -0.33) 10.47
 7  torre red 3     -23.22   9.91  -26.77    71  (0.94, 0.33)   10.47
 8  torre red 4      21.77   9.91  -28.22   -19  (-0.33, 0.94)  10.47
 9  torre quad O    -24.45  10.20    0.00    90  (1.00, 0.00)   10.76
10  torre quad L     24.45  10.20    0.00   -90  (-1.00, 0.00)  10.76
11  torre traseira    0.00  10.20  -29.45     0  (0.00, 1.00)   10.76
12  portico -x       -2.15   2.15   29.90     0  (0.00, 1.00)    2.71
13  portico +x        2.15   2.15   29.90     0  (0.00, 1.00)    2.71
14  pedestal 1       -3.98   0.48   12.02    45  (0.71, 0.71)    1.04
15  pedestal 2       -8.02   0.48   12.02   -45  (-0.71, 0.71)   1.04
16  pedestal 3       -8.02   0.48    7.98  -135  (-0.71, -0.71)  1.04
17  pedestal 4       -3.98   0.48    7.98   135  (0.71, -0.71)   1.04
```

O que **não** foi verificado: se cada tocha está num lugar *bonito*. As checagens provam que nenhuma está dentro de uma parede ou apontando para o lugar errado, o que é a classe de erro que importa — mas a escolha de parede nos prédios internos, por exemplo, só se julga olhando.
