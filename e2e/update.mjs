// Verifica a atualização do app instalado, da 0.1.1 para a 0.1.2. Veja atualizacao.yml.
// Uso: node e2e/update.mjs <caminho do mugenos.exe>
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';

const SETUP = 'e2e/versoes/MugenOs_0.1.2_x64-setup.exe';
/** Sem a versão no nome, como no GitHub Releases. */
const PUBLISHED = 'MugenOs-setup.exe';
const files = {
  '/latest.json': () => JSON.stringify({
    version: '0.1.2',
    platforms: {
      'windows-x86_64': {
        signature: readFileSync(`${SETUP}.sig`, 'utf8'),
        url: `http://127.0.0.1:8123/${PUBLISHED}`
      }
    }
  }),
  [`/${PUBLISHED}`]: () => readFileSync(SETUP)
};
const server = createServer((request, response) => {
  console.log('O app pediu', request.url);
  const file = files[request.url];
  response.writeHead(file ? 200 : 404).end(file?.());
}).listen(8123, '127.0.0.1');

/** Espera o app responder na versão pedida e devolve a página dele. */
async function waitForVersion(expected) {
  let last;
  for (let attempt = 0; attempt < 90; attempt++) {
    let browser;
    try {
      browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
      const page = browser.contexts()[0].pages()[0];
      last = await page.evaluate(() => window.__TAURI_INTERNALS__.invoke('plugin:app|version'));
      if (last === expected) return page;
    } catch (error) {
      last = error.message; // Normal enquanto o app abre ou é trocado.
    }
    await browser?.close().catch(() => {});
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error(`Esperava a versão ${expected}, mas encontrei: ${last}`);
}

try {
  spawn(process.argv[2], { stdio: 'ignore' });
  const page = await waitForVersion('0.1.1');
  // Um item guardado antes da atualização precisa continuar no banco depois dela.
  await page.locator('app-header .nav-links').getByText('Radar').click();
  await page.locator('radar-column[name=vence]').getByText('Adicionar').click();
  await page.locator('radar-column[name=vence] #title').fill('Guardado antes de atualizar');
  await page.locator('radar-column[name=vence] #date').fill('2030-01-01');
  await page.locator('radar-column[name=vence] #date').press('Enter');
  await page.locator('radar-column .card').getByText('Guardado antes de atualizar').waitFor();
  await page.getByText('MugenOs 0.1.2 disponível').waitFor({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Atualizar' }).click();
  const updated = await waitForVersion('0.1.2');
  await updated.locator('home-page .stat').first().waitFor({ timeout: 30_000 });
  if (await updated.locator('update-banner').count()) throw new Error('O aviso continua depois de atualizar.');
  await updated.locator('app-header .nav-links').getByText('Radar').click();
  await updated.locator('radar-column .card').getByText('Guardado antes de atualizar').waitFor({ timeout: 30_000 });
  console.log('O app se atualizou da 0.1.1 para a 0.1.2, abriu de novo e manteve os dados.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
server.close();
process.exit();
