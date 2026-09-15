# `weaponSystem.js` — explicação linha a linha

Arquivo: [`T1/js/systems/weaponSystem.js`](../js/systems/weaponSystem.js)

`WeaponSystem` cria o cilindro que representa a arma (anexado à câmera, na parte inferior da tela) e é o único ponto de entrada que o resto do jogo usa para pedir um disparo. Não sabe nada sobre como o projétil se move depois de criado — isso é responsabilidade do `ProjectileManager` (ver [`docs/projectileManager.md`](projectileManager.md)).

---

## Imports e vetores reutilizáveis (linhas 1-6)

```js
import * as THREE from 'three';
import { setDefaultMaterial } from '../../../libs/util/util.js';
import { WEAPON } from '../config.js';

const MUZZLE_WORLD_POSITION = new THREE.Vector3();
const FIRE_DIRECTION = new THREE.Vector3();
```

- `THREE`: para `CylinderGeometry`, `Mesh` e `Vector3`.
- `setDefaultMaterial`: a função de `libs/util/util.js` usada em toda a base de exemplos do curso, aqui reaproveitada para o material da arma (só uma cor sólida — nada de textura).
- `WEAPON`: as constantes de dimensão/posição/cor da arma, em [`config.js`](../js/config.js).
- `MUZZLE_WORLD_POSITION`/`FIRE_DIRECTION`: dois `Vector3` criados **uma única vez**, no nível do módulo, e reaproveitados a cada tiro dentro de `fire()` — o mesmo padrão de otimização (evitar alocar objetos novos por chamada) usado em `collisionSystem.js` e internamente pelo próprio `PointerLockControls.js` do three.js.

## Comentário da classe (linhas 8-19)

Explica o papel da arma: um cilindro-placeholder anexado como filho da câmera (então se move junto com o olhar do jogador, sempre parecendo estar "na mão" dele), e que todo tiro sai exatamente na direção que a mira (o centro da tela) está apontando — ou seja, o vetor "para frente" da própria câmera.

## Construtor (linhas 20-31)

```js
export class WeaponSystem {
   /**
    * @param {THREE.PerspectiveCamera} camera camera the gun is attached to and aims from
    * @param {import('./projectileManager.js').ProjectileManager} projectileManager receives spawned shots
    */
   constructor(camera, projectileManager) {
      this.camera = camera;
      this.projectileManager = projectileManager;
      /** @type {THREE.Mesh|null} */
      this.gunMesh = null;
      this.lastShotTime = -Infinity;
   }
```

Guarda as duas referências recebidas (a câmera, para saber posição/direção de mira; o `ProjectileManager`, para quem repassar cada tiro). `this.gunMesh` começa `null` porque o mesh só é criado depois, por `createGunMesh()` — separar "criar a instância da classe" de "criar a geometria 3D" permite que `main.js` monte todos os sistemas primeiro e só depois construa a geometria, na ordem que fizer mais sentido. `this.lastShotTime = -Infinity`: o "relógio" do último tiro começa infinitamente no passado, garantindo que o **primeiro** tiro nunca seja bloqueado pelo cooldown (qualquer tempo atual finito, menos infinito negativo, é sempre maior que qualquer `fireCooldown` finito).

## `createGunMesh()` (linhas 33-49)

```js
   createGunMesh() {
      const geometry = new THREE.CylinderGeometry(WEAPON.gunRadius, WEAPON.gunRadius, WEAPON.gunLength, 16);
      const material = setDefaultMaterial(WEAPON.gunColor);

      this.gunMesh = new THREE.Mesh(geometry, material);
      // A cylinder's height runs along its local Y axis by default; rotate
      // it so its length instead runs along the camera's forward (-Z) axis.
      this.gunMesh.rotation.x = Math.PI / 2;
      this.gunMesh.position.copy(WEAPON.gunOffset);

      this.camera.add(this.gunMesh);
   }
```

- `CylinderGeometry(WEAPON.gunRadius, WEAPON.gunRadius, WEAPON.gunLength, 16)`: um cilindro simples (mesmo raio no topo e na base — paredes retas), com 16 lados no polígono que aproxima o círculo. Serve como "arma" provisória (o enunciado explicitamente aceita essa geometria como um placeholder para futuras etapas).
- `setDefaultMaterial(WEAPON.gunColor)`: a mesma função de utilidade usada em todos os exemplos do curso, aqui só com uma cor sólida cinza-escura.
- `this.gunMesh.rotation.x = Math.PI / 2`: por padrão, um cilindro do three.js tem sua altura ao longo do eixo **Y local** (em pé, como uma lata). Rotacionar 90° em X deita esse eixo para o **Z local** — necessário porque queremos que o comprimento do "cano" aponte para frente (o eixo -Z da câmera), não para cima.
- `this.gunMesh.position.copy(WEAPON.gunOffset)`: posiciona a arma usando o deslocamento pré-configurado no config (`(0.35, -0.3, -0.6)`: um pouco à direita, abaixo e à frente do "olho" da câmera) — como essa posição é definida **antes** de adicionar o mesh como filho da câmera, ela é automaticamente interpretada em **espaço local à câmera**, não em espaço do mundo.
- `this.camera.add(this.gunMesh)`: torna o cilindro filho da câmera. É essa relação pai-filho que faz a arma "seguir" a câmera automaticamente sempre que ela se move/gira — sem nenhum código adicional em `update()` para reposicionar a arma a cada frame.

