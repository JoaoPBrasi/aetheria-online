# Arena de combate com mira livre

O Guerreiro usa esse núcleo também em [Brumavale](warrior-combat.md), com dano calculado a partir da arma e dos atributos e recompensas do mundo persistente.

Protótipo de 29/11/2026, na branch `release`. A prioridade é testar resposta dos controles, ritmo e legibilidade antes de produzir novas imagens.

## Acesso

Execute `pnpm dev` e abra `http://localhost:5175/combat-arena.html`, ou o link **Experimentar combate com mira livre** na tela inicial de desenvolvimento. O servidor precisa de `DEV_IDENTITY_ENABLED=true`, como o ambiente local existente. Cada acesso cria uma sala individual descartável; a arena não altera personagens, equipamentos, XP ou inventário do mundo.

## Controles e regras

| Controle | Resultado |
| --- | --- |
| WASD | Movimento normalizado, independente da mira |
| Mouse | Mira contínua; orientação fixada no início de cada golpe |
| Clique esquerdo | Ataque; outro clique perto do fim encadeia o próximo golpe |
| Botão direito mantido | Defesa frontal de 120 graus |
| Espaço | Esquiva na direção do movimento ou, parado, da mira |
| R / Reiniciar | Restaura a vida e o estado de ambos os combatentes |

## Habilidades iniciais do Guerreiro

O Guerreiro equilibrado tem três opções na barra abaixo da arena. Os botões também aceitam clique.

| Tecla | Habilidade | Uso | Recarga |
| --- | --- | --- | --- |
| Q | Passo Cortante | Avança até 48 px pelo WASD ou na direção da mira quando parado, respeitando obstáculos. O corte segue o mouse e causa até 16 de dano. O Guerreiro pode receber dano durante o passo. | 5,5 s |
| E | Rebate de Escudo | Disponível por 700 ms após um bloqueio frontal comum. Causa até 12 de dano e empurra o alvo em até 40 px. | 5 s |
| F | Corte de Tendão | Aberto após acertar o segundo golpe. Aceita comando durante a recuperação e por 450 ms após o golpe. Substitui o terceiro por até 27 de dano e reduz a velocidade de perseguição do slime em 30% por 1,6 s. | 6 s |

O aparo abre seu próprio contra-ataque. A barra indica quando a habilidade está em execução, disponível, em recarga ou aguardando condição. O servidor valida a janela, o alcance, a colisão, a recarga e o acerto. O reinício limpa as aberturas e a lentidão.

- Combo: três golpes de 360, 360 e 530 ms. Danos 18, 24 e 36; alcances 82, 88 e 98 pixels. O terceiro usa o golpe pesado e atordoa por 350 ms.
- Buffer de um ataque por 180 ms; janela de continuação após o golpe de 450 ms. O próximo golpe pode usar uma nova mira.
- Movimento normal de 240 px/s; ataques usam 65% e defesa 50% dessa velocidade.
- Esquiva de 240 ms, velocidade 620 px/s, recarga de 700 ms; invulnerabilidade entre 20 e 180 ms. Pode cancelar recuperação, respeita pilares e limites.
- **Varrida.** Aviso direcional de 700 ms e 20 de dano. A defesa frontal reduz para 4. Iniciar a defesa nos 130 ms anteriores ao impacto apara sem levar dano e atordoa o slime por 700 ms.
- **Impacto circular.** Aviso circular de 1 s e 29 de dano. Atinge dentro de 125 px de alcance, atravessa a guarda e pode ser evitado por esquiva ou distância.
- **Bote.** Aviso estreito com setas, 620 ms de preparação, 106 px de alcance e 23 de dano. O slime trava a direção ao mostrar as setas. É possível sair pela lateral ou defender de frente.
- O servidor sorteia entre os três ataques de acordo com a distância e a fúria, com até dois usos iguais seguidos. Abaixo de metade da vida, a perseguição fica mais rápida, o bote ganha peso no sorteio e a preparação e recuperação encurtam. Ataques já anunciados conservam sua direção e duração.
- Um aparo abre 1 s para clicar e contra-atacar. O golpe causa 32 de dano e inicia o combo. Cada acerto mantém a sequência visível por 1,4 s. Errar ou sofrer dano direto encerra a sequência.

