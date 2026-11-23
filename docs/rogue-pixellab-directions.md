# Rogue — vistas norte e sul no PixelLab

Geradas em 23/11/2026 pelo MCP oficial do PixelLab, ferramenta `rotate_image`, com autenticação da configuração local existente. A chave não foi copiada para o repositório nem enviada ao navegador.

A referência é o primeiro quadro de `Npc's/Rogue/Idle/Idle-Sheet.png`, recortado em 32×32 sem redimensionamento ou redesenho. Foi informado como leste; o espelhamento oeste também foi fornecido para manter as duas vistas existentes. O serviço produz oito vistas numa única geração, custando **1 geração**. Norte foi extraído no índice 2 e sul no índice 6, conforme a ordem retornada pelo MCP: leste, nordeste, norte, noroeste, oeste, sudoeste, sul e sudeste.

## Arquivos

- `art/sprites/rogue/pixellab/north.png`: pose de costas, 32×32, PNG transparente.
- `art/sprites/rogue/pixellab/south.png`: pose frontal, 32×32, PNG transparente.
- `reference-east.png` e `reference-west.png`: referências enviadas ao serviço.
- `generation.json`: identificador da geração, ferramenta, seed e hashes dos resultados.
- `prompt.json`: instruções de aparência usadas na geração, sem credenciais ou URLs temporárias de upload.
- Cópias para a prévia em `apps/client/public/sprites/rogue/directions/`.

## Prévia e alcance

Abrir `/rogue-directions.html` no servidor de desenvolvimento. O laboratório `/rogue-lab.html` tem um link para a comparação ampliada. A prévia apresenta a referência original e os dois resultados, com downloads dos PNGs.

São duas **poses base**, geradas por IA a partir da referência, não quadros nativos do pacote. As animações de caminhada, ataque e morte nessas vistas ainda não foram produzidas. O atlas ativo do jogo não foi substituído por poses estáticas nesta entrega; a próxima integração precisa preservar a continuidade das animações.

## Verificação

Resultados conferidos visualmente: capuz oliva, rosto escuro oculto, olhos azuis, detalhe roxo, cinturão e botas coerentes com a referência. Norte mostra as costas; sul mostra a frente.

Os três PNGs da comparação têm 32×32 pixels e transparência. A referência possui 13 cores opacas; norte possui 10 e sul 13. A página foi verificada no Chrome em janela ampla e com 390 pixels, sem erros de execução ou rolagem horizontal. Captura em `art/rogue-directions-pixellab.png`.

159 testes existentes aprovados, com checagem de tipos do cliente e servidor. A alteração acrescenta assets e uma página de prévia, sem mudanças no servidor, banco ou protocolo multiplayer.
