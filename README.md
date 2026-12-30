# MugenOs (無限)

[![Versão](https://img.shields.io/github/v/release/mbispo22/MugenOs?label=vers%C3%A3o&color=white&labelColor=black)](https://github.com/mbispo22/MugenOs/releases/latest)
![Windows](https://img.shields.io/badge/Windows-10%20e%2011-white?labelColor=black)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-white?labelColor=black)](LICENSE)

**Um sistema infinito para a sua organização pessoal.**

O MugenOs é um aplicativo para Windows que reúne projetos, arquivos de texto, finanças, prazos, um despertador e o PowerShell na mesma janela. Ele roda inteiro no seu computador: não tem servidor, não pede login e funciona sem internet. Só a atualização e a cópia opcional do backup no GitHub usam a rede.

### [⬇ Baixar o MugenOs para Windows](https://github.com/mbispo22/MugenOs/releases/latest/download/MugenOs-setup.exe)

![Página inicial do MugenOs, com uma passagem no meio da galáxia](docs/telas/inicio.webp)

## Instalar

1. Baixe o [MugenOs-setup.exe](https://github.com/mbispo22/MugenOs/releases/latest/download/MugenOs-setup.exe), de cerca de 6 MB.
2. Abra o arquivo e siga a instalação. Ela não pede senha de administrador.
3. Se o Windows mostrar um aviso azul, clique em **Mais informações** e em **Executar assim mesmo**. O aviso aparece porque o instalador ainda não tem um certificado pago.

**Atualizar:** o app procura versões novas ao abrir e de tempos em tempos. Quando encontra uma, mostra o botão **Atualizar**, que baixa, instala e abre o app de novo. Seus dados continuam no lugar.

As versões anteriores e o que mudou em cada uma ficam em [Releases](https://github.com/mbispo22/MugenOs/releases).

## O que tem no app

| Módulo | O que faz |
| :--- | :--- |
| **Página inicial** | Resume saldo, projetos, prazos e pendências, sobre uma galáxia viva. |
| **Projetos** | Cadastra projetos com tipo, prazo e etapas, e mostra o progresso de cada um. |
| **Editor** | Cria, edita e exporta arquivos `.md`, com o resultado formatado ao lado. |
| **Terminal** | O PowerShell do seu computador, em abas, dentro do app. |
| **Finanças** | Mostra o saldo dos próximos 30 dias e o dia mais apertado. |
| **Radar** | Reúne o que vence, o que depende de outra pessoa e o que você decidiu e não executou. |
| **Constância** | Acende uma estrela para cada dia em que você cumpriu um hábito. |
| **Devocional** | Uma leitura por dia, do Evangelho ou de Kardec, com espaço para anotar. |
| **Despertador** | Alarmes por dia da semana e um relógio em tela cheia. |

O visual é preto, branco e cinza. Cor só aparece quando quer dizer algo, como um prazo vencido.

### Página inicial

- **Passagem:** uma passagem de Allan Kardec ou da Bíblia, como você escolher em Configurações, é escrita letra a letra no meio da galáxia e muda cada vez que você volta para a página inicial. São 78 de Kardec e 76 da Bíblia, guardadas no app.
- **Hoje:** o que pede uma ação agora, com o botão que resolve ali mesmo: contas que vencem até amanhã ou estão atrasadas, entradas que já deviam ter chegado, prazos até amanhã e quem está há 7 dias sem contato. Todo botão tem **Desfazer** no aviso que aparece.
- **Resumo:** saldo de hoje e contas a pagar, projetos em andamento, o próximo prazo do Radar e o gráfico do saldo dos próximos 30 dias. Clique em um item para ir direto a ele, ou em um número para abrir o módulo.
- **Atalhos:** **L** lança um valor, **D** abre a nota do dia, **P** abre Projetos, **R** o Radar, **E** o Editor e **T** o Terminal.
- **Configurações:** na engrenagem, dá para escolher de onde vêm as passagens e desligar a passagem, a entrada animada e os efeitos da galáxia.

### Projetos

![Projetos com prazo, etapas e progresso](docs/telas/projetos.webp)

- **Novo projeto:** nome, tipo (Pessoal, Trabalho ou Estudo), datas e, se quiser, uma descrição e as etapas, uma por linha. **Editar** abre a mesma janela, e **Esc** fecha sem salvar.
- **Progresso:** marque as etapas no próprio cartão. Com todas marcadas, o projeto está concluído. Um projeto sem etapas tem o botão **Concluir**.
- **Ordem:** primeiro o prazo mais próximo. Os concluídos ficam recolhidos embaixo da lista.

### Editor

![Editor com o texto em Markdown à esquerda e o resultado à direita](docs/telas/editor.webp)

Os arquivos abrem travados e já formatados. **Editar** libera o texto, que é salvo sozinho enquanto você digita, e **Concluir** trava de novo. Ao voltar de outra tela, o último arquivo aberto continua lá.

- **Nota do dia:** a tecla **D** na página inicial, ou `nota do dia` no Ctrl+K, abre o arquivo de hoje pronto para escrever. Ele fica em `Diário`, na pasta do mês.
- **Pastas:** a **Raiz** guarda o que não está em nenhuma pasta. Clique para expandir ou recolher. O **+** ao lado da pasta cria um `.md` dentro dela, e os botões que aparecem com o mouse criam uma subpasta ou mudam o nome. Arraste arquivos e pastas para mudar de lugar.
- **Botão direito:** abre, edita, copia, exporta, move, renomeia ou apaga o item. Em uma pasta, cria ou importa ali dentro.
- **Importar:** traz arquivos `.md` do computador, pelo botão ou soltando-os na lista. Os originais não mudam.
- **Divisão da tela:** os três botões à direita mostram uma tela só, o texto com o resultado ao lado, ou os dois com o PowerShell embaixo. As divisórias podem ser arrastadas.
- **Copiar:** um clique leva o texto do arquivo aberto para a área de transferência.
- **Exportar:** `.md` e `.pdf` salvam direto na pasta Downloads, sem escrever por cima do que já existe.
- **Apagar:** pela lixeira ao lado de cada arquivo ou pasta, pela tecla Delete ou pelo botão no topo. O item vai para a **Lixeira**, no fim da lista, e dá para restaurar por 30 dias. Depois disso, some de vez.
- **Versões:** o app guarda o texto de antes enquanto você escreve. Em **Versões**, veja como o arquivo estava em cada data e volte para a que quiser. Dos últimos dois dias ficam todas e, dos anteriores, a última de cada dia, até 60 por arquivo.

Tags HTML escritas em um arquivo aparecem como texto e nunca são executadas. Links abrem no seu navegador.

### Terminal

O terminal abre o PowerShell de verdade, na sua pasta de usuário. Se o PowerShell 7 estiver instalado, ele é usado; senão, entra o que já vem com o Windows.

- **Abas:** dá para manter até 20 terminais abertos ao mesmo tempo.
- **Continua rodando:** ao ir para Projetos ou para o Editor e voltar, os comandos seguem de onde estavam. Fechar o app encerra todos.
- **Copiar e colar:** Ctrl+C copia quando há texto selecionado e interrompe o comando quando não há. Ctrl+V cola.

O terminal só existe no app. No navegador, a página mostra um aviso, porque um site não pode executar comandos no seu computador.

### Finanças

![Finanças com o lançamento rápido e os próximos 30 dias](docs/telas/financas.webp)

Uma tela só, sem gráficos nem relatórios.

- **Resumo:** saldo hoje, saldo em 30 dias e o menor saldo do período com a data, em vermelho quando fica negativo. Em **Editar saldo**, você informa quanto tem agora.
- **Lançamento rápido:** digite o valor e aperte Enter. Até a data de hoje, o lançamento já conta como pago ou recebido. Com data futura, entra como previsto.
- **Próximos 30 dias:** entradas e saídas em ordem de data, com o saldo acumulado ao lado de cada uma. As fixas em aberto entram sozinhas, e o que está atrasado conta como se fosse hoje. **Editar** corrige valor, descrição e data de um lançamento.
- **Lançamentos anteriores:** os dos outros dias, separados por mês, com uma busca por descrição ou valor. Dá para editar, desfazer e apagar.
- **Fixas e dívidas:** o que se repete todo mês, como a luz e o salário. As saídas têm seis categorias. **Marcar pago** ou **Marcar recebido** pergunta o valor daquele mês, já preenchido com o de costume, e lança no fluxo com a data de hoje. O valor cadastrado não muda.
- **Parcelas:** em uma dívida parcelada, preencha **Parcelas que faltam**. A lista mostra quantas restam e o mês da última, e a dívida termina sozinha depois dela. Vazio, a conta se repete todo mês.

### Radar

![Radar com as três colunas](docs/telas/radar.webp)

Três colunas, sem agenda, sem horário e sem notificação.

- **Vence:** prazos com data. Ficam amarelos quando faltam 7 dias ou menos e vermelhos quando faltam 2 ou já venceram. Um prazo pode se repetir todo mês ou todo ano, como o IPVA: ao concluir, ele vai para a data seguinte.
- **Espera:** o que depende de outra pessoa, com quem é, há quantos dias você espera e o último contato. **Cobrei** registra o contato de hoje.
- **Decidi e não executei:** decisões com o próximo passo. Sem próximo passo, o item fica vermelho.

**Concluir** remove o item que não se repete, e o aviso que aparece deixa desfazer por 8 segundos.

### Constância

![Constância com um ano de três hábitos](docs/telas/constancia.webp)

Cada hábito tem o ano inteiro na tela, com uma estrela por dia cumprido. Dias seguidos na mesma semana se ligam, como em uma constelação.

- **Feito hoje** acende a estrela do dia. Outro clique desmarca. No Ctrl+K, digite o nome do hábito e aperte Enter.
- **Dia esquecido:** passe o mouse para ver a data e clique para marcar ou desmarcar. Pelo teclado, as setas escolhem o dia, e o Enter marca.
- **Dias seguidos:** a sequência continua valendo durante o dia, até você marcar hoje.
- **Anos anteriores** continuam guardados, e os botões de ano aparecem quando houver mais de um.

### Devocional

- **Leitura do dia:** continua de onde você parou, sem acumular os dias pulados. Uma leitura concluída fica na tela até o dia virar.
- **Trocar leitura:** **Evangelho com Kardec** (O Evangelho segundo o Espiritismo, em 230 leituras), **Os quatro Evangelhos** (um capítulo por dia) ou **O Livro dos Espíritos** (em 222 leituras). Dá para começar em qualquer capítulo, e cada livro lembra onde você parou.
- **Minhas anotações:** ficam em arquivos `.md` na pasta **Devocional** do Editor, e por isso entram na busca do Ctrl+K e no backup.
- **Constância:** concluir uma leitura marca o dia no hábito **Devocional**, criado na primeira vez. Se você apagar esse hábito, ele não volta.
- **Evangelho no Lar:** um roteiro semanal, passo a passo: prece, leitura, comentário, vibrações e prece final. Tem uma leitura só dele, que segue em ordem a cada vez.

### Ctrl+K e o ícone ao lado do relógio

- **Ctrl+K** abre um campo só, em qualquer tela do app. Ele procura em todos os módulos e cria lançamentos, prazos, projetos e notas: `45 mercado` lança uma saída, `+1500 cliente` lança uma entrada e `Renovar domínio 10/01` cria um prazo.
- **Ctrl+Alt+K** abre o mesmo campo em qualquer programa do Windows, por cima do que você estiver usando, e **Esc** volta para onde você estava. É outra combinação porque o Ctrl+K já tem uso em programas como o VS Code. Dá para desligar em Configurações.
- **O X da janela só esconde o app.** Ele continua no ícone ao lado do relógio do Windows, com os alarmes e o backup das 23h funcionando. Um clique no ícone abre a janela, e o botão direito tem **Fechar**, que encerra de verdade.
- **Iniciar com o Windows** fica em Configurações e vem desligado.

### Despertador

![Despertador com um alarme e o próximo toque](docs/telas/despertador.webp)

- **Alarmes:** hora, nome, dias da semana, som e volume. Sem nenhum dia marcado, o alarme é único e desliga depois de tocar. **N** cria um alarme.
- **Quando toca:** o app precisa estar aberto, mesmo que só no ícone ao lado do relógio, e o computador, acordado. O app vem para a frente em tela cheia, e o som sobe durante 15 segundos. Com até 10 minutos de atraso, o alarme ainda toca. Depois disso, o app só avisa que ele não tocou.
- **Tela cheia:** **F** abre, e **Esc** sai. Enquanto ela está aberta, o app pede ao Windows para não apagar a tela nem dormir. A passagem muda a cada hora e some se você desligar **Mostrar passagem** em Configurações.
- **Adiar:** **+10 min**, **+30 min** e **+1h** mudam só aquele toque. Antes da hora, os botões valem para o próximo alarme, que aparece escrito acima deles.

## Seus dados e backup

Projetos, Editor, Finanças, Radar, Constância, Devocional e Despertador guardam tudo em um banco SQLite só, neste arquivo:

```
%APPDATA%\io.github.mbispo22.mugenos\mugenos.db
```

Para chegar nele, aperte Win+R, cole `%APPDATA%\io.github.mbispo22.mugenos` e aperte Enter.

- **Fazer backup:** clique na engrenagem do cabeçalho e em **Fazer backup agora**. O app salva um zip em `Documentos\MugenOs Backups`, sem precisar fechar nada. O zip não tem senha.
- **Duas vias:** com um repositório privado seu conectado na mesma tela, separado deste, todo backup vai também para o GitHub. O app recusa um repositório público. O token fica no Gerenciador de Credenciais do Windows, fora do banco e do zip.
- **Sozinho às 23h:** com o app aberto, o backup é feito sem pedir nada. Se o envio para o GitHub falhar, o app avisa, e o zip continua no computador.
- **Limpeza:** depois de cada backup, ficam os dos últimos 30 dias e o último de cada mês, no computador e no GitHub. Zips com outro nome nunca são apagados.
- **Aviso ao abrir:** sem backup completo de ontem nem de hoje, o app oferece fazer na hora. Você pode ignorar, e ele só volta a avisar no dia seguinte.
- **Restaurar:** na mesma tela, escolha um backup do computador, do GitHub ou outro zip. O app guarda os dados atuais em mais um zip, troca tudo e abre de novo.
- **Sem o app:** o zip contém só o `mugenos.db`. Com o MugenOs fechado, dá para colocar esse arquivo no lugar do atual.
- **Ao desinstalar**, a opção de apagar os dados do aplicativo apaga o banco também.

## Como funciona

| Parte | Tecnologia |
| :--- | :--- |
| **App** | [Tauri 2](https://v2.tauri.app), com a parte nativa em Rust |
| **Interface** | HTML, CSS, TypeScript e Web Components, sem framework |
| **Editor** | CodeMirror para o texto e markdown-it para o resultado |
| **Terminal** | xterm.js na tela e portable-pty no Rust |
| **Dados** | SQLite, pelo plugin oficial de SQL do Tauri |
| **Build** | Vite |

A interface conversa com o banco e com o PowerShell só por dentro do app, sem abrir nenhuma porta de rede. As páginas são mostradas pelo WebView2, que já vem no Windows, e por isso o instalador é pequeno.

## Desenvolver

Você precisa do [Node.js](https://nodejs.org) 22 e dos [pré-requisitos do Tauri](https://v2.tauri.app/start/prerequisites/) (Rust e Microsoft C++ Build Tools).

```bash
git clone https://github.com/mbispo22/MugenOs.git
cd MugenOs
npm install
npm run tauri dev
```

| Comando | O que faz |
| :--- | :--- |
| `npm run tauri dev` | Abre o app em modo de desenvolvimento |
| `npm run tauri build` | Gera o instalador em `src-tauri/target/release/bundle/nsis/` |
| `npm run dev` | Abre só a interface no navegador, em `http://localhost:5173`, sem o terminal e sem salvar dados |
| `npm run build` | Verifica os tipos e gera a interface em `dist/` |
| `npm run preview` | Mostra no navegador a interface gerada |

Para mexer só na interface, basta o Node.js. As tabelas do banco ficam em `src-tauri/src/database.rs`.

### Como sai uma versão nova

Cada mudança no código que entra na `main` vira uma versão, sem passo manual. O GitHub Actions roda os testes, gera o instalador, abre o app em um Windows de verdade e só então publica em [Releases](https://github.com/mbispo22/MugenOs/releases). O número é `0.1.<execução>`, por isso alguns são pulados. Mudanças só em textos `.md` ou em `docs/` não geram versão.

## Licença e créditos

O código do MugenOs usa a licença [MIT](LICENSE).

As passagens de Kardec são de O Livro dos Espíritos e de O Evangelho segundo o Espiritismo, na tradução de Guillon Ribeiro (1875-1943), em domínio público no Brasil. As da Bíblia são da Bíblia Livre, de Diego Santos, Mario Sérgio e Marco Teles, com a licença [Creative Commons Atribuição 3.0 Brasil](https://creativecommons.org/licenses/by/3.0/br/). Os textos do Devocional são das mesmas três obras. Na Bíblia Livre, saíram as notas e os colchetes das palavras acrescentadas pelos tradutores. As licenças dos ícones e da fonte do 無限 estão em `src/img/`.

---

> "無限": sem limites para a sua organização pessoal.

Desenvolvido por [mbispo22](https://github.com/mbispo22)
