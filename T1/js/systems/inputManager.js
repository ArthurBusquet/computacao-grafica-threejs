import KeyboardState from '../../../libs/util/KeyboardState.js';
import { KEY_BINDINGS, MOUSE_BUTTONS } from '../config.js';

/**
 * InputManager centralizes keyboard and mouse reading so the rest of the
 * game asks simple questions ("is the player trying to move forward?",
 * "is a shot being requested?") instead of knowing about raw key names or
 * mouse button indices.
 *
 * This class only exposes the current input STATE. Turning that state into
 * player movement, camera rotation or weapon fire is the responsibility of
 * the systems that consume it (CameraManager, WeaponSystem, ...), which are
 * implemented in later development steps.
 */
export class InputManager {
   /** @param {HTMLElement} domElement element that receives mouse events (the renderer's canvas) */
   constructor(domElement) {
      this.keyboard = new KeyboardState();
      this.domElement = domElement;

      this.mouseButtonsPressed = { left: false, right: false };

      domElement.addEventListener('mousedown', (event) => this._handleMouseButton(event, true));
      domElement.addEventListener('mouseup', (event) => this._handleMouseButton(event, false));
      // Prevent the browser context menu from opening on right click, since
      // the right mouse button is also used to fire.
      domElement.addEventListener('contextmenu', (event) => event.preventDefault());
   }

   _handleMouseButton(event, isPressed) {
      if (event.button === MOUSE_BUTTONS.left) this.mouseButtonsPressed.left = isPressed;
      if (event.button === MOUSE_BUTTONS.right) this.mouseButtonsPressed.right = isPressed;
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

   /** True for a single frame right after the orbit-camera key is pressed. */
   isOrbitToggleRequested() {
      return this.keyboard.down(KEY_BINDINGS.toggleOrbitCamera);
   }

   /** True while either mouse button (left or right) is held down. */
   isFireHeld() {
      return this.mouseButtonsPressed.left || this.mouseButtonsPressed.right;
   }
}
