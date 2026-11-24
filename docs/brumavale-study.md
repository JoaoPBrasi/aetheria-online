# Brumavale do Tiled — exploração

Importação de `C:\Users\paulo\Documents\mapas\Brumavale.tmx`, em 24/11/2026. O mapa tem 130×130 tiles de 16 pixels, totalizando 2080×2080 pixels. Foram preservadas 30 camadas: 28 de tiles e duas de objetos, incluindo portas e árvore anciã.

## Abrir e explorar

No menu inicial do jogo, escolher **Explorar novo Brumavale em construção**, ou abrir `/brumavale-study.html`. A página também está incluída no build de produção.

- WASD ou setas para caminhar; Shift para correr.
- M ou botão Visão geral para ver o mapa completo.
- Clique no cenário para posicionar o personagem; na visão geral, o clique também retorna à câmera próxima.
- Botão Zoom alterna entre 2× e 3×; Nuvens permite comparar a iluminação.
- R retorna ao ponto inicial provisório, diante da construção central, em (976,848).

Essa exploração usa o personagem Rogue original e não depende de autenticação ou banco. Ela não salva posição, altera inventário ou substitui a sala multiplayer atual. O objetivo desta entrega é avaliar o mapa incompleto com movimentação e câmera. A integração definitiva com o mundo autoritativo requer definir colisões, NPCs, recursos e interações do novo cenário.

O TMX não possui ponto inicial nem camada de colisões. Por isso o ponto de entrada foi escolhido na prévia e é possível atravessar água, árvores e construções. Os objetos da camada portas não têm instruções de evento; aparecem como decoração. As fogueiras e estações importadas também são visuais, sem fabricação nessa exploração.

## Importação reproduzível

Após salvar alterações no Tiled, executar `pnpm map:brumavale` e atualizar a página. Para outro arquivo, usar `pnpm map:brumavale "C:\caminho\mapa.tmx"`.

`scripts/import-brumavale-tmx.mjs` lê o TMX em CSV, incorpora os tilesets presentes, copia os PNGs referenciados e gera `apps/client/public/maps/brumavale-study/brumavale.tmj`. Os arquivos em Documents e Pictures são somente lidos. A referência Aseprite de sombras usa o PNG correspondente já existente.

Os grupos são achatados preservando ordem, deslocamentos, opacidade e visibilidade. Coleções de imagens são convertidas em tilesets individuais, mantendo os GIDs, inclusive os IDs esparsos de árvores e grelha. Isso permite carregar as imagens grandes e os quadros de fogo no Phaser sem tratá-los como tiles de 16×16.

São 27 imagens copiadas, 28 tilesets normalizados e oito definições de animação. Sete definições estão efetivamente utilizadas no mapa. Água, nuvem, fogo e grelha seguem os tempos e quadros do Tiled. Nomes repetidos de tilesets e camadas são normalizados; os caminhos internos deixam de depender das pastas externas. O relatório de importação e o hash do TMX estão junto ao arquivo convertido.

## Verificação

`node scripts/check-brumavale-study.mjs` validou 26.792 tiles não vazios e seus GIDs, os objetos, quadros de animação, carregamento sem imagens ausentes ou erros no console, movimentação, retorno ao início, mudança de quadros, zoom, nuvens, visão geral e posicionamento pelo clique. Conferiu também a página com 390 pixels de largura, sem rolagem horizontal.

159 testes unitários aprovados, tipos do cliente/servidor aprovados, ESLint dos arquivos alterados aprovado e build Vite aprovado com a entrada `brumavale-study.html`. Capturas em `art/brumavale-study-detail.png` e `art/brumavale-study-overview.png`.
