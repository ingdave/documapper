// El recorrido que hace toda persona: Excel → plantilla → conectar → nombrar → descargar,
// con los archivos de ejemplo que la propia app ofrece.
import {
  test, expect, EJEMPLOS, aceptarAviso, cargarExcel, cargarWord, siguiente, irAlPaso, intentarIrAlPaso, esperarPaso,
  llegarAlPaso4, generarDocumentos, descargar, archivosDelZip, textoDeDocx
} from './base.js';
import PizZip from 'pizzip';

test.beforeEach(async ({ page }) => {
  await aceptarAviso(page);
  await page.goto('/');
});

test('recorre los 5 pasos y descarga un ZIP con los documentos llenos', async ({ page }) => {
  // Paso 1: Excel. Sin datos, la zona de carga ya dice qué hacer y la barra de abajo no aparece
  await esperarPaso(page, 1);
  await expect(page.locator('#actionBar')).toBeHidden();
  await cargarExcel(page, EJEMPLOS.excel);
  await expect(page.locator('#excelName')).toHaveText('ejemplo-datos.xlsx');
  await expect(page.locator('#excelMeta')).toHaveText('8 filas y 6 columnas');
  await expect(page.locator('#excelTable tbody tr')).toHaveCount(8);
  await expect(page.locator('.step-link[data-step="1"] .step-meta')).toHaveText('8 filas');
  await siguiente(page);

  // Paso 2: plantilla Word, con sus etiquetas resaltadas en la vista previa
  await esperarPaso(page, 2);
  await expect(page.locator('#nextButton')).toBeDisabled();
  await cargarWord(page, EJEMPLOS.word);
  await expect(page.locator('#wordName')).toHaveText('ejemplo-plantilla.docx');
  await expect(page.locator('#wordMeta')).toHaveText('6 etiquetas encontradas');
  await expect(page.locator('#wordPreview')).toBeVisible();
  await expect(page.locator('#wordPages mark[data-tag]')).toHaveCount(6);
  await siguiente(page);

  // Paso 3: cinco etiquetas se conectan solas por su nombre; Valor_Total hay que conectarla
  await esperarPaso(page, 3);
  await expect(page.locator('#mapProgressText')).toHaveText('5 de 6 campos conectados');
  await expect(page.locator('#nextButton')).toHaveText('Ir al campo pendiente');
  await expect(page.locator('.map-row[data-tag="Nombre"] .map-note')).toContainText('Sugerida por su nombre');
  await page.locator('.map-row[data-tag="Valor_Total"] .map-column').selectOption('Valor');
  await expect(page.locator('#mapProgressText')).toHaveText('6 de 6 campos conectados');
  // La columna Valor viene con formato de moneda desde el Excel
  await expect(page.locator('.map-row[data-tag="Valor_Total"] .map-format')).toHaveValue('currency');
  // La vista previa muestra los datos del documento 1 y se puede recorrer
  await expect(page.locator('#previewTitle')).toHaveText('Documento 1 de 8');
  await expect(page.locator('#mapPages mark[data-tag="Nombre"]')).toHaveText('Ana Ejemplo');
  await expect(page.locator('#mapPages mark[data-tag="Valor_Total"]')).toHaveText('$ 850.000');
  await page.locator('#previewNext').click();
  await expect(page.locator('#previewTitle')).toHaveText('Documento 2 de 8');
  await expect(page.locator('#mapPages mark[data-tag="Nombre"]')).toHaveText('Bruno Muestra');
  await siguiente(page);

  // Paso 4: sin elegir la columna de los nombres, «Generar» está apagado
  await esperarPaso(page, 4);
  await expect(page.locator('#nextButton')).toBeDisabled();
  await expect(page.locator('#guideTitle')).toHaveText('Rellena los campos obligatorios');
  await page.locator('#initialNameInput').fill('Informe');
  await page.locator('#monthSelect').selectOption('DIC');
  await page.locator('#filenameColumnSelect').selectOption('Nombre');
  await expect(page.locator('#namePreview .file').first()).toContainText('Informe_DIC_Ana_Ejemplo.docx');
  await expect(page.locator('#nameCount')).toHaveText('8 elementos');
  await expect(page.locator('#guideTitle')).toHaveText('Todo listo para generar');
  await siguiente(page);

  // Paso 5: ocho documentos con el nombre elegido
  await esperarPaso(page, 5);
  await expect(page.locator('#fileListTitle')).toHaveText('8 documentos');
  await expect(page.locator('#downloadList .file-item')).toHaveCount(8);
  await expect(page.locator('#downloadList .file-open').first()).toHaveText('Informe_DIC_Ana_Ejemplo.docx');
  await expect(page.locator('#downloadList .file-open').last()).toHaveText('Informe_DIC_Hugo_Plantilla.docx');

  // El ZIP trae los ocho, y cada uno con sus datos y sin etiquetas sin llenar
  const zip = await descargar(page, () => page.locator('#downloadDocx').click());
  expect(zip.nombre).toBe('documentos.zip');
  const nombres = archivosDelZip(zip.bytes);
  expect(nombres).toHaveLength(8);
  expect(nombres[0]).toBe('Informe_DIC_Ana_Ejemplo.docx');

  const primero = textoDeDocx(new PizZip(zip.bytes).file('Informe_DIC_Ana_Ejemplo.docx').asUint8Array());
  expect(primero).toContain('Ciudad: Bogotá');
  expect(primero).toContain('Fecha: 05/01/26');
  expect(primero).toContain('Hola, Ana Ejemplo (código DEMO-001):');
  expect(primero).toContain('resumen del servicio de Diseño gráfico.');
  expect(primero).toContain('Valor total: $ 850.000');
  expect(primero).not.toMatch(/\{[^}]*\}/);

  const ultimo = textoDeDocx(new PizZip(zip.bytes).file('Informe_DIC_Hugo_Plantilla.docx').asUint8Array());
  expect(ultimo).toContain('Hola, Hugo Plantilla (código DEMO-008):');
  expect(ultimo).toContain('Valor total: $ 1.725.000');

  // Después de descargar, «Empezar de nuevo» pasa a ser el botón principal
  await expect(page.locator('#guideTitle')).toHaveText('La descarga empezó');
  await expect(page.locator('#resetButton')).toHaveClass(/btn-main/);
});