## Arquitetura e apresentação

- `packages/shared/src/data/arena-combat.ts`: contrato Zod, parâmetros e geometria reutilizada na colisão/previsão.
- `apps/server/src/services/arena-combat-service.ts`: simulação e dano autoritativos. A sala executa passos de 60 Hz e publica snapshots a 20 Hz.
- `apps/server/src/rooms/combat-arena-room.ts`: limites de entrada, sequência, reinício e ping. Comandos sem atualização expiram em 300 ms.
- `apps/client/src/combat-arena/main.ts`: movimento e início de ação previstos localmente, correção gradual com snapshots, efeitos e HUD. Vida e resultados vêm exclusivamente do servidor.
- A rota de reserva é restrita ao modo de identidade de desenvolvimento, com limite por IP e teto de 32 salas incluindo reservas em andamento.

O **Sprite original** é a opção inicial para as duas variantes de personagem. O seletor **Animação** permite comparar com a pixel art articulada e inspecionar as juntas. A folha de peças `art/sprites/warrior/warrior-rig-parts-v1.png` segue o conceito do Guerreiro jovem. Quadril e tronco partem de uma raiz nos pés. Espada e escudo seguem os encaixes das mãos.

O corte acompanha a janela ativa da ação e se dissipa durante a recuperação. O segundo golpe muda o sentido do rastro, o terceiro tem um arco mais largo e o contra-ataque usa um rastro azul. A esquiva deixa imagens residuais. Golpes confirmados produzem faíscas, som e uma pausa curta na pose. Varrida e impacto circular têm avisos distintos no chão. O impacto circular produz uma onda de choque. Os cones do Guerreiro ficam disponíveis no modo com juntas para inspeção.

O sprite usa escala 2× e coordenadas visuais inteiras. Quando há espaço, o canvas usa escala inteira. Em janelas menores ele reduz com amostragem de vizinho mais próximo. A mira, o movimento e a colisão preservam as coordenadas da simulação.

Os números sobem acima de quem perdeu vida. Golpes comuns aparecem em branco, finalizadores em dourado, contra-ataques e bloqueios em azul, e dano recebido em coral. Aparo e esquiva têm avisos próprios. A faixa clara na barra do slime mostra a vida que acabou de perder. O número de um golpe letal corresponde à diferença real na vida.

- `warrior-rig-pose.ts` calcula as poses na escala da arena. A passada avança pela distância percorrida e o pé de apoio compensa o deslocamento da raiz. As pernas aceitam movimento lateral e para trás. A torção entre tronco e quadril é limitada a 60 graus.
- `warrior-rig.ts` projeta as juntas na visão superior e desenha as peças na ordem de profundidade. A cabeça e a armadura têm vistas de frente, de costas e de perfil. O perfil é espelhado ao virar para a esquerda.
- `scripts/build-warrior-rig.mjs` recorta as 16 peças e monta o atlas transparente de 192 × 192 px. O cliente usa o PNG e o JSON `rig-parts-v1` em `apps/client/public/sprites/warrior/`.
- Os três golpes usam os mesmos tempos de preparação, impacto e recuperação da arena. O segundo inverte o corte e o terceiro eleva a espada. A defesa leva o escudo para a frente sem interromper a passada. Na esquiva o corpo abaixa usando a duração da ação.

A previsão é visual. Com latência, a defesa depende do instante em que a intenção chega ao servidor.

## Validação

`node scripts/test-combat-arena.mjs` executa testes reais de navegador contra `pnpm dev`, com 0, 100 e 180 ms adicionais de RTT. O atraso selecionado é dividido igualmente entre envio e recebimento. Verifica movimento previsto/confirmado, parada, esquiva, combo completo, defesa, perda de foco e ausência de exceções JavaScript. A captura fica em `work/combat-arena.png`.

Os testes de serviço cobrem entradas inválidas, duplicação, expiração, colisão, arco, obstrução, direção fixa, dano único por golpe, combo, esquiva, aparo, bloqueio, morte, reinício e limites de reservas. A validação manual de sensação de controle continua sendo o critério para migrar as regras ao mundo principal.
