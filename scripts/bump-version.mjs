// Sube la version en package.json y en los dos creditos de public/index.html
// Uso: node scripts/bump-version.mjs <patch|minor|major>
// Lo corre .github/workflows/version.yml en cada pull request hacia main
import { readFileSync, writeFileSync } from 'node:fs';

const nivel = process.argv[2] ?? 'patch';
const PAQUETE = 'package.json';
const HTML = 'public/index.html';

const paquete = readFileSync(PAQUETE, 'utf8');
const [M, m, p] = JSON.parse(paquete).version.split('.').map(Number);
const nueva = { major: `${M + 1}.0.0`, minor: `${M}.${m + 1}.0`, patch: `${M}.${m}.${p + 1}` }[nivel];
if (!nueva) throw new Error(`Nivel desconocido: ${nivel}`);

// Se reemplaza el texto (no se reescribe el JSON) para no tocar saltos de linea ni formato.
// El primer "version" del archivo es el de la app; los demas son de devEngines
writeFileSync(PAQUETE, paquete.replace(/"version":\s*"\d+\.\d+\.\d+"/, `"version": "${nueva}"`));

const html = readFileSync(HTML, 'utf8');
const creditos = /(<span class="credit-version">v\.)\d+\.\d+\.\d+(<\/span>)/g;
if ((html.match(creditos) ?? []).length !== 2) throw new Error('Esperaba 2 creditos de version en index.html');
writeFileSync(HTML, html.replace(creditos, `$1${nueva}$2`));

console.log(nueva);
