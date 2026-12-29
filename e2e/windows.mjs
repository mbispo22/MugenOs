// Abre o app instalado no Windows e usa o terminal como uma pessoa usaria.
// Uso: node e2e/windows.mjs <caminho do mugenos.exe>
// O WebView2 precisa estar com a porta de depuração 9222 ligada; veja windows.yml.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const PORT = 9222;
const app = spawn(process.argv[2], { stdio: 'inherit' });
app.on('exit', code => console.log(`O app fechou com o código ${code}.`));
mkdirSync('e2e/telas', { recursive: true });

async function connect() {
  let reason;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
      const page = browser.contexts()[0]?.pages()[0];
      if (page) return page;
      await browser.close();
    } catch (error) {
      reason = error; // Normal enquanto o WebView2 ainda está abrindo.
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error('Não consegui controlar o app.', { cause: reason });
}

let page;
try {
  page = await connect();
  page.setDefaultTimeout(30_000);
  const problems = [];
  page.on('console', message => { if (message.type() === 'error') problems.push(message.text()); });
  page.on('pageerror', error => problems.push(error.message));

  const header = page.locator('app-header .nav-links');
  const rows = page.locator('terminal-panel .screen:not([hidden]) .xterm-rows');
  const tabs = page.locator('terminal-panel .tab');
  const run = async (command, expected) => {
    await page.keyboard.type(command);
    await page.keyboard.press('Enter');
    await rows.getByText(expected).first().waitFor();
  };

  await page.getByRole('heading', { name: 'Sistema Infinito' }).waitFor();
  await page.screenshot({ path: 'e2e/telas/inicio.png' });

  await header.getByText('Terminal').click();
  await rows.getByText('PS ').first().waitFor();
  await run('"mugen$(40+2) ação"', 'mugen42 ação');
  await page.screenshot({ path: 'e2e/telas/terminal.png' });

  // O shell continua o mesmo depois de passar pelas outras páginas.
  await run('$guardado = 7 * 6; "ok$guardado"', 'ok42');
  await header.getByText('Projetos').click();
  await page.locator('add-project-form').waitFor();
  await header.getByText('Editor').click();
  await page.locator('file-viewer').waitFor();
  await header.getByText('Terminal').click();
  await rows.getByText('mugen42').first().waitFor();
  await run('"valor:$guardado"', 'valor:42');

  await page.locator('terminal-panel .new').click();
  await rows.getByText('PS ').first().waitFor();
  await tabs.nth(1).locator('.close').click();
  await tabs.nth(1).waitFor({ state: 'detached' });
  await rows.getByText('valor:42').first().waitFor();
  await page.keyboard.type('exit');
  await page.keyboard.press('Enter');
  await page.getByText('Nenhum terminal aberto.').waitFor();

  if (problems.length > 0) throw new Error(`Erros no console:\n${problems.join('\n')}`);
  console.log('O terminal funciona no app instalado.');
} catch (error) {
  await page?.screenshot({ path: 'e2e/telas/falha.png' }).catch(() => {});
  console.error(error);
  process.exitCode = 1;
} finally {
  app.kill();
}
process.exit();
