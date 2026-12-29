// Conta os segundos fora da página: com a janela minimizada, o navegador atrasa os relógios dela, mas não este.
setInterval(() => postMessage(null), 1000);
