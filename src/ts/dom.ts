import { icon, type IconName } from './icons.ts';

/** Cria um elemento. Textos entram como texto, nunca como HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
}

export function button(text: string, onClick: () => unknown, className = 'btn btn-small', iconName?: IconName): HTMLButtonElement {
  const element = el('button', className, ...(iconName ? [icon(iconName, 15)] : []), text);
  element.type = 'button';
  element.addEventListener('click', once(onClick));
  return element;
}

/** Botão Apagar que pede confirmação no próprio lugar, porque apagar não tem volta. */
export function deleteButton(onConfirm: () => unknown): HTMLElement {
  const group = el('span', 'actions');
  const ask = button('Apagar', () => {
    const cancel = button('Cancelar', () => {
      group.replaceChildren(ask);
      ask.focus();
    });
    group.replaceChildren(button('Sim, apagar', onConfirm, 'btn btn-small btn-danger', 'trash-2'), cancel);
    cancel.focus();
  }, 'btn btn-small btn-quiet', 'trash-2');
  group.append(ask);
  return group;
}

/** Ignora uma nova chamada enquanto a anterior não termina, para um clique duplo não gravar em dobro. */
export function once(action: () => unknown): () => Promise<void> {
  let running = false;
  return async () => {
    if (running) return;
    running = true;
    try {
      await action();
    } finally {
      running = false;
    }
  };
}

export function onSubmit(form: HTMLFormElement, action: () => unknown) {
  const run = once(action);
  form.addEventListener('submit', event => {
    event.preventDefault();
    void run();
  });
}

/** Atalhos de uma tecla só, que não valem enquanto a pessoa digita. */
export function onShortcut(actions: Record<string, () => unknown>) {
  window.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    const target = event.composedPath()[0];
    if (target instanceof Element && target.closest('input:not([type=checkbox], [type=range]), textarea, select, [contenteditable]')) return;
    const action = actions[event.key.toUpperCase()];
    if (!action) return;
    event.preventDefault(); // A letra não pode cair no campo que o atalho abre
    action();
  });
}

/**
 * Atende um pedido que veio no endereço, como Project.html#novo, e o limpa para poder ser repetido.
 * `action` recebe o que o padrão captura e devolve false quando o pedido não é para ela.
 */
export function onHash(pattern: RegExp, action: (value: string) => unknown) {
  const run = () => {
    const match = location.hash.match(pattern);
    if (match && action(decodeURIComponent(match[1] ?? '')) !== false) history.replaceState(null, '', location.pathname);
  };
  run();
  window.addEventListener('hashchange', run);
}

/**
 * Mostra o item que outra tela pediu, como em Radar.html#item-<id>. O item precisa ter `data-id`.
 * `prepare` roda antes, para abrir uma lista recolhida.
 */
export function revealFromHash(root: ParentNode, prepare?: (id: string) => void) {
  onHash(/^#item-(.+)$/, id => {
    prepare?.(id);
    const item = root.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
    if (!item) return false;
    requestAnimationFrame(() => {
      item.scrollIntoView({ block: 'center' });
      item.animate([{ backgroundColor: 'rgba(255, 255, 255, 0.18)' }, {}], { duration: 2000, easing: 'ease-out' });
    });
  });
}

/** Janela por cima da tela. Esc fecha, e ela some do documento ao fechar. */
export function openDialog(root: ParentNode, title: string, ...content: (Node | string)[]): HTMLDialogElement {
  const dialog = el('dialog', 'floating', el('h2', '', title), ...content);
  dialog.setAttribute('aria-label', title);
  dialog.addEventListener('close', () => dialog.remove());
  root.append(dialog);
  dialog.showModal();
  return dialog;
}

let lastSave: Promise<unknown> = Promise.resolve();

/**
 * Grava e avisa se falhar. Devolve false para o formulário manter o que foi digitado.
 * As gravações entram em fila, porque cada uma parte do resultado da anterior.
 */
export async function trySave(save: () => Promise<unknown>): Promise<boolean> {
  const current = lastSave.then(save);
  lastSave = current.catch(() => {});
  try {
    await current;
    return true;
  } catch (error) {
    console.error(error);
    window.notifications?.show('Não foi possível salvar', 'error');
    return false;
  }
}
