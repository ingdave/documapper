// Aviso de privacidad (Ley 1581 de 2012): sin aceptarlo no se lee ningún archivo.
// Aquí no se pre-acepta nada: se prueba la primera visita de verdad.
import fs from 'node:fs';
import {
  test, expect, EJEMPLOS, POLITICA_VERSION, aceptarAviso, aceptarEnElAviso, aceptacionGuardada, avanceGuardado,
  cargarExcel, darMargen
} from './base.js';

test('sin aceptar el aviso no se lee ningún archivo', async ({ page }) => {
  await page.goto('/');
  await page.locator('#excelDropArea').click();

  await expect(page.locator('#privacyModal')).toBeVisible();
  // La casilla de autorización empieza sin marcar y «Aceptar» sigue apagado hasta marcarla
  await expect(page.locator('#privacyAccept')).not.toBeChecked();
  await expect(page.locator('#privacyKeep')).not.toBeChecked();
  await expect(page.locator('#privacyContinue')).toBeDisabled();
  await page.locator('#privacyAccept').check();
  await expect(page.locator('#privacyContinue')).toBeEnabled();
  await page.locator('#privacyAccept').uncheck();
  await expect(page.locator('#privacyContinue')).toBeDisabled();

  // Cancelar: no pasa nada y no queda nada guardado
  await page.locator('#privacyCancel').click();
  await expect(page.locator('#privacyModal')).toBeHidden();
  expect(await aceptacionGuardada(page)).toBeNull();

  // Aunque el archivo llegue por otro camino, sin aceptación se ignora
  await cargarExcel(page, EJEMPLOS.excel);
  await darMargen(page);
  await expect(page.locator('#excelEmpty')).toBeVisible();
  await expect(page.locator('#excelLoaded')).toBeHidden();
});

test('al aceptar se abre el selector de archivos y la aceptación queda guardada con su versión', async ({ page }) => {
  await page.goto('/');
  const selector = await aceptarEnElAviso(page);
  await expect(page.locator('#privacyModal')).toBeHidden();

  const aceptacion = await aceptacionGuardada(page);
  expect(aceptacion.version).toBe(POLITICA_VERSION);
  expect(aceptacion.guardarAvance).toBe(false);
  expect(new Date(aceptacion.fecha).getTime()).toBeGreaterThan(Date.now() - 60_000);

  await selector.setFiles(EJEMPLOS.excel);
  await expect(page.locator('#excelName')).toHaveText('ejemplo-datos.xlsx');

  // Ya aceptado, el aviso no vuelve a abrirse: el botón va directo al selector
  const [otroSelector] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.locator('#excelChange').click()
  ]);
  expect(otroSelector).toBeTruthy();
  await expect(page.locator('#privacyModal')).toBeHidden();
});

test('soltar un archivo sobre la ventana también pide el aviso y lo lee al aceptar', async ({ page }) => {
  await page.goto('/');
  const bytes = [...fs.readFileSync(EJEMPLOS.excel)];
  await page.evaluate(contenido => {
    const datos = new DataTransfer();
    datos.items.add(new File([new Uint8Array(contenido)], 'ejemplo-datos.xlsx'));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: datos, bubbles: true, cancelable: true }));
  }, bytes);

  await expect(page.locator('#privacyModal')).toBeVisible();
  await expect(page.locator('#excelLoaded')).toBeHidden();
  await page.locator('#privacyAccept').check();
  await page.locator('#privacyContinue').click();

  await expect(page.locator('#excelName')).toHaveText('ejemplo-datos.xlsx');
});

test('si cambia la versión del aviso, se vuelve a pedir', async ({ page }) => {
  await aceptarAviso(page, { version: '2020-01-01' });
  await page.goto('/');
  await page.locator('#excelDropArea').click();
  await expect(page.locator('#privacyModal')).toBeVisible();
});

test('desde la política se pueden borrar todos los datos y el aviso se pide otra vez', async ({ page }) => {
  await page.goto('/');
  const selector = await aceptarEnElAviso(page, { guardarAvance: true });
  await selector.setFiles(EJEMPLOS.excel);
  await expect(page.locator('#excelName')).toHaveText('ejemplo-datos.xlsx');
  await expect.poll(() => avanceGuardado(page)).not.toBeNull();

  // La política se abre dentro de la app, sin perder lo cargado
  await page.getByRole('link', { name: 'Política de privacidad' }).click();
  await expect(page.locator('#policyViewer')).toBeVisible();
  await expect(page.locator('#policyViewerBody .policy-version').first()).toHaveText(POLITICA_VERSION);
  await page.locator('#clearBrowserData').click();
  await expect(page.locator('#clearStatus')).toContainText('Datos borrados exitosamente');
  await page.locator('#policyViewerClose').click();

  expect(await aceptacionGuardada(page)).toBeNull();
  expect(await avanceGuardado(page)).toBeNull();
  // Lo que ya estaba en pantalla sigue ahí, pero cargar otro archivo vuelve a pedir el aviso
  await expect(page.locator('#excelName')).toHaveText('ejemplo-datos.xlsx');
  await page.locator('#excelChange').click();
  await expect(page.locator('#privacyModal')).toBeVisible();
});
