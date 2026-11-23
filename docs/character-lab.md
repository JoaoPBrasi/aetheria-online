# Prévia de personagem modular

Disponível em `/character-lab.html` pelo servidor de desenvolvimento do cliente. Página independente, sem login, gravação no banco ou substituição dos personagens existentes. Não está configurada como entrada do build de produção.

Usa 45 folhas PNG do pacote local informado pelo usuário, com células de 96 × 128 pixels. Parado possui quatro quadros; caminhada e golpe horizontal possuem seis. Frente, lado e costas vêm das fontes; esquerda usa espelhamento. As cinco partes corporais usam o mesmo quadro e direção.

O laboratório oferece dez penteados provisórios (curto, espetado, moicano, chanel, longo, rabo de cavalo, trança, coque, cacheado e franja lateral), opção sem cabelo, cores de cabelo, olhos e roupa, peitoral e capacete de demonstração. Também inclui túnica, roupa de couro, manto e cinco armas: arco, espada de duas mãos, adaga, cajado e livro de magia. A cor usa o seletor nativo do navegador; seu formato depende do sistema, sem roda de cores personalizada. Capacete oculta o cabelo. Roupa usa recoloração das partes originais; cabelo e capacete são desenhos de canvas ancorados na cabeça. Não são assets finais pintados quadro a quadro. As armas usam uma âncora aproximada calculada na mão e rotação por quadro. Arco não dispara, magia não conjura e a espada ainda não tem pegada real com duas mãos; exigem animações próprias antes da integração.

Controles permitem pausar, avançar quadros, restaurar a aparência e exportar o quadro composto em PNG transparente. A preferência de movimento reduzido inicia a prévia pausada. Composições são armazenadas em cache e invalidadas ao alterar a aparência. O rosto ampliado facilita conferir a cor dos olhos.

PixelLab não estava disponível entre as ferramentas conectadas nesta sessão. Nenhum asset foi gerado por esse serviço.

## Validação em 23/11/2026

`node scripts/check-character-lab.mjs` validou no Chrome as 12 combinações de animação e direção, mudança de cores, troca de peitoral, ocultação do cabelo pelo capacete, restauração, exportação, movimento reduzido e layout com 390 pixels de largura, sem erros de execução. Capturas em `art/character-lab-preview.png`, `art/character-lab-armor.png` e `art/character-lab-mobile.png`.

Os 154 testes existentes passaram e a checagem de tipos do cliente passou. A checagem do servidor permanece com TS7053 em `gameplay-service.ts:202`, anterior a esta prévia e fora deste escopo.

## Próximo passo após avaliação visual

Refinar o primeiro cabelo e roupa com arte final e âncoras por quadro, validar mãos e arma durante ataque, depois expandir o catálogo. Persistência da aparência e equipamentos autoritativos pertencem à integração posterior. Os dez penteados agora existem como protótipos de canvas e ainda precisam de acabamento artístico por direção e quadro.

