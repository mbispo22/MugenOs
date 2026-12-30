// Ctrl+K em qualquer tela. O campo só é carregado no primeiro uso, porque lê os dados de todos os módulos.

export async function openPalette() {
  // Um alarme tocando ou o backup das 23h já ocupam a tela
  if (document.querySelector('alarm-screen, dialog[open], command-palette')) return;
  const { showPalette } = await import('./command-palette.ts');
  showPalette();
}

// Na captura, para o Terminal e o Editor não receberem a tecla antes
window.addEventListener('keydown', event => {
  if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey || event.key.toLowerCase() !== 'k') return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const open = document.querySelector('command-palette');
  if (open) open.remove();
  else if (!event.repeat) void openPalette();
}, true);
