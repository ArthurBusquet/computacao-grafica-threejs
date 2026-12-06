import { KEY_BINDINGS } from '../config.js';

/**
 * Maps a DOM KeyboardEvent onto the short names KEY_BINDINGS uses.
 *
 * Letters come from `event.code` ('KeyW' -> 'W') rather than `event.key`, so
 * the binding is to the physical key and does not move with the layout.
 */
const SPECIAL_KEYS = {
   ArrowUp: 'up',
   ArrowDown: 'down',
   ArrowLeft: 'left',
   ArrowRight: 'right',
   Shift: 'shift',
   ' ': 'space',
};

function keyName(event) {
   const special = SPECIAL_KEYS[event.key];
   if (special) return special;
   if (/^Key[A-Z]$/.test(event.code)) return event.code.slice(3);
   return event.key.toUpperCase();
}

/**
 * InputManager centralizes keyboard reading for continuous player
 * movement (and sprint/jump, which ride the same polling loop), so the
 * rest of the game asks simple questions ("is the player trying to move
 * forward?") instead of knowing about raw key names.
 *
 * Toggles that must act from inside the original browser event - to
 * reliably request the pointer lock - are wired directly where they are
 * consumed instead of being polled here: firing happens on the DOM
 * 'mousedown' event (main.js), and toggling the orbital camera happens on
 * the 'keyup' event for 'C' (CameraManager).
 *
 * This used to delegate to libs/util/KeyboardState.js, which latches a key
 * as held forever if its keyup lands before the first update() after the
 * keydown. KeyboardState creates its entry with `pressed: false` and only
 * update() promotes it to `pressed: true`, checking a `updatedPreviously`
 * flag that keyup never clears - so a press and release inside the same
 * frame ends with the key marked pressed and nothing left to release it.
 *
 * One frame is too short to do by hand, but a page reload hits it reliably:
 * the Reiniciar button on the end-of-game overlay calls location.reload()
 * while a movement key is still physically down, the fresh document picks
 * up an autorepeat keydown, and the release that follows a few milliseconds
 * later arrives before that document's first update(). The player then
 * walks in that direction for the rest of the run.
 *
 * Here `held` is written straight from the events instead, so it cannot
 * disagree with the keyboard, and update() only drains the edge-triggered
 * presses.
 */
export class InputManager {
   constructor() {
      /** Physically held keys, by KEY_BINDINGS name. */
      this.held = new Set();
      /** Keys whose keydown arrived since the last update(). */
      this._pendingPresses = new Set();
      /** Keys pressed during the frame being processed now. */
      this._presses = new Set();

      window.addEventListener('keydown', (event) => {
         const name = keyName(event);
         // `held` already dedupes, so autorepeat cannot fake a second press.
         if (!this.held.has(name)) this._pendingPresses.add(name);
         this.held.add(name);
      });

      window.addEventListener('keyup', (event) => {
         this.held.delete(keyName(event));
      });

      // A keyup is only delivered to the focused, visible document. Alt-tab
      // or switch tabs with a key down and the release is never seen here,
      // which would strand that key as held. Forget everything instead: the
      // next keydown is what the player actually wants.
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
   }

   _isAnyKeyPressed(keyNames) {
      return keyNames.some((keyName) => this.held.has(keyName));
   }

   /** Must be called once per rendered frame, before reading any key/mouse state below. */
   update() {
      this._presses = this._pendingPresses;
      this._pendingPresses = new Set();
   }

   isMovingForward() {
      return this._isAnyKeyPressed(KEY_BINDINGS.moveForward);
   }

   isMovingBackward() {
      return this._isAnyKeyPressed(KEY_BINDINGS.moveBackward);
   }

   isMovingLeft() {
      return this._isAnyKeyPressed(KEY_BINDINGS.moveLeft);
   }

   isMovingRight() {
      return this._isAnyKeyPressed(KEY_BINDINGS.moveRight);
   }

   /** True for as long as the sprint key is held. */
   isSprinting() {
      return this.held.has(KEY_BINDINGS.sprint);
   }

   /** True for exactly one frame right after the jump key is pressed, not while held. */
   isJumpRequested() {
      return this._presses.has(KEY_BINDINGS.jump);
   }
}
