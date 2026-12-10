// Synthesizes the soft "clink" played when a bottle is added (no external audio needed).
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rate = 44100;
const len = Math.floor(rate * 0.6);
const data = new Float32Array(len);
const hit = (start, gain) => {
  const partials = [[2310, 1], [3480, 0.55], [5150, 0.3], [6890, 0.12]];
  for (let n = 0; n < len - start; n++) {
    const t = n / rate;
    let v = 0;
    for (const [f, a] of partials) v += a * Math.sin(2 * Math.PI * f * t) * Math.exp(-t * (6 + f / 900));
    data[start + n] += v * gain * Math.min(1, n / 40);
  }
};
hit(0, 0.32);
hit(Math.floor(rate * 0.07), 0.16);
const buf = Buffer.alloc(44 + len * 2);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
for (let n = 0; n < len; n++) buf.writeInt16LE(Math.max(-1, Math.min(1, data[n])) * 32767 | 0, 44 + n * 2);
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds', 'clink.wav');
writeFileSync(out, buf);
console.log('wrote', out, buf.length, 'bytes');
