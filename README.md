# MugenOs (無限)

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Version](https://img.shields.io/badge/version-0.1.0-green.svg)
![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue.svg)
![Status](https://img.shields.io/badge/status-Em%20Desenvolvimento-orange.svg)

**Um sistema infinito para a sua organização pessoal.**

O MugenOs é um aplicativo para Windows que reúne seus projetos, seus arquivos de texto, suas finanças, seus prazos e pendências, um despertador e um terminal PowerShell na mesma janela. Ele roda inteiro no seu computador: não tem servidor, não pede login e funciona sem internet. Só a atualização e a cópia do backup no GitHub, que é opcional, usam a rede.

## ✨ Módulos

| Módulo | Situação | O que faz |
| :--- | :--- | :--- |
| 📁 **Projetos** | ✅ Funcional | Cadastra, edita e apaga projetos com tipo, prazo e etapas, e mostra o progresso de cada um. |
| 📝 **Editor** | ✅ Funcional | Cria, edita, exporta e apaga arquivos `.md`, com o resultado formatado e o terminal na mesma tela. |
| 💻 **Terminal** | ✅ Funcional | O PowerShell do seu computador, em abas, dentro do app. |
| 💸 **Finanças** | ✅ Funcional | Mostra o saldo dos próximos 30 dias e o dia mais apertado, com contas fixas, dívidas e lançamento rápido. |
| 📡 **Radar** | ✅ Funcional | Reúne em três colunas o que vence, o que depende de outra pessoa e o que você decidiu e não executou. Substitui o antigo Compromissos. |
| ⏰ **Despertador** | ✅ Funcional | Alarmes com dias da semana, som que sobe aos poucos e um relógio em tela cheia. |

## 📝 Editor

Os arquivos abrem travados e já formatados. **Editar** libera o texto, que é salvo sozinho enquanto você digita, e **Concluir** trava de novo.

- **Pastas:** a **Raiz** guarda o que não está em nenhuma pasta. Clique para expandir ou recolher. O **+** ao lado da pasta cria um `.md` dentro dela, e os botões que aparecem com o mouse criam uma subpasta ou mudam o nome. Arraste arquivos e pastas para mudar de lugar.
- **Botão direito:** abre, edita, copia, exporta, move, renomeia ou apaga o item. Em uma pasta, cria ou importa ali dentro.
- **Importar:** traz arquivos `.md` do computador, pelo botão ou soltando-os na lista. Os originais não mudam.
- **Divisão da tela:** os três botões à direita mostram uma tela só, o texto com o resultado ao lado, ou os dois com o PowerShell embaixo. As divisórias podem ser arrastadas.
- **Copiar:** um clique leva o texto do arquivo aberto para a área de transferência.
- **Exportar:** `.md` e `.pdf` salvam direto na pasta Downloads, sem escrever por cima do que já existe.
- **Apagar:** pela lixeira ao lado de cada arquivo ou pasta, pela tecla Delete ou pelo botão no topo, sempre com confirmação.

Tags HTML escritas em um arquivo aparecem como texto e nunca são executadas. Links abrem no seu navegador.

## 💻 Terminal

O terminal abre o PowerShell de verdade, na sua pasta de usuário. Se o PowerShell 7 estiver instalado, ele é usado; senão, entra o que já vem com o Windows.

- **Abas:** dá para manter até 20 terminais abertos ao mesmo tempo.
- **Continua rodando:** ao ir para Projetos ou para o Editor e voltar, os comandos seguem de onde estavam. Fechar o app encerra todos.
- **Copiar e colar:** Ctrl+C copia quando há texto selecionado e interrompe o comando quando não há. Ctrl+V cola.

O terminal só existe no app. No navegador, a página mostra um aviso, porque um site não pode executar comandos no seu computador.

## 💸 Finanças

Uma tela só, sem gráficos nem relatórios.

- **Resumo:** saldo hoje, saldo em 30 dias e o menor saldo do período com a data, em vermelho quando fica negativo. Em **Editar saldo**, você informa quanto tem agora.
- **Lançamento rápido:** digite o valor e aperte Enter. Até a data de hoje, o lançamento já conta como pago ou recebido. Com data futura, entra como previsto.
- **Próximos 30 dias:** entradas e saídas em ordem de data, com o saldo acumulado ao lado de cada uma. As fixas em aberto entram sozinhas, e o que está atrasado conta como se fosse hoje. Em **Lançamentos anteriores** ficam os dos outros dias, para desfazer ou apagar.
- **Fixas e dívidas:** o que se repete todo mês, como a luz e o salário. As saídas têm seis categorias. **Marcar pago** ou **Marcar recebido** lança no fluxo com a data de hoje.

## 📡 Radar

Três colunas, sem agenda, sem horário e sem notificação.

- **Vence:** prazos com data. Ficam amarelos quando faltam 7 dias ou menos e vermelhos quando faltam 2 ou já venceram.
- **Espera:** o que depende de outra pessoa, com quem é, há quantos dias você espera e o último contato.
- **Decidi e não executei:** decisões com o próximo passo. Sem próximo passo, o item fica vermelho.

**Concluir** remove o item, e o aviso que aparece deixa desfazer por 8 segundos.

### Ctrl+K e o ícone ao lado do relógio

- **Ctrl+K** abre um campo só, em qualquer tela do app. Ele procura em todos os módulos e cria lançamentos, prazos e notas: `45 mercado` lança uma saída, `+1500 cliente` lança uma entrada e `Renovar domínio 10/01` cria um prazo.
- **O X da janela só esconde o app.** Ele continua no ícone ao lado do relógio do Windows, com os alarmes e o backup das 23h funcionando. Um clique no ícone abre a janela, e o botão direito tem **Fechar**, que encerra de verdade.
- **Iniciar com o Windows** fica em Configurações e vem desligado.

## ⏰ Despertador

- **Alarmes:** hora, nome, dias da semana, som e volume. Sem nenhum dia marcado, o alarme é único e desliga depois de tocar. **N** cria um alarme.
- **Quando toca:** o app precisa estar aberto, mesmo que só no ícone ao lado do relógio, e o computador, acordado. O app vem para a frente em tela cheia, e o som sobe durante 15 segundos. Com até 10 minutos de atraso, o alarme ainda toca. Depois disso, o app só avisa que ele não tocou.
- **Tela cheia:** **F** abre, e **Esc** sai. Enquanto ela está aberta, o app pede ao Windows para não apagar a tela nem dormir. A passagem muda a cada hora e só aparece com **Relógio e passagem** ligado em Configurações.
- **Adiar:** **+10 min**, **+30 min** e **+1h** mudam só aquele toque. Antes da hora, os botões valem para o próximo alarme, que aparece escrito acima deles.

## 💾 Seus dados e backup

Projetos, Editor, Finanças, Radar e Despertador guardam tudo em um banco SQLite só, neste arquivo:

```
%APPDATA%\io.github.mbispo22.mugenos\mugenos.db
```

Para chegar nele, aperte Win+R, cole `%APPDATA%\io.github.mbispo22.mugenos` e aperte Enter.

- **Fazer backup:** clique na engrenagem do cabeçalho e em **Fazer backup agora**. O app salva um zip em `Documentos\MugenOs Backups`, sem precisar fechar nada. O zip não tem senha.
- **Duas vias:** com um repositório privado seu conectado na mesma tela, separado deste, todo backup vai também para o GitHub. O app recusa um repositório público. O token fica no Gerenciador de Credenciais do Windows, fora do banco e do zip.
- **Sozinho às 23h:** com o app aberto, o backup é feito sem pedir nada. Se o envio para o GitHub falhar, o app avisa, e o zip continua no computador.
- **Aviso ao abrir:** sem backup completo de ontem nem de hoje, o app oferece fazer na hora. Você pode ignorar, e ele só volta a avisar no dia seguinte.
- **Restaurar:** na mesma tela, escolha um backup do computador, do GitHub ou outro zip. O app guarda os dados atuais em mais um zip, troca tudo e abre de novo.
- **Sem o app:** o zip contém só o `mugenos.db`. Com o MugenOs fechado, dá para colocar esse arquivo no lugar do atual.
- **Atualizar o app** não mexe no banco. Ao **desinstalar**, a opção de apagar os dados do aplicativo apaga o banco também.

## 🔄 De site para aplicativo

O MugenOs começou como um site. O plano antigo era completá-lo com um servidor em C, PostgreSQL, MinIO e Docker, mas nada disso chegou a ser feito.

O plano agora é outro: um aplicativo de Windows feito com [Tauri](https://v2.tauri.app).

- **Sem servidor:** o MugenOs é de uso pessoal, então os dados ficam em um arquivo no seu computador, sem hospedagem.
- **Acesso ao computador:** um app consegue abrir o PowerShell, e um site não.
- **Mesmas telas:** a interface em TypeScript foi aproveitada, porque o Tauri mostra páginas web dentro de uma janela do Windows.
- **Instalador leve:** cerca de 2 MB, já que o app usa o WebView2 do próprio Windows.

## 🏗️ Como funciona

```
┌──────────────────── MugenOs (app Tauri) ────────────────────┐
│                                                             │
│   Interface                           Parte nativa          │
│   TypeScript + Web Components  ◄───►  Rust                  │
│        │                                │                   │
└────────┼────────────────────────────────┼───────────────────┘
         ▼                                ▼
   Banco SQLite                       PowerShell
   (projetos, arquivos,               (terminais abertos)
   finanças, radar e alarmes)
```

| Parte | Tecnologia |
| :--- | :--- |
| **App** | Tauri 2 (Rust) |
| **Interface** | HTML, CSS, TypeScript e Web Components, sem framework |
| **Editor** | CodeMirror para o texto e markdown-it para o resultado |
| **Terminal** | xterm.js na tela e portable-pty no Rust |
| **Dados** | SQLite, pelo plugin oficial de SQL do Tauri |
| **Build** | Vite |

A interface e o PowerShell conversam só por dentro do app, sem abrir nenhuma porta de rede.

## 📦 Instalar

1. No GitHub, abra **Actions > App Windows** e entre na execução mais recente que passou.
2. No fim da página, baixe **MugenOs-instalador**.
3. Extraia o zip e abra o `.exe`.

O Windows pode mostrar um aviso, porque o instalador ainda não tem assinatura digital.

Os dados ficam só no app. No navegador, as telas abrem, mas nada é salvo.

## ⚙️ Desenvolver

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

## 🚀 Próximos passos

- [x] Interface em Vite e TypeScript
- [x] Novo visual escuro
- [x] App para Windows em Tauri
- [x] Terminal PowerShell dentro do app
- [x] Editar, apagar e marcar etapas em Projetos
- [x] Salvar de verdade os arquivos do Editor
- [x] Módulo Finanças
- [x] Módulo Radar, no lugar de Compromissos
- [x] Módulo Despertador
- [x] Banco SQLite único para todos os módulos
- [x] Editor de Markdown com divisão da tela, exportação e terminal
- [x] Backup em zip e restauração
- [x] Cópia do backup em um repositório privado do GitHub
- [x] Backup automático às 23h e aviso ao abrir

## ⛩️ Filosofia

> "無限" - Sem limites para a sua organização pessoal.

---

**Desenvolvido com ❤️ por [mbispo22](https://github.com/mbispo22)**
