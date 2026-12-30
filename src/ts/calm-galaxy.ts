import { sceneSheet } from './css.ts';
import { createLayers, startScene } from './home-scene.ts';
import { pauseWhenAway } from './scene-pause.ts';
import { settingsStore } from './settings-store.ts';

/** A galáxia do app atrás das telas. Com `still`, ela fica parada. Com `alarm-screen`, é a da tela cheia. */
class CalmGalaxy extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private end?: () => void;

  connectedCallback() {
    this.root.adoptedStyleSheets = [sceneSheet];
    const still = this.hasAttribute('still');
    const layers = createLayers();
    this.root.replaceChildren(...Object.values(layers));
    const scene = startScene(layers, this, {
      effects: !still && settingsStore.motion.effects,
      // O pedido do Windows por menos movimento vale sempre para os pulsos
      pulses: !settingsStore.systemReducesMotion
    });
    const stopWatching = still ? undefined : pauseWhenAway(scene, this.hasAttribute('alarm-screen'));
    this.end = () => {
      stopWatching?.();
      scene.stop();
    };
  }

  disconnectedCallback() {
    this.end?.();
  }
}
customElements.define('calm-galaxy', CalmGalaxy);
