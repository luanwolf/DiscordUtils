<div align="center">
  <img alt="Vencord" src="https://img.shields.io/badge/Vencord-plugin-5865F2?style=flat-square&logo=discord&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Windows" src="https://img.shields.io/badge/Windows-10%2F11-0078D4?style=flat-square&logo=windows&logoColor=white" />
</div>

# DiscordUtils

Plugin pro [Vencord](https://github.com/Vendicated/Vencord) com três atalhos na barra de servidores:

| Botão | O que faz |
|-------|-----------|
| **Sino** | Silencia notificações de servidores (com exceções) |
| **Check** | Marca notificações de servidores como lidas (não mexe em DMs) |
| **Estrela** | Favoritos de canais de voz |

![Botões do DiscordUtils na barra de servidores](docs/botoes-discordutils.png)

O Discord só permite uma conexão de voz por conta. O plugin troca de canal rápido; não mantém várias conexões abertas ao mesmo tempo.

## Requisitos

| Item | Detalhe |
|------|---------|
| Sistema | Windows 10 ou 11 |
| Discord | Cliente desktop (não funciona no navegador) |
| Internet | Necessária na primeira instalação (clone, dependências, build) |
| winget | Já vem no Windows recente. Usado só se faltar Git, Node.js ou o Vencord |

O script de instalação instala automaticamente, se precisar:

- **Git** — para clonar o Vencord
- **Node.js LTS** — runtime do build
- **pnpm** — gerenciador de pacotes do Vencord

Se o Vencord já estiver no PC, o script só copia o plugin, recompila e injeta. Nesse caso Git e Node precisam existir se o Vencord ainda não tiver `node_modules` ou se o `pnpm` não estiver no PATH.

---

## Instalação rápida (recomendada)

1. Baixe ou clone este repositório.
2. Feche o Discord por completo (bandeja do sistema também).
3. Abra a pasta do projeto e execute **`install.bat`**.
4. Se o PowerShell pedir permissão de execução, confirme. O `.bat` já chama o script com `-ExecutionPolicy Bypass`.
5. Aguarde: o script procura o Vencord, copia o plugin, roda `pnpm build` e abre o instalador (`pnpm inject`).
6. No menu do instalador, escolha a instalação do Discord que você usa (Stable, PTB ou Canary).
7. Abra o Discord e ative o plugin (veja [Ativar o plugin](#ativar-o-plugin)).

### O que o `install.bat` faz

1. Procura o Vencord em pastas comuns (`%USERPROFILE%\Vencord`, Documents, Desktop, Downloads, `source\repos`, `Github`, e uma busca até profundidade 3).
2. Se não achar, instala Git / Node / pnpm pelo winget (quando faltar) e clona o Vencord em `%USERPROFILE%\Vencord`.
3. Copia `multiVoice\index.tsx` para `src\userplugins\multiVoice` dentro do Vencord.
4. Roda `pnpm install` (se ainda não houver `node_modules`), `pnpm build` e `pnpm inject`.

---

## Instalação manual

Use isto se preferir não rodar o script, ou se o Windows não tiver winget.

### 1. Instalar o Vencord (se ainda não tiver)

Siga o guia oficial: [https://vencord.dev/download/](https://vencord.dev/download/)  
Ou, pelo terminal:

```powershell
git clone https://github.com/Vendicated/Vencord.git
cd Vencord
npm install -g pnpm
pnpm install
pnpm build
pnpm inject
```

Feche o Discord antes do `pnpm inject`.

### 2. Copiar o plugin

Na pasta do Vencord:

```text
src\userplugins\multiVoice\index.tsx
```

Crie a pasta `multiVoice` se não existir e copie o arquivo `multiVoice\index.tsx` deste repositório para lá.

### 3. Compilar e injetar de novo

```powershell
cd caminho\para\Vencord
pnpm build
pnpm inject
```

---

## Ativar o plugin

1. Abra o Discord.
2. Vá em **Configurações do usuário** (engrenagem ao lado do seu nome).
3. No menu esquerdo, abra **Vencord** → **Plugins**.
4. Procure **DiscordUtils** e ative.
5. Se o Discord já estava aberto durante o inject, use **Ctrl+R** para recarregar.

![DiscordUtils ativo em Vencord > Plugins](docs/ativar-discordutils.png)

Nas configurações do próprio plugin (ícone de engrenagem ao lado do toggle) você pode mostrar ou ocultar cada botão:

- Favoritos de canais de voz
- Marcar notificações como lidas
- Silenciar notificações dos servidores

---

## Como usar

### Favoritos de voz

1. Clique com o botão direito em um canal de voz (ou palco).
2. Escolha **Favoritar canal de voz**.
3. Na barra de servidores, a **estrela** abre a lista.
4. Clique no canal para entrar; a lixeira remove um item; **Redefinir favoritos** limpa tudo.

Essa opção substitui a de favoritos nativa do Discord no menu de voz. As duas listas são independentes.

### Marcar como lido

O botão com **check** na barra de servidores marca as notificações dos servidores como lidas. DMs e group DMs não são alterados.

### Silenciar servidores

O **sino** abre as opções. Marque os servidores que devem ficar de fora do mute (exceções), depois use **Silenciar servidores**. Enquanto o mute estiver ativo, o ícone fica riscado. **Restaurar configurações anteriores** devolve o estado de mute de cada servidor como estava.

---

## Atualizar o plugin

Copie de novo o `index.tsx` (ou rode o `install.bat` outra vez), depois:

```powershell
cd caminho\para\Vencord
pnpm build
pnpm inject
```

Reinicie ou recarregue o Discord (**Ctrl+R**).

---

## Problemas comuns

**`winget nao encontrado`**  
Instale [Git](https://git-scm.com/), [Node.js LTS](https://nodejs.org/) e o pnpm (`npm install -g pnpm`) na mão, clone o Vencord e rode o script de novo — ou use a [instalação manual](#instalação-manual).

**O build falhou**  
Confira a mensagem no terminal. Em geral falta dependência (`pnpm install` na pasta do Vencord) ou a versão do Node é muito antiga. Use Node LTS.

**A injeção falhou**  
Feche o Discord por completo (incluindo o ícone na bandeja) e rode `pnpm inject` de novo, ou execute o `install.bat` outra vez.

**Não aparece DiscordUtils na lista de plugins**  
Confirme que o arquivo está em `Vencord\src\userplugins\multiVoice\index.tsx`, que o build terminou sem erro e que você injetou na mesma instalação do Discord que está aberta.

**Plugin não funciona depois de atualizar o Discord**  
Atualizações do Discord às vezes pedem reinjetar o Vencord: `pnpm inject` na pasta do Vencord.

---

## Estrutura do repositório

```text
MultipleVoiceChats-Discord/
├── docs/                # Screenshots do README
├── install.bat          # Atalho para o PowerShell
├── install.ps1          # Instalação automática
├── multiVoice/
│   └── index.tsx        # Código do plugin DiscordUtils
└── README.md
```

Autor do plugin: **Heyash**.
