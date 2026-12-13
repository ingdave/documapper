// Piezas comunes de las pruebas E2E: la prueba base, los archivos de ejemplo y los pasos que se repiten.
// Los selectores son los ids de public/index.html.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test as base, expect } from '@playwright/test';
import PizZip from 'pizzip';
import { POLITICA_VERSION } from '../public/shared/consent.js';

export { expect, POLITICA_VERSION };

const ejemplo = nombre => fileURLToPath(new URL(`../public/assets/ejemplos/${nombre}`, import.meta.url));

// Los mismos archivos que la app ofrece como ejemplo: 8 filas y 6 etiquetas
export const EJEMPLOS = {
  excel: ejemplo('ejemplo-datos.xlsx'),
  word: ejemplo('ejemplo-plantilla.docx')
};

// Cualquier error de JavaScript sin atrapar en la página hace fallar la prueba
export const test = base.extend({
  page: async ({ page }, use) => {
    const errores = [];
    page.on('pageerror', error => errores.push(error.message));
    await use(page);
    expect(errores, 'La página lanzó errores de JavaScript').toEqual([]);
  }
});

// ===== Aviso de privacidad =====
// Debe coincidir con CLAVE en public/shared/consent.js
const CLAVE_ACEPTACION = 'documapper-autorizacion';

// Deja la aceptación ya guardada, como si la persona hubiera vuelto a la página.
// Solo la escribe si no hay una: una recarga no pisa lo que haga la prueba
export async function aceptarAviso(page, { guardarAvance = false, version = POLITICA_VERSION } = {}) {
  await page.addInitScript(({ clave, valor }) => {
    if (!localStorage.getItem(clave)) localStorage.setItem(clave, valor);
  }, { clave: CLAVE_ACEPTACION, valor: JSON.stringify({ version, fecha: new Date().toISOString(), guardarAvance }) });
}

export const aceptacionGuardada = page =>
  page.evaluate(clave => JSON.parse(localStorage.getItem(clave)), CLAVE_ACEPTACION);

// Acepta el aviso con la interfaz (como la primera vez). Devuelve el selector de archivos que se abre al aceptar
export async function aceptarEnElAviso(page, { guardarAvance = false } = {}) {
  await page.locator('#excelDropArea').click();
  await page.locator('#privacyAccept').check();
  if (guardarAvance) await page.locator('#privacyKeep').check();
  const [selector] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.locator('#privacyContinue').click()
  ]);
  return selector;
}

// Para comprobar que algo NO pasa: «no pasó» se cumple al instante, así que sin esperar no prueba nada.
// Da margen a que la app, si tuviera el defecto, alcance a hacerlo (leer un archivo, enviar una petición)
export const darMargen = page => page.waitForTimeout(1000);

// ===== Recorrer los pasos =====
export const cargarExcel = (page, archivo) => page.locator('#excelInput').setInputFiles(archivo);
export const cargarWord = (page, archivo) => page.locator('#wordInput').setInputFiles(archivo);
export const siguiente = page => page.locator('#nextButton').click();
export const irAlPaso = (page, paso) => page.locator(`.step-link[data-step="${paso}"]`).click();

// Un paso cerrado queda con aria-disabled, pero sigue recibiendo el clic y responde con un aviso:
// Playwright no hace clic en lo «apagado», así que hay que forzarlo
export const intentarIrAlPaso = (page, paso) => page.locator(`.step-link[data-step="${paso}"]`).click({ force: true });

export async function esperarPaso(page, paso) {
  await expect(page.locator(`.step-link[data-step="${paso}"]`)).toHaveAttribute('aria-current', 'step');
  await expect(page.locator(`#step${paso}`)).toBeVisible();
}

