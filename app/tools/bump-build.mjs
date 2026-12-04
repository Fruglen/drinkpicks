// Adds 1 to the iOS build number in build-number.json (read by app.config.ts).
// TestFlight needs a new build number for every upload. Builds are local, so we count here.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'build-number.json');
const data = JSON.parse(readFileSync(file, 'utf8'));
if (process.argv.includes('--show')) {
  console.log(data.ios);
} else {
  data.ios += 1;
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  console.log(`iOS build number is now ${data.ios}`);
}
