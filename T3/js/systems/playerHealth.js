/**
 * Player HP bar, god mode (G), and the death / portal-cleared overlays.
 * The bar is a filled strip, never a number. God mode paints it gold and
 * ignores damage; turning it off restores the exact fraction saved at toggle.
 */
export class PlayerHealth {
   constructor() {
      this.hp = 1;
      this.savedHp = null;
      this.invulnerable = false;
      this.hasEnded = false;

      this.root = document.createElement('div');
      this.root.style.position = 'fixed';
      this.root.style.left = '50%';
      this.root.style.bottom = '28px';
      this.root.style.transform = 'translateX(-50%)';
      this.root.style.width = '280px';
      this.root.style.zIndex = '5';
      this.root.style.userSelect = 'none';
      this.root.style.pointerEvents = 'none';

      this.caption = document.createElement('div');
      this.caption.style.color = 'white';
      this.caption.style.fontFamily = 'sans-serif';
      this.caption.style.fontSize = '13px';
      this.caption.style.marginBottom = '4px';
      this.caption.style.textAlign = 'center';
      this.caption.style.minHeight = '16px';

      this.track = document.createElement('div');
      this.track.style.height = '18px';
      this.track.style.background = 'rgba(0, 0, 0, 0.55)';
      this.track.style.border = '2px solid rgba(255, 255, 255, 0.8)';
      this.track.style.overflow = 'hidden';

      this.fill = document.createElement('div');
      this.fill.style.height = '100%';
      this.fill.style.width = '100%';
      this.fill.style.background = '#c42828';

      this.track.appendChild(this.fill);
      this.root.append(this.caption, this.track);
      document.body.appendChild(this.root);

      this.overlay = document.createElement('div');
      this.overlay.style.position = 'fixed';
      this.overlay.style.inset = '0';
      this.overlay.style.display = 'none';
      this.overlay.style.alignItems = 'center';
      this.overlay.style.justifyContent = 'center';
      this.overlay.style.flexDirection = 'column';
      this.overlay.style.gap = '16px';
      this.overlay.style.background = 'rgba(0, 0, 0, 0.72)';
      this.overlay.style.color = 'white';
      this.overlay.style.fontFamily = 'sans-serif';
      this.overlay.style.zIndex = '40';
      this.overlay.style.textAlign = 'center';
      this.overlay.style.cursor = 'default';

      this.overlayTitle = document.createElement('div');
      this.overlayTitle.style.fontSize = '36px';
      this.overlayBody = document.createElement('div');
      this.overlayBody.style.fontSize = '18px';

      this.restart = document.createElement('button');
      this.restart.type = 'button';
      this.restart.textContent = 'Reiniciar';
      this.restart.style.fontSize = '18px';
      this.restart.style.padding = '10px 22px';
      this.restart.style.cursor = 'pointer';
      this.restart.addEventListener('click', () => window.location.reload());

      this.overlay.append(this.overlayTitle, this.overlayBody, this.restart);
      document.body.appendChild(this.overlay);

      this._refresh();
   }

   /** @param {number} fraction share of max HP, 0.1 or 0.01 */
   damage(fraction) {
      if (this.hasEnded || this.invulnerable) return;
      this.hp = Math.max(0, this.hp - fraction);
      this.sounds?.play('playerHit');
      this._refresh();
      if (this.hp <= 0) this._end('Você morreu', 'Os inimigos acabaram com você.');
   }

   /** 'G'. The second press puts the bar back where it was. */
   toggleInvulnerability() {
      if (this.hasEnded) return;
      if (!this.invulnerable) {
         this.savedHp = this.hp;
         this.invulnerable = true;
      } else {
         this.invulnerable = false;
         this.hp = this.savedHp ?? this.hp;
         this.savedHp = null;
      }
      this._refresh();
   }

   /** Portal cleared. */
   complete() {
      if (this.hasEnded) return;
      this.sounds?.play('portal');
      this._end('Portal atravessado', 'O castelo ficou para trás.');
   }

   _refresh() {
      this.fill.style.width = `${Math.max(0, this.hp) * 100}%`;
      this.fill.style.background = this.invulnerable ? '#e0b03a' : '#c42828';
      this.caption.textContent = this.invulnerable ? 'Invencível' : '';
   }

   _end(title, body) {
      this.hasEnded = true;
      this.overlayTitle.textContent = title;
      this.overlayBody.textContent = body;
      this.overlay.style.display = 'flex';
      if (document.pointerLockElement) document.exitPointerLock();
   }
}
