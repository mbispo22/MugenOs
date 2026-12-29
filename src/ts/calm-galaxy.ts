import { sceneSheet } from './css.ts';
import { createLayers, startScene } from './home-scene.ts';
import { pauseWhenAway } from './scene-pause.ts';
import { settingsStore } from './settings-store.ts';

/** A galáxia do app atrás do Despertador, com sinapses lentas. Com `alarm-screen`, é a da tela cheia. */
class CalmGalaxy extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private end?: () => void;

  connectedCallback() {
    this.root.adoptedStyleSheets = [sceneSheet];
    const layers = createLayers();
    this.root.replaceChildren(...Object.values(layers));
    const scene = startScene(layers, this, {
      effects: settingsStore.motion.effects,
      calm: true,
      // O pedido do Windows por menos movimento vale sempre para os pulsos
      pulses: !settingsStore.systemReducesMotion
    });
    const stopWatching = pauseWhenAway(scene, this.hasAttribute('alarm-screen'));
    this.end = () => {
      stopWatching();
      scene.stop();
    };
  }

  disconnectedCallback() {
    this.end?.();
  }
}
customElements.define('calm-galaxy', CalmGalaxy);
