// js/app.js

// Importa todos os "moldes" de estilo do novo arquivo css.js
import {
    controlsSheet,
    appHeaderSheet,
    appSidebarSheet,
    recentProjectsSheet,
    projectCardSheet,
    projectsListSheet,
    addProjectFormSheet,
    projectStatsSheet,
    editProjectModalSheet,
    repositorySidebarSheet,
    fileViewerSheet
} from './css.ts';
import { once, onSubmit, trySave } from './dom.ts';
import { filesStore, type FileNode } from './files.ts';
import { projectsStore, type Project, type Step } from './store.ts';

import './notifications.ts';
import './updates.ts';

/* MugenOs Web Components */

declare global {
  interface HTMLElementEventMap {
    'delete-project': CustomEvent<{ projectId: string }>;
    'edit-project': CustomEvent<{ projectId: string }>;
    'toggle-step': CustomEvent<{ projectId: string; stepId: string }>;
  }
  interface WindowEventMap {
    'file-selected': CustomEvent<{ file: FileNode }>;
  }
}

const CHEVRON = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
const FILE_ICON = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M9 1.8H4v12.4h8V4.8L9 1.8Zm0 0v3h3"/></svg>';
const FOLDER_ICON = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M1.8 3.3h4.4l1.4 1.6h6.6v8H1.8v-9.6Z"/></svg>';

// Página aberta agora, para destacar o item certo na navegação
function currentPage(): string {
  const name = location.pathname.split('/').pop()?.replace(/\.html$/, '') || 'index';
  return `${name}.html`;
}

// O app tem acesso ao PowerShell: conteúdo de arquivo nunca pode virar HTML
function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function current(page: string): string {
  return currentPage() === page ? ' aria-current="page"' : '';
}

class AppHeader extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, appHeaderSheet];
    this.root.innerHTML = `
      <header class="header">
        <div class="nav">
          <a href="index.html" class="nav-brand">
            <svg aria-hidden="true" width="30" height="16" viewBox="0 0 30 16" fill="none" stroke-width="2.6"><path d="M15 8C12 3.6 10 2 7.3 2a6 6 0 0 0 0 12C10 14 12 12.4 15 8s5-6 7.7-6a6 6 0 0 1 0 12C20 14 18 12.4 15 8Z"/></svg>
            MugenOs
          </a>
          <nav class="nav-links" aria-label="Principal">
            <a href="Editor.html"${current('Editor.html')}>Editor</a>
            <a href="Project.html"${current('Project.html')}>Projetos</a>
            <a href="Terminal.html"${current('Terminal.html')}>Terminal</a>
            <a href="Finance.html"${current('Finance.html')}>Finanças</a>
            <a href="Radar.html"${current('Radar.html')}>Radar</a>
          </nav>
          <div class="nav-actions">
            <a href="Project.html#novo" class="btn btn-primary">Novo projeto</a>
            <a href="Settings.html" class="btn icon-btn" aria-label="Configurações" title="Configurações"${current('Settings.html')}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M10.3 3h3.4l.5 2.6 1.6.9 2.5-.9 1.7 3-2 1.7v1.9l2 1.7-1.7 3-2.5-.9-1.6.9-.5 2.6h-3.4l-.5-2.6-1.6-.9-2.5.9-1.7-3 2-1.7v-1.9l-2-1.7 1.7-3 2.5.9 1.6-.9.5-2.6Z"/></svg>
            </a>
            <button type="button" class="btn menu-btn" aria-label="Menu" aria-expanded="false">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" stroke-width="1.5"><path d="M2 6h14M2 12h14"/></svg>
            </button>
          </div>
        </div>
      </header>`;

    const button = this.root.querySelector<HTMLButtonElement>('.menu-btn')!;
    const setOpen = (open: boolean) => {
      document.body.classList.toggle('menu-open', open);
      button.setAttribute('aria-expanded', String(open));
    };
    button.addEventListener('click', () => setOpen(!document.body.classList.contains('menu-open')));
    window.addEventListener('hashchange', () => setOpen(false));
  }
}
customElements.define('app-header', AppHeader);

