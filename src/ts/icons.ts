// Ícones de linha do app inteiro, do pacote Lucide (licenças em src/img/lucide-LICENSE.txt). Só os desta lista entram no app.

import alarmClock from 'lucide-static/icons/alarm-clock.svg?raw';
import archive from 'lucide-static/icons/archive.svg?raw';
import banknoteArrowDown from 'lucide-static/icons/banknote-arrow-down.svg?raw';
import bell from 'lucide-static/icons/bell.svg?raw';
import bookOpenText from 'lucide-static/icons/book-open-text.svg?raw';
import calendarClock from 'lucide-static/icons/calendar-clock.svg?raw';
import chartLine from 'lucide-static/icons/chart-line.svg?raw';
import check from 'lucide-static/icons/check.svg?raw';
import chevronRight from 'lucide-static/icons/chevron-right.svg?raw';
import circleCheck from 'lucide-static/icons/circle-check.svg?raw';
import circleX from 'lucide-static/icons/circle-x.svg?raw';
import codeXml from 'lucide-static/icons/code-xml.svg?raw';
import columns2 from 'lucide-static/icons/columns-2.svg?raw';
import copy from 'lucide-static/icons/copy.svg?raw';
import download from 'lucide-static/icons/download.svg?raw';
import externalLink from 'lucide-static/icons/external-link.svg?raw';
import file from 'lucide-static/icons/file.svg?raw';
import filePlus from 'lucide-static/icons/file-plus.svg?raw';
import folder from 'lucide-static/icons/folder.svg?raw';
import folderKanban from 'lucide-static/icons/folder-kanban.svg?raw';
import folderOpen from 'lucide-static/icons/folder-open.svg?raw';
import folderPlus from 'lucide-static/icons/folder-plus.svg?raw';
import gitFork from 'lucide-static/icons/git-fork.svg?raw';
import history from 'lucide-static/icons/history.svg?raw';
import hourglass from 'lucide-static/icons/hourglass.svg?raw';
import house from 'lucide-static/icons/house.svg?raw';
import info from 'lucide-static/icons/info.svg?raw';
import layers from 'lucide-static/icons/layers.svg?raw';
import maximize from 'lucide-static/icons/maximize.svg?raw';
import pencil from 'lucide-static/icons/pencil.svg?raw';
import plus from 'lucide-static/icons/plus.svg?raw';
import radar from 'lucide-static/icons/radar.svg?raw';
import receiptText from 'lucide-static/icons/receipt-text.svg?raw';
import search from 'lucide-static/icons/search.svg?raw';
import settings from 'lucide-static/icons/settings.svg?raw';
import square from 'lucide-static/icons/square.svg?raw';
import star from 'lucide-static/icons/star.svg?raw';
import squareTerminal from 'lucide-static/icons/square-terminal.svg?raw';
import trash2 from 'lucide-static/icons/trash-2.svg?raw';
import trendingDown from 'lucide-static/icons/trending-down.svg?raw';
import triangleAlert from 'lucide-static/icons/triangle-alert.svg?raw';
import undo2 from 'lucide-static/icons/undo-2.svg?raw';
import unlink from 'lucide-static/icons/unlink.svg?raw';
import upload from 'lucide-static/icons/upload.svg?raw';
import volume2 from 'lucide-static/icons/volume-2.svg?raw';
import wallet from 'lucide-static/icons/wallet.svg?raw';
import x from 'lucide-static/icons/x.svg?raw';
import notebookPen from 'lucide-static/icons/notebook-pen.svg?raw';
import panelsTopLeft from 'lucide-static/icons/panels-top-left.svg?raw';
import zap from 'lucide-static/icons/zap.svg?raw';

const ICONS = {
  'alarm-clock': alarmClock,
  archive,
  'banknote-arrow-down': banknoteArrowDown,
  bell,
  'book-open-text': bookOpenText,
  'calendar-clock': calendarClock,
  'chart-line': chartLine,
  check,
  'chevron-right': chevronRight,
  'circle-check': circleCheck,
  'circle-x': circleX,
  'code-xml': codeXml,
  'columns-2': columns2,
  copy,
  download,
  'external-link': externalLink,
  file,
  'file-plus': filePlus,
  folder,
  'folder-kanban': folderKanban,
  'folder-open': folderOpen,
  'folder-plus': folderPlus,
  'git-fork': gitFork,
  history,
  hourglass,
  house,
  info,
  layers,
  maximize,
  pencil,
  plus,
  radar,
  'receipt-text': receiptText,
  search,
  settings,
  square,
  'square-terminal': squareTerminal,
  star,
  'trash-2': trash2,
  'trending-down': trendingDown,
  'triangle-alert': triangleAlert,
  'undo-2': undo2,
  unlink,
  upload,
  'volume-2': volume2,
  wallet,
  x,
  'notebook-pen': notebookPen,
  'panels-top-left': panelsTopLeft,
  zap
};

export type IconName = keyof typeof ICONS;

/** Ícone pronto para um texto HTML. É só decoração: o nome da ação vem sempre do texto ao lado ou do aria-label. */
export function iconHtml(name: IconName, size = 16): string {
  const shapes = ICONS[name].slice(ICONS[name].indexOf('>', ICONS[name].indexOf('<svg')) + 1);
  return `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${shapes}`;
}

export function icon(name: IconName, size = 16): Element {
  const template = document.createElement('template');
  template.innerHTML = iconHtml(name, size);
  return template.content.firstElementChild!;
}

/** Ícone para os títulos escritos no HTML das páginas: <app-icon name="radar" size="24"></app-icon>. */
class AppIcon extends HTMLElement {
  connectedCallback() {
    this.replaceChildren(icon(this.getAttribute('name') as IconName, Number(this.getAttribute('size') ?? 16)));
  }
}
customElements.define('app-icon', AppIcon);
