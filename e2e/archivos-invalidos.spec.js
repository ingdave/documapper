// Lo que pasa cuando algo sale mal: archivos que no sirven, pasos que aún no se pueden abrir
// y nombres de archivo repetidos. El mensaje tiene que verse, no solo existir.
import {
  test, expect, EJEMPLOS, aceptarAviso, cargarExcel, cargarWord, siguiente, intentarIrAlPaso, esperarPaso,
  llegarAlPaso4, generarDocumentos, crearDocx, plantillaDeEjemploEditada
} from './base.js';

test.beforeEach(async ({ page }) => {
  await aceptarAviso(page);
  await page.goto('/');
});

const csv = (nombre, texto) => ({ name: nombre, mimeType: 'text/csv', buffer: Buffer.from(texto) });

async function esperarProblema(page, mensaje) {
  await expect(page.locator('#guideTitle')).toHaveText('Hay un problema por resolver');
  await expect(page.locator('#guideText')).toBeVisible();
  await expect(page.locator('#guideText')).toContainText(mensaje);
}

// FALLO CONOCIDO: si el PRIMER archivo del paso 1 no sirve, la persona no ve ningún mensaje.
// El error se guarda en state.error, pero renderGuide() (public/core/guide-bar.js) esconde toda la barra de
// abajo mientras el paso 1 no tiene Excel, y ahí es donde se muestran los errores. La pantalla queda igual,
// como si no hubiera pasado nada. Cuando se arregle, estas pruebas pasarán y Playwright avisará con
// «Expected to fail, but passed»: entonces se quita test.fail().
test.describe('el primer archivo no sirve (paso 1, sin Excel cargado)', () => {
  test.fail(true, 'El error no se muestra: la barra guía está oculta en el paso 1 sin Excel');

  test('un archivo que no es una hoja de cálculo se rechaza con un mensaje visible', async ({ page }) => {
    await cargarExcel(page, { name: 'notas.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') });
    await esperarProblema(page, '«notas.txt» no es una hoja de cálculo');
    await expect(page.locator('#excelEmpty')).toBeVisible();
  });

  test('un archivo de más de 25 MB se rechaza sin leerlo', async ({ page }) => {
    await cargarExcel(page, { name: 'enorme.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.alloc(26 * 1024 * 1024) });
    await esperarProblema(page, '«enorme.xlsx» pesa más de 25 MB');
    await expect(page.locator('#excelEmpty')).toBeVisible();
  });

  test('un Excel con columnas pero sin filas pide agregar datos', async ({ page }) => {
    await cargarExcel(page, csv('vacio.csv', 'Nombre,Ciudad\n'));
    await esperarProblema(page, 'tiene columnas pero no datos');
    await expect(page.locator('#excelEmpty')).toBeVisible();
  });
});

test.describe('el Excel', () => {
  test('las columnas con el mismo nombre se avisan y solo cuenta una', async ({ page }) => {
    await cargarExcel(page, csv('repetidas.csv', 'Nombre,Nombre,Ciudad\nAna,Beto,Cali\n'));
    await expect(page.locator('#excelMeta')).toHaveText('1 fila y 2 columnas');
    await expect(page.locator('#excelWarning')).toBeVisible();
    await expect(page.locator('#excelWarning')).toContainText('Hay columnas con el mismo nombre (Nombre)');
  });
});

test.describe('la plantilla', () => {
  test.beforeEach(async ({ page }) => {
    await cargarExcel(page, EJEMPLOS.excel);
    await siguiente(page);
    await esperarPaso(page, 2);
  });

  test('un archivo que no es .docx se rechaza', async ({ page }) => {
    await cargarWord(page, { name: 'carta.doc', mimeType: 'application/msword', buffer: Buffer.from('viejo') });
    await esperarProblema(page, '«carta.doc» no es un Word .docx');
    await expect(page.locator('#wordEmpty')).toBeVisible();
  });

  test('una plantilla sin etiquetas explica cómo escribirlas', async ({ page }) => {
    await cargarWord(page, { name: 'sin-etiquetas.docx', mimeType: 'application/octet-stream', buffer: crearDocx('Texto sin ninguna etiqueta') });
    await esperarProblema(page, 'No encontramos etiquetas en tu plantilla');
    await expect(page.locator('#wordEmpty')).toBeVisible();
  });

  test('una etiqueta mal escrita se marca y se avisa que no se llenará', async ({ page }) => {
    // Una etiqueta con espacios no se reconoce: queda fuera de la lista y se marca en la vista previa
    const buffer = plantillaDeEjemploEditada([['{Servicio}', '{Servicio inexistente}']]);
    await cargarWord(page, { name: 'mala.docx', mimeType: 'application/octet-stream', buffer });
    await expect(page.locator('#wordMeta')).toHaveText('5 etiquetas encontradas');
    await expect(page.locator('#guideTitle')).toHaveText('No se llenará: {Servicio inexistente}');
    await expect(page.locator('#wordPages mark.invalid')).toHaveCount(1);
  });
});

test('los pasos se abren en orden y cada uno dice qué falta', async ({ page }) => {
  // Con la pantalla vacía
  await intentarIrAlPaso(page, 3);
  await expect(page.locator('#toastMessage')).toHaveText('Primero carga tu Excel.');
  await esperarPaso(page, 1);

  // Con el Excel
  await cargarExcel(page, EJEMPLOS.excel);
  await expect(page.locator('#excelName')).toHaveText('ejemplo-datos.xlsx');
  await intentarIrAlPaso(page, 3);
  await expect(page.locator('#toastMessage')).toHaveText('Primero carga tu plantilla Word.');
  await esperarPaso(page, 1);

  // Con Excel y plantilla, sin conectar los campos
  await siguiente(page);
  await cargarWord(page, EJEMPLOS.word);
  await expect(page.locator('#wordName')).toHaveText('ejemplo-plantilla.docx');
  await siguiente(page);
  await esperarPaso(page, 3);
  await intentarIrAlPaso(page, 4);
  await expect(page.locator('#toastMessage')).toHaveText('Primero conecta 1 campo pendiente.');
  await esperarPaso(page, 3);

  // «Ir al campo pendiente» lleva el foco a la etiqueta que falta
  await siguiente(page);
  await expect(page.locator('.map-row[data-tag="Valor_Total"] .map-column')).toBeFocused();
});

test('si dos filas darían el mismo nombre, avisa cuántos documentos se perderían', async ({ page }) => {
  await llegarAlPaso4(page);

  // Caracteres que no se pueden usar en un nombre de archivo
  await page.locator('#initialNameInput').fill('Mi:prefijo*');
  await expect(page.locator('#prefixHint')).toBeVisible();
  await page.locator('#initialNameInput').fill('');

  // Hay 4 ciudades distintas en 8 filas
  await page.locator('#filenameColumnSelect').selectOption('Ciudad');
  await expect(page.locator('#nameWarning')).toHaveText('Perderás 4 de tus 8 documentos, por favor elige otra columna.');
  await expect(page.locator('#guideTitle')).toHaveText('Hay nombres de archivo repetidos');

  // Si la persona insiste, el resultado lo vuelve a decir
  await siguiente(page);
  await esperarPaso(page, 5);
  await expect(page.locator('#downloadList .file-item')).toHaveCount(4);
  await expect(page.locator('#resultWarning')).toHaveText('4 documentos se reemplazaron por tener el mismo nombre que otro.');
});

test('al elegir otra columna para los nombres, el aviso desaparece', async ({ page }) => {
  await llegarAlPaso4(page);
  await page.locator('#filenameColumnSelect').selectOption('Ciudad');
  await expect(page.locator('#nameWarning')).toBeVisible();
  await generarDocumentos(page, { columna: 'Documento' });
  await expect(page.locator('#resultWarning')).toBeHidden();
  await expect(page.locator('#downloadList .file-item')).toHaveCount(8);
});
