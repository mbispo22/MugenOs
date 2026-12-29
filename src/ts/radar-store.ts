export type RadarColumn = 'vence' | 'espera' | 'decidi';

export interface RadarItem {
  id: string;
  column: RadarColumn;
  title: string;
  /** Vence: data do prazo. */
  date?: string;
  /** Espera: de quem depende, desde quando e o último contato. */
  who?: string;
  since?: string;
  lastContact?: string;
  /** Decidi: próximo passo. */
  nextStep?: string;
}

class RadarStore extends EventTarget {
  private storageKey = 'mugenRadarData';
  private items: RadarItem[] = this.load();

  private load(): RadarItem[] {
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey) || '[]');
      if (Array.isArray(saved)) return saved;
    } catch {
      // Dados ilegíveis: começa vazio
    }
    return [];
  }

  // Grava antes de trocar os itens: se o armazenamento falhar, nada muda na tela
  private commit(items: RadarItem[]) {
    localStorage.setItem(this.storageKey, JSON.stringify(items));
    this.items = items;
    this.dispatchEvent(new CustomEvent('change'));
  }

  /** Prazo mais próximo e espera mais longa primeiro. Decisões ficam na ordem em que entraram. */
  getColumn(column: RadarColumn): RadarItem[] {
    const key = (item: RadarItem) => item.date ?? item.since ?? '';
    return this.items.filter(i => i.column === column).sort((a, b) => key(a).localeCompare(key(b)));
  }

  add(data: Omit<RadarItem, 'id'>) {
    this.commit([...this.items, { ...data, id: crypto.randomUUID() }]);
  }

  update(id: string, data: Omit<RadarItem, 'id'>) {
    this.commit(this.items.map(i => i.id === id ? { ...data, id } : i));
  }

  remove(id: string) {
    this.commit(this.items.filter(i => i.id !== id));
  }
}

export const radarStore = new RadarStore();
