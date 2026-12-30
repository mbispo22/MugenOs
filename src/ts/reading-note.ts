// A anotação de uma leitura do Devocional: um .md do Editor, em Devocional/<leitura>, criado só quando a pessoa escreve.

import { el, trySave } from './dom.ts';
import { filesStore } from './files.ts';
import type { Place, Plan } from './reading-plans.ts';

const SAVE_DELAY = 500;

/** "Cap. XXV, itens 6 a 8.md", "Questões 1 a 8.md" ou "Mateus 6.md". */
function fileName(place: Place): string {
  const chapter = place.chapter.match(/^Capítulo (\S+)/)?.[1];
  const name = chapter ? `Cap. ${chapter}, ${place.ref}` : place.ref || place.title;
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}.md`;
}

async function folderFor(plan: Plan): Promise<string> {
  const folder = async (name: string, parentId?: string) => filesStore.findFolder(name, parentId) ?? await filesStore.add('folder', name, parentId);
  return folder(plan.name, await folder('Devocional'));
}

function findNote(plan: Plan, place: Place): string | undefined {
  const root = filesStore.findFolder('Devocional');
  const folder = root && filesStore.findFolder(plan.name, root);
  return folder && filesStore.findFile(fileName(place), folder);
}

export class ReadingNote {
  readonly field = el('textarea');
  readonly status = el('span', 'status');
  private id?: string;
  /** Título e referência no começo do arquivo, que não aparecem no campo. */
  private header: string;
  private saved = '';
  private timer = 0;
  private readonly plan: Plan;
  private readonly place: Place;

  constructor(plan: Plan, place: Place) {
    this.plan = plan;
    this.place = place;
    const chapter = place.chapter.match(/^Capítulo \S+/)?.[0].toLowerCase().replace(/\S+$/, number => number.toUpperCase());
    this.header = `# ${place.title}\n\n*${[plan.book, chapter, place.ref || place.title].filter(Boolean).join(', ')}*\n\n`;
    this.id = findNote(plan, place);
    const content = this.id ? filesStore.getById(this.id)?.content ?? '' : '';
    // Se a pessoa mexeu no começo pelo Editor, o campo mostra o arquivo inteiro
    if (content && !content.startsWith(this.header)) this.header = '';
    this.field.value = this.saved = content.slice(this.header.length);
    this.field.setAttribute('aria-label', 'Minhas anotações');
    this.field.addEventListener('input', () => {
      this.status.textContent = 'Salvando…';
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => void this.save(), SAVE_DELAY);
    });
    // Sair da página não espera a pausa na digitação
    this.field.addEventListener('blur', () => void this.save());
    this.showStatus();
  }

  async save(): Promise<boolean> {
    clearTimeout(this.timer);
    const saved = await trySave(async () => {
      const text = this.field.value;
      if (text === this.saved) return;
      const content = this.header + text;
      if (this.id) await filesStore.updateContent(this.id, content);
      else this.id = await filesStore.add('file', fileName(this.place), await folderFor(this.plan), content);
      this.saved = text;
    });
    if (!saved) this.status.textContent = 'Não salvo';
    else if (this.field.value === this.saved) this.showStatus();
    return saved;
  }

  private showStatus() {
    if (!this.id) {
      this.status.textContent = 'Fica guardada no Editor.';
      return;
    }
    const link = el('a', '', 'Abrir no Editor');
    link.href = `Editor.html#arquivo-${this.id}`;
    this.status.replaceChildren('Salvo. ', link);
  }
}
