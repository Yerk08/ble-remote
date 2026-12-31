export class LedEngine {
  constructor(ledCount = 150, previewRef = null) {
    this.ledCount = ledCount;
    this.previewRef = previewRef; // Vue ref для отрисовки полоски на экране
    // Чистые цвета (без учета яркости, чтобы изменение ползунка яркости не портило очередь)
    this.rawLeds = Array.from({ length: ledCount }, () => [0, 0, 0]);
    this.brightness = 0.5;
    this.isDirty = false;
    this.testInterval = null;
  }

  setBrightness(val) {
    this.brightness = val;
    this._syncPreview();
    this.isDirty = true;
  }

  // Добавление новой тональности в поток (сдвиг очереди на 1 диод вправо)
  pushFlowColor(r, g, b) {
    this.rawLeds.pop();
    this.rawLeds.unshift([r, g, b]);
    this._syncPreview();
    this.isDirty = true;
  }

  // Полная перезапись кадра (для Спектра, VU-метра и Пульсации)
  setFrame(colorsArray) {
    this.rawLeds = colorsArray;
    this._syncPreview();
    this.isDirty = true;
  }

  clear() {
    this.stopTest();
    this.rawLeds = Array.from({ length: this.ledCount }, () => [0, 0, 0]);
    this._syncPreview();
    this.isDirty = false; // Выключаем через специальную команду 0x00
  }

  // Режим теста: бегущий красный огонек с хвостом
  startTest() {
    this.stopTest();
    let testPos = 0;

    this.testInterval = setInterval(() => {
      const nextFrame = Array.from({ length: this.ledCount }, (_, i) => {
        if (i === testPos) return;
        if (i === (testPos - 1 + this.ledCount) % this.ledCount) return;
        if (i === (testPos - 2 + this.ledCount) % this.ledCount) return;
        return;
      });

      this.setFrame(nextFrame);
      testPos = (testPos + 1) % this.ledCount;
    }, 30);
  }

  stopTest() {
    if (this.testInterval) {
      clearInterval(this.testInterval);
      this.testInterval = null;
    }
  }

  // Обновляет предпросмотр в интерфейсе с учетом текущей яркости
  _syncPreview() {
    if (!this.previewRef) return;
    const b = this.brightness;
    this.previewRef.value = this.rawLeds.map(([r, g, bl]) => [
      Math.floor(r * b),
      Math.floor(g * b),
      Math.floor(bl * b),
    ]);
  }

  // Собирает плоский Uint8Array (450 байт) с учетом яркости для отправки в BLE
  getRenderBuffer() {
    const buffer = new Uint8Array(this.ledCount * 3);
    const b = this.brightness;

    for (let i = 0; i < this.ledCount; i++) {
      const [r, g, bl] = this.rawLeds[i];
      buffer[i * 3] = Math.floor(r * b);
      buffer[i * 3 + 1] = Math.floor(g * b);
      buffer[i * 3 + 2] = Math.floor(bl * b);
    }
    return buffer;
  }
}


