# Animações do Guerreiro

Abra `laboratorio.html` em um navegador atual para ver os clipes, testar o encadeamento e trocar os equipamentos.

- **Direções** em `animacoes.json` seguem as chaves `south`, `east`, `north` e `west`.
- **Clipes** incluem `idle`, `walk`, `run`, `attack1` a `attack4` e `parry`. `duration`, `contact` e `at` estão em milissegundos. `advance` é o avanço visual em pixels na direção atual.
- **Células** de 96 × 96 px ocupam a mesma posição em todas as folhas. Use `frames` de cada clipe como índices na lista global e recorte a célula usando o `x` e o `y` do registro. O pivô fica em (48, 72), ou (0,5; 0,75) como origem normalizada.
- **Equipamentos** de exemplo estão em `espada.png`, `machado.png` e `escudo.png`. Desenhe a camada antes de `corpo.png` quando o respectivo `attach.main.behind` ou `attach.off.behind` for verdadeiro. Para adicionar um item novo, posicione seu ponto de pega em `attach.main.at` ou `attach.off.at`. Os pontos da cabeça, do peito e dos ombros também estão disponíveis. Os pontos são coordenadas locais da célula. O ângulo e a inclinação da mão principal descrevem a orientação em graus.

A caminhada reutiliza os quadros de corrida com uma cadência menor. Roupa, capa e ombreira da referência fazem parte do corpo. A sequência representa poses e tempos de apresentação para o laboratório. A janela de aparo e o avanço reais dependem das regras autoritativas do jogo.
