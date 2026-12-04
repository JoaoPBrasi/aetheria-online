# Etapas verificáveis

## 1 — Fundação (concluída)

Monorepo, Phaser/React, Colyseus, PostgreSQL, modelos Prisma, migração, seed, identidade local, criação de personagem e presença real. Aceite: instalação reproduzível, banco consultável, duas presenças, isolamento entre contas, testes e build.

## 2 — Mundo (concluída)

Tilemap Tiled explorável de Brumavale com vila, praça, fazenda, oficinas, loja, ferreiro, lago, floresta, mineração, acampamento orc, cemitério e área de slimes. Colisões sincronizadas em matriz $O(1)$ com deslizamento suave, câmera limitada ao mapa, ordenação de profundidade (*Y-sorting*) e animações idle/walk/run/ataque em quatro direções.

## 3 — Multiplayer (concluída)

Simulação de 20 Hz, inputs sequenciados limitados, colisões no servidor, predição/reconciliação local, interpolação remota, reconexão de 15 segundos, bloqueio de ações enquanto desconectado e sistema de **Grupos (Party)** para até 6 membros com chat `/p`, bônus de caça, saque em rodízio/dados e reserva pessoal.

## 4 — Sistemas (concluída)

ResourceNode genérico para madeira, pedra e fibra; ferramentas e alcance; inventário de 24 slots com empilhamento, divisão, movimento e equipamento; paperdoll de 7 slots; atributos primários (STR, AGI, VIT, LUK, INT); mercado com ouro (`gold`) e profissões persistentes com transações atômicas no PostgreSQL.

## 5 — Gameplay & Classes (concluída)

Agricultura persistente (`FarmPlot`) com preparo, plantio, rega e colheita; crafting em estações dedicadas (Bancada, Forja, Fornalha) e culinária em fogueira; combate autoritativo com Slimes (telegráficos direcionais/circulares), Orcs e Esqueletos; missões persistentes (`CharacterQuest`); e 4 classes jogáveis (Guerreiro com mira livre e 3 árvores de talentos de 1 ponto/nível, Mago com canalização, Ladino com energia/combo e Caçador).

## 6 — Integração & Polimento (em andamento)

HUD medieval com unit frame, barra de habilidades, hotbar/consumíveis, submenu retrátil `Menu (Esc)`, minimapa com zoom e marcadores, diário e rastreador de missões, chat multi-canal com balões de fala e aba de Registros, áudio procedural (BGM/SFX) e sprites modulares 64×64 com customizador animado. Próximos marcos de evolução contínua em [BACKLOG.md](../BACKLOG.md): nós de mineração na pedreira, corte de árvores na floresta, perigos ambientais e comércio bilateral (*Player Trade*).
