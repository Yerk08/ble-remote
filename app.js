import { LedEngine } from './ledEngine.js';
import { BleTransport } from './bleTransport.js';
import { AudioAnalyzer } from './audioAnalyzer.js';

const { createApp, ref, watch } = Vue;

createApp({
  setup() {
    const LED_COUNT = 150;

    const isConnected = ref(false);
    const activeMode = ref(null); // null | 'audio' | 'test'
    const brightness = ref(0.5);
    const mode = ref('flow');
    const previewColors = ref(Array.from({ length: LED_COUNT }, () => [0, 0, 0]));

    // Инициализируем 3 независимых слоя
    const engine = new LedEngine(LED_COUNT, previewColors);
    const audio = new AudioAnalyzer(engine);
    const ble = new BleTransport(engine, () => {
      isConnected.value = false;
      activeMode.value = null;
      audio.stop();
      engine.stopTest();
    });

    // Реактивно передаем изменения яркости и режима в движок и анализатор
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


