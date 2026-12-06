# `inputManager.js` — explicação linha a linha

Arquivo: [`T3/js/systems/inputManager.js`](../js/systems/inputManager.js)

`InputManager` centraliza a leitura contínua do teclado para o movimento do jogador (e para sprint/pulo, que andam na mesma trilha de polling), traduzindo eventos de tecla crus em perguntas de alto nível: "o jogador está tentando andar para frente?". Quem consome nunca vê nome de tecla.

Ele **não** usa mais o `KeyboardState` de [`libs/util/KeyboardState.js`](../../libs/util/KeyboardState.js), a classe utilitária do curso. A troca não foi estética — foi a correção de um bug reprodutível, e a próxima seção é o assunto principal deste documento.

Nem todo teclado passa por aqui. Os atalhos discretos — `C` (câmera orbital), `K`, `H`, `G` e os de música — são tratados por listeners de `keyup` crus onde são consumidos, porque precisam agir de dentro do evento original do navegador para conseguir pedir o pointer lock de forma confiável. Este módulo cuida só do que é **mantido pressionado**, mais o pulo.

---

## O bug que motivou a reescrita

**Sintoma:** terminar o jogo com uma tecla de movimento pressionada e clicar em *Reiniciar* deixava essa tecla pressionada para sempre na partida seguinte — o jogador nascia andando naquela direção e não havia como parar.

A causa está na mecânica do `KeyboardState`. Ele guarda, por tecla, um registro `{ down, pressed, up, updatedPreviously }` e divide o trabalho entre os eventos e o `update()`:

- `onKeyDown` **cria** o registro com `pressed: false` — e, se o registro já existe, não faz nada;
- `update()` é quem promove: se `!updatedPreviously`, escreve `down = true`, `pressed = true`, `updatedPreviously = true`;
- `onKeyUp` escreve `pressed = false`, e **não** mexe em `updatedPreviously`.

O defeito é a ordem. Se o `keyup` chega **antes do primeiro `update()` depois do `keydown`**, a sequência fica:

```
  keydown   ->  { pressed: false, updatedPreviously: false }
  keyup     ->  { pressed: false, updatedPreviously: false }   (sem efeito util)
  update()  ->  !updatedPreviously, entao pressed = true
```

A tecla acaba marcada como pressionada **depois de já ter sido solta**, e a partir daí só um outro `keyup` a limparia — que nunca vem, porque o dedo já saiu da tecla. Fica travada indefinidamente.

A janela é de um quadro, uns 16 ms, curta demais para alguém acertar de propósito. **Um reload acerta com facilidade.** O botão *Reiniciar* do overlay chama `window.location.reload()` enquanto a tecla de movimento ainda está fisicamente baixa; o documento novo sobe, recebe um `keydown` de autorepeat da tecla que continua segurada, e o `keyup` que vem poucos milissegundos depois cai justamente antes do primeiro `update()` daquele documento.

O comportamento foi reproduzido em teste automatizado contra a biblioteca real:

```
  OK  BUG REPRODUZIDO: solta antes do primeiro update -> marcada como pressionada
  OK  BUG REPRODUZIDO: segue pressionada depois de 600 quadros (10 s)
```

A correção é estrutural, não um remendo de tempo: o estado "está segurada" passou a ser escrito **direto pelos eventos**, sem intermediário. Assim ele não tem como discordar do teclado, e o `update()` só serve para o que é de borda.

A biblioteca em `libs/` **não foi alterada** — ela é material do curso e pode ser usada por outros trabalhos. Este módulo era o único consumidor dela no T3.

---

## Imports (linha 1)

```js
import { KEY_BINDINGS } from '../config.js';
```

Única dependência. O módulo não importa `three` nem a biblioteca do curso.

---

## `SPECIAL_KEYS` e `keyName` (linhas 9-23)

```js
function keyName(event) {
   const special = SPECIAL_KEYS[event.key];
   if (special) return special;
   if (/^Key[A-Z]$/.test(event.code)) return event.code.slice(3);
   return event.key.toUpperCase();
}
```

Traduz um `KeyboardEvent` do DOM para os nomes curtos que o `KEY_BINDINGS` usa. São só dez: `W`, `A`, `S`, `D`, `up`, `down`, `left`, `right`, `shift` e `space`.

A tabela `SPECIAL_KEYS` cobre o que não é letra, porque o DOM entrega nomes longos: `ArrowUp` em vez de `up`, `Shift` em vez de `shift`, e um espaço literal `' '` em vez de `space`.

As letras vêm de **`event.code`**, não de `event.key`: `'KeyW'` → `'W'`. A diferença importa fora do QWERTY. `event.key` é o **caractere** que a tecla produz, então num teclado AZERTY a tecla onde fica o `W` do WASD produz `'Z'` e o movimento sairia trocado; `event.code` é a **posição física**, que é o que uma ligação de movimento quer. O `KeyboardState` usava `event.keyCode`, que para letras é aproximadamente físico — então no teclado de quem escreveu o comportamento é o mesmo, e em outros layouts é melhor.

O `event.key.toUpperCase()` final é a rede de segurança: nenhuma tecla ligada hoje cai nele.

---

## Construtor (linhas 56-90)

Três coleções e quatro listeners. Nenhuma delas é por instância do jogo — são por instância do `InputManager`, e existe exatamente uma, criada no `main.js`.

```js
      /** Physically held keys, by KEY_BINDINGS name. */
      this.held = new Set();
```

`held` é a resposta de "esta tecla está baixa agora?", e é escrita **só** pelos dois listeners de teclado:

