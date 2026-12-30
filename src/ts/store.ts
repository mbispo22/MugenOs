import { execute, select } from './db.ts';

export interface Step {
  id: string;
  text: string;
  completed: boolean;
}

export interface Project {
  id: string;
  name: string;
  type: string;
  description: string;
  startDate: string;
  endDate: string;
  steps: Step[];
  createdAt: string;
  updatedAt?: string;
  /** Só para projetos sem etapas, que a pessoa conclui por um botão. */
  completedAt?: string;
}

export const doneSteps = (project: Project) => project.steps.filter(step => step.completed).length;

/** Com etapas, o projeto termina na última delas. */
export const isDone = (project: Project) =>
  project.steps.length > 0 ? doneSteps(project) === project.steps.length : !!project.completedAt;

class ProjectsStore extends EventTarget {
  private projects: Project[] = [];

  async load() {
    const rows = await select<Omit<Project, 'steps'> & { steps: string }>(`
      SELECT id, name, type, description, start_date AS startDate, end_date AS endDate, steps,
             created_at AS createdAt, updated_at AS updatedAt, completed_at AS completedAt
      FROM projects ORDER BY rowid`);
    this.projects = rows.map(row => ({ ...row, steps: JSON.parse(row.steps) as Step[] }));
  }

  // Chamado só depois de gravar: se o banco falhar, nada muda na tela
  private show(projects: Project[]) {
    this.projects = projects;
    this.dispatchEvent(new CustomEvent('change'));
  }

  getAll(): Project[] {
    return [...this.projects];
  }

  getById(id: string): Project | undefined {
    return this.projects.find(p => p.id === id);
  }

  async add(project: Project) {
    await execute(
      `INSERT INTO projects (id, name, type, description, start_date, end_date, steps, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [project.id, project.name, project.type, project.description, project.startDate, project.endDate,
        JSON.stringify(project.steps), project.createdAt]);
    this.show([...this.projects, project]);
  }

  async update(id: string, data: Partial<Project>) {
    const current = this.getById(id);
    if (!current) return;
    const project = { ...current, ...data };
    await execute(
      `UPDATE projects SET name = $2, type = $3, description = $4, start_date = $5, end_date = $6,
              steps = $7, updated_at = $8, completed_at = $9
       WHERE id = $1`,
      [id, project.name, project.type, project.description, project.startDate, project.endDate,
        JSON.stringify(project.steps), project.updatedAt, project.completedAt]);
    this.show(this.projects.map(p => p.id === id ? project : p));
  }

  async delete(id: string) {
    await execute('DELETE FROM projects WHERE id = $1', [id]);
    this.show(this.projects.filter(p => p.id !== id));
  }

  async toggleStep(projectId: string, stepId: string) {
    const steps = this.getById(projectId)?.steps
      .map(s => s.id === stepId ? { ...s, completed: !s.completed } : s);
    if (steps) await this.update(projectId, { steps });
  }
}

export const projectsStore = new ProjectsStore();
await projectsStore.load();
