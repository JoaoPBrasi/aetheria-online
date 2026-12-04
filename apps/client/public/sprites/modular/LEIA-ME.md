# Sprites modulares de Aetheria

Todos os PNGs de camada usam células de 64 × 64, dimensões de 512 × 768 e origem no pé em (32, 48). Use o mesmo índice de quadro para todas as camadas e amplie sem interpolação.

| Linhas (contagem a partir de zero) | Animação  | Quadros válidos por linha | Quadros por segundo |
| ---------------------------------- | --------- | ------------------------- | ------------------- |
| 0–3                                | Parado    | 4                         | 6                   |
| 4–7                                | Caminhada | 6                         | 10                  |
| 8–11                               | Ataque    | 8                         | 12                  |

As quatro linhas de cada ação correspondem a frente, direita, costas e esquerda. O perfil esquerdo espelha o direito. As células excedentes ficam transparentes.

No Phaser, carregue cada camada com `this.load.spritesheet(chave, caminho, { frameWidth: 64, frameHeight: 64 })`. O índice do quadro é `linha * 8 + coluna`. Posicione as imagens da mesma composição no mesmo ponto com `setOrigin(0.5, 0.75)`. Empilhe base, roupa, cabelo e arma. O arquivo `manifest.json` lista linhas, duração, repetição e coordenadas de pega por quadro.

As duas bases compartilham proporções e pontos de encaixe. A variante feminina tem diferenças discretas nos tons do rosto e da cintura. Espada, machado e cajado compartilham o ciclo de golpe de uma mão.

`adaga-madeira-recorte.png` contém o recorte original de 16 × 32 px. O Phaser carrega esse recorte como textura da adaga equipada, na mesma escala do corpo. A posição e a rotação da textura acompanham os encaixes em `grips`. O campo `equipment` registra o retângulo e o pivô do recorte.

`previa-combinacoes.png` mostra, da esquerda para a direita, viajante com espada, armadura de couro com machado e viajante com cajado. As três primeiras colunas mostram a pose de frente, e as últimas mostram o golpe de perfil. A primeira linha usa a base masculina e a segunda usa a feminina.