## `setVisible(visible)` (linhas 51-58)

```js
   /**
    * Shows or hides the gun model, e.g. while the orbital inspection
    * camera is active, where there is no first-person weapon to display.
    * @param {boolean} visible
    */
   setVisible(visible) {
      if (this.gunMesh) this.gunMesh.visible = visible;
   }
```

Só alterna a flag nativa `visible` de um `Object3D` do three.js (que faz o renderer pular esse mesh ao desenhar a cena, sem removê-lo da hierarquia). O `if (this.gunMesh)` protege contra chamar isso antes de `createGunMesh()` ter sido executado (`this.gunMesh` ainda `null`). É chamado por [`main.js`](../js/main.js) através do callback `cameraManager.onOrbitModeChange(...)`, para esconder a arma enquanto o jogador está no modo de câmera orbital (onde não faz sentido ver uma arma "flutuando" numa câmera livre, sem relação de primeira pessoa).

## `fire()` (linhas 60-76)

```js
   /**
    * Attempts to fire a shot towards the direction the crosshair is
    * pointing at (i.e. the camera's forward vector), respecting
    * WEAPON.fireCooldown so a single click can't be double-counted.
    */
   fire() {
      if (!this.gunMesh) return;
```

Sai imediatamente se a arma ainda não foi criada — proteção defensiva, já que `fire()` é chamado a partir de um listener de mouse em `main.js`, sem controle direto sobre a ordem de inicialização.

```js
      const now = performance.now() / 1000;
      if (now - this.lastShotTime < WEAPON.fireCooldown) return;
      this.lastShotTime = now;
```

- `performance.now()`: relógio de alta precisão do navegador, em milissegundos desde que a página carregou; dividido por 1000, vira segundos (para bater com a unidade de `WEAPON.fireCooldown`, também em segundos).
- `if (now - this.lastShotTime < WEAPON.fireCooldown) return;`: se ainda não se passou tempo suficiente desde o último tiro, ignora esta chamada — essa é a proteção contra disparos "duplicados" (por exemplo, se por algum motivo dois eventos de clique chegassem muito próximos um do outro).
- `this.lastShotTime = now`: só é atualizado se o tiro **não** foi bloqueado pelo cooldown acima — ou seja, só registra o instante de tiros que de fato aconteceram.

```js
      this.gunMesh.getWorldPosition(MUZZLE_WORLD_POSITION);
      FIRE_DIRECTION.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

      this.projectileManager.spawnProjectile(MUZZLE_WORLD_POSITION, FIRE_DIRECTION);
   }
}
```

- `this.gunMesh.getWorldPosition(MUZZLE_WORLD_POSITION)`: como o cilindro é filho da câmera, sua `.position` é só o deslocamento local (`WEAPON.gunOffset`); `getWorldPosition` calcula a posição real no mundo, combinando esse deslocamento com a posição/rotação atual da câmera (internamente chama `updateWorldMatrix(true, false)` antes de ler, garantindo que o valor não esteja desatualizado mesmo chamado fora do loop de renderização), e escreve o resultado dentro do vetor reutilizado `MUZZLE_WORLD_POSITION`.
- `FIRE_DIRECTION.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize()`: calcula a direção para onde a câmera está olhando. `(0, 0, -1)` é o vetor "para frente" no espaço **local** da câmera (convenção do three.js: uma câmera sem nenhuma rotação olha ao longo do seu -Z local); `applyQuaternion` gira esse vetor pela rotação atual da câmera, convertendo-o para o espaço do **mundo**; `normalize()` garante comprimento 1 (defensivo contra erro de ponto flutuante acumulado, já que girar um vetor unitário por um quaternion normalizado já deveria preservar o comprimento).
- `this.projectileManager.spawnProjectile(MUZZLE_WORLD_POSITION, FIRE_DIRECTION)`: entrega os dois vetores calculados para o `ProjectileManager` criar de fato a esfera do projétil. Repare que esses dois `Vector3` são **reutilizados** a cada chamada de `fire()` — é seguro porque `spawnProjectile` copia/clona os valores para dentro do projétil antes de retornar (ver [`docs/projectileManager.md`](projectileManager.md)), então sobrescrevê-los no próximo tiro não afeta projéteis já disparados.
