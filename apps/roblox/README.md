# Aetheria no Roblox Studio

Este protótipo usa um recorte de 30×30 tiles da praça de Brumavale, com a arte,
as colisões do mapa e os sprites do Aetheria. Inclui caminhada em quatro direções,
personalização de roupa, pele e cabelo, presença multiplayer e coleta de madeira.
A arte já vem dentro do arquivo `.rbxl` para o teste local.

## Abrir e jogar

1. Abra `work/roblox/Aetheria-Brumavale.rbxl` no Roblox Studio pelo menu **File → Open from File**.
2. Pressione **F5** para iniciar. A praça aparece na interface do cliente durante o teste.
3. Mova-se com **WASD** ou as **setas**. Use **Aparência** para alterar o personagem.
4. Aproxime-se da árvore e pressione **E** ou toque em **Coletar madeira**.
   O personagem começa com um machado. A coleta concede 3 madeiras e 10 XP de Lenhador.
5. Para testar em dupla, escolha **Server & Clients**, selecione dois clientes
   e inicie com **F7**. Alterne a aparência em um cliente e observe o outro.
   Tente coletar a mesma árvore pelos dois jogadores. A árvore leva 20 segundos
   para voltar e o servidor concede a recompensa ao primeiro pedido válido.

A interface inclui botões direcionais em dispositivos com toque. Aparência,
inventário e XP duram a sessão do protótipo. A publicação e o teste em um
dispositivo físico são etapas posteriores. Para uma experiência publicada,
o uso das imagens embutidas requer **Allow Mesh / Image APIs** nas configurações
de segurança da experiência. [Documentação de EditableImage](https://create.roblox.com/docs/reference/engine/classes/EditableImage)

## Gerar o arquivo

Use Node.js 24, as dependências do monorepo, Chrome e o [Rojo](https://github.com/rojo-rbx/rojo/releases).
Da raiz do repositório, com `rojo` no `PATH` ou `ROJO_PATH` apontando para o executável:

```powershell
node apps/roblox/build.mjs
```

O exportador lê as imagens e os metadados de `apps/client/public`, recorta
a praça e comprime as texturas RGBA em módulos de dados. O Rojo empacota
os módulos e os scripts no `.rbxl`. `CHROMIUM_PATH` permite escolher outro
executável Chromium. A prévia estática gerada fica em `work/roblox/brumavale-preview.png`.

O cliente usa imagens em camadas e ordena os objetos pelos pés dos sprites,
o que permite caminhar atrás das copas e dos telhados. O servidor recebe somente
intenções de movimento, valida colisões na mesma grade e controla a árvore,
o machado, a distância e a entrega de madeira e XP. O cliente antecipa seus
passos e interpola os dos outros jogadores.

## Validação

```powershell
luau apps/roblox/tests/rules.luau
```

Execute após gerar o projeto. Os cinco testes em Luau cobrem acesso à árvore,
colisões, rejeição de comandos inválidos, exclusividade da recompensa e opções
de aparência. O compilador Luau e o Rojo também verificaram os scripts e a
estrutura do arquivo. O playtest no Roblox Studio fica pendente neste computador.
