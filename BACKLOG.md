# 📋 BACKLOG.md — Painel de Gestão e Esteira de Desenvolvimento

Este arquivo centraliza o roadmap, backlog de requisitos e o estado atual de entrega do **Aetheria Online**. Ele é gerenciado pela Tríade de Agentes (`aetheria-po`, `aetheria-artist` e `aetheria-engineer`).

---

## ⚡ Como Disparar a Esteira Automatizada

Para iniciar qualquer nova funcionalidade com os 3 agentes trabalhando em cascata, basta enviar no chat:
> **"Execute a esteira: [descreva a funcionalidade desejada]"**

O orquestrador acionará automaticamente:
1. `aetheria-po` ➔ Elabora as regras, parâmetros numéricos e critérios de aceitação.
2. `aetheria-artist` ➔ Produz, padroniza e valida os spritesheets nos laboratórios visuais.
3. `aetheria-engineer` ➔ Programa o código com autoridade de servidor e roda os testes (`pnpm test`).

---

## 🧭 Quadro Kanban de Desenvolvimento

### ✅ 1. Concluído & Homologado (Pronto no Jogo)
- [x] **Protótipo isolado de combate com mira livre (aguardando avaliação de jogabilidade):**
  - Arena individual com WASD, mira pelo mouse, combo de três golpes, defesa/aparo e esquiva; servidor autoritativo.
  - Sprite original em escala inteira, com modo articulado e juntas para comparação.
  - Acesso e critérios em [docs/combat-arena.md](docs/combat-arena.md). Não migra ainda as regras de Brumavale.
- [x] **Arena com dificuldade e contra-ataque (pronta para playtest):**
  - Slime sorteia varrida, bote e impacto circular. Cada ataque tem um aviso próprio e o ritmo acelera abaixo de metade da vida.
  - Aparo abre um contra-ataque que inicia o combo. A sequência mostra acertos consecutivos e termina por erro, pausa ou dano direto.
  - O dano confirmado aparece acima do alvo e na barra de vida. A nitidez usa escala inteira e alinhamento à grade de pixels.
- [x] **Habilidades iniciais do Guerreiro equilibrado na arena:**
  - Passo Cortante para reposicionar, Rebate de Escudo após bloqueio comum e Corte de Tendão como alternativa ao terceiro golpe.
  - Atalhos Q, E e F, recargas e efeitos distintos. Regras e critérios em [docs/combat-arena.md](docs/combat-arena.md).
- [x] **Combate de mira livre do Guerreiro em Brumavale:**
  - Combo, guarda, aparo, esquiva e Q/E/F no mundo principal. Slimes exibem sinais para os ataques sorteados contra o Guerreiro.
  - Dano escalado por equipamento e atributos, com saque, XP e missões do mundo. Controles em [docs/warrior-combat.md](docs/warrior-combat.md).
- [x] **Submenu Retrátil Medieval & Limpeza da UI da Hotbar:**
  - Remoção da barra estática colidindo por trás da barra de skills; criação de menu suspenso retrátil no canto inferior (`📜 Menu (Esc)`) com todos os atalhos (Talentos, Mochila, Herói, Ofícios, Horta, Missões, Som).
