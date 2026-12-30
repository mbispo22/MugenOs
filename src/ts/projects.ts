import { notifyUndo } from './actions.ts';
import { controlsSheet, projectsSheet } from './css.ts';
import { daysBetween, formatDate, onDayChange, plural, today } from './dates.ts';
import { button, deleteButton, el, onHash, onSubmit, openDialog, revealFromHash, trySave } from './dom.ts';
import { icon, type IconName } from './icons.ts';
import { doneSteps, isDone, projectsStore, type Project, type Step } from './store.ts';

const TYPES: Record<string, string> = { pessoal: 'Pessoal', trabalho: 'Trabalho', estudo: 'Estudo' };

class ProjectsPage extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private stats = el('div', 'panel stats');
  private grid = el('div', 'grid');
  /** Recolhidos, para o que já acabou não ocupar a tela. */
  private concluded = el('details');

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, projectsSheet];
    this.root.append(this.stats, el('section', '', el('h2', '', icon('layers', 18), 'Seus projetos'), this.grid, this.concluded));
    this.render();
    projectsStore.addEventListener('change', () => this.render());
    onDayChange(() => this.render());
    revealFromHash(this.root, id => {
      const project = projectsStore.getAll().find(project => project.id === id);
      if (project && isDone(project)) this.concluded.open = true;
    });
    // O Ctrl+K manda para Project.html#novo=<nome>
    onHash(/^#novo(?:=(.*))?$/, name => this.openForm(undefined, name));
  }

  private render() {
    // Refazer a lista tiraria o foco de quem marca etapas pelo teclado
    const focused = (this.root.activeElement as HTMLElement | null)?.id;

    // Primeiro o prazo mais próximo e, nos concluídos, o último a terminar
    const projects = projectsStore.getAll().sort((a, b) => a.endDate.localeCompare(b.endDate));
    const active = projects.filter(project => !isDone(project));
    const done = projects.filter(isDone).reverse();
    this.stats.replaceChildren(
      stat(projects.length, 'folder-kanban', 'Total'),
      stat(active.length, 'hourglass', 'Em andamento'),
      stat(done.length, 'circle-check', 'Concluídos'));
    this.grid.replaceChildren(...active.length > 0
      ? active.map(project => this.renderProject(project))
      : [el('div', 'empty', done.length > 0 ? 'Nenhum projeto em andamento.' : 'Nenhum projeto ainda. Clique em Novo projeto para criar o primeiro.')]);
    this.concluded.hidden = done.length === 0;
    this.concluded.replaceChildren(
      el('summary', '', icon('chevron-right', 15), `Concluídos, ${done.length}`),
      el('div', 'grid', ...done.map(project => this.renderProject(project))));

    if (focused) this.root.getElementById(focused)?.focus();
  }

  private renderProject(project: Project): HTMLElement {
    const { id, name, type, description, startDate, endDate, steps } = project;
    const done = isDone(project);
    const card = el('article', `panel card ${done ? 'done' : ''}`,
      el('div', 'top', el('h3', '', name), el('span', 'tag', TYPES[type] ?? type)));
    card.dataset.id = id;
    if (description) card.append(el('p', '', description));

    const days = daysBetween(today(), endDate);
    const late = !done && days < 0;
    card.append(el('dl', '',
      fact('Início', formatDate(startDate)),
      fact('Fim', formatDate(endDate)),
      done ? fact('Situação', 'Concluído') : fact(late ? 'Atrasado há' : 'Faltam', plural(Math.abs(days)), late ? 'late' : '')));

    if (steps.length > 0) {
      const progress = Math.round((doneSteps(project) / steps.length) * 100);
      const fill = el('div');
      fill.style.width = `${progress}%`;
      card.append(
        el('div', '', el('div', 'bar', fill), el('small', '', `${progress}% concluído`)),
        el('ul', '', ...steps.map(step => this.renderStep(project, step))));
    }

    const actions = el('div', 'actions',
      button('Editar', () => this.openForm(project), 'btn btn-small', 'pencil'),
      deleteButton(() => trySave(() => projectsStore.delete(id))));
    if (steps.length === 0) {
      const completedAt = done ? undefined : new Date().toISOString();
      actions.prepend(button(done ? 'Reabrir' : 'Concluir', async () => {
        if (!await trySave(() => projectsStore.update(id, { completedAt }))) return;
        if (!done) notifyUndo(`Projeto concluído: ${name}`, () => projectsStore.update(id, { completedAt: undefined }));
      },
        'btn btn-small', done ? 'undo-2' : 'check'));
    }
    card.append(actions);
    return card;
  }

  private renderStep(project: Project, step: Step): HTMLElement {
    const input = el('input');
    input.type = 'checkbox';
    input.id = `step-${step.id}`;
    input.checked = step.completed;
    input.addEventListener('change', async () => {
      const toggle = () => projectsStore.toggleStep(project.id, step.id);
      if (!await trySave(toggle)) {
        input.checked = step.completed;
        return;
      }
      // A última etapa tira o projeto da lista, então é preciso dizer para onde ele foi
      if (!step.completed && doneSteps(project) === project.steps.length - 1) notifyUndo(`Projeto concluído: ${project.name}`, toggle);
    });
    return el('li', '', el('label', 'check', input, el('span', '', step.text)));
  }

  /** A mesma janela cria e edita. */
  private openForm(project?: Project, initialName = '') {
    const name = withId('name', el('input'));
    name.required = true;
    name.value = project?.name ?? initialName;
    const type = withId('type', el('select', '', ...Object.entries(TYPES).map(([value, label]) => new Option(label, value))));
    type.value = project?.type ?? 'pessoal';
    const description = withId('desc', el('textarea'));
    description.value = project?.description ?? '';
    const start = withId('start', el('input'));
    const end = withId('end', el('input'));
    for (const input of [start, end]) {
      input.type = 'date';
      input.required = true;
      input.max = '9999-12-31';
    }
    start.value = project?.startDate ?? today();
    end.value = project?.endDate ?? '';
    const steps = withId('steps', el('textarea'));
    steps.value = project?.steps.map(step => step.text).join('\n') ?? '';

    const save = el('button', 'btn btn-primary', project ? 'Salvar' : 'Criar projeto');
    save.type = 'submit';
    const form = el('form', '',
      el('div', 'form-row', field('Nome', name), field('Tipo', type)),
      field('Descrição (opcional)', description),
      el('div', 'form-row', field('Início', start), field('Fim', end)),
      field('Etapas, uma por linha (opcional)', steps),
      el('div', 'form-actions', button('Cancelar', () => dialog.close(), 'btn'), save));
    form.autocomplete = 'off';

    onSubmit(form, async () => {
      name.value = name.value.trim();
      end.min = start.value; // O próprio campo explica quando o fim vem antes do início
      if (!form.reportValidity()) return;
      const texts = steps.value.split('\n').map(text => text.trim()).filter(Boolean);
      const data = {
        name: name.value,
        type: type.value,
        description: description.value.trim(),
        startDate: start.value,
        endDate: end.value,
        steps: mergeSteps(texts, project?.steps ?? [])
      };
      const now = new Date().toISOString();
      if (await trySave(() => project
        ? projectsStore.update(project.id, { ...data, updatedAt: now })
        : projectsStore.add({ ...data, id: crypto.randomUUID(), createdAt: now }))) dialog.close();
    });
    end.addEventListener('input', () => { end.min = ''; });
    start.addEventListener('input', () => { end.min = ''; });

    const dialog = openDialog(this.root, project ? 'Editar projeto' : 'Novo projeto', form);
    name.focus();
  }
}
customElements.define('projects-page', ProjectsPage);