class AppSidebar extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.render();
    filesStore.addEventListener('change', () => this.render());
  }

  private render() {
    this.root.adoptedStyleSheets = [controlsSheet, appSidebarSheet];
    this.root.innerHTML = `
      <nav aria-label="Módulos e arquivos">
        <div>
          <div class="group-title">Início</div>
          <a class="item" href="index.html"${current('index.html')}>Página inicial</a>
          <a class="item" href="index.html#recentes">Projetos recentes</a>
        </div>
        <div>
          <div class="group-title">Módulos</div>
          <a class="item" href="Editor.html"${current('Editor.html')}>Editor${CHEVRON}</a>
          <a class="item" href="Project.html"${current('Project.html')}>Projetos${CHEVRON}</a>
          <a class="item" href="Terminal.html"${current('Terminal.html')}>Terminal${CHEVRON}</a>
          <a class="item" href="Finance.html"${current('Finance.html')}>Finanças${CHEVRON}</a>
          <a class="item" href="Radar.html"${current('Radar.html')}>Radar${CHEVRON}</a>
        </div>
        <div>
          <div class="group-title">Arquivos</div>
          ${this.renderFiles(filesStore.getTree())}
        </div>
        <div>
          <div class="group-title">Sistema</div>
          <a class="item" href="Settings.html"${current('Settings.html')}>Configurações${CHEVRON}</a>
        </div>
      </nav>`;
  }

  private renderFiles(items: FileNode[]): string {
    return items.map(item => item.type === 'file'
      ? `<a class="item" href="Editor.html#arquivo-${item.id}">${escapeHtml(item.name)}</a>`
      : `<div class="item">${escapeHtml(item.name)}</div><div class="children">${this.renderFiles(item.children ?? [])}</div>`
    ).join('');
  }
}
customElements.define('app-sidebar', AppSidebar);

class RecentProjects extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, recentProjectsSheet];
    this.render();
    projectsStore.addEventListener('change', () => this.render());
  }

  private render() {
    const projects = projectsStore.getAll()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5);

    if (projects.length === 0) {
      this.root.innerHTML = `
        <div class="empty">
          <p>Nenhum projeto adicionado ainda.</p>
          <a class="btn" href="Project.html#novo">Criar o primeiro projeto</a>
        </div>`;
      return;
    }

    this.root.innerHTML = `
      <div class="scroll">
        <table>
          <thead><tr><th scope="col">Prazo</th><th scope="col">Tipo</th><th scope="col">Projeto</th><th scope="col">Etapas</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>`;
    this.root.querySelector('tbody')!.append(...projects.map(p => this.renderRow(p)));
  }

  private renderRow(project: Project): HTMLTableRowElement {
    const row = document.createElement('tr');
    row.innerHTML = '<td class="date"></td><td><span class="type"></span></td><th scope="row"></th><td><div class="steps"></div></td>';
    // Textos digitados pelo usuário entram como texto, nunca como HTML
    row.querySelector('.date')!.textContent = project.endDate.split('-').reverse().join('/');
    row.querySelector('.type')!.textContent = project.type;
    row.querySelector('th')!.textContent = project.name;

    const steps = row.querySelector('.steps')!;
    const total = project.steps.length;
    if (total === 0) {
      steps.textContent = 'Sem etapas';
    } else {
      const done = project.steps.filter(s => s.completed).length;
      steps.innerHTML = `<div class="bar" aria-hidden="true"><div style="width:${(done / total) * 100}%"></div></div>${done} de ${total}`;
    }
    return row;
  }
}
customElements.define('recent-projects', RecentProjects);

