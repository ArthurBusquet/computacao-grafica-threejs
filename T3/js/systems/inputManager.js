import { KEY_BINDINGS } from '../config.js';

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

export class InputManager {
   constructor() {
      this.held = new Set();
      this._pendingPresses = new Set();
      this._presses = new Set();

      window.addEventListener('keydown', (event) => {
         const name = keyName(event);
         if (!this.held.has(name)) this._pendingPresses.add(name);
         this.held.add(name);
      });

      window.addEventListener('keyup', (event) => {
         this.held.delete(keyName(event));
      });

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

   isSprinting() {
      return this.held.has(KEY_BINDINGS.sprint);
   }

   isJumpRequested() {
      return this._presses.has(KEY_BINDINGS.jump);
   }
}
