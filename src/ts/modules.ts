import type { IconName } from './icons.ts';

/** Módulos do app, na ordem em que aparecem nos menus. */
export const MODULES: { page: string; label: string; icon: IconName }[] = [
  { page: 'Editor.html', label: 'Editor', icon: 'code-xml' },
  { page: 'Project.html', label: 'Projetos', icon: 'folder-kanban' },
  { page: 'Terminal.html', label: 'Terminal', icon: 'square-terminal' },
  { page: 'Finance.html', label: 'Finanças', icon: 'wallet' },
  { page: 'Radar.html', label: 'Radar', icon: 'radar' },
  { page: 'Habits.html', label: 'Constância', icon: 'star' },
  { page: 'Devotional.html', label: 'Devocional', icon: 'book-open-text' },
  { page: 'Alarm.html', label: 'Despertador', icon: 'alarm-clock' }
];