```js
      window.addEventListener('keydown', (event) => {
         const name = keyName(event);
         // `held` already dedupes, so autorepeat cannot fake a second press.
         if (!this.held.has(name)) this._pendingPresses.add(name);
         this.held.add(name);
      });

      window.addEventListener('keyup', (event) => {
         this.held.delete(keyName(event));
      });
```

Essas sete linhas são o conserto. Não há promoção atrasada, não há flag de "já atualizei", não há estado que o `update()` precise consertar depois: `keydown` adiciona, `keyup` remove. A ordem em que os dois chegam é irrelevante, porque não existe mais um terceiro passo para desalinhar.

O `Set` também resolve o autorepeat de graça. Segurar uma tecla faz o navegador disparar `keydown` repetidamente; `held.has(name)` já é verdadeiro a partir do segundo, então `_pendingPresses` — que é o que alimenta o pulo — só recebe a **primeira** pressão. Não foi preciso consultar `event.repeat`.

### O guarda de foco

```js
      const forgetEverything = () => {
         this.held.clear();
         this._pendingPresses.clear();
         this._presses.clear();
      };

      window.addEventListener('blur', forgetEverything);
      window.addEventListener('pagehide', forgetEverything);
      document.addEventListener('visibilitychange', () => {
         if (document.hidden) forgetEverything();
      });
```

Um `keyup` só é entregue ao documento **focado e visível**. Alt-tab com `W` baixa, ou trocar de aba, e a soltura acontece noutro lugar: o evento nunca chega aqui e a tecla ficaria presa em `held` — a mesma classe de problema do bug original, por outro caminho.

A escolha é esquecer tudo em vez de tentar adivinhar. Voltar o foco não restaura nada, e isso é proposital: a próxima pressão é o que o jogador de fato quer, não o resto de uma intenção de três segundos atrás. `pagehide` cobre a navegação e o cache de voltar/avançar.

---

## `_isAnyKeyPressed` (linhas 92-94)

```js
   _isAnyKeyPressed(keyNames) {
      return keyNames.some((keyName) => this.held.has(keyName));
   }
```

Existe porque `moveForward` e companhia são **arrays** de dois nomes (`['W', 'up']`): WASD e as setas valem igual, e o jogador pode alternar entre os dois esquemas sem o jogo notar.

---

## `update()` (linhas 97-100)

```js
   update() {
      this._presses = this._pendingPresses;
      this._pendingPresses = new Set();
   }
```

Muito menos trabalho do que antes. `held` não é tocada aqui — ela não precisa de quadro nenhum para estar correta. O que o `update()` faz é só girar a janela das pressões de borda: o que foi acumulado desde a última chamada passa a ser "o que foi pressionado neste quadro", e um `Set` vazio começa a juntar o próximo.

A ordem exigida continua a mesma, e o `main.js` a respeita: `inputManager.update()` é o primeiro passo do laço de renderização, antes de qualquer sistema consultar os métodos abaixo.

---

## `isMovingForward`, `isMovingBackward`, `isMovingLeft`, `isMovingRight` (linhas 102-116)

Quatro linhas cada, todas iguais: repassam o array correspondente do `KEY_BINDINGS` para `_isAnyKeyPressed`. São consultadas pelo [`cameraManager.js`](cameraManager.md) dentro do seu `update(delta, inputManager)`, que converte as quatro respostas em `moveForward`/`moveRight` do `PointerLockControls`.

---

## `isSprinting()` (linhas 119-121)

```js
   isSprinting() {
      return this.held.has(KEY_BINDINGS.sprint);
   }
```

Lê `held` direto, sem o `_isAnyKeyPressed`, porque `sprint` é um nome só (`'shift'`) e não um array. É **mantida pressionada**, não alternada: o `cameraManager` multiplica `PLAYER.walkSpeed` por `PLAYER.sprintMultiplier` enquanto a resposta for verdadeira.

---

## `isJumpRequested()` (linhas 124-126)

```js
   isJumpRequested() {
      return this._presses.has(KEY_BINDINGS.jump);
   }
```

O único método de **borda**: verdadeiro por exatamente um quadro depois da pressão, não enquanto a tecla está segurada. Sem isso, manter o espaço apertado pediria um pulo novo a cada quadro.

É aqui que a troca de biblioteca muda um detalhe para melhor. No `KeyboardState`, um `down` que caísse na janela ruim virava uma tecla travada; aqui, uma pressão e uma soltura dentro do mesmo quadro ainda registram **um** pulo — porque `_pendingPresses` recebeu a pressão no momento do evento — e não deixam resíduo em `held`.

---

## Verificação feita

Nada rodou em navegador. O módulo foi testado em Node contra um DOM mínimo (um registro de listeners compartilhado por `window` e `document`, como o borbulhamento real), despachando eventos sintéticos:

- **o bug antigo foi reproduzido** na biblioteca real, inclusive a permanência por 600 quadros;
- o módulo novo **não trava** no mesmo cenário, nem depois de 600 quadros;
- uso normal: pressionar move, soltar para imediatamente;
- pulo: um quadro só, autorepeat não gera um segundo, soltar e pressionar de novo gera outro;
- foco: `blur` e aba oculta esquecem as teclas;
- nomes: `ArrowUp` → `up`, `Shift` → `shift`, `KeyA` → `A`.

Quinze asserções, todas passando. O que **não** foi verificado, e só o navegador diz: se algum layout de teclado produz um `event.code` fora de `Key[A-Z]` para as letras do WASD.
