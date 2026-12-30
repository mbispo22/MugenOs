import { finishRadarItem, registerContact, settleButton } from './actions.ts';
import { controlsSheet, homeSheet, sceneSheet } from './css.ts';
import { addDays, daysBetween, formatDate, onDayChange, plural, today } from './dates.ts';
import { button, el, onShortcut, trySave } from './dom.ts';
import { financeStore, formatMoney, type Flow, type FlowItem } from './finance-store.ts';
import { createHomePassage } from './home-passage.ts';
import { createLayers, startScene, type Scene } from './home-scene.ts';
import { icon, type IconName } from './icons.ts';
import { createMugenMark } from './mugen-mark.ts';
import { nextPassage } from './passages.ts';
import { radarStore } from './radar-store.ts';
import { pauseWhenAway } from './scene-pause.ts';
import { settingsStore } from './settings-store.ts';
import { doneSteps, isDone, projectsStore } from './store.ts';

const MAX_ROWS = 3;
const SOON_DAYS = 7;
/** Depois destes dias sem contato, a espera aparece em Hoje. */
const CHASE_DAYS = 7;

const SHORTCUTS: { key: string; icon: IconName; label: string; href: string }[] = [
  { key: 'L', icon: 'banknote-arrow-down', label: 'Lançar valor', href: 'Finance.html' },
  { key: 'D', icon: 'notebook-pen', label: 'Nota do dia', href: 'Editor.html#hoje' },
  { key: 'P', icon: 'folder-kanban', label: 'Abrir Projetos', href: 'Project.html' },
  { key: 'R', icon: 'radar', label: 'Ver o Radar', href: 'Radar.html' },
  { key: 'E', icon: 'code-xml', label: 'Abrir Editor', href: 'Editor.html' },
  { key: 'T', icon: 'square-terminal', label: 'Abrir Terminal', href: 'Terminal.html' }
];

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

function link(href: string, className: string, ...children: (Node | string)[]): HTMLAnchorElement {
  const element = el('a', className, ...children);
  element.href = href;
  return element;
}

function deadline(date: string): HTMLElement {
  const days = daysBetween(today(), date);
  const text = days === 0 ? 'Hoje' : days === 1 ? 'Amanhã' : days < 0 ? `Atrasado há ${plural(-days)}` : `Em ${plural(days)}`;
  return el('span', days < 0 ? 'late' : days <= 2 ? 'strong' : '', text);
}

/** Saldo no fim de cada dia, de hoje até 30 dias à frente. */
function dailyBalances(flow: Flow): { date: string; balance: number }[] {
  let balance = flow.current;
  let next = 0;
  return Array.from({ length: 31 }, (_, i) => {
    const date = addDays(today(), i);
    for (; next < flow.items.length && flow.items[next].date <= date; next++) balance = flow.items[next].balance;
    return { date, balance };
  });
}

