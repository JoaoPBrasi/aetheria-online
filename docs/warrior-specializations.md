# Especializações do Guerreiro

O Guerreiro possui **3 árvores de talentos jogáveis**, cada uma focada em um estilo distinto de combate, com **1 ponto de talento por nível de combate** (`combatLevel = 1 + floor(xp / 100)`):

- **Ofensivo (DPS & Pressão):** dano concentrado, golpes em área, aplicação de vulnerabilidade, execução abaixo de 50% de vida e redução de recarga em acertos.
- **Equilibrado (DPS & Defesa):** contra-ataques, janela de aparo ampliada, recuo tático, ritmo de batalha ao bloquear/aparar e marca do duelista.
- **Defensivo (Tank & Controle):** vida e defesa passivas, guarda reforçada, provocar em área, atordoamento com proteção anti-stunlock, aura protetora de grupo e barreira de absorção.

## Regras Gerais e Barra Q/E/F

- O Guerreiro inicia com três habilidades gratuitas disponíveis em qualquer árvore: **Passo Cortante**, **Rebate de Escudo** e **Corte de Tendão**.
- O painel **N** permite alternar a árvore ativa, investir ou remover pontos (`+` / `−`), limpar a árvore e equipar **3 habilidades distintas** nas teclas **Q**, **E** e **F**, gratuitamente **fora de combate**.
- Cada árvore contém **11 nós** (1 nó inicial gratuito + 10 nós investíveis, somando até **18 pontos máximos por árvore**), com pré-requisitos pai-filho e nível mínimo de combate.
- Cada habilidade possui **recarga individual** preservada até o prazo original mesmo se o jogador trocar de build fora de combate.
- O servidor (`WorldWarriorCombat`, `GameplayService`, `WorldRoom`) valida nível, classe, árvore ativa, pré-requisitos, orçamento de pontos, habilidades equipadas e bloqueio de troca durante ações, perseguição de monstros ou por 5 segundos após combate.
- Builds legadas salvas anteriormente em `Character.warriorBuild` são migradas automaticamente na leitura por `readWarriorBuild`.

---

## Catálogo das 3 Árvores

### 1. Árvore Ofensivo — DPS & Pressão

| Nível | Tipo | Nó | Máx. | Efeito |
| :---: | :--- | :--- | :---: | :--- |
| 1 | Inicial | **Passo Cortante** (`step_cut`) | 0 | Avança até 48 px na direção da mira/movimento e golpeie (16 dano base, recarga 5,5 s). |
| 1 | Passivo | **Ferocidade** (`off_ferocity`) | 3 | +4% de dano em golpes e habilidades por ponto. |
| 2 | Modificador | **Retardante Ofensivo** (`off_slow`) | 1 | Habilidades ofensivas reduzem a velocidade do alvo em 20% por 1,2 s. |
| 4 | Habilidade | **Golpe Demolidor** (`crushing_blow`) | 1 | Finalizador em **F** após o 2º golpe com 36 de dano base, alcance 75 px e arco 1,45 rad (recarga 8 s). |
| 4 | Modificador | **Gume Preciso** (`off_precise_edge`) | 2 | +3 de dano base por ponto e arco mais estreito no Golpe Demolidor. |
| 6 | Habilidade | **Talho Largo** (`wide_slash`) | 1 | Corte amplo (arco 2,4 rad, alcance 88 px) que atinge até 3 inimigos (26 dano base, recarga 6,5 s). |
| 6 | Passivo | **Ímpeto** (`off_momentum`) | 3 | -6% de recarga em habilidades livres por ponto e +10% de dano quando a sequência ≥ 3. |
| 8 | Habilidade | **Ruptura** (`rupture_strike`) | 1 | Golpe de 34 dano base que atordoa por 400 ms e aplica vulnerabilidade (+20% dano recebido por 3 s; recarga 7,5 s). |
| 8 | Passivo | **Carrasco** (`off_executioner`) | 3 | +6% de dano por ponto contra inimigos abaixo de 50% de vida. |
| 10 | Habilidade | **Investida Decisiva** (`decisive_charge`) | 1 | Avanço veloz com 46 de dano base e atordoamento de 500 ms (recarga 10 s). |
| 10 | Passivo | **Pressão Contínua** (`off_relentless`) | 2 | Acertar uma habilidade reduz em 0,5 s por ponto a recarga das demais habilidades. |

### 2. Árvore Equilibrado — DPS & Defesa

