import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// scripts/bump-version.mjs sube la version en los tres sitios; esto avisa si alguien la cambia a mano en uno solo
test('la version de package.json es la que muestran los creditos de index.html', () => {
  const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const html = fs.readFileSync('public/index.html', 'utf8');
  const mostradas = [...html.matchAll(/<span class="credit-version">v\.(\d+\.\d+\.\d+)<\/span>/g)].map((m) => m[1]);
  assert.equal(mostradas.length, 2);
  for (const v of mostradas) assert.equal(v, version);
});