class HomePage extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private money = el('section', 'panel block');
  private work = el('div', 'side right');
  private strip = el('section', 'strip');
  private scene?: Scene;

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, sceneSheet, homeSheet];
    const layers = createLayers();
    const stage = el('div', 'stage');
    const showPassage = () => {
      stage.querySelector('.passage')?.remove();
      if (settingsStore.showsPassage) stage.append(createHomePassage(nextPassage(), settingsStore.motion.symbol));
    };
    showPassage();
    this.strip.setAttribute('aria-label', 'Resumo');

    const shortcuts = el('nav', 'shortcuts', ...SHORTCUTS.map(({ key, icon: iconName, label, href }) => {
      const item = link(href, '', icon(iconName), el('span', '', label), el('kbd', '', key));
      item.setAttribute('aria-keyshortcuts', key);
      return item;
    }));
    shortcuts.setAttribute('aria-label', 'Atalhos');

    this.root.append(...Object.values(layers), el('main', '',
      el('h1', '', 'MugenOs'), stage, el('div', 'side left', this.money, shortcuts), this.work, this.strip));
    this.render();
    const scene = this.scene = startScene(layers, stage, {
      effects: settingsStore.motion.effects,
      texts: () => [...this.strip.children]
    });
    pauseWhenAway(scene);
    // Sem este aviso, a página parada pareceria um defeito
    if (settingsStore.systemReducesMotion && !settingsStore.hasMotionChoice) {
      const hint = el('p', 'hint', 'O Windows pede menos movimento. ', button('Ligar animação', async () => {
        if (!await trySave(() => settingsStore.setMotion({ symbol: true, effects: true }))) return;
        hint.remove();
        scene.setEffects(settingsStore.motion.effects);
      }, 'more'));
      stage.append(hint);
    }
    onDayChange(() => this.render());
    for (const store of [financeStore, radarStore, projectsStore]) store.addEventListener('change', () => this.render());
    // Abrir a janela pelo ícone ao lado do relógio também é voltar para esta página
    window.addEventListener('window-opened', showPassage);
    onShortcut(Object.fromEntries(SHORTCUTS.map(({ key, href }) => [key, () => { location.href = href; }])));
  }

  private render() {
    const flow = financeStore.getFlow();
    this.renderMoney(flow);
    this.renderWork(flow.items);
    this.renderStrip(flow);
    this.scene?.updateVeil();
  }

  private renderMoney({ current, projected, items }: Flow) {
    const toPay = items.filter(item => item.type === 'saida' && !item.settled);
    const balance = financeStore.hasBalance
      ? [amount(current), el('p', '', `${formatMoney(projected)} em 30 dias`)]
      : [el('div', 'number', '—'), link('Finance.html', 'more', 'Informar quanto você tem hoje')];
    this.money.replaceChildren(
      el('div', '', heading('wallet', 'Saldo hoje'), ...balance),
      el('div', '',
        heading('calendar-clock', 'A pagar em 30 dias'),
        amount(toPay.reduce((sum, item) => sum + item.amount, 0)),
        el('p', '', toPay.length > 0 ? count(toPay.length, 'pagamento previsto', 'pagamentos previstos') : 'Nenhum pagamento previsto')));
  }

  private renderWork(items: FlowItem[]) {
    const active = projectsStore.getAll().filter(project => !isDone(project)).sort((a, b) => a.endDate.localeCompare(b.endDate));
    const projects = active.slice(0, MAX_ROWS).map(project => {
      const total = project.steps.length;
      const done = doneSteps(project);
      const row = link(`Project.html#item-${project.id}`, 'row',
        el('strong', '', project.name),
        el('div', 'detail', deadline(project.endDate), el('span', '', total > 0 ? `${done} de ${count(total, 'etapa', 'etapas')}` : 'Sem etapas')));
      if (total > 0) {
        const fill = el('div');
        fill.style.width = `${(done / total) * 100}%`;
        const bar = el('div', 'bar', fill);
        bar.setAttribute('aria-hidden', 'true');
        row.append(bar);
      }
      return row;
    });
    this.work.replaceChildren(
      this.renderToday(items),
      this.list('folder-kanban', 'Projetos em andamento', active.length, projects, 'Nenhum projeto em andamento.', 'Project.html'));
  }

  /** O que pede uma ação agora, de todos os módulos, com o botão que resolve ali mesmo. */
  private renderToday(items: FlowItem[]): HTMLElement {
    const tomorrow = addDays(today(), 1);
    const pending = items.filter(item => !item.settled);
    const financeRow = (item: FlowItem, action: string) => todo(
      `Finance.html#item-${item.entry?.id ?? item.bill!.id}`,
      item.description, el('span', '', deadline(item.dueOn), `, ${formatMoney(item.amount)}`), settleButton(item, action));

    const deadlines = radarStore.getColumn('vence');
    const rows = [
      ...pending.filter(item => item.type === 'saida' && item.dueOn <= tomorrow).map(item => financeRow(item, 'Pagar')),
      ...pending.filter(item => item.type === 'entrada' && item.dueOn <= today()).map(item => financeRow(item, 'Receber')),
      ...deadlines.filter(item => item.date! <= tomorrow).map(item => todo(
        `Radar.html#item-${item.id}`, item.title, deadline(item.date!), button('Concluir', () => finishRadarItem(item), 'btn btn-small', 'check'))),
      ...radarStore.getColumn('espera').flatMap(item => {
        const days = daysBetween(item.lastContact ?? item.since!, today());
        return days < CHASE_DAYS ? [] : [todo(
          `Radar.html#item-${item.id}`, `${item.who}: ${item.title}`, el('span', '', `Sem contato há ${plural(days)}`),
          button('Cobrei', () => registerContact(item), 'btn btn-small', 'bell'))];
      })
    ];

    const section = el('section', 'panel', heading('circle-check', rows.length > 0 ? `Hoje, ${rows.length}` : 'Hoje'));
    section.append(rows.length > 0 ? el('div', 'todos', ...rows) : el('p', 'none', 'Nada pede a sua atenção hoje.'));
    const next = deadlines.find(item => item.date! > tomorrow);
    if (next) section.append(link(`Radar.html#item-${next.id}`, 'next', el('span', '', `Próximo prazo: ${next.title}`), deadline(next.date!)));
    return section;
  }

  private list(iconName: IconName, title: string, total: number, rows: HTMLElement[], empty: string, href: string): HTMLElement {
    const section = el('section', 'panel', heading(iconName, total > 0 ? `${title}, ${total}` : title));
    section.append(...(rows.length > 0 ? rows : [el('p', 'none', empty)]));
    if (total > rows.length) section.append(link(href, 'more', `Ver mais ${total - rows.length}`));
    return section;
  }

  private renderStrip(flow: Flow) {
    const steps = projectsStore.getAll().flatMap(project => project.steps);
    const done = steps.filter(step => step.completed).length;
    const soon = radarStore.getColumn('vence').filter(item => daysBetween(today(), item.date!) <= SOON_DAYS);
    const late = soon.filter(item => item.date! < today()).length;
    const waiting = radarStore.getColumn('espera');
    const decisions = radarStore.getColumn('decidi');
    const stuck = decisions.filter(item => !item.nextStep).length;

    this.strip.replaceChildren(
      stat('Project.html', 'circle-check', steps.length > 0 ? `${Math.round((done / steps.length) * 100)}%` : '—', 'etapas feitas', steps.length > 0 ? `${done} de ${steps.length}` : 'Nenhuma etapa'),
      stat('Radar.html', 'calendar-clock', soon.length, `${soon.length === 1 ? 'prazo' : 'prazos'} em ${SOON_DAYS} dias`, late > 0 ? count(late, 'atrasado', 'atrasados') : 'Nenhum atrasado', late > 0),
      stat('Radar.html', 'hourglass', waiting.length, 'aguardando resposta', waiting.length > 0 ? `Mais antiga: ${plural(daysBetween(waiting[0].since!, today()))}` : 'Nada em aberto'),
      stat('Radar.html', 'git-fork', decisions.length, decisions.length === 1 ? 'decisão parada' : 'decisões paradas', decisions.length === 0 ? 'Nada pendente' : stuck > 0 ? `${stuck} sem próximo passo` : 'Todas com próximo passo'),
      this.chart(flow),
      createMugenMark());
  }

  private chart(flow: Flow): HTMLElement {
    const days = dailyBalances(flow);
    const figure = el('figure', 'chart');
    const { lowest } = flow;
    const caption = el('figcaption', '', el('span', 'label', icon('chart-line', 15), 'Saldo nos próximos 30 dias'));
    figure.append(caption);
    if (!financeStore.hasBalance) {
      figure.append(el('p', 'none', 'Aparece quando você informar o saldo em Finanças.'));
      return figure;
    }

    const lowestText = `Menor: ${formatMoney(lowest.balance)} em ${formatDate(lowest.date).slice(0, 5)}`;
    const reading = el('span', lowest.balance < 0 ? 'late' : 'strong', lowestText);
    caption.append(reading);

    const top = Math.max(0, ...days.map(day => day.balance));
    const bottom = Math.min(0, ...days.map(day => day.balance));
    const range = top - bottom || 1;
    const plot = el('div', 'plot');
    plot.setAttribute('role', 'img');
    plot.setAttribute('aria-label', `Saldo previsto dia a dia. ${lowestText}. Em 30 dias: ${formatMoney(flow.projected)}.`);
    const zero = el('div', 'zero');
    zero.style.top = `${(top / range) * 100}%`;
    plot.append(...days.map(({ date, balance }) => {
      const fill = el('div', balance < 0 ? 'negative' : '');
      fill.style.top = `${((top - Math.max(0, balance)) / range) * 100}%`;
      fill.style.height = `${(Math.abs(balance) / range) * 100}%`;
      const day = el('div', 'day', fill);
      day.addEventListener('pointerenter', () => {
        reading.textContent = `${formatDate(date).slice(0, 5)}: ${formatMoney(balance)}`;
        reading.className = balance < 0 ? 'late' : 'strong';
      });
      return day;
    }), zero);
    plot.addEventListener('pointerleave', () => {
      reading.textContent = lowestText;
      reading.className = lowest.balance < 0 ? 'late' : 'strong';
    });
    figure.append(plot, el('div', 'axis', el('span', '', 'Hoje'), el('span', '', formatDate(days[30].date).slice(0, 5))));
    return figure;
  }
}

function heading(iconName: IconName, text: string): HTMLElement {
  return el('h2', 'label', icon(iconName, 15), text);
}

/** O tamanho da letra acompanha o do valor, para ele sempre caber no painel. */
function amount(cents: number): HTMLElement {
  const text = formatMoney(cents);
  const element = el('div', 'number', text);
  element.style.setProperty('--letters', String(text.length));
  return element;
}

function todo(href: string, title: string, detail: HTMLElement, action: HTMLElement): HTMLElement {
  const name = link(href, '', el('strong', '', title), detail);
  name.title = title;
  return el('div', 'todo', name, el('div', 'actions', action));
}

function stat(href: string, iconName: IconName, value: number | string, label: string, detail: string, late = false): HTMLElement {
  return link(href, 'stat', el('div', 'number', String(value)), el('span', 'label', icon(iconName, 15), label), el('small', late ? 'late' : '', detail));
}

customElements.define('home-page', HomePage);
