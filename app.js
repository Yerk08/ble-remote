const VUE_CDN = 'https://unpkg.com' + '/vue@3/dist/vue.esm-browser.prod.js';
const { createApp, ref, watch } = await import(VUE_CDN);

import { LedEngine } from './ledEngine.js';
import { BleTransport } from './bleTransport.js';
import { AudioAnalyzer } from './audioAnalyzer.js';

createApp({
  setup() {
    const LED_COUNT = 150;

    const isConnected = ref(false);
    const activeMode = ref(null);
    const brightness = ref(0.5);
    const mode = ref('flow');
    const previewColors = ref(Array.from({ length: LED_COUNT }, () => new Uint8Array(3)));

    const engine = new LedEngine(LED_COUNT, previewColors);
    const audio = new AudioAnalyzer(engine);
    const ble = new BleTransport(engine, () => {
      isConnected.value = false;
      activeMode.value = null;
      audio.stop();
      engine.stopTest();
    });

    watch(brightness, (val) => engine.setBrightness(val));
    watch(mode, (val) => { audio.mode = val; });

    async function connectBLE() {
      try {
        await ble.connect();
        isConnected.value = true;
      } catch (err) {
        alert('Ошибка BLE: ' + err.message);
      }
    }

    function startTest() {
      audio.stop();
      activeMode.value = 'test';
      engine.startTest();
    }

    async function startAudio(sourceType) {
      try {
        await audio.start(sourceType);
        activeMode.value = 'audio';
      } catch (err) {
        alert('Ошибка захвата звука: ' + err.message);
      }
    }

    async function stopAll() {
      activeMode.value = null;
      audio.stop();
      engine.clear();
      await ble.sendPowerOff();
    }

    return {
      isConnected,
      activeMode,
      brightness,
      mode,
      previewColors,
      connectBLE,
      startTest,
      startAudio,
      stopAll,
    };
  },
}).mount('#app');