| Nível | Tipo | Nó | Máx. | Efeito |
| :---: | :--- | :--- | :---: | :--- |
| 1 | Inicial | **Corte de Tendão** (`tendon_cut`) | 0 | Finalizador após o 2º acerto com 27 de dano base e lentidão de 30% por 1,6 s (recarga 6 s). |
| 1 | Passivo | **Passo Lateral** (`bal_footwork`) | 3 | -50 ms na recarga da esquiva e +4% de velocidade em ações e guarda por ponto. |
| 2 | Modificador | **Retardante Tático** (`bal_slow`) | 1 | Habilidades de avanço e contra-ataque reduzem a velocidade do alvo em 20% por 1,2 s. |
| 4 | Habilidade | **Passo de Retorno** (`retreating_step`) | 1 | Após bloquear, golpeia (10 dano base, empurrão 12 px) e recua 28 px (recarga 5,5 s). |
| 4 | Modificador | **Recuo Ágil** (`bal_agile_retreat`) | 2 | +5 px de recuo e -0,4 s de recarga por ponto no Passo de Retorno. |
| 6 | Habilidade | **Cadência de Aço** (`steel_cadence`) | 1 | Corte ágil (22 dano base, recarga 5,5 s) que abre imediatamente a janela de finalização em **F**. |
| 6 | Passivo | **Mestre do Aparo** (`bal_riposte_mastery`) | 3 | +15 ms na janela de aparo e +10% de dano de contra-ataque (*riposte*) por ponto. |
| 8 | Habilidade | **Contra-ataque em Arco** (`arc_counter`) | 1 | Após bloquear, responde com varredura ampla (arco 2,5 rad) em até 3 inimigos (26 dano, empurrão 22 px, recarga 6,5 s). |
| 8 | Passivo | **Ritmo de Batalha** (`bal_battle_rhythm`) | 3 | Bloquear ou aparar reduz recargas em 0,35 s por ponto e concede +3% de dano por ponto. |
| 10 | Habilidade | **Duelo em Movimento** (`duelist_flurry`) | 1 | Avança golpeando (36 dano base) e sustenta guarda frontal por 400 ms após o corte (recarga 8,5 s). |
| 10 | Passivo | **Marca do Duelista** (`bal_duelist_mark`) | 2 | Acertos de habilidade marcam o alvo por 4 s; o próximo golpe básico ou *riposte* causa +15% de dano por ponto. |

### 3. Árvore Defensivo — Tank & Controle

| Nível | Tipo | Nó | Máx. | Efeito |
| :---: | :--- | :--- | :---: | :--- |
| 1 | Inicial | **Rebate de Escudo** (`shield_rebuff`) | 0 | Após bloquear, golpeia com o escudo (12 dano base) e empurra o inimigo em 40 px (recarga 5 s). |
| 1 | Passivo | **Pele de Ferro** (`def_iron_skin`) | 3 | +2 de defesa física e +12 de vida máxima por ponto (refletidos na ficha `C` e no servidor). |
| 2 | Modificador | **Retardante de Escudo** (`def_slow`) | 1 | Rebate de Escudo e Batida de Escudo reduzem a velocidade do alvo em 25% por 1,5 s. |
| 4 | Habilidade | **Muralha** (`shield_wall`) | 1 | Após bloquear, sustenta guarda em arco amplo ($\pi/2$) por 1,2 s (recarga 9,5 s). |
| 4 | Modificador | **Guarda Firme** (`def_firm_guard`) | 2 | Reduz o dano recebido durante Muralha (20% → 16% → 12%) e aumenta a duração em +200 ms por ponto. |
| 6 | Habilidade | **Desafio** (`taunt_challenge`) | 1 | Brado tático que provoca inimigos em até 160 px para focarem em você por 4 s (recarga 8 s). |
| 6 | Passivo | **Postura Firme** (`def_stalwart`) | 3 | Reduz dano na guarda comum (20% → 17% → 14% → 11%) e +10% alcance/duração de provocar por ponto. |
| 8 | Habilidade | **Batida de Escudo** (`shield_bash`) | 1 | Golpe pesado de escudo (18 dano base, empurrão 18 px) que interrompe ataques e atordoa por 1,1 s (recarga 7 s; imunidade breve anti-stunlock nos monstros). |
| 8 | Passivo | **Cobertura do Guardião** (`def_guardian_aura`) | 3 | Enquanto está em guarda ou Muralha, aliados do grupo a até 180 px recebem -5% de dano por ponto. |
| 10 | Habilidade | **Bastião de Ferro** (`iron_bastion`) | 1 | Ergue barreira de absorção equivalente a 35% da vida máxima por 4 s, sustenta guarda ampla e provoca em 120 px (recarga 14 s). |
| 10 | Passivo | **Última Linha** (`def_last_stand`) | 2 | Abaixo de 40% de vida recebe -10% de dano por ponto e cada bloqueio restaura +3 de HP por ponto (recarga interna de 2 s). |

---

## Diretrizes de Balanceamento

Compare as três árvores com o mesmo equipamento e nível em combate solo, grupos de inimigos e proteção de aliados em grupo:
- **Ofensivo:** maior DPS e finalização rápida em alvos isolados ou agrupados, sem mitigação extra além da guarda básica.
- **Equilibrado:** melhor fluidez de reposicionamento, aparo frequente e rotação rápida de habilidades.
- **Defensivo:** maior sobrevivência em combate sustentado, controle de agressão em grupo e mitigação em área para aliados próximos.