class ProjectCard extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private _project?: Project;

  constructor() {
    super();
    this.root.adoptedStyleSheets = [controlsSheet, projectCardSheet];
  }

  set project(value: Project | undefined) {
    this._project = value;
    if (this.isConnected) this.render();
  }

  get project() {
    return this._project;
  }

  connectedCallback() {
    if (this._project) this.render();
  }

  render() {
    const p = this._project;
    if (!p) return;
    const progress = this.calculateProgress(p.steps);
    const { days, isOverdue } = this.calculateDaysRemaining(p.endDate);
    const dateLabel = isOverdue ? 'Atrasado há' : 'Restam';

    this.root.innerHTML = `<div class="card"></div>`;
    const card = this.root.querySelector('.card') as HTMLElement;

    const header = document.createElement('div');
    header.className = 'project-header';
    const title = document.createElement('span');
    title.className = 'project-title';
    title.textContent = p.name;
    const type = document.createElement('span');
    type.className = `project-type ${p.type}`;
    type.textContent = p.type;
    header.append(title, type);
    card.appendChild(header);

    const desc = document.createElement('p');
    desc.style.color = 'var(--fg-muted)';
    desc.textContent = p.description || 'Sem descrição.';
    card.appendChild(desc);

    const dates = document.createElement('div');
    dates.className = 'project-dates';
    const start = document.createElement('div');
    start.innerHTML = '<span class="date-label">Início</span><br>';
    start.appendChild(document.createTextNode(this.formatDate(p.startDate)));
    const end = document.createElement('div');
    end.innerHTML = '<span class="date-label">Fim</span><br>';
    end.appendChild(document.createTextNode(this.formatDate(p.endDate)));
    const remain = document.createElement('div');
    if (isOverdue) remain.style.color = 'var(--danger-fg)';
    remain.innerHTML = `<span class="date-label">${dateLabel}</span><br>`;
    remain.appendChild(document.createTextNode(`${days} dia(s)`));
    dates.append(start, end, remain);
    card.appendChild(dates);

    if (p.steps.length > 0) {
      const progContainer = document.createElement('div');
      const bar = document.createElement('div');
      bar.className = 'progress-bar';
      const fill = document.createElement('div');
      fill.className = 'progress-fill';
      fill.style.width = `${progress}%`;
      bar.appendChild(fill);
      progContainer.appendChild(bar);
      const progText = document.createElement('div');
      progText.style.fontSize = '12px';
      progText.style.color = 'var(--fg-muted)';
      progText.textContent = `${progress}% concluído`;
      progContainer.appendChild(progText);
      card.appendChild(progContainer);

      const list = document.createElement('ul');
      list.className = 'steps-list';
      p.steps.forEach(s => {
        const li = document.createElement('li');
        li.className = `step-item ${s.completed ? 'completed' : ''}`;
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'step-checkbox';
        cb.dataset.id = s.id;
        if (s.completed) cb.checked = true;
        const span = document.createElement('span');
        span.className = 'step-text';
        span.textContent = s.text;
        li.append(cb, span);
        list.appendChild(li);
      });
      card.appendChild(list);
    }

    const actions = document.createElement('div');
    actions.className = 'project-actions';
    const editBtn = document.createElement('button');
    editBtn.className = 'btn btn-edit';
    editBtn.textContent = 'Editar';
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'btn btn-danger btn-delete';
    deleteBtn.textContent = 'Apagar';
    actions.append(editBtn, deleteBtn);
    card.appendChild(actions);

    // Apagar não tem volta, então o cartão pede uma confirmação antes
    const confirmation = document.createElement('div');
    confirmation.className = 'project-actions';
    confirmation.hidden = true;
    const question = document.createElement('span');
    question.className = 'confirm-text';
    question.textContent = 'Apagar este projeto?';
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn';
    cancelBtn.textContent = 'Cancelar';
    const confirmBtn = document.createElement('button');
    confirmBtn.className = 'btn btn-danger';
    confirmBtn.textContent = 'Sim, apagar';
    confirmation.append(question, cancelBtn, confirmBtn);
    card.appendChild(confirmation);

    const askToDelete = (asking: boolean) => {
      actions.hidden = asking;
      confirmation.hidden = !asking;
      (asking ? cancelBtn : deleteBtn).focus();
    };
    deleteBtn.addEventListener('click', () => askToDelete(true));
    cancelBtn.addEventListener('click', () => askToDelete(false));
    confirmBtn.addEventListener('click', () => {
      this.dispatchEvent(new CustomEvent('delete-project', { bubbles: true, composed: true, detail: { projectId: p.id } }));
    });
    editBtn.addEventListener('click', () => {
      this.dispatchEvent(new CustomEvent('edit-project', { bubbles: true, composed: true, detail: { projectId: p.id } }));
    });
    card.querySelectorAll('.step-checkbox').forEach(cb => {
      cb.addEventListener('change', () => {
        const id = (cb as HTMLInputElement).dataset.id!;
        this.dispatchEvent(new CustomEvent('toggle-step', { bubbles: true, composed: true, detail: { projectId: p.id, stepId: id } }));
      });
    });
  }

  calculateProgress(steps: Step[]){
    if(!steps||!steps.length)return 0;
    const completed=steps.filter(s=>s.completed).length;
    return Math.round((completed/steps.length)*100);
  }
  formatDate(str: string){
    if(!str) return 'N/A';
    const d = this.parseDateUTC(str);
    return new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(d);
  }
  calculateDaysRemaining(end: string){
    if(!end) return {days:0,isOverdue:false};
    const today = this.parseDateUTC(new Date().toISOString().slice(0,10));
    const endDate = this.parseDateUTC(end);
    const diff=Math.ceil((endDate.getTime()-today.getTime())/(1000*3600*24));
    return {days:Math.abs(diff),isOverdue:diff<0};
  }
  parseDateUTC(str:string){
    const [y,m,d]=str.split('-').map(Number);
    return new Date(Date.UTC(y,m-1,d));
  }
}
customElements.define('project-card',ProjectCard);