- [x] **Sprites Modulares do Herói (64×64 px) & Customizador de Personagens:**
  - Empilhamento de 4 camadas (Corpo Masculino/Feminino, Traje de Viajante/Couro, Cabelo Curto/Rabo de Cavalo, Armas Espada/Machado/Cajado).
  - Laboratório visual dedicado: [modular-lab.html](file:///c:/Dev/Projetos/teste%20rpg%20wow/apps/client/modular-lab.html).
- [x] **Importação do Novo Mapa de Brumavale (Tiled 130×130):**
  - Resolução nativa de 2080×2080 px (blocos de 16×16 px) com 30 camadas e 8 animações cíclicas de água e fogo.
  - Página dedicada de exploração: [brumavale-study.html](file:///c:/Dev/Projetos/teste%20rpg%20wow/apps/client/brumavale-study.html).
- [x] **Física de Colisão Sólida com Deslizamento Suave (*Wall Sliding*):**
  - Matriz de passabilidade $O(1)$ (`Uint8Array`), hitbox dos pés de 10×8 px e desacoplamento de eixos X/Y.
- [x] **Profundidade Visual Dinâmica (*Y-Sorting*):**
  - Ordenação dinâmica (`depth = y`) para passar por trás de copas de árvores e na frente das bases.
- [x] **Novo Cavaleiro no PixelLab (64×64 px):**
  - Armadura de placas prateadas com corrida direcional Norte (costas) e Sul (frente).

---

### 🎯 2. Próximas Entregas Prioritárias (Prontas para a Esteira)

#### 🪓 Épico A: Nós de Coleta e Mineração em Brumavale
- [ ] **A1 — Veios de Ferro e Carvão na Pedreira:**
  - *PO:* Definir tempos de mineração (ex: 2.5s), tabela de drops (Minério de Ferro, Pedra, Carvão) e raio de interação (24 px).
  - *Artista:* Sprites de rochas de minério intactas, rachadas e esgotadas; ícones de inventário.
  - *Engenheiro:* Validação no Colyseus (`WorldRoom`), barra de progresso circular/linear e persistência de respawn (60s).
- [ ] **A2 — Coleta de Madeira nas Árvores de Brumavale:**
  - *PO:* Regras de machado de madeira/ferro e rendimento por tipo de árvore.
  - *Artista:* Efeito visual de lascas de madeira caindo e toco de árvore após corte.
  - *Engenheiro:* Integração no sistema de inventário autoritativo.

#### ⚔️ Épico B: Perigos, Áreas Hostis e Combate
- [x] **Grupos em Brumavale:** convite, liderança, chat privado, barras de vida e XP e crédito de abate compartilhados. Ver [Grupos em Brumavale](docs/party.md).
  - Saque comum distribuído por unidade em rodízio, dados configuráveis para equipamentos e raros, e reserva pessoal para prêmios com mochila cheia.
- [x] **Especializações do Guerreiro — 3 Árvores de Talentos (1 ponto por nível):**
  - Árvores completas **Ofensivo (DPS & Pressão)**, **Equilibrado (DPS & Defesa)** e **Defensivo (Tank & Controle)**, totalizando 33 nós (15 habilidades ativas + 18 talentos/modificadores passivos) com distribuição de 1 ponto por nível de combate, pré-requisitos, recargas individuais e redistribuição gratuita fora de combate. Ver [Especializações do Guerreiro](docs/warrior-specializations.md).
- [ ] **B1 — Dano de Fogo na Fogueira Orc (*Bonfire*):**
  - *PO:* Dano por segundo (DPS) de queimadura ao pisar no raio da fogueira do acampamento orc.
  - *Artista:* Efeito de partículas de brasas e faíscas subindo.
  - *Engenheiro:* Trigger de dano contínuo no servidor com feedback visual vermelho de dano (*floating damage text*).
- [ ] **B2 — Orcs Sentinelas no Acampamento Periférico:**
  - *PO:* Raio de agressão (agro), velocidade de perseguição e drop de couro/moedas.
  - *Artista:* Spritesheet de movimentação e ataque do Orc Guerreiro.
  - *Engenheiro:* Máquina de estados finitos (Patrulha ➔ Perseguição ➔ Ataque ➔ Retorno).

#### 🛡️ Épico C: Seleção de Classes e Polimento Imersivo
- [ ] **C1 — Seletor de Classes em Tempo Real no Mapa:**
  - Alternar no topo do [brumavale-study.html](file:///c:/Dev/Projetos/teste%20rpg%20wow/apps/client/brumavale-study.html) entre o **novo Cavaleiro (64×64)**, **Ladino** e **Mago**.
- [ ] **C2 — Efeitos Sonoros de Passos e Ambiência:**
  - Sons distintos ao pisar na grama, pedra ou terra batida, com áudio suave de vento e pássaros.

---

## 📊 Critérios de Saúde e Aceitação Contínua
Qualquer entrega deste backlog só é promovida para a branch `release` após cumprir:
1. `npx pnpm --filter @aetheria/client exec tsc --noEmit` ➔ 0 erros.
2. `npx pnpm --filter @aetheria/server exec tsc --noEmit` ➔ 0 erros.
3. `npx pnpm test` ➔ 100% dos testes Vitest aprovados.
