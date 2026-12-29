/** Cria um elemento. Textos entram como texto, nunca como HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
}

export function button(text: string, onClick: () => void, className = 'btn btn-small'): HTMLButtonElement {
  const element = el('button', className, text);
  element.type = 'button';
  element.addEventListener('click', onClick);
  return element;
}

/** Botão Apagar que pede confirmação no próprio lugar, porque apagar não tem volta. */
export function deleteButton(onConfirm: () => void): HTMLElement {
  const group = el('span', 'actions');
  const ask = button('Apagar', () => {
    const cancel = button('Cancelar', () => {
      group.replaceChildren(ask);
      ask.focus();
    });
    group.replaceChildren(button('Sim, apagar', onConfirm, 'btn btn-small btn-danger'), cancel);
    cancel.focus();
  }, 'btn btn-small btn-danger');
  group.append(ask);
  return group;
}

let saving = false;

/**
 * Grava e avisa se falhar. Devolve false para o formulário manter o que foi digitado.
 * Um segundo clique antes de a gravação terminar é ignorado, para não gravar em dobro.
 */
export async function trySave(save: () => Promise<unknown>): Promise<boolean> {
  if (saving) return false;
  saving = true;
  try {
    await save();
    return true;
  } catch (error) {
    console.error(error);
    window.notifications?.show('Não foi possível salvar', 'error');
    return false;
  } finally {
    saving = false;
  }
}
