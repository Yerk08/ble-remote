function hslToRgb(h, s, l) {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(255 * f(0)), Math.round(255 * f(8)), Math.round(255 * f(4))];
}

export class AudioAnalyzer {
  constructor(engine) {
    this.engine = engine;
    this.mode = 'flow'; // 'flow' | 'spectrum' | 'vu' | 'pulse'
    this.audioCtx = null;
    this.analyser = null;
    this.mediaStream = null;
    this.animFrameId = null;
    this.lastStepTime = 0;
  }

  async start(sourceType) {
    this.stop();
    this.engine.stopTest();

    if (sourceType === 'mic') {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } else {
      this.mediaStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
    }

    this.audioCtx = new AudioContext();
    const source = this.audioCtx.createMediaStreamSource(this.mediaStream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 1024; // Увеличено для более точного определения тональности
    this.analyser.smoothingTimeConstant = 0.75;
    source.connect(this.analyser);

    this._loop();
  }

  stop() {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close();
      this.audioCtx = null;
    }
  }

  _loop(timestamp = 0) {
    if (!this.analyser) return;
    this.animFrameId = requestAnimationFrame((ts) => this._loop(ts));

    // Ограничиваем шаг обновления до ~33-40 раз в секунду
    if (timestamp - this.lastStepTime < 28) return;
    this.lastStepTime = timestamp;

    const freqData = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(freqData);

    if (this.mode === 'flow') {
      this._processPitchFlow(freqData);
    } else {
      this._processClassicModes(freqData);
    }
  }

  // НОВЫЙ РЕЖИМ: Световой поток по тональности (очередь со сдвигом на 1)
  _processPitchFlow(freqData) {
    // Ищем самую громкую частоту в музыкальном диапазоне (~85 Гц — 3000 Гц)
    let maxAmp = 0;
    let peakBin = 0;
    const minBin = 2;
    const maxBin = 70;

    for (let i = minBin; i <= maxBin; i++) {
      if (freqData[i] > maxAmp) {
        maxAmp = freqData[i];
        peakBin = i;
      }
    }

    // Порог шума: сдвигаем поток на 1 только когда реально звучит музыка/голос
    const NOISE_THRESHOLD = 45;
    if (maxAmp > NOISE_THRESHOLD) {
      // Переводим высоту тона в цветовой круг (красный -> желтый -> зеленый -> синий -> фиолетовый)
      const ratio = (peakBin - minBin) / (maxBin - minBin);
      const hue = Math.round(ratio * 300);
      // Яркость конкретной ноты зависит от силы сигнала (от 15% до 50% светлоты HSL)
      const lightness = Math.min(50, Math.max(15, Math.round((maxAmp / 255) * 55)));
      const [r, g, b] = hslToRgb(hue, 100, lightness);

      this.engine.pushFlowColor(r, g, b);
    }
  }

  // ВАШИ СТАРЫЕ РЕЖИМЫ (с учетом увеличенного fftSize = 1024)
  _processClassicModes(freqData) {
    const ledCount = this.engine.ledCount;
    const bass = this._avg(freqData, 0, 16) / 255;
    const mid = this._avg(freqData, 16, 80) / 255;
    const high = this._avg(freqData, 80, 200) / 255;

    const frame = Array.from({ length: ledCount }, (_, i) => {
      if (this.mode === 'vu') {
        const level = Math.floor(bass * ledCount);
        if (i < level) {
          const ratio = i / ledCount;
          return [Math.floor(255 * ratio), Math.floor(255 * (1 - ratio)), 0];
        }
        return;
      }

      if (this.mode === 'spectrum') {
        const pos = i / ledCount;
        if (pos < 0.33) return [Math.floor(255 * bass), 0, 0];
        if (pos < 0.66) return [0, Math.floor(255 * mid), 0];
        return [0, 0, Math.floor(255 * high)];
      }

      // pulse
      return [
        Math.floor(255 * bass),
        Math.floor(80 * mid),
        Math.floor(255 * high),
      ];
    });

    this.engine.setFrame(frame);
  }

  _avg(arr, start, end) {
    let sum = 0;
    for (let i = start; i < end; i++) sum += arr[i];
    return sum / (end - start);
  }
}


