// Abre o app instalado no Windows e usa todos os módulos como uma pessoa usaria.
// Uso: node e2e/windows.mjs <caminho do mugenos.exe>
// O WebView2 precisa estar com a porta de depuração 9222 ligada; veja windows.yml.
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, mkdirSync, readdirSync, renameSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { chromium } from 'playwright-core';

const PORT = 9222;
const DATA = join(process.env.APPDATA, 'io.github.mbispo22.mugenos');
const DATABASE = join(DATA, 'mugenos.db');
const DOWNLOADS = join(process.env.USERPROFILE, 'Downloads');
const BACKUP = join(process.env.TEMP, 'copia-mugenos.db');
// Às 23h o app faz um backup sozinho, o que mudaria o teste. O fuso evita essa hora.
execFileSync('tzutil', ['/s', new Date().getUTCHours() < 18 ? 'UTC' : 'Tokyo Standard Time']);
let app = open();
mkdirSync('e2e/telas', { recursive: true });

function open(args = []) {
  const child = spawn(process.argv[2], args, { stdio: 'inherit' });
  child.on('exit', code => console.log(`O app fechou com o código ${code}.`));
  return child;
}

// Fecha o app como o "Fechar" do ícone ao lado do relógio, sem forçar, e abre de novo.
async function reopen(whileClosed = () => {}, args = []) {
  const closed = once(app, 'exit');
  spawn(process.argv[2], ['--fechar']);
  await closed;
  await new Promise(resolve => setTimeout(resolve, 3000)); // O WebView2 libera a porta 9222.
  whileClosed();
  app = open(args);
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
  let ignore;
  const watch = async () => {
    page.setDefaultTimeout(30_000);
    // O app de um pull request é a 0.1.0, então ele oferece a versão já publicada.
    // O clique pelo código não tira o foco do terminal.
    const later = page.locator('update-banner .later');
    await page.addLocatorHandler(later, () => later.evaluate(button => button.click()));
    // Sem nenhum backup, o app avisa já na primeira vez.
    ignore = page.locator('backup-reminder .later');
    await page.addLocatorHandler(ignore, () => ignore.evaluate(button => button.click()));
    page.on('console', message => { if (message.type() === 'error') problems.push(message.text()); });
    page.on('pageerror', error => {
      // O WebView avisa assim quando pula a animação entre duas telas, como com a janela escondida.
      // A tela troca do mesmo jeito, e a página não tem como tratar esse aviso.
      if (!error.message.startsWith('Transition was aborted')) problems.push(error.message);
    });
  };
  await watch();

  const header = page.locator('app-header .nav-links');
  const rows = page.locator('terminal-panel .screen:not([hidden]) .xterm-rows');
  const tabs = page.locator('terminal-panel .tab');
  const run = async (command, expected) => {
    await page.keyboard.type(command);
    await page.keyboard.press('Enter');
    await rows.getByText(expected).first().waitFor();
  };

  // Ao abrir, a passagem aparece no meio da galáxia.
  await page.locator('home-page .stat').first().waitFor();
  const readPassage = () => page.locator('home-page .passage cite').textContent();
  const opening = await readPassage();
  await page.screenshot({ path: 'e2e/telas/inicio.png' });

  // A animação ligada pela pessoa vale mesmo com o Windows pedindo menos movimento.
  const moves = () => page.locator('home-page canvas.stars').evaluate(async canvas => {
    const before = canvas.toDataURL();
    await new Promise(resolve => setTimeout(resolve, 500));
    return canvas.toDataURL() !== before;
  });
  console.log('Menos movimento neste Windows:', await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await page.locator('home-page').getByText('Ligar animação').waitFor();
  if (await moves()) throw new Error('A página inicial ignorou o pedido de menos movimento.');
  await page.locator('home-page').getByText('Ligar animação').click();
  await page.locator('home-page').getByText('Ligar animação').waitFor({ state: 'detached' });
  if (!await moves()) throw new Error('A página inicial continua parada com a animação ligada.');
  await page.reload();
  await page.locator('home-page .stat').first().waitFor();
  if (!await moves()) throw new Error('A animação ligada não valeu ao abrir de novo.');
  await page.locator('home-page .mugen').waitFor();
  if (await readPassage() === opening) throw new Error('A passagem não mudou ao voltar para a página inicial.');

  // Minimizado, o app não pode gastar processador com a animação.
  const powershell = command => execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' }).trim();
  const handle = powershell(`(Get-Process -Id ${app.pid}).MainWindowHandle`);
  const show = mode => powershell(
    `$w = Add-Type -PassThru -Name W -Namespace N -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr h, int m);'; $w::ShowWindow(${handle}, ${mode})`);
  show(6);
  await new Promise(resolve => setTimeout(resolve, 1000));
  const readWindow = () => page.evaluate(async () => ({
    minimized: await window.__TAURI_INTERNALS__.invoke('plugin:window|is_minimized', { label: 'main' }),
    focused: await window.__TAURI_INTERNALS__.invoke('plugin:window|is_focused', { label: 'main' }),
    pageFocused: document.hasFocus(),
    visibility: document.visibilityState,
    size: [innerWidth, innerHeight]
  }));
  const state = await readWindow();
  console.log('Janela minimizada:', JSON.stringify(state));
  if (!state.minimized) throw new Error('O teste não conseguiu minimizar a janela.');
  const minimized = await moves();
  show(9);
  await new Promise(resolve => setTimeout(resolve, 1000));
  console.log('Janela restaurada:', JSON.stringify(await readWindow()));
  if (minimized) throw new Error('A animação continua com a janela minimizada.');
  if (!await moves()) throw new Error('A animação não voltou depois de restaurar a janela.');

  // O X só esconde a janela. Abrir o app outra vez mostra a mesma janela, com outra passagem.
  const isVisible = () => page.evaluate(() => window.__TAURI_INTERNALS__.invoke('plugin:window|is_visible', { label: 'main' }));
  const waitVisible = async expected => {
    for (let attempt = 0; attempt < 40; attempt++) {
      if (await isVisible() === expected) return;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error(expected ? 'A janela não voltou a aparecer.' : 'A janela não se escondeu.');
  };
  const pressX = async () => {
    powershell(`(Get-Process -Id ${app.pid}).CloseMainWindow()`);
    await waitVisible(false);
  };
  const openAgain = async () => {
    const second = spawn(process.argv[2]);
    await once(second, 'exit'); // A segunda cópia só avisa a primeira
    await waitVisible(true);
  };
  await pressX();
  await new Promise(resolve => setTimeout(resolve, 1000));
  if (app.exitCode !== null) throw new Error('O X fechou o app.');
  if (await moves()) throw new Error('A animação continua com a janela escondida.');
  const before = await readPassage();
  await openAgain();
  await page.locator('home-page .passage cite').filter({ hasNotText: before }).waitFor({ state: 'attached' });

  await header.getByText('Terminal').click();
  await rows.getByText('PS ').first().waitFor();
  await run('"mugen$(40+2) ação"', 'mugen42 ação');
  await page.screenshot({ path: 'e2e/telas/terminal.png' });

  // O shell continua o mesmo depois de passar pelas outras páginas.
  await run('$guardado = 7 * 6; "ok$guardado"', 'ok42');
  await header.getByText('Projetos').click();
  await page.getByRole('link', { name: 'Novo projeto' }).waitFor();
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

  // Projetos: cria, marca uma etapa e edita na mesma janela. Esc fecha sem gravar.
  await page.locator('app-header .nav-links').getByText('Projetos').click();
  const projects = page.locator('projects-page');
  await page.getByRole('link', { name: 'Novo projeto' }).click();
  await projects.locator('dialog').waitFor();
  await page.keyboard.press('Escape');
  await projects.locator('dialog').waitFor({ state: 'detached' });
  await page.getByRole('link', { name: 'Novo projeto' }).click();
  await projects.locator('#name').fill('Projeto de teste');
  await projects.locator('#type').selectOption('pessoal');
  await projects.locator('#start').fill('2030-01-01');
  await projects.locator('#end').fill('2030-02-01');
  await projects.locator('#steps').fill('Um\nDois');
  await projects.getByText('Criar projeto').click();
  await projects.locator('.card').getByText('Um', { exact: true }).click();
  await projects.locator('.card').getByText('50% concluído').waitFor();
  await projects.locator('.card').getByText('Editar').click();
  await projects.locator('#name').fill('Projeto editado');
  await projects.getByText('Salvar').click();
  await projects.locator('.card').getByText('Projeto editado').waitFor();

  // Editor: cria um arquivo. Concluir trava o arquivo de novo.
  await page.locator('app-header .nav-links').getByText('Editor').click();
  const viewer = page.locator('file-viewer');
  const explorer = page.locator('repository-sidebar');
  await explorer.locator('#newFileBtn').click();
  await viewer.locator('#fileName').fill('teste.md');
  await viewer.locator('.cm-content').fill('texto guardado');
  await viewer.locator('#saveBtn').click();
  await viewer.locator('#editBtn').waitFor();
  await viewer.locator('#content').getByText('texto guardado').waitFor();

  // Um .md com a tela dividida em 3: texto, resultado e o PowerShell.
  await explorer.locator('#newFileBtn').click();
  await viewer.locator('#fileName').fill('Caderno');
  await viewer.locator('.cm-content').fill('# Caderno\n\n- [x] Mercado\n- [ ] Ação\n\n<script>window.invadido = 1</script>');
  await viewer.locator('[data-split="3"]').click();
  await viewer.locator('#content h1').getByText('Caderno').waitFor();
  await viewer.locator('#content input:checked').waitFor();
  if (await page.evaluate(() => 'invadido' in window)) throw new Error('O Markdown executou um script');
  await rows.getByText('PS ').first().waitFor();
  await page.locator('terminal-panel .xterm').click();
  await run('"editor$(40+2)"', 'editor42');
  await page.screenshot({ path: 'e2e/telas/editor.png' });
  await viewer.locator('#saveBtn').click();
  await viewer.locator('#editBtn').waitFor();

  // Copiar e exportar com um clique.
  await viewer.locator('#copyBtn').click();
  await viewer.locator('#copyBtn').getByText('Copiado').waitFor();
  const copied = execFileSync('powershell', ['-NoProfile', '-Command', 'Get-Clipboard -Raw'], { encoding: 'utf8' });
  if (!copied.startsWith('# Caderno')) throw new Error(`A área de transferência tem outro texto: ${copied}`);
  await viewer.locator('#exportMd').click();
  await page.getByText('Salvo em Downloads: Caderno.md').waitFor();
  if (!readFileSync(join(DOWNLOADS, 'Caderno.md'), 'utf8').includes('- [ ] Ação')) throw new Error('O .md exportado está diferente');
  await viewer.locator('#exportPdf').click();
  await page.getByText('Salvo em Downloads: Caderno.pdf').waitFor();
  if (!readFileSync(join(DOWNLOADS, 'Caderno.pdf')).subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Error('O PDF exportado não é válido');
  copyFileSync(join(DOWNLOADS, 'Caderno.pdf'), 'e2e/telas/Caderno.pdf');

  // Pastas: cria, põe um arquivo dentro pelo +, arrasta outro e recolhe.
  await explorer.locator('#newFolderBtn').click();
  await explorer.getByLabel('Nome da pasta').fill('Estudos');
  await explorer.getByLabel('Nome da pasta').press('Enter');
  const folder = explorer.locator('li', { has: page.getByRole('button', { name: 'Estudos', exact: true }) }).last();
  await explorer.getByRole('button', { name: 'Novo arquivo em Estudos' }).click();
  await folder.getByText('Sem título.md').waitFor();
  await viewer.locator('#saveBtn').click();
  await explorer.getByRole('button', { name: 'Caderno.md', exact: true })
    .dragTo(explorer.getByRole('button', { name: 'Estudos', exact: true }));
  await folder.getByText('Caderno.md').waitFor();
  await page.screenshot({ path: 'e2e/telas/pastas.png' });
  await explorer.getByRole('button', { name: 'Estudos', exact: true }).click();
  await explorer.getByText('Caderno.md').waitFor({ state: 'detached' });
  await explorer.getByRole('button', { name: 'Estudos', exact: true }).click();

  // Importa pela pasta, com o botão direito, e devolve para a Raiz.
  await explorer.getByRole('button', { name: 'Estudos', exact: true }).click({ button: 'right' });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), explorer.getByRole('menuitem', { name: 'Importar .md' }).click()]);
  await chooser.setFiles(join(DOWNLOADS, 'Caderno.md'));
  await folder.getByText('Caderno 2.md').waitFor();
  await explorer.getByRole('button', { name: 'Caderno 2.md', exact: true }).click({ button: 'right' });
  await page.screenshot({ path: 'e2e/telas/menu.png' });
  await explorer.getByRole('menuitem', { name: 'Mover para a Raiz' }).click();
  await folder.getByText('Caderno 2.md').waitFor({ state: 'detached' });
  await explorer.getByRole('button', { name: 'Apagar Caderno 2.md' }).click();
  await explorer.getByText('Caderno 2.md').waitFor({ state: 'detached' });

  // Apagar leva para a Lixeira. O que volta de uma pasta apagada fica na Raiz, e Esvaziar apaga de vez.
  await explorer.getByRole('button', { name: 'Apagar Caderno.md' }).click();
  await explorer.getByText('Caderno.md').waitFor({ state: 'detached' });
  await explorer.getByRole('button', { name: 'Apagar Estudos' }).click();
  await explorer.getByText('Estudos').waitFor({ state: 'detached' });
  await explorer.getByText('Lixeira, 3').click();
  await page.screenshot({ path: 'e2e/telas/lixeira.png' });
  await explorer.getByRole('button', { name: 'Restaurar Caderno.md' }).click();
  await explorer.getByText('Lixeira, 2').waitFor();
  await explorer.getByRole('button', { name: 'Apagar Caderno.md' }).click();
  await explorer.getByText('Lixeira, 3').waitFor();
  await explorer.getByText('Esvaziar').click();
  await explorer.getByText('Sim, apagar').click();
  await explorer.locator('.trash').waitFor({ state: 'detached' });
  await viewer.locator('[data-split="1"]').click();

  // Ao voltar de outra página, o arquivo aberto continua lá.
  await explorer.getByText('teste.md').click();
  await viewer.locator('#content').getByText('texto guardado').waitFor();
  await page.locator('app-header .nav-links').getByText('Finanças').click();
  await page.locator('finance-summary').waitFor();
  await page.locator('app-header .nav-links').getByText('Editor').click();
  await viewer.locator('#content').getByText('texto guardado').waitFor();

  // Nota do dia: a tecla D abre a de hoje pronta para escrever. Versões traz de volta o texto de antes.
  await page.locator('app-header .nav-brand').click();
  await page.locator('home-page .stat').first().waitFor();
  await page.keyboard.press('d');
  await explorer.getByText('Diário').waitFor();
  await viewer.locator('.cm-content').getByText(' de 20').waitFor();
  await page.keyboard.type('anotado hoje');
  await viewer.getByText('Salvo', { exact: true }).waitFor();
  await viewer.locator('#versionsBtn').click();
  await viewer.locator('dialog .version').first().waitFor();
  await page.screenshot({ path: 'e2e/telas/versoes.png' });
  await viewer.getByText('Voltar para esta versão').click();
  await viewer.locator('.cm-content').getByText('anotado hoje').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await viewer.locator('.cm-content').getByText('anotado hoje').waitFor();

  // Devocional: anota, conclui e continua no mesmo lugar ao voltar. A anotação é um arquivo do Editor.
  await page.locator('app-header .nav-links').getByText('Devocional').click();
  const devotional = page.locator('devotional-page');
  await devotional.locator('textarea').fill('anotado no devocional');
  await devotional.getByRole('button', { name: 'Concluir leitura' }).click();
  await devotional.getByText('Leitura de hoje concluída').waitFor();
  await page.reload();
  await devotional.getByText('Leitura de hoje concluída').waitFor();
  await devotional.getByText('ganhou uma estrela').waitFor();
  await page.screenshot({ path: 'e2e/telas/devocional.png' });
  await devotional.getByText('Trocar leitura').click();
  await devotional.locator('dialog').getByText('O Livro dos Espíritos').click();
  await devotional.locator('#chapter option', { hasText: 'Da lei divina ou natural' }).waitFor({ state: 'attached' });
  await devotional.locator('#chapter').selectOption({ label: 'Parte terceira, capítulo I — Da lei divina ou natural' });
  await devotional.getByRole('button', { name: 'Ler', exact: true }).click();
  await devotional.getByText('Que se deve entender por lei natural?').waitFor();
  await devotional.getByText('Trocar leitura').click();
  await devotional.locator('dialog').getByText('Evangelho com Kardec').click();
  await devotional.getByRole('button', { name: 'Ler', exact: true }).click();
  await devotional.getByText('Leitura de hoje concluída').waitFor();
  await devotional.getByRole('button', { name: 'Evangelho no Lar' }).click();
  for (let step = 1; step < 5; step++) {
    await devotional.getByText(`passo ${step} de 5`).waitFor();
    await devotional.getByRole('button', { name: 'Continuar' }).click();
  }
  await devotional.getByRole('button', { name: 'Encerrar' }).click();
  await devotional.getByText('Abrir no Editor').click();
  await viewer.locator('#content').getByText('anotado no devocional').waitFor();

  // Finanças: informa o saldo, lança uma saída e paga uma conta fixa com um valor diferente do cadastrado.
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
  await page.locator('finance-bills .settle input').fill('950');
  await page.locator('finance-bills .settle input').press('Enter');
  await page.getByText('Aluguel: R$ 950,00 pago').waitFor();
  await page.locator('finance-flow tr', { hasText: 'Aluguel' }).getByText('Desfazer').waitFor();

  // Uma dívida de uma parcela só termina quando é paga.
  await page.locator('finance-bills').getByText('Adicionar conta').click();
  await page.locator('finance-bills #name').fill('Geladeira');
  await page.locator('finance-bills #amount').fill('1');
  await page.locator('finance-bills #day').fill('31');
  await page.locator('finance-bills #installments').fill('1');
  await page.locator('finance-bills #name').press('Enter');
  const debt = page.locator('finance-bills tr', { hasText: 'Geladeira' });
  await debt.getByText('Falta 1 parcela').waitFor();
  await debt.getByText('Marcar pago').click();
  await debt.locator('.settle input').press('Enter');
  await debt.getByText('Quitado').waitFor();

  // O salário também se repete todo mês.
  await page.locator('finance-bills').getByText('Adicionar conta').click();
  await page.locator('finance-bills .types').getByText('Entrada').click();
  await page.locator('finance-bills #name').fill('Salário');
  await page.locator('finance-bills #amount').fill('3000');
  await page.locator('finance-bills #day').fill('5');
  await page.locator('finance-bills #day').press('Enter');
  await page.locator('finance-flow tr', { hasText: 'Salário' }).getByText('Marcar recebido').first().waitFor();
  await page.screenshot({ path: 'e2e/telas/financas.png' });

  // Radar: uma decisão sem próximo passo fica em destaque.
  await page.locator('app-header .nav-links').getByText('Radar').click();
  await page.locator('radar-column[name=decidi]').getByText('Adicionar').click();
  await page.locator('radar-column[name=decidi] #title').fill('Decisão de teste');
  await page.locator('radar-column[name=decidi] #title').press('Enter');
  await page.locator('radar-column .card.danger').getByText('Falta o próximo passo').waitFor();
  await page.screenshot({ path: 'e2e/telas/radar.png' });

  // Um prazo que se repete vai para o mês seguinte. O de hoje aparece na página inicial e é resolvido ali.
  const due = page.locator('radar-column[name=vence]');
  const day = await page.evaluate(() => new Date().toLocaleDateString('sv'));
  await due.getByText('Adicionar').click();
  await due.locator('#title').fill('Prazo de teste');
  await due.locator('#date').fill(day);
  await due.locator('#repeats').selectOption('mes');
  await due.locator('#title').press('Enter');
  await due.getByText('Concluir').click();
  await page.getByText('Concluído: Prazo de teste. O próximo é em').waitFor();
  await due.getByText('Editar').click();
  await due.locator('#date').fill(day);
  await due.locator('#repeats').selectOption('');
  await due.locator('#title').press('Enter');
  await due.locator('.card').getByText('vence hoje').waitFor();
  await page.locator('app-header .nav-brand').click();
  const todo = page.locator('home-page .todo', { hasText: 'Prazo de teste' });
  await todo.waitFor();
  await page.screenshot({ path: 'e2e/telas/hoje.png' });
  await todo.getByText('Concluir').click();
  await todo.waitFor({ state: 'detached' });
  await header.getByText('Radar').click();
  await page.locator('radar-column .card').first().waitFor();

  // Ctrl+K: lança um valor sem sair do Radar e desfaz. Depois acha um arquivo pelo texto dele, a partir do Terminal.
  const palette = page.locator('command-palette');
  await page.keyboard.press('Control+k');
  await palette.locator('input').fill('12,50 café');
  await palette.getByText('Lançar saída de').waitFor();
  await page.screenshot({ path: 'e2e/telas/ctrl-k.png' });
  await page.keyboard.press('Enter');
  await page.getByText('Saída de R$ 12,50 lançada').waitFor();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await header.getByText('Terminal').click();
  await rows.getByText('PS ').first().waitFor();
  await page.keyboard.press('Control+k');
  await palette.locator('input').fill('guardado');
  await palette.locator('.option').first().getByText('teste.md').waitFor();
  await page.keyboard.press('Enter');
  await page.locator('file-viewer #content').getByText('texto guardado').waitFor();

  // Constância: cria um hábito, marca hoje e desmarca pela estrela.
  await header.getByText('Constância').click();
  const habits = page.locator('habits-page');
  await page.getByRole('link', { name: 'Novo hábito' }).click();
  await habits.locator('#name').fill('Hábito de teste');
  await habits.locator('#name').press('Enter');
  // O hábito Devocional, criado pela leitura, também está na tela
  const habit = habits.locator('.panel', { hasText: 'Hábito de teste' });
  await habit.getByText('Feito hoje').click();
  await habit.getByText('1dia seguido').waitFor();
  await page.screenshot({ path: 'e2e/telas/constancia.png' });
  await habit.locator('.today').click({ force: true });
  await habit.getByText('0dias seguidos').waitFor();

  // Ctrl+Alt+K com o app escondido abre o campo de busca, e Esc esconde a janela de novo.
  await pressX();
  powershell(`$k = Add-Type -PassThru -Name K -Namespace N -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, System.IntPtr e);'; foreach ($e in @(17,0),@(18,0),@(75,0),@(75,2),@(18,2),@(17,2)) { $k::keybd_event($e[0], 0, $e[1], [IntPtr]::Zero) }`);
  await waitVisible(true);
  await palette.locator('input').waitFor();
  await page.screenshot({ path: 'e2e/telas/atalho.png' });
  await page.keyboard.press('Escape');
  await waitVisible(false);
  await openAgain();

  // Despertador: um alarme para daqui a pouco toca com a janela escondida pelo X e abre a tela cheia.
  await header.getByText('Despertador').click();
  await page.locator('alarms-page').getByText('Nenhum alarme ainda.').waitFor();
  await page.keyboard.press('n');
  await page.locator('alarms-page #time').fill(await page.evaluate(() => {
    const at = new Date(Date.now() + 75_000);
    return [at.getHours(), at.getMinutes()].map(part => String(part).padStart(2, '0')).join(':');
  }));
  await page.locator('alarms-page #name').fill('Alarme de teste');
  await page.locator('alarms-page [type=submit]').click();
  await page.locator('alarms-page .countdown').waitFor();
  await page.screenshot({ path: 'e2e/telas/despertador.png' });
  await header.getByText('Radar').click();
  await page.locator('radar-column').first().waitFor();
  await pressX();
  const alarm = page.locator('alarm-screen');
  await alarm.locator('dialog.ringing').waitFor({ timeout: 100_000 });
  const late = await page.evaluate(() => new Date().getSeconds());
  await new Promise(resolve => setTimeout(resolve, 2000));
  const ringing = await page.evaluate(async () => ({
    minimized: await window.__TAURI_INTERNALS__.invoke('plugin:window|is_minimized', { label: 'main' }),
    visible: await window.__TAURI_INTERNALS__.invoke('plugin:window|is_visible', { label: 'main' }),
    fullscreen: await window.__TAURI_INTERNALS__.invoke('plugin:window|is_fullscreen', { label: 'main' }),
    autoplay: navigator.getAutoplayPolicy?.('audiocontext') ?? new AudioContext().state
  }));
  console.log('Alarme tocando:', JSON.stringify({ ...ringing, late }));
  if (ringing.minimized || !ringing.visible || !ringing.fullscreen) throw new Error('O alarme não abriu a tela cheia.');
  if (late > 10) throw new Error('O alarme atrasou com a janela escondida.');
  const requests = powershell('powercfg /requests');
  console.log(requests);
  if (!/msedgewebview2|mugenos/i.test(requests)) throw new Error('A tela cheia não impede o computador de dormir.');
  await page.screenshot({ path: 'e2e/telas/despertador-tocando.png' });
  await alarm.getByText('+10 min').click();
  await alarm.getByText('Próximo: Alarme de teste').waitFor();
  await page.keyboard.press('Escape');
  await alarm.waitFor({ state: 'detached' });

  // Iniciar com o Windows grava e apaga o app na lista de inicialização.
  await page.locator('app-header').getByLabel('Configurações').click();
  const startup = page.locator('startup-settings').getByLabel('Iniciar com o Windows');
  const startupList = () => powershell("(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' | Out-String -Width 500)");
  await startup.click();
  await page.getByText('Iniciar com o Windows: ligado').waitFor();
  if (!/mugenos\.exe"? --oculto/i.test(startupList())) throw new Error(`O app não entrou na inicialização: ${startupList()}`);
  await startup.click();
  await page.getByText('Iniciar com o Windows: desligado').waitFor();
  if (/mugenos/i.test(startupList())) throw new Error('O app continua na inicialização.');

  // Configurações: desliga os efeitos de imagem e a passagem da página inicial.
  await page.locator('app-header').getByLabel('Configurações').click();
  await page.locator('appearance-settings').getByLabel('Efeitos de imagem').click();
  await page.getByText('Efeitos de imagem: desligado').waitFor();
  await page.locator('appearance-settings').getByLabel('Mostrar passagem').click();
  await page.getByText('Mostrar passagem: desligado').waitFor();

  // Tudo está no banco, que é um arquivo só: copiar esse arquivo basta como backup.
  page = await reopen(() => {
    const files = readdirSync(DATA).filter(name => name.startsWith('mugenos.db'));
    if (files.join() !== 'mugenos.db') throw new Error(`Há arquivos além do banco: ${files.join(', ')}`);
    copyFileSync(DATABASE, BACKUP);
  });
  const copy = new DatabaseSync(BACKUP, { readOnly: true });
  const found = copy.prepare(`
    SELECT (SELECT name FROM projects) AS project,
           (SELECT content FROM files WHERE name = 'teste.md') AS file,
           (SELECT group_concat(amount) FROM finance_entries) AS entries,
           (SELECT initial FROM finance_balance) AS balance,
           (SELECT title FROM radar_items) AS radar,
           (SELECT name FROM alarms WHERE snoozed_until IS NOT NULL) AS alarm`).get();
  copy.close();
  const expected = { project: 'Projeto editado', file: 'texto guardado', entries: '15050,95000,100', balance: 100000, radar: 'Decisão de teste', alarm: 'Alarme de teste' };
  if (JSON.stringify(found) !== JSON.stringify(expected)) throw new Error(`O banco tem outros dados: ${JSON.stringify(found)}`);
  console.log('Banco conferido:', DATABASE);

  // Tudo continua lá depois de fechar e abrir o app.
  await watch();
  await page.locator('home-page .stat').first().waitFor();
  if (await page.locator('home-page .passage').count()) throw new Error('A passagem voltou sozinha ao abrir o app.');
  await page.locator('app-header .nav-links').getByText('Editor').click();
  await page.locator('repository-sidebar').getByText('teste.md').click();
  await page.locator('file-viewer #content').getByText('texto guardado').waitFor();
  await page.locator('app-header .nav-links').getByText('Finanças').click();
  await page.locator('finance-summary').getByText('-R$').first().waitFor();
  await page.locator('finance-bills').getByText('Aluguel').waitFor();
  await page.locator('app-header .nav-links').getByText('Radar').click();
  await page.locator('radar-column .card').getByText('Concluir').click();
  await page.locator('radar-column .card').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await page.locator('radar-column .card').getByText('Concluir').click();
  await page.locator('radar-column .card').waitFor({ state: 'detached' });
  await page.locator('app-header .nav-links').getByText('Projetos').click();
  await page.locator('projects-page .card').getByText('Projeto editado').waitFor();
  await page.locator('projects-page .card').getByText('50% concluído').waitFor();
  await page.screenshot({ path: 'e2e/telas/projetos.png' });
  await page.locator('projects-page .card').getByText('Apagar').click();
  await page.locator('projects-page .card').getByText('Sim, apagar').click();
  await page.locator('projects-page .card').waitFor({ state: 'detached' });

  // O alarme adiado continua no lugar. Apagado, não toca no meio do resto do teste.
  const deleteAlarm = async () => {
    await page.locator('app-header .nav-links').getByText('Despertador').click();
    await page.locator('alarms-page').getByText('adiado para').waitFor();
    await page.locator('alarms-page .card').getByText('Apagar').click();
    await page.locator('alarms-page').getByText('Sim, apagar').click();
    await page.locator('alarms-page').getByText('Nenhum alarme ainda.').waitFor();
  };
  await deleteAlarm();

  // Voltar a cópia para o lugar traz de volta o que foi apagado.
  // Aberto como o Windows abre ao ligar o computador, só o ícone aparece.
  page = await reopen(() => copyFileSync(BACKUP, DATABASE), ['--oculto']);
  await watch();
  await page.locator('home-page .stat').first().waitFor();
  if (await isVisible()) throw new Error('A janela apareceu ao iniciar com o Windows.');
  await openAgain();
  await page.locator('app-header .nav-links').getByText('Radar').click();
  await page.locator('radar-column .card').getByText('Decisão de teste').waitFor();
  await page.locator('app-header .nav-links').getByText('Projetos').click();
  await page.locator('projects-page .card').getByText('Projeto editado').waitFor();
  await deleteAlarm();

  // Configurações: faz um zip, apaga um item e o traz de volta pelo zip.
  await page.locator('app-header').getByLabel('Configurações').click();
  await page.locator('backup-settings').getByText('Nenhum backup ainda.').waitFor();
  const options = page.locator('appearance-settings');
  if (await options.getByLabel('Efeitos de imagem').isChecked()) throw new Error('Os efeitos voltaram a ligar sozinhos.');
  await options.getByLabel('Mostrar passagem').click();
  await page.getByText('Mostrar passagem: ligado').waitFor();
  const source = options.getByLabel('De onde vêm as passagens');
  if (await source.inputValue() !== 'kardec') throw new Error('As passagens não começam nos livros de Kardec.');
  await source.selectOption('bible');
  await page.getByText('Passagens: Bíblia').waitFor();
  await options.getByText('Bíblia Livre').waitFor();
  if (!await options.getByLabel('Entrada animada').isChecked()) throw new Error('A entrada animada desligou junto.');
  await page.locator('backup-settings').getByText('Fazer backup agora').click();
  await page.locator('backup-settings li').getByText('.zip').waitFor();
  await page.screenshot({ path: 'e2e/telas/configuracoes.png' });
  await page.locator('app-header .nav-links').getByText('Radar').click();
  await page.locator('radar-column .card').getByText('Concluir').click();
  await page.locator('radar-column .card').waitFor({ state: 'detached' });
  await page.locator('app-header').getByLabel('Configurações').click();
  await page.locator('backup-settings li').getByRole('button', { name: 'Restaurar' }).click();
  await page.screenshot({ path: 'e2e/telas/restaurar.png' });
  const restarted = once(app, 'exit');
  await page.locator('backup-settings').getByText('Sim, restaurar').click();
  await restarted;
  await new Promise(resolve => setTimeout(resolve, 3000));
  page = await connect(); // O app abriu de novo sozinho.
  await watch();
  await waitVisible(true); // Mesmo tendo começado escondido
  await page.locator('app-header .nav-links').getByText('Radar').click();
  await page.locator('radar-column .card').getByText('Decisão de teste').waitFor();
  await page.locator('app-header').getByLabel('Configurações').click();
  await page.locator('backup-settings li').getByText('antes-de-restaurar').waitFor();

  // Sem backup de ontem nem de hoje, o aviso aparece ao abrir e faz o backup ali mesmo.
  const zips = page.locator('backup-settings li', { hasText: '.zip' });
  const reminder = page.locator('backup-reminder');
  const setDay = (name, day) => page.evaluate(values => window.__TAURI_INTERNALS__.invoke('plugin:sql|execute', {
    db: 'sqlite:mugenos.db',
    query: 'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
    values
  }), [name, day]);
  await page.removeLocatorHandler(ignore);
  await setDay('backup-done', '2020-01-01');
  await setDay('backup-ignored', '2020-01-01');
  await page.reload();
  await zips.first().waitFor();
  await new Promise(resolve => setTimeout(resolve, 2000));
  if (await reminder.count()) throw new Error('O aviso de backup apareceu mesmo com um zip de hoje.');
  const backups = join(process.env.USERPROFILE, 'Documents', 'MugenOs Backups');
  for (const name of readdirSync(backups)) {
    renameSync(join(backups, name), join(backups, name.replace(/\d{4}-\d{2}-\d{2}/, '2020-01-01')));
  }
  await page.reload();
  await reminder.getByText('01/01/2020').waitFor();
  await zips.first().waitFor();
  await page.screenshot({ path: 'e2e/telas/aviso-backup.png' });
  let count = await zips.count();
  await reminder.getByText('Fazer agora').click();
  await reminder.waitFor({ state: 'detached' });
  await zips.nth(count).waitFor();
  await page.reload();
  await zips.nth(count).waitFor();
  if (await reminder.count()) throw new Error('O aviso de backup voltou no mesmo dia.');

  // Às 23h o backup é feito sozinho, uma vez.
  count = await zips.count();
  await page.addInitScript(() => { Date.prototype.getHours = () => 23; });
  await page.reload();
  await page.locator('dialog', { hasText: 'Backup das 23h' }).waitFor();
  await page.screenshot({ path: 'e2e/telas/backup-23h.png' });
  await page.locator('dialog', { hasText: 'Backup das 23h' }).waitFor({ state: 'detached' });
  await zips.nth(count).waitFor();
  await page.reload();
  await zips.nth(count).waitFor();
  await new Promise(resolve => setTimeout(resolve, 3000));
  if (await zips.count() !== count + 1) throw new Error('O backup das 23h rodou mais de uma vez.');

  // Nada fica no armazenamento interno do WebView.
  const leftover = await page.evaluate(() => Object.keys(localStorage));
  if (leftover.length > 0) throw new Error(`Sobrou no armazenamento interno: ${leftover.join(', ')}`);

  if (problems.length > 0) throw new Error(`Erros no console:\n${problems.join('\n')}`);
  console.log('O terminal, Projetos, o Editor, Finanças, o Radar e o Despertador funcionam no app instalado, e o backup pode ser restaurado, copiando o banco ou pelo zip.');
} catch (error) {
  await page?.screenshot({ path: 'e2e/telas/falha.png' }).catch(() => {});
  console.error(error);
  process.exitCode = 1;
} finally {
  app.kill();
  // Depois de restaurar, o app aberto é outro processo.
  try { execFileSync('taskkill', ['/F', '/IM', 'mugenos.exe']); } catch { /* Já fechou. */ }
}
process.exit();
