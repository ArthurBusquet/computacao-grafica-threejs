import * as THREE from 'three';
import { AUDIO } from '../config.js';

/**
 * Background music and the one-shot effects named in the assignment.
 * Music starts on and is paused with Q. Effects share loaded buffers and
 * each playback is its own Audio, so a second shot doesn't cut the first.
 */
export class AudioSystem {
   /** @param {THREE.Camera} camera the listener follows the player's ears */
   constructor(camera) {
      this.listener = new THREE.AudioListener();
      camera.add(this.listener);

      this.musicOn = true;
      this.unlocked = false;
      this.musicVolume = AUDIO.musicVolume;
      this.music = new THREE.Audio(this.listener);

      /** @type {Map<string, AudioBuffer>} */
      this.buffers = new Map();

      const loader = new THREE.AudioLoader();
      loader.load(AUDIO.music, (buffer) => {
         this.music.setBuffer(buffer);
         this.music.setLoop(true);
         this.music.setVolume(this.musicVolume);
         if (this.unlocked && this.musicOn) this.music.play();
      });

      for (const [name, url] of Object.entries(AUDIO.effects)) {
         loader.load(url, (buffer) => this.buffers.set(name, buffer));
      }
   }

   /**
    * Browsers block audio until a gesture. Iniciar is that gesture: the
    * context resumes and, because music starts on, the track begins.
    */
   unlock() {
      const context = this.listener.context;
      if (context.state === 'suspended') context.resume();
      this.unlocked = true;
      if (this.musicOn && this.music.buffer && !this.music.isPlaying) this.music.play();
   }

   /**
    * Steps the ambient track up or down. `direction` is 1 or -1.
    * The level is kept when the track is paused, and it never passes silence or full volume.
    * @param {number} direction
    * @returns {number} volume from 0 to 1
    */
   changeMusicVolume(direction) {
      const next = this.musicVolume + direction * AUDIO.musicVolumeStep;
      this.musicVolume = Math.min(AUDIO.musicVolumeMax, Math.max(0, next));
      this.music.setVolume(this.musicVolume);
      return this.musicVolume;
   }

   /** 'Q'. Flips the music without touching the effects. */
   toggleMusic() {
      this.musicOn = !this.musicOn;
      if (!this.unlocked || !this.music.buffer) return;
      if (this.musicOn) {
         if (!this.music.isPlaying) this.music.play();
      } else if (this.music.isPlaying) {
         this.music.pause();
      }
   }

   /** @param {string} name one of AUDIO.effects */
   play(name) {
      const buffer = this.buffers.get(name);
      if (!buffer || !this.unlocked) return;

      const voice = new THREE.Audio(this.listener);
      voice.setBuffer(buffer);
      voice.setVolume(0.7);
      voice.onEnded = function onEnded() {
         THREE.Audio.prototype.onEnded.call(this);
         this.disconnect();
      };
      voice.play();
   }
}
