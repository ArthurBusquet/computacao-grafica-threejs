import * as THREE from 'three';
import { AUDIO } from '../config.js';

export class AudioSystem {
   constructor(camera) {
      this.listener = new THREE.AudioListener();
      camera.add(this.listener);

      this.musicOn = true;
      this.unlocked = false;
      this.musicVolume = AUDIO.musicVolume;
      this.music = new THREE.Audio(this.listener);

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

   unlock() {
      const context = this.listener.context;
      if (context.state === 'suspended') context.resume();
      this.unlocked = true;
      if (this.musicOn && this.music.buffer && !this.music.isPlaying) this.music.play();
   }

   changeMusicVolume(direction) {
      const next = this.musicVolume + direction * AUDIO.musicVolumeStep;
      this.musicVolume = Math.min(AUDIO.musicVolumeMax, Math.max(0, next));
      this.music.setVolume(this.musicVolume);
      return this.musicVolume;
   }

   toggleMusic() {
      this.musicOn = !this.musicOn;
      if (!this.unlocked || !this.music.buffer) return;
      if (this.musicOn) {
         if (!this.music.isPlaying) this.music.play();
      } else if (this.music.isPlaying) {
         this.music.pause();
      }
   }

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
