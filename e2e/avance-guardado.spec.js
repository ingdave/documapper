// Avance guardado: solo si la persona marca la casilla opcional del aviso, solo en este navegador (IndexedDB).
import {
  test, expect, EJEMPLOS, aceptarEnElAviso, avanceGuardado, cargarWord, siguiente, esperarPaso, generarDocumentos, darMargen
} from './base.js';

// Acepta el aviso, carga Excel y plantilla y conecta todo: queda en el paso 3 con 6 de 6 campos conectados
async function trabajarHastaElPaso3(page, { guardarAvance }) {
  await page.goto('/');
  const selector = await aceptarEnElAviso(page, { guardarAvance });
  await selector.setFiles(EJEMPLOS.excel);
  await expect(page.locator('#excelName')).toHaveText('ejemplo-datos.xlsx');
  await siguiente(page);
  await cargarWord(page, EJEMPLOS.word);
  await expect(page.locator('#wordName')).toHaveText('ejemplo-plantilla.docx');
  await siguiente(page);
  await esperarPaso(page, 3);
  await page.locator('.map-row[data-tag="Valor_Total"] .map-column').selectOption('Valor');
  await expect(page.locator('#mapProgressText')).toHaveText('6 de 6 campos conectados');
}

const GUARDADO = { paso: 3, excel: 'ejemplo-datos.xlsx', word: 'ejemplo-plantilla.docx', conectadas: 6 };

test('con la casilla marcada, recargar la página recupera el trabajo', async ({ page }) => {
  await trabajarHastaElPaso3(page, { guardarAvance: true });
  await expect.poll(() => avanceGuardado(page)).toEqual(GUARDADO);

  await page.reload();

  await expect(page.locator('#toastMessage')).toContainText('Recuperamos tu avance de las');
  await esperarPaso(page, 3);
  await expect(page.locator('#excelName')).toHaveText('ejemplo-datos.xlsx');
  await expect(page.locator('#wordName')).toHaveText('ejemplo-plantilla.docx');
  await expect(page.locator('#mapProgressText')).toHaveText('6 de 6 campos conectados');
  await expect(page.locator('.map-row[data-tag="Valor_Total"] .map-column')).toHaveValue('Valor');

  // Lo recuperado funciona hasta el final
  await siguiente(page);
  await esperarPaso(page, 4);
  await generarDocumentos(page);
  await expect(page.locator('#downloadList .file-item')).toHaveCount(8);
});

test('sin marcar la casilla, no se guarda nada y recargar empieza de cero', async ({ page }) => {
  await trabajarHastaElPaso3(page, { guardarAvance: false });
  // El margen es más que la demora del guardado (400 ms): si fuera a guardar, ya lo habría hecho
  await darMargen(page);
  expect(await avanceGuardado(page)).toBeNull();

  await page.reload();
  await esperarPaso(page, 1);
  await expect(page.locator('#excelEmpty')).toBeVisible();
  await expect(page.locator('#toastMessage')).toBeHidden();
});

test('«Empezar de nuevo» borra también el avance guardado', async ({ page }) => {
  await trabajarHastaElPaso3(page, { guardarAvance: true });
  await expect.poll(() => avanceGuardado(page)).toEqual(GUARDADO);

  await page.locator('#resetButton').click();
  await page.locator('#confirmReset').click();
  await esperarPaso(page, 1);
  await expect.poll(() => avanceGuardado(page)).toBeNull();

  await page.reload();
  await expect(page.locator('#excelEmpty')).toBeVisible();
});
