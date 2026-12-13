// Conversión a PDF. Es lo único que saca documentos del equipo, así que se prueba lo que promete la app:
// pide confirmación antes de enviar, envía solo con la versión del aviso aceptada y sin el nombre real.
// ConvertAPI nunca se llama: el navegador intercepta /api/pdf y responde un PDF falso.
import {
  test, expect, POLITICA_VERSION, aceptarAviso, llegarAlPaso4, generarDocumentos, descargar, archivosDelZip, darMargen
} from './base.js';

// Devuelve la lista donde se van anotando las peticiones que llegan. Con `error`, el servidor responde 503
async function simularConvertApi(page, { error } = {}) {
  const peticiones = [];
  await page.route('**/api/pdf', async ruta => {
    const peticion = ruta.request();
    peticiones.push({
      version: peticion.headers()['x-politica-version'],
      cuerpo: peticion.postDataBuffer()?.toString('latin1') ?? ''
    });
    if (error) {
      await ruta.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error }) });
      return;
    }
    await ruta.fulfill({ status: 200, contentType: 'application/pdf', body: Buffer.from('%PDF-1.4\n%%EOF\n') });
  });
  return peticiones;
}

test.beforeEach(async ({ page }) => {
  await aceptarAviso(page);
  await page.goto('/');
});

test('pide confirmación antes de enviar y, si se cancela, no sale nada', async ({ page }) => {
  const peticiones = await simularConvertApi(page);
  await llegarAlPaso4(page);
  await generarDocumentos(page);

  await page.locator('#downloadPdf').click();
  await expect(page.locator('#pdfModal')).toBeVisible();
  await expect(page.locator('#pdfTitle')).toHaveText('¿Enviar tus documentos para crear los PDF?');
  await page.locator('#pdfModal').getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.locator('#pdfModal')).toBeHidden();

  // El foco vuelve al botón que abrió la ventana y no se envió nada
  await expect(page.locator('#downloadPdf')).toBeFocused();
  await darMargen(page);
  expect(peticiones).toHaveLength(0);
});

test('al confirmar convierte los 8 documentos, sin su nombre real, y baja un ZIP de PDF', async ({ page }) => {
  const peticiones = await simularConvertApi(page);
  await llegarAlPaso4(page);
  await generarDocumentos(page);

  await page.locator('#downloadPdf').click();
  const zip = await descargar(page, () => page.locator('#confirmPdf').click());

  expect(zip.nombre).toBe('documentos-pdf.zip');
  const nombres = archivosDelZip(zip.bytes);
  expect(nombres).toHaveLength(8);
  expect(nombres.every(nombre => nombre.endsWith('.pdf'))).toBe(true);
  expect(nombres[0]).toBe('Informe_DIC_Ana_Ejemplo.pdf');

  expect(peticiones).toHaveLength(8);
  for (const { version, cuerpo } of peticiones) {
    // El servidor solo convierte con la versión del aviso que la persona aceptó
    expect(version).toBe(POLITICA_VERSION);
    // Viaja con un nombre neutro, nunca con el real
    expect(cuerpo).toContain('filename="documento.docx"');
    expect(cuerpo).not.toContain('Informe_DIC');
  }
});

test('un solo documento: se confirma, se convierte y ya convertido no se vuelve a enviar', async ({ page }) => {
  const peticiones = await simularConvertApi(page);
  await llegarAlPaso4(page);
  await generarDocumentos(page);

  const primero = page.locator('#downloadList .file-item').first();
  await primero.locator('.file-to-pdf').click();
  await expect(primero.locator('.file-size').nth(1)).toHaveText('Sin convertir');

  await primero.locator('.pdf-main').click();
  await expect(page.locator('#pdfTitle')).toHaveText('¿Enviar este documento para crear el PDF?');
  await darMargen(page);
  expect(peticiones).toHaveLength(0);

  const pdf = await descargar(page, () => page.locator('#confirmPdf').click());
  expect(pdf.nombre).toBe('Informe_DIC_Ana_Ejemplo.pdf');
  expect(peticiones).toHaveLength(1);
  await expect(primero.locator('.pdf-main')).toContainText('Descargar PDF');

  // Descargarlo otra vez usa el que ya está: no hay petición nueva ni ventana de confirmación
  const otraVez = await descargar(page, () => primero.locator('.pdf-main').click());
  expect(otraVez.nombre).toBe('Informe_DIC_Ana_Ejemplo.pdf');
  expect(peticiones).toHaveLength(1);
  await expect(page.locator('#pdfModal')).toBeHidden();
});

test('si el servidor no puede convertir, la persona ve el motivo y no se descarga nada', async ({ page }) => {
  const peticiones = await simularConvertApi(page, { error: 'La conversión a PDF no está disponible por ahora.' });
  await llegarAlPaso4(page);
  await generarDocumentos(page);

  let descargas = 0;
  page.on('download', () => descargas++);
  await page.locator('#downloadPdf').click();
  await page.locator('#confirmPdf').click();

  await expect(page.locator('#guideTitle')).toHaveText('Hay un problema por resolver');
  await expect(page.locator('#guideText')).toHaveText('La conversión a PDF no está disponible por ahora.');
  expect(peticiones.length).toBeGreaterThan(0);
  expect(descargas).toBe(0);

  // Los documentos en Word siguen disponibles
  await expect(page.locator('#downloadList .file-item')).toHaveCount(8);
});
