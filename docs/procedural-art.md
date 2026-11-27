# Bosque de formas — estudo de arte procedural

Abra `/procedural-art.html` no cliente Vite (`pnpm --filter @aetheria/client dev`). A página também é incluída no build do cliente. Funciona sem banco de dados ou servidor de jogo.

No Windows, dê dois cliques em `INICIAR-ESTUDO-ARTE.cmd`, na raiz do projeto. O modo `art-study` começa na porta 5180, escolhe outra se ela estiver ocupada e abre a demonstração automaticamente no navegador. Se a abertura automática falhar, use o endereço `Local` mostrado no terminal e acrescente `/procedural-art.html` (por exemplo, `http://localhost:5180/procedural-art.html`). Mantenha a janela aberta durante o uso. O arquivo utiliza o Node e o pnpm locais já configurados no projeto. Um link localhost só funciona enquanto o servidor estiver rodando no computador que abre a página. O modo normal do jogo continua usando a porta 5173.

## Direção em teste

Fantasia cartoon em vista superior inclinada, com paleta orgânica e silhuetas legíveis. A cena contém um aventureiro articulado, um slime, três árvores (frondosa, conífera e copa dourada) e uma casa modular. O botão Papel acrescenta textura de fibras e torna partes das copas facetadas: é uma comparação inicial de acabamento, não uma segunda direção de arte completa.

## Uso

- WASD/setas: caminhar depois de clicar na cena. Clicar ou tocar no chão define um destino em linha reta.
- Espaço ou botão Atacar: executar um golpe. Perto do slime e voltado para ele, dispara uma reação visual.
- Ver caminhada: alternar uma demonstração automática.
- Cores: trocar a túnica mantendo as mesmas peças e animações.
- Gerar outra vegetação: avançar a semente reproduzível da cena.

## Produção e limites

As texturas são desenhadas com Canvas 2D em resolução dupla e registradas no Phaser. Não são necessários arquivos de imagem, serviços externos nem spritesheets. A fonte web é opcional e possui alternativas locais em CSS. Ao trocar configurações, a cena destrói os objetos anteriores e remove as texturas geradas antes de recriá-los; não desenha a floresta inteira a cada frame.

Cabeça, tronco, pés, braço e espada são peças separadas. Caminhada, respiração, balanço das árvores e deformação do slime usam funções periódicas; o golpe movimenta a arma e desenha um arco temporário. Colisões são aproximações locais nos pés das árvores e na casa; o clique não usa busca de caminhos e pode parar em obstáculos. O estudo inclui uma cabeça de costas, frente e espelhamento lateral, mas ainda precisa de corpo/equipamentos específicos por direção para produção.

O slime é um alvo de teste visual, sem dano, XP, inventário ou persistência. Toda integração futura com combate real deve manter a autoridade do servidor. A cena principal e seus assets continuam independentes deste experimento.

## Avaliação sugerida

Comparar legibilidade durante a caminhada, encaixe da arma, movimento das peças e tempo necessário para produzir uma quarta árvore ou um segundo equipamento. Se a direção for aprovada, o próximo passo é um rig completo por direção e um catálogo de módulos com paleta e pontos de encaixe padronizados.
