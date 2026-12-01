// Captures microphone audio, converts it to mono 16 kHz PCM16, and emits
// one 20 ms frame (320 samples / 640 bytes) per postMessage with zero allocations per sample.
class PCMProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetRate = 16000;
    this.sourceRate = sampleRate;
    this.step = this.sourceRate / this.targetRate;
    this.inputBuffer = [];
    this.position = 0;
    this.frame = new Float32Array(320);
    this.framePosition = 0;
  }

  emitSample(sample) {
    this.frame[this.framePosition++] = Math.max(-1, Math.min(1, sample));
    if (this.framePosition === 320) {
      const pcm = new Int16Array(320);
      for (let i = 0; i < 320; i++) {
        const value = this.frame[i];
        pcm[i] = value < 0 ? value * 0x8000 : value * 0x7fff;
      }
      this.port.postMessage(pcm.buffer, [pcm.buffer]);
      this.framePosition = 0;
    }
  }

  process(inputs, outputs) {
    if (outputs && outputs[0]) {
      for (const channel of outputs[0]) channel.fill(0);
    }

    const input = inputs[0];
    if (!input || input.length === 0 || input[0].length === 0) return true;

    const frameCount = input[0].length;
    const channelCount = input.length;

    if (this.sourceRate === this.targetRate) {
      for (let i = 0; i < frameCount; i++) {
        let mono = 0;
        for (let channel = 0; channel < channelCount; channel++) {
          mono += input[channel][i] || 0;
        }
        this.emitSample(mono / channelCount);
      }
      return true;
    }

    for (let i = 0; i < frameCount; i++) {
      let mono = 0;
      for (let channel = 0; channel < channelCount; channel++) {
        mono += input[channel][i] || 0;
      }
      this.inputBuffer.push(mono / channelCount);
    }

    while (this.position + 1 < this.inputBuffer.length) {
      const index = Math.floor(this.position);
      const fraction = this.position - index;
      const first = this.inputBuffer[index];
      const second = this.inputBuffer[index + 1];
      this.emitSample(first + (second - first) * fraction);
      this.position += this.step;
    }

    const consumed = Math.min(
      Math.floor(this.position),
      Math.max(0, this.inputBuffer.length - 1)
    );
    if (consumed > 0) {
      this.inputBuffer.splice(0, consumed);
      this.position -= consumed;
    }

    return true;
  }
}

registerProcessor("pcm-processor", PCMProcessor);
