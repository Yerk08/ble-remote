const rgb = (r, g, b) => {
  const px = new Uint8Array(3);
  px[0] = r;
  px[1] = g;
  px[2] = b;
  return px;
};

export class LedEngine {
  constructor(ledCount = 150, previewRef = null) {
    this.ledCount = ledCount;
    this.previewRef = previewRef;
    this.rawLeds = Array.from({ length: ledCount }, () => rgb(0, 0, 0));
    this.brightness = 0.5;
    this.isDirty = false;
    this.testInterval = null;
  }

  setBrightness(val) {
    this.brightness = val;
    this._syncPreview();
    this.isDirty = true;
  }

  // Добавление новой тональности в поток (сдвиг очереди на 1 диод)
  pushFlowColor(r, g, b) {
    this.rawLeds.pop();
    this.rawLeds.unshift(rgb(r, g, b));
    this._syncPreview();
    this.isDirty = true;
  }

  // Полная перезапись кадра
  setFrame(colorsArray) {
    this.rawLeds = colorsArray;
    this._syncPreview();
    this.isDirty = true;
  }

  clear() {
    this.stopTest();
    this.rawLeds = Array.from({ length: this.ledCount }, () => rgb(0, 0, 0));
    this._syncPreview();
    this.isDirty = false;
  }

  // Режим теста: бегущий красный огонек с хвостом
  startTest() {
    this.stopTest();
    let testPos = 0;

    const renderStep = () => {
      const nextFrame = Array.from({ length: this.ledCount }, (_, i) => {
        if (i === testPos) return rgb(255, 0, 0);
        if (i === (testPos - 1 + this.ledCount) % this.ledCount) return rgb(80, 0, 0);
        if (i === (testPos - 2 + this.ledCount) % this.ledCount) return rgb(20, 0, 0);
        return rgb(0, 0, 0);
      });

      this.setFrame(nextFrame);
      testPos = (testPos + 1) % this.ledCount;
    };

    renderStep();
    this.testInterval = setInterval(renderStep, 30);
  }

  stopTest() {
    if (this.testInterval) {
      clearInterval(this.testInterval);
      this.testInterval = null;
    }
  }

  _syncPreview() {
    if (!this.previewRef) return;
    const b = this.brightness;
    this.previewRef.value = this.rawLeds.map((px) =>
      rgb(
        Math.floor(px.at(0) * b),
        Math.floor(px.at(1) * b),
        Math.floor(px.at(2) * b)
      )
    );
  }

  getRenderBuffer() {
    const buffer = new Uint8Array(this.ledCount * 3);
    const b = this.brightness;

    for (let i = 0; i < this.ledCount; i++) {
      const px = this.rawLeds.at(i);
      buffer[i * 3] = Math.floor(px.at(0) * b);
      buffer[i * 3 + 1] = Math.floor(px.at(1) * b);
      buffer[i * 3 + 2] = Math.floor(px.at(2) * b);
    }
    return buffer;
  }
}