class ProjectsList extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private projects: Project[] = [];

  constructor() {
    super();
    this.root.adoptedStyleSheets = [controlsSheet, projectsListSheet];
  }

  connectedCallback(){
    this.projects = projectsStore.getAll();
    this.render();
    this.addEventListener('delete-project',e=>trySave(()=>projectsStore.delete(e.detail.projectId)));
    this.addEventListener('toggle-step',async e=>{
      const saved=await trySave(()=>projectsStore.toggleStep(e.detail.projectId,e.detail.stepId));
      if(!saved) this.render(); // Desfaz a marca na caixa
    });
    projectsStore.addEventListener('change',()=>{this.projects=projectsStore.getAll();this.render();});
  }


  getProjectById(id: string){
    return projectsStore.getById(id);
  }

  render(){
    this.root.innerHTML=`<div class="grid"></div>`;
    const grid=this.root.querySelector('.grid')!;
    if(this.projects.length===0){
      grid.innerHTML='<div class="empty">Nenhum projeto adicionado ainda.</div>';
      return;
    }
    this.projects.sort((a,b)=>new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime());
    grid.innerHTML='';
    this.projects.forEach(p=>{
      const card=document.createElement('project-card') as ProjectCard;
      card.project=p;
      grid.appendChild(card);
    });
    this.dispatchEvent(new CustomEvent('projects-changed',{bubbles:true,detail:this.projects}));
  }
}
customElements.define('projects-list',ProjectsList);

class AddProjectForm extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  constructor() {
    super();
    this.root.adoptedStyleSheets = [controlsSheet, addProjectFormSheet];
  }

  connectedCallback(){
    this.render();
  }

  render(){
    this.root.innerHTML=`
      <section class="panel">
      <h2>Adicionar Novo Projeto</h2>
      <form id="form">
        <div class="form-row">
          <div class="form-group"><label for="name">Nome do Projeto</label><input id="name" required></div>
          <div class="form-group"><label for="type">Tipo</label><select id="type" required><option value="">Selecione o tipo</option><option value="pessoal">Pessoal</option><option value="trabalho">Trabalho</option></select></div>
        </div>
        <div class="form-group"><label for="desc">Descrição</label><textarea id="desc" placeholder="Descreva o projeto..."></textarea></div>
        <div class="form-row">
          <div class="form-group"><label for="start">Data de Início</label><input type="date" id="start" required></div>
          <div class="form-group"><label for="end">Data de Conclusão</label><input type="date" id="end" required></div>
        </div>
        <div class="form-group"><label for="steps">Etapas do Projeto (uma por linha)</label><textarea id="steps" placeholder="Etapa 1\nEtapa 2\nEtapa 3"></textarea></div>
        <div class="form-actions"><button type="submit" class="btn btn-primary">Adicionar Projeto</button></div>
      </form>
      </section>`;

    // Event listener com validações melhoradas
    onSubmit(this.root.querySelector<HTMLFormElement>('#form')!,async()=>{
      const name=this.root.querySelector<HTMLInputElement>('#name')!.value.trim();
      const type=this.root.querySelector<HTMLInputElement>('#type')!.value;
      const description=this.root.querySelector<HTMLInputElement>('#desc')!.value.trim();
      const startDate=this.root.querySelector<HTMLInputElement>('#start')!.value;
      const endDate=this.root.querySelector<HTMLInputElement>('#end')!.value;
      const stepsText=this.root.querySelector<HTMLInputElement>('#steps')!.value.trim();
      
      // Validações melhoradas
      if(!name||!type||!startDate||!endDate) {
        window.notifications?.show('Preencha todos os campos obrigatórios', 'error');
        return;
      }
      
      const start = new Date(startDate);
      const end = new Date(endDate);
      
      if(end < start) {
        window.notifications?.show('Data de fim deve ser posterior à data de início', 'error');
        return;
      }
      
      const project: Project={
        id: crypto.randomUUID(),
        name,
        type,
        description,
        startDate,
        endDate,
        steps:stepsText?stepsText.split('\n').map(t=>({id:crypto.randomUUID(),text:t.trim(),completed:false})).filter(s=>s.text):[],
        createdAt:new Date().toISOString()
      };

      if(!await trySave(()=>projectsStore.add(project))) return;
      this.root.querySelector<HTMLFormElement>('#form')!.reset();
      
      // Notificação de sucesso
      window.notifications?.show('Projeto adicionado com sucesso!', 'success');
    });
  }
}
customElements.define('add-project-form',AddProjectForm);

