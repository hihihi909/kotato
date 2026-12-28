// Extract only the explicit, unedited UI test captures, never other attachments.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [source, output, device] = process.argv.slice(2);
const sizes = { iPhone: ['1320x2868', '1290x2796'], iPad: ['2064x2752'] };
if (!source || !output || !Object.hasOwn(sizes, device)) throw new Error('Expected source, output and device');
const manifest = JSON.parse(readFileSync(join(source, 'manifest.json'), 'utf8'));
const expected = new Set(['01-welcome', '02-home', '03-roster', '04-battle', '05-stats']);
mkdirSync(output, { recursive: true });
for (const test of manifest) {
  for (const item of test.attachments ?? []) {
    const key = /Kotato-(\d{2}-[a-z]+)/.exec(item.suggestedHumanReadableName ?? '')?.[1];
    if (!expected.has(key) && key !== '00-launch') continue;
    const name = item.exportedFileName;
    if (typeof name !== 'string' || basename(name) !== name) throw new Error('Unexpected attachment path');
    const path = join(source, name);
    const data = readFileSync(path);
    if (data.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('Expected an original PNG');
    const [width, height] = [data.readUInt32BE(16), data.readUInt32BE(20)].sort((a, b) => a - b);
    if (!sizes[device].includes(`${width}x${height}`)) {
      throw new Error(`Unexpected ${device} screenshot dimensions ${width}x${height}`);
    }
    copyFileSync(path, join(output, `Kotato-${device}-${key}.png`));
    console.log(`Saved native ${device} capture ${key} (${width}x${height})`);
    expected.delete(key);
  }
}
if (expected.size) throw new Error(`Missing simulator captures: ${[...expected].join(', ')}`);
