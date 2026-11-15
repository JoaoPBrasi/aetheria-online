# Armas de missão por classe

A missão `first_iron_blade` mantém seu identificador e os contadores existentes. A fabricação e a derrota do batedor usam a classe persistida do personagem.

| Classe | Arma na mão principal | Receita na Forja |
| --- | --- | --- |
| Guerreiro | Espada de Ferro | 2 lingotes de ferro + 1 madeira |
| Ladino | Adagas de Ferro | 2 lingotes de ferro + 1 madeira + 1 fibra |
| Mago | Cajado de Carvalho | 2 lingotes de ferro + 2 madeiras + 1 fibra |

O cajado usa madeira dos carvalhos existentes e reforços de ferro. As três rotas conservam a mineração e a fundição da missão.

O servidor consulta classe e equipamento no banco, dentro da transação do progresso. A arma que causou a derrota deve corresponder à arma exigida e estar equipada na mão principal. Mochila, mão secundária, armas de treino e armas equivalentes de outra classe não cumprem o objetivo. O alvo continua restrito aos Orcs Batedores definidos na missão.

Possuir a arma correta antes de aceitar credita as etapas de aquisição, sem creditar a derrota. Objetivos já concluídos e recompensas já entregues não são reiniciados. Diário, HUD, diálogos e guia usam as mesmas definições compartilhadas.

Configuração: `packages/shared/src/data/class-weapons.ts`. Receitas e itens: `gameplay.ts`. Regras e apresentação da missão: `quests.ts`. Validação persistida: `quest-repository.ts`.

Cobertura: testes por classe de fabricação, arma incorreta, arma na mochila, equipamento correto, repetição do evento e progresso concluído; integração em PostgreSQL isolado.
