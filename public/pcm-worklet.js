class PcmResampler extends AudioWorkletProcessor {
  constructor() {
    super();
    this.phase = 0;
    this.sum = 0;
    this.count = 0;
    this.samples = [];
  }

  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (let i = 0; i < input.length; i++) {
      this.phase += 16000;
      this.sum += input[i];
      this.count++;
      if (this.phase >= sampleRate) {
        this.phase -= sampleRate;
        this.samples.push(this.sum / this.count);
        this.sum = 0;
        this.count = 0;
      }
    }
    while (this.samples.length >= 320) {
      const batch = this.samples.splice(0, 320);
      const pcm = new Int16Array(batch.length);
      for (let i = 0; i < pcm.length; i++) {
        const sample = Math.max(-1, Math.min(1, batch[i]));
        pcm[i] = sample < 0 ? sample * 32768 : sample * 32767;
      }
      this.port.postMessage(pcm.buffer, [pcm.buffer]);
    }
    return true;
  }
}

registerProcessor("pcm-resampler", PcmResampler);