function withId<T extends HTMLElement>(id: string, element: T): T {
  element.id = id;
  return element;
}

function field(text: string, input: HTMLElement): HTMLElement {
  const label = el('label', '', text);
  label.htmlFor = input.id;
  return el('div', 'form-group', label, input);
}

function stat(value: number, iconName: IconName, label: string): HTMLElement {
  return el('div', 'stat-card', el('div', 'stat-number', String(value)), el('div', 'stat-label', icon(iconName, 15), label));
}

function fact(label: string, value: string, className = ''): HTMLElement {
  return el('div', '', el('dt', '', label), el('dd', className, value));
}

/**
 * Etapas de mesmo texto mantêm a marca, mesmo que mudem de lugar.
 * Uma linha reescrita herda a marca da etapa que estava naquela posição.
 */
function mergeSteps(texts: string[], oldSteps: Step[]): Step[] {
  const free = new Set(oldSteps);
  const matches = texts.map(text => {
    const same = [...free].find(step => step.text === text);
    if (same) free.delete(same);
    return same;
  });
  return texts.map((text, index) => {
    let old = matches[index];
    if (!old && free.has(oldSteps[index])) {
      old = oldSteps[index];
      free.delete(old);
    }
    return { id: old?.id ?? crypto.randomUUID(), text, completed: old?.completed ?? false };
  });
}
