# 🤖 AGENTS.md — Diretrizes de Contribuição e Engenharia (Antigravity & Codex)

Este documento estabelece as regras mandatórias, convenções de arquitetura e o fluxo de colaboração em par para qualquer agente de IA (**Codex**, **Antigravity** e demais assistentes) que contribua com a base de código do **Aetheria Online**.

---

## 🛑 1. Regras Mandatórias Globais

Todos os agentes de IA que atuarem neste repositório **DEVEM** respeitar as seguintes diretrizes:

1. **Idioma Oficial:** Responda e documente sempre em **Português Brasileiro**.
2. **Prioridade no Planejamento:** O planejamento e a compreensão da arquitetura vêm primeiro; a execução de código é apenas o resultado final.
3. **Explicação Prévia Obrigatória:** É expressamente **proibido modificar qualquer arquivo** sem antes explicar brevemente ao usuário o que será feito e qual o motivo.
4. **Verificação de Saúde:** Antes de considerar qualquer entrega concluída, o agente deve garantir que:
   - A suíte de testes passa com sucesso: `pnpm test`
   - A checagem de tipos estritos do TypeScript não acusa nenhum erro: `pnpm --filter @aetheria/client exec tsc --noEmit` e `pnpm --filter @aetheria/server exec tsc --noEmit`
5. **Anonimato Obrigatório de Assets (Proibição de Menção a Autores Terceiros):**
   - É expressamente proibido citar ou creditar o nome de autores, artistas terceiros, pseudônimos, e-mails, links de Patreon, redes sociais ou contatos externos das sprites e pacotes de assets do jogo.
   - Os termos de uso dos assets (`Terms.txt`) dispensam formalmente qualquer atribuição (*"It is not necessary to credit the author for any use of the arts"*).
   - Todos os arquivos de configuração/manifesto (`manifest.json`), notas do Obsidian, arquivos de código-fonte, devlogs e mensagens de commit no GitHub devem manter anonimato absoluto quanto à autoria externa dos assets.

---

## 🤝 2. Fluxo de Trabalho em Par (Fluxo 2: Antigravity + Codex)

Para maximizar a produtividade e evitar conflitos entre múltiplos assistentes:

```mermaid
flowchart TD
    User["👤 Usuário"] --> Req["Nova Ideia / Feature de MVP"]
    Req --> Plan["🧠 Antigravity (Arquiteto)"]
    Plan --> Obs["📝 Documentação e Diagramas no Obsidian"]
    Obs --> Exec["⚡ Codex (Desenvolvedor Executor)"]
    Exec --> Code["💻 Implementação nas pastas apps/ ou packages/"]
    Code --> Review["🔍 Antigravity (Revisor & Integrador)"]
    Review --> Test["🧪 Validação de Testes e Tipos (Vitest & tsc)"]
    Test --> Commit["📦 Commit na branch 'release'"]
    Commit --> Promo["🚀 Promoção aprovada para branch 'beta'"]
```

- **Antigravity (Arquiteto / Integrador):**
  - Conduz o planejamento estrutural e desenha os diagramas de fluxo.
  - Registra as decisões e atualiza a base de conhecimento no **Obsidian**.
  - Valida a integração com o Colyseus, PostgreSQL e executa a suíte de testes.
  - Gerencia as branches no Git (`release` -> `beta` -> `main`).
- **Codex (Desenvolvedor / Pair Programmer):**
  - Implementa componentes de interface em React/Tailwind ou funções de jogo em TypeScript.
  - Cria novas lógicas de itens, nós de coleta e helpers no `@aetheria/shared`.
  - Refatora códigos seguindo o plano arquitetural desenhado nas notas do Obsidian.

### 🎭 2.1 Tríade de Agentes Especializados (Pipeline Automatizado)

Para maximizar a produtividade e a qualidade em novas features, o projeto opera com 3 subagentes pré-configurados:

1. **`aetheria-po` (Product Owner & Game Designer):**
   - Traduz intenções em especificações de gameplay balanceadas.
   - Consulta e atualiza o cofre do Obsidian (`C:\Dev\Projeto RPG\projeto RPG`).
   - Define os critérios de aceitação e parâmetros numéricos de cada entrega.
2. **`aetheria-artist` (Artista Técnico & Pixel Art):**
   - Cria e padroniza spritesheets, direções (Norte, Sul, Leste/Oeste), âncoras/pivôs nos pés (`0.5, 0.75`) e taxas de FPS.
   - Opera via PixelLab MCP, SpriteCook MCP e scripts em `scripts/`.
   - Valida visualmente cada asset nos laboratórios HTML (`warrior-lab.html`, `brumavale-study.html`) antes da integração.