// Excel y plantilla de ejemplo cargados y conectados, parado en el paso 4.
// Cinco etiquetas se conectan solas por nombre; Valor_Total se conecta con la columna Valor
export async function llegarAlPaso4(page) {
  await cargarExcel(page, EJEMPLOS.excel);
  await expect(page.locator('#excelName')).toHaveText('ejemplo-datos.xlsx');
  await siguiente(page);
  await esperarPaso(page, 2);
  await cargarWord(page, EJEMPLOS.word);
  await expect(page.locator('#wordName')).toHaveText('ejemplo-plantilla.docx');
  await siguiente(page);
  await esperarPaso(page, 3);
  await page.locator('.map-row[data-tag="Valor_Total"] .map-column').selectOption('Valor');
  await siguiente(page);
  await esperarPaso(page, 4);
}

// Nombra los archivos y genera: termina en el paso 5 con los documentos listos
export async function generarDocumentos(page, { prefijo = 'Informe', mes = 'DIC', columna = 'Nombre' } = {}) {
  await page.locator('#initialNameInput').fill(prefijo);
  await page.locator('#monthSelect').selectOption(mes);
  await page.locator('#filenameColumnSelect').selectOption(columna);
  await expect(page.locator('#nextButton')).toHaveText('Generar');
  await siguiente(page);
  await esperarPaso(page, 5);
}

// ===== Descargas y contenido de los archivos =====
// Ejecuta `accion` (un clic), espera la descarga y devuelve su nombre y sus bytes
export async function descargar(page, accion) {
  const [descarga] = await Promise.all([page.waitForEvent('download'), accion()]);
  return { nombre: descarga.suggestedFilename(), bytes: fs.readFileSync(await descarga.path()) };
}

export const archivosDelZip = bytes => Object.keys(new PizZip(bytes).files);

// Texto de un .docx, un párrafo por línea
export function textoDeDocx(bytes) {
  return new PizZip(bytes).file('word/document.xml').asText()
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

// Un .docx mínimo con el texto dado, para probar plantillas que no son las de ejemplo
export function crearDocx(texto) {
  const tipos = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
  const zip = new PizZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${tipos}"/></Types>`);
  zip.file('word/document.xml', `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${texto}</w:t></w:r></w:p></w:body></w:document>`);
  return Buffer.from(zip.generate({ type: 'uint8array' }));
}

// La plantilla de ejemplo con cambios de texto: [[buscar, reemplazar], …]. Conserva todo lo demás del .docx,
// que es lo que necesita la vista previa (un .docx mínimo no siempre se dibuja)
export function plantillaDeEjemploEditada(cambios) {
  const zip = new PizZip(fs.readFileSync(EJEMPLOS.word));
  let xml = zip.file('word/document.xml').asText();
  for (const [buscar, reemplazar] of cambios) {
    if (!xml.includes(buscar)) throw new Error(`La plantilla de ejemplo ya no contiene «${buscar}»`);
    xml = xml.replace(buscar, reemplazar);
  }
  zip.file('word/document.xml', xml);
  return Buffer.from(zip.generate({ type: 'uint8array' }));
}

// ===== Avance guardado (IndexedDB) =====
// Lo que quedó guardado, o null si no hay nada. No crea la base si no existe
export const avanceGuardado = page => page.evaluate(async () => {
  const bases = (await indexedDB.databases?.()) || [];
  if (!bases.some(base => base.name === 'documapper-avance')) return null;
  const db = await new Promise((resolve, reject) => {
    const peticion = indexedDB.open('documapper-avance');
    peticion.onsuccess = () => resolve(peticion.result);
    peticion.onerror = () => reject(peticion.error);
  });
  try {
    if (!db.objectStoreNames.contains('avance')) return null;
    return await new Promise((resolve, reject) => {
      const transaccion = db.transaction('avance');
      const peticion = transaccion.objectStore('avance').get('actual');
      transaccion.oncomplete = () => {
        const guardado = peticion.result;
        resolve(guardado
          ? { paso: guardado.step, excel: guardado.excel?.name, word: guardado.word?.name, conectadas: Object.keys(guardado.mappings || {}).length }
          : null);
      };
      transaccion.onerror = () => reject(transaccion.error);
    });
  } finally {
    db.close();
  }
});
