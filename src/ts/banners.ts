/** Empilha os avisos fixos no canto da tela, para um não cobrir o outro. */
export function showBanner(banner: HTMLElement) {
  let stack = document.querySelector('.banner-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.className = 'banner-stack';
    document.body.append(stack);
  }
  stack.append(banner);
}
