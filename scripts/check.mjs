import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const publicDir = resolve('public');
const html = readFileSync(resolve(publicDir, 'index.html'), 'utf8');
for (const filename of readdirSync(publicDir).filter(name => name.endsWith('.js') && !name.startsWith('._'))) {
  const result = spawnSync(process.execPath, ['--check', resolve(publicDir, filename)], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
}
for (const match of html.matchAll(/(?:src|href)="(\/[^"#?]+)"/g)) {
  assert.ok(existsSync(resolve(publicDir, '.' + match[1])), `Missing asset: ${match[1]}`);
}
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
assert.equal(new Set(ids).size, ids.length, 'HTML IDs must be unique');
const scripts = [...html.matchAll(/<script src="(\/[^\"]+)"/g)].map(match => match[1]);
assert.deepEqual(scripts, ['/app.js', '/itinerary.js', '/itinerary-import-parser.js', '/document-import.js']);
const sw = readFileSync(resolve(publicDir, 'sw.js'), 'utf8');
for (const asset of [...scripts, '/workspace.css', '/document-import.css']) {
  assert.ok(sw.includes(JSON.stringify(asset)), `Offline shell does not include ${asset}`);
}
console.log('JavaScript syntax, HTML IDs, script order and offline assets checked.');