class ProjectStats extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private _projects: Project[] = [];

  constructor() {
    super();
    this.root.adoptedStyleSheets = [controlsSheet, projectStatsSheet];
  }
  set projects(arr: Project[]){this._projects=arr;if(this.isConnected)this.render();}
  get projects(){return this._projects;}
  connectedCallback(){this.render();}
  render(){
    const total=this.projects.length;
    const completed = this.projects.filter(p => {
        if (!p.steps || p.steps.length === 0) return false;
        const progress = Math.round((p.steps.filter(s => s.completed).length / p.steps.length) * 100);
        return progress === 100;
    }).length;
    const pending=total-completed;
    this.root.innerHTML=`
      <div class="stats">
        <div class="stat-card"><div class="stat-number">${total}</div><div class="stat-label">Total de Projetos</div></div>
        <div class="stat-card"><div class="stat-number">${completed}</div><div class="stat-label">Concluídos</div></div>
        <div class="stat-card"><div class="stat-number">${pending}</div><div class="stat-label">Em Andamento</div></div>
      </div>`;
  }
}
customElements.define('project-stats',ProjectStats);

class EditProjectModal extends HTMLElement {
  private currentProject: Project | null = null;

  private root = this.attachShadow({ mode: 'open' });

  constructor() {
    super();
    this.root.adoptedStyleSheets = [controlsSheet, editProjectModalSheet];
  }

  connectedCallback(){
    this.render();
  }

  render(){
    this.root.innerHTML=`
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="editTitle">
        <div class="modal-content">
          <span class="close-btn">&times;</span>
          <h2 id="editTitle">Editar Projeto</h2>
          <form id="form">
            <input type="hidden" id="pid">
            <div class="form-row">
              <div class="form-group">
                <label for="name">Nome do Projeto</label>
                <input id="name" required>
              </div>
              <div class="form-group">
                <label for="type">Tipo</label>
                <select id="type" required>
                  <option value="">Selecione o tipo</option>
                  <option value="pessoal">Pessoal</option>
                  <option value="trabalho">Trabalho</option>
                </select>
              </div>
            </div>
            <div class="form-group">
              <label for="desc">Descrição</label>
              <textarea id="desc" placeholder="Descreva o projeto..."></textarea>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label for="start">Data de Início</label>
                <input type="date" id="start" required>
              </div>
              <div class="form-group">
                <label for="end">Data de Conclusão</label>
                <input type="date" id="end" required>
              </div>
            </div>
            <div class="form-group">
              <label for="steps">Etapas do Projeto (uma por linha)</label>
              <textarea id="steps" placeholder="Etapa 1\nEtapa 2\nEtapa 3"></textarea>
              <small style="color: var(--fg-muted); font-size: 12px;">
                Etapas já concluídas manterão seu status
              </small>
            </div>
            <div class="form-actions">
              <button type="button" class="btn" id="cancel">Cancelar</button>
              <button type="submit" class="btn btn-primary">Salvar Alterações</button>
            </div>
          </form>
        </div>
      </div>`;

    const modal = this.root.querySelector('.modal')!;
    modal.querySelector('.close-btn')!.addEventListener('click', () => this.hide());
    modal.querySelector('#cancel')!.addEventListener('click', () => this.hide());
    
    onSubmit(modal.querySelector<HTMLFormElement>('#form')!, async () => {
      
      const name = this.root.querySelector<HTMLInputElement>('#name')!.value.trim();
      const type = this.root.querySelector<HTMLInputElement>('#type')!.value;
      const description = this.root.querySelector<HTMLInputElement>('#desc')!.value.trim();
      const startDate = this.root.querySelector<HTMLInputElement>('#start')!.value;
      const endDate = this.root.querySelector<HTMLInputElement>('#end')!.value;
      const stepsText = this.root.querySelector<HTMLInputElement>('#steps')!.value.trim();
      
      // Validações melhoradas
      if (!name || !type || !startDate || !endDate) {
        window.notifications?.show('Preencha todos os campos obrigatórios', 'error');
        return;
      }

      const start = new Date(startDate);
      const end = new Date(endDate);
      
      if (end < start) {
        window.notifications?.show('Data de fim deve ser posterior à data de início', 'error');
        return;
      }

      const texts = stepsText.split('\n').map(t => t.trim()).filter(t => t);
      const newSteps = this.mergeSteps(texts, this.currentProject?.steps ?? []);

      const data: Partial<Project> = {
        name,
        type,
        description,
        startDate,
        endDate,
        steps: newSteps,
        updatedAt: new Date().toISOString()
      };

      const id = this.root.querySelector<HTMLInputElement>('#pid')!.value;

      if (!await trySave(() => projectsStore.update(id, data))) return;
      
      window.notifications?.show('Projeto atualizado com sucesso!', 'success');
      this.hide();
    });
  }

