# Especializações do Guerreiro

O Guerreiro inicia com Passo Cortante, Corte de Tendão e Rebate de Escudo. As três habilidades iniciais podem ocupar qualquer posição em Q/E/F, em todos os ramos. O jogador ativa um ramo por vez e equipa três habilidades diferentes. O nível de combate libera o catálogo de cada ramo. O painel **N** permite trocar de ramo, habilidade e modificadores gratuitamente fora de combate. Habilidades que disputam a mesma abertura compartilham recarga.

O servidor valida nível, classe, ramo, habilidades equipadas e modificadores. A troca fica indisponível durante ações, perseguição de monstros e por cinco segundos após atividade de combate. As recargas duram até o prazo original ao trocar de build. Personagens existentes recebem o trio inicial como padrão.

## Progressão e catálogo

As três habilidades iniciais e as três do nível 4 estão disponíveis na primeira entrega. A progressão dos níveis seguintes é uma proposta de design para testes de balanceamento.

| Nível | Ofensivo                                                                                           | Equilibrado                                                                                | Defensivo                                                                     |
| ----- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| 1     | **Passo Cortante**. Avance para acertar um alvo.                                                   | **Corte de Tendão**. Finalize o combo e atrase a fuga.                                     | **Rebate de Escudo**. Converta bloqueio em golpe e empurrão.                  |
| 4     | **Golpe Demolidor**. Finalização mais forte, curta e lenta.                                        | **Passo de Retorno**. Contra-ataque após bloquear e recue.                                 | **Muralha**. Sustente a guarda em um arco maior após bloquear.                |
| 6     | **Talho Largo**. Golpe amplo contra inimigos agrupados, com preparação visível.                    | **Cadência de Aço**. Um aparo cria uma janela para voltar ao combo.                        | **Desafio**. Redirecione monstros próximos para si.                           |
| 8     | **Ímpeto**. Avance com a lâmina e ganhe recarga parcial ao acertar.                                | **Passo Lateral**. Desloque-se para o flanco sem perder a mira.                            | **Interposição**. Cruze uma distância curta para cobrir um aliado próximo.    |
| 10    | **Corte Ascendente**. Abra espaço à frente com um golpe de alcance curto.                          | **Marca do Duelista**. Marque temporariamente um alvo para o próximo contra-ataque.        | **Postura Firme**. Reduza o efeito de empurrões enquanto mantém a guarda.     |
| 12    | **Ruptura**. Abra uma guarda com um golpe carregado.                                               | **Guarda Alternada**. Um bloqueio abre um ataque que muda o lado do personagem.            | **Cobertura**. Reduza o dano frontal recebido por aliados próximos.           |
| 14    | **Pressão Contínua**. Converta uma sequência confirmada em um novo avanço.                         | **Resposta Rápida**. Acerte um contra-ataque curto e retome o movimento cedo.              | **Batida de Escudo**. Interrompa um ataque bloqueável com um golpe próximo.   |
| 16    | **Corte de Travessia**. Ataque em linha curta e termine do outro lado do alvo.                     | **Ritmo de Batalha**. Alterne golpes e bloqueios para reduzir a próxima recarga.           | **Bastião Móvel**. Avance lentamente protegendo a frente.                     |
| 18    | **Sequência Fendida**. Dois golpes direcionais com tempo para o inimigo reagir entre eles.         | **Contra-ataque em Arco**. Responda a um aparo com um corte que alcança inimigos próximos. | **Última Linha**. Absorva parte dos próximos golpes com proteção temporária.  |
| 20    | **Investida Decisiva**. Converta uma abertura em avanço e dano concentrado, com recuperação longa. | **Duelo em Movimento**. Alterne deslocamento e contra-ataque por uma janela breve.         | **Bastião de Ferro**. Proteja aliados próximos à frente por uma janela curta. |

## Modificadores e balanceamento

O painel **N** mostra uma árvore por vez. O jogador pode consultar os três ramos, preparar uma build e salvar a partir do mesmo painel. Os nós planejados até o nível 20 são uma prévia do catálogo.

O nível 2 concede um ponto de modificação. **Retardante** reduz em 20% a velocidade de perseguição do alvo por um segundo após uma habilidade de dano equipada acertar. No nível 4, o mesmo ponto pode ser usado em um talento de especialização quando a habilidade correspondente está na barra:

- **Gume Preciso** aumenta o dano de Golpe Demolidor de 36 para 42 e estreita seu arco de 1,45 para 1,2 radianos.
- **Recuo Ágil** amplia o recuo do Passo de Retorno de 28 para 38 px.
- **Guarda Firme** reduz a parcela de dano bloqueado recebida durante Muralha de 20% para 12%.

A troca entre efeitos é gratuita fora de combate. Os antigos talentos de atributos e bônus de habilidades legadas deixam de ser aplicados ao Guerreiro. As alocações históricas permanecem no banco. A distribuição de atributos na ficha tem orçamento próprio.

As próximas opções de teste são **Dilacerante** para quebrar guarda em inimigos que a usam, **Concussão** para um atordoamento breve e **Derrubada** para cancelar ataques elegíveis. O servidor deve limitar a frequência de controles fortes por alvo e dar resistência específica a chefes. Modificadores de controle devem disputar o mesmo orçamento de pontos.

Compare os ramos com o mesmo equipamento e nível em combate solo, grupos de inimigos e proteção de aliados. Registre tempo para concluir, dano recebido, recursos gastos e tempo de controle efetivo. O Ofensivo deve converter aberturas em dano, o Equilibrado deve recuperar posição e o Defensivo deve dar margem para sobreviver e proteger aliados.