3. **`aetheria-engineer` (Engenheiro de Mecânicas Fullstack):**
   - Constrói a lógica com autoridade de servidor no Colyseus (`WorldRoom`) e schemas Zod no `@aetheria/shared`.
   - Implementa a física de colisão com deslizamento de eixos (*wall sliding*) e profundidade visual (*Y-sorting*).
   - Valida obrigatoriamente a integridade de tipos (`tsc --noEmit`) e a suíte de testes Vitest (`pnpm test`).

---

## 🌿 3. Estratégia Estrita de Branches no Git

O repositório adota um fluxo de três camadas bem definidas:

1. **`release` (Branch Ativa de Desenvolvimento):**
   - **Toda nova codificação de MVP deve ser feita e comitada nesta branch.**
   - Nunca comite diretamente em `beta` ou `main`.
2. **`beta` (Ambiente de Homologação e Testes):**
   - Recebe código exclusivamente vindo de `release` via *fast-forward merge* após aprovação expressa do usuário.
   - Sincronizada com o repositório remoto no GitHub (`origin/beta`).
3. **`main` (Produção Final):**
   - Versão de produção consolidada e otimizada. Só recebe código testado e validado em `beta`.

---

## 🏛️ 4. Padrões de Arquitetura

- **Monorepo com pnpm Workspaces:**
  - `apps/client`: Phaser 3.90+ (WebGL pixel art) + React 19 + Tailwind CSS v4.
  - `apps/server`: Servidor autoritativo Colyseus 0.17 + Express + Prisma 7.
  - `packages/shared`: Pacote compartilhado contendo tipos, constantes, dados de gameplay e schemas Zod 4.
- **Autoridade Total do Servidor (Authoritative Server):**
  - O cliente **nunca** decide o resultado de combates, danos, criação de itens ou concessão de XP.
  - O cliente apenas envia intenções de ação (mensagens WebSocket como `attack`, `craft`, `gather`) e o servidor Colyseus (`WorldRoom`) valida distância, recursos e tempo de recarga (*cooldown*).
- **Banco de Dados Local:**
  - Utiliza PostgreSQL portátil local via `embedded-postgres`.
  - O comando `pnpm dev` inicia automaticamente o banco de dados antes dos servidores e remove locks órfãos (`postmaster.pid`).

---

## 🧠 5. Base de Conhecimento Compartilhada no Obsidian

Toda a especificação do projeto, decisões de design e regras detalhadas estão registradas no cofre do Obsidian localizado em:  
📂 **`C:\Dev\Projeto RPG\projeto RPG`**

Consulte as notas antes de iniciar grandes mudanças:
- `00 - 🌟 Índice Geral - Aetheria Online.md`
- `01 - 🏗️ Arquitetura e Engenharia do Sistema.md`
- `02 - 🌾 Mecânicas de Gameplay, Recursos e Fazenda.md`
- `03 - 🔨 Sistema de Artesanato e Forja.md`
- `04 - ⚔️ Sistema de Combate, Slimes e Habilidades.md`
- `05 - 🧙 NPCs, Diálogos e Narrativa de Brumavale.md`
- `06 - 🎒 Interface de Usuário (HUD), Hotbar e Controles.md`
- `07 - 🎨 Arte, Sprites e Assets de Brumavale.md`
- `08 - 🚀 Versionamento, Branches e Changelog.md`
- `09 - 📜 Sistema de Quests e Missões.md`
- `10 - 🎨 Direção de Arte e Cenografia de Brumavale.md`
- `11 - 🤖 Integração MCP PixelLab (Geração de Personagens e Habilidades).md`
- `12 - 🗺️ Proposta de Evolução — Funcionalidades Essenciais de MMORPG.md`
- `13 - 🖼️ Linha do Tempo da Evolução Visual e Gráfica.md`
- `14 - 📦 Catálogo Geral de Assets — Brumavale.md`

---

## 🛠️ 6. Comandos Essenciais

```bash
# Iniciar o ambiente completo de desenvolvimento (PostgreSQL + Server + Client)
pnpm dev

# Executar todos os testes automatizados
pnpm test

# Verificação estrita de tipagem (Typecheck)
pnpm --filter @aetheria/client exec tsc --noEmit
pnpm --filter @aetheria/server exec tsc --noEmit

# Gerenciamento do banco de dados portátil
pnpm db:status
pnpm db:up
pnpm db:down
```