test('un documento se puede ver sin descargarlo y descargar solo', async ({ page }) => {
  await llegarAlPaso4(page);
  await generarDocumentos(page);

  // Ver: la ventana dibuja el documento ya lleno
  await page.locator('#downloadList .file-open').first().click();
  await expect(page.locator('#docModal')).toBeVisible();
  await expect(page.locator('#docModalPages')).toContainText('Hola, Ana Ejemplo (código DEMO-001)');
  await page.keyboard.press('Escape');
  await expect(page.locator('#docModal')).toBeHidden();

  // Descargar solo ese
  const uno = await descargar(page, () => page.locator('#downloadList .file-download').first().click());
  expect(uno.nombre).toBe('Informe_DIC_Ana_Ejemplo.docx');
  expect(textoDeDocx(uno.bytes)).toContain('Valor total: $ 850.000');
});

test('si cambias algo después de generar, hay que generar otra vez y el cambio llega a los documentos', async ({ page }) => {
  await llegarAlPaso4(page);
  await generarDocumentos(page);

  // Volver al paso 3 y cambiar el formato del valor
  await irAlPaso(page, 3);
  await esperarPaso(page, 3);
  await page.locator('.map-row[data-tag="Valor_Total"] .map-format').selectOption('thousands');

  // Los documentos anteriores ya no sirven: el paso 5 se cierra y dice por qué
  await expect(page.locator('.step-link[data-step="5"]')).toHaveAttribute('aria-disabled', 'true');
  await intentarIrAlPaso(page, 5);
  await expect(page.locator('#toastMessage')).toHaveText('Hiciste cambios, así que vuelve a generar los documentos.');
  await esperarPaso(page, 3);

  await siguiente(page);
  await esperarPaso(page, 4);
  await expect(page.locator('#guideTitle')).toHaveText('Hiciste cambios: genera los documentos otra vez');
  await siguiente(page);
  await esperarPaso(page, 5);

  const uno = await descargar(page, () => page.locator('#downloadList .file-download').first().click());
  // «Miles» no lleva el signo de moneda: antes decía «$ 850.000»
  expect(textoDeDocx(uno.bytes)).toContain('Valor total: 850.000');
  expect(textoDeDocx(uno.bytes)).not.toContain('$');
});

test('«Empezar de nuevo» deja la app vacía en el paso 1', async ({ page }) => {
  await llegarAlPaso4(page);
  await generarDocumentos(page);

  await page.locator('#resetButton').click();
  await expect(page.locator('#resetModal')).toBeVisible();
  await page.locator('#confirmReset').click();

  await esperarPaso(page, 1);
  await expect(page.locator('#excelEmpty')).toBeVisible();
  await expect(page.locator('#excelLoaded')).toBeHidden();
  await expect(page.locator('#resetButton')).toBeHidden();
  await expect(page.locator('.step-link[data-step="2"]')).toHaveAttribute('aria-disabled', 'true');
});
