# Teste dos mapas Tiled

Abrir `/tiled-test.html` no servidor de desenvolvimento do cliente. Página experimental independente, sem login, persistência ou alterações no mundo multiplayer. Não incluída como entrada do build de produção.

WASD/setas movem o personagem, entrar no portal amarelo troca o mapa automaticamente, C revela as colisões e R reinicia o mapa. Os botões alternam os mapas diretamente. Clique no cenário antes de usar o teclado. Os eventos retangulares leem as propriedades `destino` e `entrada` do Tiled. A área de chegada só pode disparar novamente após sair e reentrar, evitando retorno imediato.

Importação reproduzível pelo script `scripts/import-tiled-test.ps1 -SourceDirectory <pasta das exportações>`. Ele incorpora os TSX simples utilizados nestes mapas, copia os PNGs correspondentes e preserva os originais. Não é um importador genérico de todas as propriedades TSX.

Os mapas têm 40 × 30 tiles de 16 pixels. A cena usa as quatro colisões poligonais do estudo. A floresta não possui colisões autoradas. O portal de retorno foi acrescentado somente na cena experimental. Árvores são camadas estáticas, sem ordenação por tronco ou transparência dinâmica. O personagem usa o atlas corporal do guerreiro como marcador animado, sem equipamentos.

Validação em 16/11/2026: ambos renderizados no Chrome, movimentação acionada sem erros de execução e portal de retorno confirmado pelo teclado. Capturas em `art/tiled-test-study.png` e `art/tiled-test-forest.png`. Suíte com 154 testes aprovada e tipos do cliente aprovados. Tipos do servidor bloqueados por erro preexistente TS7053 em `gameplay-service.ts:202`, na indexação das habilidades. Integração multiplayer e colisões da floresta ficam fora deste teste.
