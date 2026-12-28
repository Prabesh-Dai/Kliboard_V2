const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;

export function encodeWav(audio: AudioBuffer): Blob {
  const channels = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, c) =>
    audio.getChannelData(c)
  );
  const frameBytes = channels.length * BYTES_PER_SAMPLE;
  const dataBytes = audio.length * frameBytes;

  const header = new DataView(new ArrayBuffer(HEADER_BYTES));
  const writeText = (at: number, text: string) => {
    for (let i = 0; i < text.length; i++) header.setUint8(at + i, text.charCodeAt(i));
  };
  writeText(0, "RIFF");
  header.setUint32(4, HEADER_BYTES - 8 + dataBytes, true);
  writeText(8, "WAVEfmt ");
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, channels.length, true);
  header.setUint32(24, audio.sampleRate, true);
  header.setUint32(28, audio.sampleRate * frameBytes, true);
  header.setUint16(32, frameBytes, true);
  header.setUint16(34, BYTES_PER_SAMPLE * 8, true);
  writeText(36, "data");
  header.setUint32(40, dataBytes, true);

  const samples = new Int16Array(audio.length * channels.length);
  channels.forEach((channel, c) => {
    for (let i = 0; i < channel.length; i++) {
      samples[i * channels.length + c] = Math.max(-1, Math.min(1, channel[i])) * 0x7fff;
    }
  });
  return new Blob([header, samples], { type: "audio/wav" });
}
