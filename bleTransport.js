export class BleTransport {
  constructor(engine, onDisconnect) {
    this.engine = engine;
    this.onDisconnect = onDisconnect || (() => {});

    this.SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9f';
    this.RX_CHAR_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9f';
    this.CHUNK_LEDS = 6; // 6 диодов * 3 байта + 2 байта заголовка = 20 байт

    this.bleDevice = null;
    this.rxCharacteristic = null;
    this.isSending = false;
    this.loopId = null;
    this.lastSendTime = 0;
  }

  async connect() {
    this.bleDevice = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: 'CH592' }],
      optionalServices: [this.SERVICE_UUID],
    });

    this.bleDevice.addEventListener('gattserverdisconnected', () => {
      this.stopLoop();
      this.rxCharacteristic = null;
      this.onDisconnect();
    });

    const server = await this.bleDevice.gatt.connect();
    const service = await server.getPrimaryService(this.SERVICE_UUID);
    this.rxCharacteristic = await service.getCharacteristic(this.RX_CHAR_UUID);

    this.startLoop();
  }

  startLoop() {
    this.stopLoop();
    // Фоновый цикл отправки и поддержания ленты (~33 FPS)
    this.loopId = setInterval(() => this.tick(), 30);
  }

  stopLoop() {
    if (this.loopId) {
      clearInterval(this.loopId);
      this.loopId = null;
    }
  }

  async tick() {
    if (!this.rxCharacteristic || this.isSending) return;

    const now = Date.now();
    // Отправляем, если буфер ленты изменился ИЛИ прошло > 1.5 сек (поддержание связи)
    const needKeepAlive = now - this.lastSendTime > 1500;
    if (!this.engine.isDirty && !needKeepAlive) return;

    this.isSending = true;
    try {
      const rgbBuffer = this.engine.getRenderBuffer();
      await this.sendFrame(rgbBuffer);
      this.engine.isDirty = false;
      this.lastSendTime = now;
    } finally {
      this.isSending = false;
    }
  }

  async sendFrame(rgbBuffer) {
    if (!this.rxCharacteristic) return;
    const ledCount = this.engine.ledCount;

    for (let offsetLed = 0; offsetLed < ledCount; offsetLed += this.CHUNK_LEDS) {
      const count = Math.min(this.CHUNK_LEDS, ledCount - offsetLed);
      const isLast = offsetLed + count >= ledCount;

      const packet = new Uint8Array(2 + count * 3);
      packet[0] = isLast ? 0x01 : 0x02;
      packet[1] = offsetLed;
      packet.set(rgbBuffer.subarray(offsetLed * 3, (offsetLed + count) * 3), 2);

      try {
        await this.rxCharacteristic.writeValueWithoutResponse(packet);
      } catch (e) {
        break;
      }
    }
  }

  async sendPowerOff() {
    if (!this.rxCharacteristic) return;
    // Ждем завершения текущей отправки кадра, если она идет
    while (this.isSending) {
      await new Promise((r) => setTimeout(r, 10));
    }
    this.isSending = true;
    try {
      await this.rxCharacteristic.writeValueWithoutResponse(new Uint8Array([0x00]));
      this.engine.isDirty = false;
    } finally {
      this.isSending = false;
    }
  }
}


