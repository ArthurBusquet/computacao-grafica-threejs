import KeyboardState from '../../../libs/util/KeyboardState.js';
import { KEY_BINDINGS } from '../config.js';

/**
 * InputManager centralizes keyboard reading for continuous player
 * movement, so the rest of the game asks simple questions ("is the player
 * trying to move forward?") instead of knowing about raw key names.
 *
 * Discrete, edge-triggered inputs are wired directly where they are
 * consumed instead of being polled here: firing happens on the DOM
 * 'mousedown' event (main.js), and toggling the orbital camera happens on
 * the 'keyup' event for 'C' (CameraManager) - both need to run inside the
 * original browser event to reliably request the pointer lock.
 */
export class InputManager {
   constructor() {
      this.keyboard = new KeyboardState();
   }

   _isAnyKeyPressed(keyNames) {
      return keyNames.some((keyName) => this.keyboard.pressed(keyName));
   }

   /** Must be called once per rendered frame, before reading any key/mouse state below. */
   update() {
      this.keyboard.update();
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
}
