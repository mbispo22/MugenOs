// Abre o app instalado no Windows e usa todos os módulos como uma pessoa usaria.
// Uso: node e2e/windows.mjs <caminho do mugenos.exe>
// O WebView2 precisa estar com a porta de depuração 9222 ligada; veja windows.yml.
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const PORT = 9222;
let app = open();
mkdirSync('e2e/telas', { recursive: true });

function open() {
  const child = spawn(process.argv[2], { stdio: 'inherit' });
  child.on('exit', code => console.log(`O app fechou com o código ${code}.`));
  return child;
}

// Fecha a janela como o botão X faz, sem forçar, e abre o app de novo.
async function reopen() {
  const closed = once(app, 'exit');
  execFileSync('taskkill', ['/PID', String(app.pid)]);
  await closed;
  await new Promise(resolve => setTimeout(resolve, 3000)); // O WebView2 libera a porta 9222.
  app = open();
  return connect();
}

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
  const problems = [];
  const watch = () => {
    page.setDefaultTimeout(30_000);
    page.on('console', message => { if (message.type() === 'error') problems.push(message.text()); });
    page.on('pageerror', error => problems.push(error.message));
  };
  watch();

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

  // Projetos: cria, marca uma etapa e edita.
  await page.locator('app-header .nav-links').getByText('Projetos').click();
  await page.locator('add-project-form #name').fill('Projeto de teste');
  await page.locator('add-project-form #type').selectOption('pessoal');
  await page.locator('add-project-form #start').fill('2030-01-01');
  await page.locator('add-project-form #end').fill('2030-02-01');
  await page.locator('add-project-form #steps').fill('Um\nDois');
  await page.locator('add-project-form button[type=submit]').click();
  await page.locator('project-card .step-checkbox').first().click();
  await page.locator('project-card').getByText('50% concluído').waitFor();
  await page.locator('project-card .btn-edit').click();
  await page.locator('edit-project-modal #name').fill('Projeto editado');
  await page.locator('edit-project-modal button[type=submit]').click();
  await page.locator('project-card').getByText('Projeto editado').waitFor();

  // Editor: cria um arquivo.
  await page.locator('app-header .nav-links').getByText('Editor').click();
  await page.locator('repository-sidebar #newFileBtn').click();
  await page.locator('file-viewer #fileName').fill('teste.txt');
  await page.locator('file-viewer #text').fill('texto guardado');
  await page.locator('file-viewer #saveBtn').click();
  await page.locator('file-viewer #content').getByText('texto guardado').waitFor();
  await page.screenshot({ path: 'e2e/telas/editor.png' });

  // Finanças: informa o saldo, lança uma saída e paga uma conta fixa.
  await page.locator('app-header .nav-links').getByText('Finanças').click();
  await page.locator('finance-summary').getByText('Editar saldo').click();
  await page.locator('finance-summary #balance').fill('1.000,00');
  await page.locator('finance-summary #balance').press('Enter');
  await page.locator('quick-entry #amount').fill('150,50');
  await page.locator('quick-entry #amount').press('Enter');
  await page.locator('finance-summary').getByText('849,50').first().waitFor();
  await page.locator('finance-bills').getByText('Adicionar conta').click();
  await page.locator('finance-bills #name').fill('Aluguel');
  await page.locator('finance-bills #amount').fill('900');
  await page.locator('finance-bills #day').fill('31');
  await page.locator('finance-bills #day').press('Enter');
  await page.locator('finance-summary #lowest .negative').first().waitFor();
  await page.locator('finance-bills').getByText('Marcar pago').click();
  await page.locator('finance-flow tr', { hasText: 'Aluguel' }).getByText('Desfazer').waitFor();
  await page.screenshot({ path: 'e2e/telas/financas.png' });

  // Radar: uma decisão sem próximo passo fica em destaque.
  await page.locator('app-header .nav-links').getByText('Radar').click();
  await page.locator('radar-column[name=decidi]').getByText('Adicionar').click();
  await page.locator('radar-column[name=decidi] #title').fill('Decisão de teste');
  await page.locator('radar-column[name=decidi] #title').press('Enter');
  await page.locator('radar-column .card.danger').getByText('Falta o próximo passo').waitFor();
  await page.screenshot({ path: 'e2e/telas/radar.png' });

  // Tudo continua lá depois de fechar e abrir o app.
  page = await reopen();
  watch();
  await page.locator('app-header .nav-links').getByText('Editor').click();
  await page.locator('repository-sidebar').getByText('teste.txt').click();
  await page.locator('file-viewer #content').getByText('texto guardado').waitFor();
  await page.locator('app-header .nav-links').getByText('Finanças').click();
  await page.locator('finance-summary').getByText('-R$').first().waitFor();
  await page.locator('finance-bills').getByText('Aluguel').waitFor();
  await page.locator('app-header .nav-links').getByText('Radar').click();
  await page.locator('radar-column .card').getByText('Concluir').click();
  await page.locator('radar-column .card').waitFor({ state: 'detached' });
  await page.locator('app-header .nav-links').getByText('Projetos').click();
  await page.locator('project-card').getByText('Projeto editado').waitFor();
  await page.locator('project-card').getByText('50% concluído').waitFor();
  await page.screenshot({ path: 'e2e/telas/projetos.png' });
  await page.locator('project-card .btn-delete').click();
  await page.locator('project-card').getByText('Sim, apagar').click();
  await page.locator('project-card').waitFor({ state: 'detached' });

  if (problems.length > 0) throw new Error(`Erros no console:\n${problems.join('\n')}`);
  console.log('O terminal, Projetos, o Editor, Finanças e o Radar funcionam no app instalado.');
} catch (error) {
  await page?.screenshot({ path: 'e2e/telas/falha.png' }).catch(() => {});
  console.error(error);
  process.exitCode = 1;
} finally {
  app.kill();
}
process.exit();