  // Etapas de mesmo texto mantêm o status, mesmo que mudem de lugar.
  // Uma linha reescrita herda o status da etapa que estava naquela posição.
  private mergeSteps(texts: string[], oldSteps: Step[]): Step[] {
    const free = new Set(oldSteps);
    const matches = texts.map(text => {
      const same = [...free].find(s => s.text === text);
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

  open(project: Project) {
    this.currentProject = project; // Guardar referência do projeto atual
    
    this.root.querySelector('.modal')!.classList.add('visible');
    this.root.querySelector<HTMLInputElement>('#pid')!.value = project.id;
    this.root.querySelector<HTMLInputElement>('#name')!.value = project.name;
    this.root.querySelector<HTMLInputElement>('#type')!.value = project.type;
    this.root.querySelector<HTMLInputElement>('#desc')!.value = project.description || '';
    this.root.querySelector<HTMLInputElement>('#start')!.value = project.startDate;
    this.root.querySelector<HTMLInputElement>('#end')!.value = project.endDate;
    
    // Preencher etapas preservando ordem e status
    const stepsText = project.steps?.map(s => s.text).join('\n') || '';
    this.root.querySelector<HTMLInputElement>('#steps')!.value = stepsText;
  }

  hide() {
    this.root.querySelector('.modal')!.classList.remove('visible');
    this.currentProject = null;
  }
}
customElements.define('edit-project-modal',EditProjectModal);

// Abre o arquivo no visualizador e o destaca no explorador
function selectFile(file: FileNode) {
  window.dispatchEvent(new CustomEvent('file-selected', { detail: { file } }));
}

class RepositorySidebar extends HTMLElement {
  private activeFileId: string | null = null;

  private root = this.attachShadow({ mode: 'open' });

  constructor() {
    super();
    this.root.adoptedStyleSheets = [controlsSheet, repositorySidebarSheet];
  }

  connectedCallback() {
    this.render();
    filesStore.addEventListener('change', () => this.render());
    window.addEventListener('file-selected', event => {
      this.activeFileId = event.detail.file.id;
      this.render();
    });
  }

  render() {
    this.root.innerHTML = `
      <div class="sidebar-header">
        <span>Arquivos</span>
        <button class="btn new-file-btn" id="newFileBtn" aria-label="Novo arquivo" title="Novo arquivo"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.5"><path d="M8 3v10M3 8h10"/></svg></button>
      </div>
      <ul class="file-tree">
        ${this.renderFileTree(filesStore.getTree())}
      </ul>
    `;
    
    this.attachEventListeners();
  }

  renderFileTree(items: FileNode[]): string {
    return items.map(item => {
      if (item.type === 'file') {
        const isActive = this.activeFileId === item.id;
        return `
          <li>
            <button type="button" class="file-item file ${isActive ? 'active' : ''}" data-id="${item.id}">${FILE_ICON}${escapeHtml(item.name)}</button>
          </li>
        `;
      } else {
        return `
          <li>
            <div class="file-item">${FOLDER_ICON}${escapeHtml(item.name)}</div>
            ${item.children ? `<ul class="nested">${this.renderFileTree(item.children)}</ul>` : ''}
          </li>
        `;
      }
    }).join('');
  }

  attachEventListeners() {
    // File selection event listeners
    const fileItems = this.root.querySelectorAll<HTMLElement>('.file-item.file');
    fileItems.forEach(item => {
      item.addEventListener('click', () => {
        this.openFile(item.dataset.id!);
      });
    });

    // New file button event listener
    const newFileBtn = this.root.querySelector('#newFileBtn');
    if (newFileBtn) {
      newFileBtn.addEventListener('click', () => {
        this.activeFileId = null;
        this.render(); // Re-render to clear active state
        this.dispatchEvent(new CustomEvent('new-file', {
          bubbles: true,
          composed: true
        }));
      });
    }
  }

  openFile(fileId: string) {
    const file = filesStore.getById(fileId);
    if (file) selectFile(file);
  }
}
customElements.define('repository-sidebar', RepositorySidebar);

class FileViewer extends HTMLElement {
  private currentFile: FileNode | null = null;
  private isNewFile: boolean = true;
  private isEditing: boolean = false;

  private root = this.attachShadow({ mode: 'open' });

  constructor() {
    super();
    this.root.adoptedStyleSheets = [controlsSheet, fileViewerSheet];
  }

  connectedCallback() {
    this.render();
    this.updateCounters();
    this.attachTextareaListeners();
    
    // Listen for file selection events
    window.addEventListener('file-selected', event => {
      this.currentFile = event.detail.file;
      this.isNewFile = false;
      this.isEditing = false;
      this.render();
      this.updateCounters();
      this.attachTextareaListeners();
    });

    // Listen for new file events
    window.addEventListener('new-file', () => {
      this.currentFile = null;
      this.isNewFile = true;
      this.isEditing = true;
      this.render();
      this.updateCounters();
      this.attachTextareaListeners();
    });

  }

  attachTextareaListeners() {
    const textarea = this.root.querySelector('#text') as HTMLTextAreaElement;
    if (textarea) {
      textarea.addEventListener('input', () => {
        this.updateCounters();
        this.updateLineNumbers();
      });
      
      // Sync scroll between textarea and line numbers
      textarea.addEventListener('scroll', () => {
        const lineNumbers = this.root.querySelector('#lineNumbers');
        if (lineNumbers) {
          lineNumbers.scrollTop = textarea.scrollTop;
        }
      });
    }
  }

  updateLineNumbers() {
    const textarea = this.root.querySelector('#text') as HTMLTextAreaElement;
    const lineNumbers = this.root.querySelector('#lineNumbers');
    
    if (textarea && lineNumbers) {
      const lines = textarea.value.split('\n');
      const numbers = lines.map((_, i) => i + 1).join('\n');
      lineNumbers.textContent = numbers;
    }
  }


  render(){
    const currentFileName = this.currentFile ? this.currentFile.name : 'Novo arquivo';
    const currentContent = this.currentFile?.content ?? '';
    
    // Determine what buttons to show
    const showEditButton = !this.isEditing && this.currentFile;
    const showSaveButton = this.isEditing;
    const saveButtonText = this.isNewFile ? 'Salvar arquivo' : 'Salvar';
    
    this.root.innerHTML=`
      <div class="container">
        <div class="header">
          ${this.isEditing && this.isNewFile
            ? '<input id="fileName" class="name-input" aria-label="Nome do arquivo" placeholder="Nome do arquivo, como notas.txt">'
            : `<span class="title">${escapeHtml(currentFileName)}</span>`}
          <div class="header-actions">
            ${showEditButton ? '<button class="btn" id="editBtn">Editar</button>' : ''}
            ${showSaveButton ? `<button class="btn btn-primary" id="saveBtn">${saveButtonText}</button>` : ''}
          </div>
        </div>
        ${this.renderContent(currentContent)}
        <div class="footer">
          <div class="stats">
            <div class="chars" id="chars">0 caracteres</div>
            <div class="words" id="words">0 palavras</div>
            <div class="lines" id="lines">0 linhas</div>
          </div>
        </div>
      </div>`;
      
    // Add event listeners
    this.attachButtonEventListeners();
  }

  renderContent(content: string): string {
    if (!this.currentFile && !this.isEditing) {
      // Empty state - no file selected
      return '<div class="empty-state">Selecione um arquivo para visualizá-lo.</div>';
    }
    
    if (this.isEditing) {
      // Edit mode - show textarea with line numbers
      const placeholder = this.isNewFile ? 
        'Digite o conteúdo do novo arquivo...' : 
        'Edite o conteúdo do arquivo...';
      const lines = content.split('\n');
      const lineNumbers = lines.map((_, i) => i + 1).join('\n');
      
      return `<div class="editor-container">
        <div class="line-numbers" id="lineNumbers">${lineNumbers}</div>
        <textarea 
          id="text" 
          placeholder="${placeholder}"
          spellcheck="false"
        >
${escapeHtml(content)}</textarea>
      </div>`;
    } else {
      // Read-only mode - show content display with line numbers
      const lines = (content || 'Arquivo vazio').split('\n');
      const lineNumbers = lines.map((_, i) => i + 1).join('\n');
      
      return `<div class="editor-container">
        <div class="line-numbers">${lineNumbers}</div>
        <div class="content-display" id="content">${escapeHtml(content) || 'Arquivo vazio'}</div>
      </div>`;
    }
  }

  attachButtonEventListeners() {
    // Edit button event listener
    const editBtn = this.root.querySelector('#editBtn');
    if (editBtn) {
      editBtn.addEventListener('click', () => {
        this.isEditing = true;
        this.render();
        this.updateCounters();
        this.attachTextareaListeners();
      });
    }

    // Save button event listener
    const saveBtn = this.root.querySelector('#saveBtn');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => this.save());
    }
    this.root.querySelector('#fileName')?.addEventListener('keydown', event => {
      if ((event as KeyboardEvent).key === 'Enter') this.save();
    });
  }

  private save = once(async () => {
    const content = this.root.querySelector<HTMLTextAreaElement>('#text')!.value;
    const nameInput = this.root.querySelector<HTMLInputElement>('#fileName');
    const name = nameInput?.value.trim() ?? '';

    if (nameInput && (!name || filesStore.hasRootName(name))) {
      window.notifications?.show(name ? 'Já existe um arquivo com esse nome' : 'Dê um nome ao arquivo', 'error');
      nameInput.focus();
      return;
    }

    // Se falhar, continua em edição, para a pessoa não perder o texto
    await trySave(async () => {
      selectFile(this.currentFile
        ? await filesStore.updateContent(this.currentFile.id, content)
        : await filesStore.add(name, content));
      window.notifications?.show('Arquivo salvo', 'success');
    });
  });

  updateCounters() {
    let text = '';
    
    // Get text from either textarea (edit mode) or content display (read mode)
    const textarea = this.root.querySelector('#text') as HTMLTextAreaElement;
    const contentDisplay = this.root.querySelector('#content') as HTMLDivElement;
    
    if (textarea) {
      text = textarea.value;
    } else if (contentDisplay) {
      text = contentDisplay.textContent || '';
    }
    
    const chars = text.length;
    const words = this.getWordCount(text);
    const lines = text ? text.split('\n').length : 0;
    
    const charsEl = this.root.querySelector('#chars');
    const wordsEl = this.root.querySelector('#words');
    const linesEl = this.root.querySelector('#lines');
    
    if (charsEl) charsEl.textContent = `${chars.toLocaleString('pt-BR')} caracteres`;
    if (wordsEl) wordsEl.textContent = `${words.toLocaleString('pt-BR')} palavras`;
    if (linesEl) linesEl.textContent = `${lines.toLocaleString('pt-BR')} linhas`;
  }

  private getWordCount(text: string): number {
    if (!text.trim()) return 0;
    return text.trim().split(/\s+/).length;
  }

}
customElements.define('file-viewer',FileViewer);

/* Orchestrate components on each page */
// Sem esperar DOMContentLoaded: ele pode disparar antes de os dados chegarem do banco
const projectsList=document.querySelector<ProjectsList>('projects-list');
const stats=document.querySelector<ProjectStats>('project-stats');
const modal=document.querySelector<EditProjectModal>('edit-project-modal');
const explorer=document.querySelector<RepositorySidebar>('repository-sidebar');
if(explorer){
  // Editor.html#arquivo-3 abre o arquivo escolhido no menu lateral
  const openFromHash=()=>{
    const id=location.hash.match(/^#arquivo-(.+)$/)?.[1];
    if(id) explorer.openFile(id);
  };
  openFromHash();
  window.addEventListener('hashchange',openFromHash);
}
if(projectsList&&stats&&modal){
  stats.projects=projectsStore.getAll();
  projectsStore.addEventListener('change',()=>{stats.projects=projectsStore.getAll();});
  projectsList.addEventListener('edit-project',e=>{
    const project=projectsStore.getById(e.detail.projectId);
    if(project) modal.open(project);
  });
}
