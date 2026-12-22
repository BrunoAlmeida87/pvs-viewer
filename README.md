# Visualizador PVS (Creo View) — web

Abre modelos Creo View (`.pvs` + `.ol`) no navegador, sem o productview.exe.

**Online:** https://brunoalmeida87.github.io/pvs-viewer/

## Uso

### No celular

Abra o site no Chrome do celular. O modelo ocupa a tela inteira; o que fica por cima é pequeno e some enquanto
você mexe no modelo.

- **Abrir**: o caminho mais simples é o **ZIP** gravado por **Exportar modelo** (veja abaixo): copie o arquivo para
  o celular e toque em **Abrir arquivo ZIP…** — ele abre direto, sem extrair. Também abre uma pasta convertida.
- **O modelo fica guardado**: depois de aberto, o ZIP é copiado para o armazenamento do site no próprio celular
  (aparece “Guardando o modelo neste aparelho… %”). Ao sair do navegador e voltar, o último modelo **reabre
  sozinho**, na mesma vista em que você parou — não é preciso escolher o arquivo de novo. Ficam guardados os três
  últimos modelos; os outros aparecem em **Abrir › Abertos recentemente**, onde o ✕ apaga a cópia. A cópia só é
  apagada por você ou se você limpar os dados do site no navegador (Configurações do Chrome › Configurações do
  site); para o Chrome não apagá-la quando faltar espaço, instale o visualizador na tela inicial.
  Modelos pequenos carregam inteiros; nos grandes aparece a escolha de seções: as seções marcadas carregam
  inteiras, e **Prévia geral** mostra o modelo todo com até cerca de 2,5 milhões de triângulos, as peças maiores
  primeiro (o resto fica em **Ferramentas › Carregar mais**).
- **Navegar**: um dedo gira (em torno do ponto tocado); dois dedos aproximam, afastam e deslocam. Toque seleciona;
  **dois toques** numa peça a enquadram (no fundo, enquadram tudo); **segurar o dedo** numa peça abre o menu dela
  (enquadrar, isolar, ocultar, vistas, copiar link…).
- **Barra inferior** (cinco ícones): árvore de peças, buscar/filtrar, enquadrar, vistas (isométrica, frente, lado,
  topo, ortográfica, vista anterior/seguinte, vistas salvas) e **Ferramentas**.
- **Peça selecionada**: uma linha acima da barra mostra o nome e os botões enquadrar, isolar, ocultar e “…”; tocar no
  nome abre as propriedades.
- **Ferramentas**: mostrar tudo, isolar, ocultar, fantasma, desfazer, exibição (estilo, luz, fundo, qualidade),
  cores, seleção, corte, medir, caminhar, camadas, bigramas, vizinhança, explodir, lista, análise, animação, abrir
  outro modelo, exportar, tela cheia, tema e desempenho. Cada ferramenta abre numa folha baixa no rodapé (ao lado do
  modelo, com o celular deitado); tocar no título da folha a recolhe para ver o modelo inteiro.
- **Medir por toque**: toque marca o ponto. Para mirar com precisão, **segure o dedo e arraste**: aparece uma mira
  um pouco acima do dedo e uma lupa; ao soltar, o ponto da mira é usado.
- **Caminhar**: o controle da esquerda anda, o da direita gira a visão (arrastar a tela também) — funcionam desde
  que a caminhada abre. Toque num piso do modelo para ficar em pé nele. A barra do topo tem: posicionar de novo, **Chão** (mantém a câmera a 1,6 m do piso,
  sobe degraus), **Colisão** (para em paredes e equipamentos), velocidade e sair. Com Chão desligado aparecem os
  botões de subir e descer (voo livre).
- **Na mesa (RA)** (realidade aumentada, em Ferramentas): o modelo aparece sobre a mesa ou o piso, pela câmera do
  celular. Aponte para a superfície e mova o celular devagar até aparecer um anel; o modelo acompanha o anel, e um
  toque o deixa ali. **Mover** leva o modelo para outro lugar; ✕ (ou o botão Voltar) sai.
  - **Na mesa** (escalas **Mesa** — o modelo inteiro com cerca de 50 cm —, **1:20**, **1:50**, **1:100**): arrastar
    com um dedo move o modelo; dois dedos aumentam, diminuem e giram.
  - **Real** (tamanho real): você fica dentro do modelo. O controle da esquerda anda (na direção para onde o celular
    aponta), **▲ ▼** sobem e descem (para trocar de pavimento), o botão de velocidade alterna entre 0,75, 1,5, 3 e
    6 m/s; arrastar com um dedo puxa o piso; dois dedos giram o modelo em volta de você. Não é preciso mirar: ao tocar
    em **Real** você já está dentro. Vindo da **Caminhada** (pelo botão **RA** na barra da caminhada, ou logo depois
    de sair dela), você começa **sob os seus pés**, no ponto onde estava a caminhada, olhando para o mesmo lado — fique
    nesse lugar de verdade, olhando para o mesmo lado, e o modelo já fica no lugar real. Senão o ponto de partida fica
    no chão logo à sua frente: ao lado da peça selecionada, ou o meio do modelo. **Mover** escolhe outro ponto do piso
    (aponte e toque).
  - **Acertar posição** (tamanho real): põe o modelo no lugar real. Escolha um equipamento perto de você (a lista
    mostra os mais próximos; também dá para digitar o código) e toque no piso junto ao pé dele, do lado em que você
    está. Um equipamento acerta a posição; um segundo, a alguns metros do primeiro, acerta também a direção. Em
    percursos longos e depois de escadas, acerte de novo.
  - **Buscar** (nas duas escalas): digite o nome ou o código (como na Busca: `dt20003` acha `LPR-DT20003`) e toque no
    resultado — ou, sem digitar, escolha o sistema (bigrama) e depois o equipamento, ou **Todo o sistema** para
    destacar todos os equipamentos dele; a seleção atual do visualizador também aparece no topo da lista. A peça fica em laranja e o resto transparente; **na mesa** a vista dá zoom nela (ela vai para onde o
    modelo estava, com uns 25 cm, e só o que está em volta continua desenhado).
    **Em tamanho real** o modelo fica no lugar e você vai até a peça, como quem procura um AirTag: um cartão no topo
    tem uma seta que aponta para ela (mesmo atrás de você), o nome, a distância em metros, o lado (à frente, à
    direita, atrás de você…) e se ela está acima ou abaixo (outro nível). O contorno dela e um marcador laranja em cima
    aparecem através das paredes; o celular vibra ao chegar a 20, 10, 5 e 2 m, e ao chegar o cartão fica verde (“Está
    aqui”) e a peça pisca. Com **Todo o sistema**, a seta vai até o equipamento mais perto. A seta só aponta certo
    com o modelo no lugar real: comece da caminhada ou use **Acertar posição** (o cartão avisa quando a posição ainda
    não foi acertada). **Ver de perto** traz a peça para a sua frente; **Voltar ao lugar** a devolve e a seta volta.
    **Só o item** esconde o resto do modelo (o contorno e o marcador continuam). O botão laranja **✕ nome** tira o
    destaque (na mesa, volta ao modelo inteiro); as escalas também voltam ao modelo inteiro. Ao sair da RA a peça
    continua selecionada no visualizador.

  Aparece o que está na tela: peças visíveis, cores, cortes e vista explodida — para ver só um sistema, isole-o
  antes. Precisa do Chrome no Android, do app **Google Play Services para RA** (ARCore) e do site em https; o botão
  só aparece onde funciona (o iPhone não tem a realidade aumentada do navegador). Em modelos grandes, as peças
  pequenas deixam de ser desenhadas quando o celular não acompanha.
- **Ir até** (em Ferramentas): diga onde você está e aonde quer ir — o caminho aparece no piso do modelo.
  - **Estou em** / **Quero ir para**: digite o nome ou o código (`dt20003`), ou escolha o sistema (bigrama) e depois o
    equipamento; a seleção atual aparece no topo. **Estou em** também aceita **Onde estou na caminhada** e **Tocar no
    modelo…** (uma peça ou um ponto do piso). Segurar o dedo numa peça também oferece **Ir até aqui…** e **Estou aqui**.
  - O caminho é uma faixa azul com setas no piso, do ponto verde (partida) ao laranja (chegada), com a distância, o
    tempo a pé e os passos em palavras (“Siga 7 m”, “Suba a escada até o nível 4,5 m”, “Vire à esquerda”, “Chegou:
    … à sua direita”). Tocar num passo mostra o trecho. **▶ Seguir** percorre o caminho na caminhada (o minimapa
    mostra a rota); **Inverter** troca partida e destino.
  - **Na RA** (Android com ARCore): o caminho no piso real, pela câmera, em tamanho real. Comece no ponto de partida,
    virado para onde o caminho vai. Uma seta no topo aponta para onde ir, com o próximo passo e quantos metros
    faltam; a faixa azul fica no chão. O celular não sabe sozinho onde está dentro da instalação (GPS e bússola não
    funcionam dentro de estrutura de aço): **Acertar posição** › escolha um equipamento perto (a lista mostra os mais
    próximos) › aponte para o piso junto ao pé dele, do lado em que você está, e toque. Um equipamento acerta a
    posição; um segundo, a alguns metros do primeiro, acerta também a direção. Em percursos longos e depois de
    escadas, acerte de novo num equipamento do caminho. **Mostrar modelo** sobrepõe o modelo à câmera.
  - **Mapa de caminhada**: na primeira rota o visualizador calcula onde dá para andar (o modelo é fatiado de cima a
    baixo pela placa de vídeo: piso com 1,8 m livres em cima, longe de paredes e guarda-corpos; degraus de até 0,4 m
    sobem sozinhos) e guarda o resultado no aparelho. **Mostrar no modelo** pinta o piso: verde onde dá para andar,
    amarelo junto de bordas, vermelho em áreas bloqueadas, roxo em áreas que não se ligam à principal; as escadas
    achadas pelo nome são linhas laranja. Ajustes: os nomes das **escadas** (que ligam os níveis, como as de
    marinheiro), os nomes das peças a **ignorar** (portas e escotilhas fechadas no modelo não bloqueiam), **Ligar dois
    pontos…** (uma escada sem nome, uma passagem), **Bloquear área…**, célula, folga, degrau e raio. **Copiar
    diagnóstico** copia só números e nomes (níveis, escadas achadas, áreas), sem a geometria. Conta o que está
    carregado: com a Prévia geral, grades e escadas pequenas podem faltar — carregue as seções do caminho.
- **Tag NFC** (em Ferramentas; Android com NFC): grava numa tag adesiva a peça escolhida e a vista de agora, e depois
  leva até ela só de encostar o celular na tag.
  - **Gravar**: escolha a peça (na árvore, na busca ou tocando no modelo), deixe a vista como quer vê-la (ângulo e
    zoom) e toque em **Tag NFC › Gravar na tag…** — ou segure o dedo na peça e escolha **Gravar na tag NFC…**.
    Encoste a tag atrás do celular e segure parada até aparecer “Tag gravada”. A tag guarda um link curto com o
    código da peça, o nome do modelo, a câmera e o que estava carregado (as seções escolhidas, a Prévia geral ou
    tudo). Em geral cabe na menor tag comum, a NTAG213; com muitas seções carregadas, o painel avisa que precisa de
    uma NTAG215 ou NTAG216.
  - **Ler com o visualizador fechado**: encostar o celular na tag abre o visualizador no link; o modelo guardado no
    aparelho com aquele nome reabre sozinho, com as mesmas seções carregadas (sem perguntar), na vista gravada, com a
    peça selecionada e piscando em laranja por alguns segundos.
  - **Ler com o visualizador aberto**: com **Ler tags com o visualizador aberto** ligado (vale depois de abrir o
    painel a primeira vez e permitir o NFC), encostar uma tag leva direto à peça, sem recarregar, carregando as seções
    da tag que faltarem (o que já está carregado continua). Se a tag for de
    outro modelo guardado no aparelho, ele é aberto; se não estiver no aparelho, a peça é procurada no modelo aberto,
    com um aviso.
  - Precisa do Chrome no Android, do NFC ligado no celular e do site em https (como no GitHub Pages). O iPhone abre o
    link de uma tag já gravada, mas não grava tags pelo navegador. Tags gravadas com o site de um endereço abrem
    esse mesmo endereço.
- **Versão**: aparece no topo de **Ferramentas** e na realidade aumentada (por exemplo, `v1.7.0`).
- **Instalar**: no menu do Chrome, **Adicionar à tela inicial** instala o visualizador como aplicativo; depois de
  aberto uma vez, ele funciona sem internet. (O site precisa estar em https, como no GitHub Pages.)

Tablets usam a mesma interface do PC, com botões maiores; os gestos de toque são os mesmos.

Para exportar um modelo 3D no computador, clique com o botão direito na **árvore original**: no nó principal
para exportar tudo, ou em uma seção/peça para exportar só esse trecho. Escolha **Exportar modelo 3D…**. O
comando também está na barra superior como **Exportar modelo**; sem seleção, ele exporta tudo. Funciona com
pastas convertidas e com o modelo original (`.pvs` + `.ol`): no segundo caso, converte as peças escolhidas
durante a exportação. O resultado web é um ZIP, que abre direto em **Abrir arquivo ZIP…** no PC ou no celular
(também pode ser extraído e aberto como pasta). Não é preciso criar um grupo. Em navegadores com seletor de
salvamento compatível, o ZIP é gravado diretamente no disco; em outros, é baixado pelo navegador e pode exigir
memória livre para modelos grandes.

Para conferir a interface localmente, execute `python viewer/serve.py --host 0.0.0.0 --no-browser` na pasta `source` e abra no celular o
endereço IP do computador com a porta `8080` (por exemplo, `http://192.168.1.10:8080/`). Para usar o seletor
de pasta avançado (`showDirectoryPicker`), sirva por HTTPS; no endereço HTTP da rede local o navegador pode
oferecer apenas o seletor alternativo de arquivos. `?mobile` na URL força a interface de celular no PC.

### Direto no navegador (sem instalar nada)

Abra o link acima, clique em **Abrir pasta do modelo…** e escolha a pasta que contém o `.pvs` e os `.ol`
(por exemplo `Maquete SBR`). O navegador lê e converte o modelo na hora, usando vários núcleos
(o SBR, com 58 mil peças, leva cerca de 1 a 2 minutos).

O cartão de abertura lista os modelos **abertos recentemente**: um clique reabre a pasta ou o ZIP (o navegador pode
pedir de novo a permissão de leitura). Um endereço com `?peca=CODIGO` (por exemplo `…/viewer/?peca=LPR-DT20003`)
seleciona e enquadra o equipamento com esse código ou nome assim que o modelo abre; o botão direito numa peça tem
**Copiar link desta peça**. Quem recebe o link precisa abrir o mesmo modelo.

Os arquivos são lidos no seu computador e **não são enviados para nenhum servidor**. No Chrome e no Edge o
navegador só pede permissão para ver a pasta; em outros navegadores aparece um aviso de “upload”, mas os
arquivos também não saem do computador.

### Com conversão prévia (abre em segundos)

```
python tools/build.py "X:\Arquivos\03 - Trabalho SBR\Maquete SBR\SBR.pvs" viewer/data
python viewer/serve.py
```

`serve.py` abre http://localhost:8080 com o modelo de `viewer/data`. A pasta convertida também pode ser escolhida
em **Abrir pasta do modelo…**. Para servir uma pasta original:
`python viewer/serve.py --model "X:\...\Maquete SBR"` e abrir `http://localhost:8080/?pvs=model/SBR.pvs`.
`?abrir` força o seletor de pasta.

No aplicativo desktop, a tela **Abrir modelo** também oferece **Converter modelo para abertura rápida…**.
Escolha a pasta original (`.pvs` + `.ol`) e depois a pasta onde salvar. O aplicativo cria uma nova pasta
`NOME-convertido` no destino, sem alterar os arquivos originais. Abra essa pasta no aplicativo para usar o
modelo convertido. A conversão acelera a abertura, mas mantém os mesmos triângulos: em placas com pouca
memória de vídeo, escolha as seções antes de carregar para reduzir o uso de GPU.

Com uma pasta convertida aberta no aplicativo desktop, **Exportar modelo** grava uma nova pasta `NOME-modelo`.
Se o modelo original estiver aberto, a exportação gera um ZIP. A seleção reduz o tamanho, sem simplificar os
triângulos das peças escolhidas. Não é preciso carregar toda a
geometria na tela do desktop para exportá-la.

A aba **Minha estrutura** permite criar grupos próprios, adicionar as peças selecionadas na árvore original,
mover grupos para dentro de outros grupos e salvar ou importar a organização em JSON. A organização também
fica guardada localmente para o mesmo modelo. Nessa aba, **Exportar seleção em OBJ** grava as malhas das peças
selecionadas em coordenadas do modelo (metros). O OBJ contém triângulos, sem superfícies CAD editáveis.
**Exportar grupos (JSON)** salva apenas a organização criada nessa aba, sem geometria 3D.
**Criar grupo** já coloca no grupo as peças que estiverem selecionadas.

**Exportar a estrutura reorganizada** gera a árvore nova: os grupos no topo, antes das montagens originais; uma
montagem que foi inteira para um grupo leva junto as suas submontagens; as peças fora dos grupos podem ficar onde
estavam, ir para “Peças fora dos grupos” ou ficar de fora.
- **Exportar PVS**: um `.pvs` novo, que o Creo View e este visualizador abrem. Nada do original se perde (nomes,
  propriedades, caixas, miniaturas): só muda quem está dentro de quem. Ele aponta para os mesmos `.ol`, então precisa
  ficar na mesma pasta deles. Com uma pasta convertida aberta, o visualizador pede o `.pvs` original.
- **Exportar pasta convertida**: uma pasta nova no formato que o visualizador abre mais rápido, com a geometria
  copiada da pasta convertida aberta (Chrome/Edge ou aplicativo desktop).

### Abas de vista
Acima do modelo ficam as abas de vista: **Modelo** é o modelo inteiro, como sempre; cada outra aba mostra só os
itens incluídos nela, com a sua própria câmera, e lembra o que foi ocultado ou mostrado ali (em uma aba, “Mostrar
tudo” mostra tudo daquela aba). **+** cria uma aba com as peças selecionadas. Clique com o botão direito num item
da árvore, num resultado da Busca ou numa peça no 3D: **Incluir em “…”** / **Tirar de “…”** para qualquer aba,
**Nova vista com isto**, além de enquadrar, isolar, ocultar e mostrar na árvore. Para **renomear** uma aba: duplo
clique nela, o ✎ ou o botão direito → Renomear (o nome vira um campo: Enter ou clicar fora salva, Esc cancela). O
botão direito na aba também duplica e fecha; × (ou o botão do meio) fecha. As abas ficam salvas no navegador, por modelo.

### Isométrico (tubulação)

O botão **Isométrico** (no celular, em Ferramentas) abre, em tela cheia sobre o modelo, o sistema de isométricos de
tubulação de [vladimirgianotti/isometrico](https://github.com/vladimirgianotti/isometrico) (pelo fork
[BrunoAlmeida87/isometrico](https://github.com/BrunoAlmeida87/isometrico)): desenho isométrico cotado em folha A4,
3D do tubo, biblioteca de conexões e a aba **Spools**, com a lista de spools importados (guardada no aparelho; abrir
um spool o leva ao isométrico, e as edições voltam para a lista). **Modelo 3D** volta ao modelo; **ver no modelo**,
num spool que veio do visualizador, seleciona e enquadra as peças dele. Funciona sem internet e no `.exe`.

A cópia fica em `viewer/isometrico/` e é atualizada a partir do fork com
`python tools/sync_isometrico.py ../isometrico` (o three.js passa a vir de `viewer/vendor/`).

**Ver isométrico** (na hora, sem salvar arquivo): selecione um spool (ou uma linha, um pacote) e use *Ver isométrico
do spool* nas propriedades da peça, no botão direito ou, no celular, o botão de curva no cartão da seleção (ou
*Spools* em Ferramentas). O isométrico é calculado pela malha do próprio modelo aberto e abre na aba Isométrico —
nada fica no repositório nem precisa ser baixado antes, e funciona com qualquer modelo que tenha spools. Com mais de
300 spools ele pergunta antes (pode levar minutos; prefira uma linha ou um pacote).

**Exportar spools**: no botão direito (*Exportar spool…* num spool, *Exportar N spools…* numa linha, pacote ou seção),
em **Spools do modelo** na aba Isométrico e em *Exportar spools (isométrico)* na aba Minha estrutura. Pega os spools da seleção (sem seleção, os visíveis), gera o isométrico de cada um, salva o
`.json` (pacote `isometrico-spools`), importa na lista de Spools (um spool só abre direto no isométrico) e desenha a
linha de centro sobre o modelo para conferir: vermelho = linha, verde = ponta inicial, azul = ponta final, laranja =
spool com alerta (o botão direito tem *Ocultar linhas de centro dos spools*).

No SBR cada spool é **uma peça** com "SPOOL" no nome (`SMB-P4161453 - PIPING SPOOL DEFINED BY INTEGRATION`), dentro da
linha (`LPR-DV50103Y1`: o 5 depois das duas letras do bigrama), dentro do pacote (`SMB-0S04-OUT-…`), dentro da seção.
As propriedades só têm `libelle` e `part_objectid`; o resto sai da malha da peça (o `.ol`):
- **linha de centro**: as bordas circulares do tubo (arestas do CAD) são as estações; retas ligam bordas alinhadas e
  cada curva vira o ponto de cruzamento dos eixos dos trechos vizinhos (polilinha de cantos vivos). Quando o `.ol` traz
  a linha de centro do CAD como arestas (o caso comum), ela diz quem é vizinho de quem, mesmo faltando bordas;
- **Ø externo** (o tubo é maciço no modelo: a espessura não sai da geometria), **raio de cada curva** (`r`, em mm, no
  trecho que começa na curva; o isométrico usa esse raio no desenvolvido, na tabela *Bending data*, na checagem de
  reta curta e no 3D), **rD** = raio geral ÷ Ø (mediana das curvas, para as curvas sem raio medido) e **comprimento
  desenvolvido** (vai para a lista de materiais: `TUBO OD14`, em metros);
- **pontas** = centro exato da borda circular da ponta do tubo. A conexão da ponta é estimada pelo que há em volta
  (porca sextavada → brasagem; flange com o tubo entrando → sobreposto; senão de pescoço) e sempre gera um aviso
  "confira"; a face externa, a direção e as medidas da conexão ficam em `iso.origem.pontas`. No **flange de
  pescoço**, como nos documentos de fabricação: o tubo termina na solda (o pescoço do flange tem o Ø do tubo; a borda
  da solda é a seguinte depois do fim do cone), a ponta do isométrico é a **face do flange** e `conn.p.A` = face →
  solda (o isométrico cota face → solda, solda → canto e o total, e desconta A no corte). Conferido com o documento do
  P4164595: cantos, ângulos, raio 2,85D, Bending data, coordenadas das faces e tubo 2,016 m iguais;
- **conector de brasagem** (porca): nos documentos a ponta fica na face de vedação, além do fim do tubo. Essa
  distância é do catálogo do conector e não está no modelo; vem da tabela `BRA_A` (por Ø externo; por enquanto
  OD36 = 8 mm, conferido com o P4148188). Ø fora da tabela: a ponta fica no fim do tubo, com aviso;
- **sentido**: o spool começa pela ponta mais baixa (Z), como nos documentos conferidos;
- **"BRA"** dos documentos não é brasagem (aparece também em spool de aço com flanges): o export não marca;
- **balões** = número do item da lista (tubo = 1; cada ponta, o item da sua conexão);
- **avisos** (para conferir): ramais/tês (só a linha principal entra no isométrico),
  linha de centro que não cobre a caixa envolvente da peça, reduções e outras peças separadas na mesma linha.
- Cabeçalho: `item` = código sem `SMB-`, `line` = a linha (`LPR-…`), `idno` = a linha sem `LPR-`. Coordenadas do
  modelo: `start` em metros, `segs` com os pontos absolutos em mm (formato v4 do isométrico).

No SBR inteiro (9.925 spools), 96% saem sem alerta; os ~4% restantes (386) pedem conferência (ramais reais, peças
além do tubo, linha de centro que não cobre a caixa envolvente). O desenvolvido calculado pelo isométrico bate com o
do modelo em 1 mm ou menos em 98,8% dos spools; passa de 20 mm em 8, que têm curvas sem raio medido (o raio geral entra
no lugar).

O mesmo em linha de comando, direto na pasta do modelo (lê o `.pvs` e os `.ol`, em paralelo; uns 3–4 minutos no SBR).
`tools/pvs_spools.py` faz exatamente o que `viewer/lib/spools.js` faz (mesmos passos; os testes cobrem os dois):

```
python tools/pvs_spools.py "X:\Arquivos\03 - Trabalho SBR\Maquete SBR\SBR.pvs"   # grava spools-SBR.json ao lado do .pvs
python tools/pvs_spools.py SBR.pvs --filtro LPR-KT5             # só os spools cujo código ou linha contém o texto
python tools/pvs_spools.py SBR.pvs --inspecionar --filtro DV5   # mostra como a tubulação está na árvore
```

### Animação de montagem (tecla V)
Um roteiro de **etapas**; em cada etapa um conjunto de peças chega ao lugar (desliza de uma direção, de fora
espalhadas ou da câmera; surge por transparência; ou aparece) e a câmera acompanha (enquadra a etapa, enquadra e gira,
mantém, vai para uma vista gravada ou mostra tudo). As **peças fixas** ficam no lugar o tempo todo, normais,
transparentes ou em cinza: “Visíveis agora” usa o que está na tela; “Perto das etapas…” só o que fica em volta delas
(mais leve e mais fácil de ler).
- **+ Etapa com a seleção**, **Uma por filho** (cada item dentro da montagem selecionada vira uma etapa) e
  **Seguir o circuito…**: ordena a seleção pelo caminho (do ponto mais extremo, sempre para o vizinho mais próximo),
  agrupando as peças de um mesmo equipamento, e divide em trechos que chegam peça após peça — por exemplo, selecione
  um bigrama em Bigramas → Selec. e gere a montagem do sistema.
- Clicar numa etapa mostra o modelo no momento em que ela termina; a barra de tempo mostra qualquer instante;
  espaço reproduz/pausa; velocidade, repetir e “câmeras da animação” (desligado, a câmera fica livre).
- **Gravar vídeo** reproduz do início e salva um `.webm` do que aparece na tela (em tempo real: numa placa de vídeo
  lenta, use menos peças fixas). Várias animações por modelo, salvas no navegador e exportáveis em JSON.

Os modelos (`viewer/data/`) não vão para o repositório (`.gitignore`). Three.js e fflate ficam em
`viewer/vendor/`, e um *service worker* (`viewer/sw.js`) guarda uma cópia dos arquivos do visualizador: depois de
aberto uma vez ele funciona sem internet. Com conexão, cada arquivo é sempre conferido com o servidor, então uma
atualização do site vale na hora, sem misturar versões.

Para modelos grandes, marque **Escolher as seções antes de carregar** no cartão de abertura (ou use `?regioes`
na URL): só as seções escolhidas são lidas, e o botão **Carregar…** traz o resto depois.

### Versão desktop (Windows, recomendada para modelos grandes)

`desktop/` empacota o mesmo visualizador com Electron num executável portátil (`VisualizadorPVS-<versão>.exe`,
~110 MB, não precisa instalar). Vantagens sobre o navegador: usa a **placa de vídeo dedicada** (NVIDIA/AMD) mesmo em
notebooks com placa integrada, tem mais memória disponível, abre a pasta do modelo sem pedidos de permissão e
funciona offline. Arrastar a pasta do modelo sobre o `.exe` (ou passá-la na linha de comando) abre direto.

**Pelo GitHub (automático):** o workflow [`desktop.yml`](.github/workflows/desktop.yml) gera o executável no
GitHub Actions a cada push no `main` que muda o visualizador, e quando você clica em **Run workflow** na aba
Actions. O `.exe` portátil e um ZIP com a pasta do programa (`…-pasta.zip`: extraia uma vez e abra
`Visualizador PVS.exe`; abre mais rápido, porque o `.exe` portátil extrai ~110 MB a cada abertura) ficam anexados
à execução como artefato “VisualizadorPVS-windows”. Ao criar uma tag `v*`
(por exemplo `git tag v1.2.0 && git push origin v1.2.0`), ele também cria um **Release** com o `.exe`, na versão
da tag.

**Na sua máquina:**

```
cd desktop
npm install
npm run dist
```

O executável e o ZIP saem em `desktop/dist/`. `npm start` roda sem empacotar; `npm run test:electron` abre o
aplicativo de verdade com o modelo de exemplo e confere abertura, spools e o aviso ao sair (no Linux sem tela:
`xvfb-run -a npm run test:electron`). Se o npm bloquear o script de instalação do
Electron, rode `npm install-scripts approve electron` e depois `node node_modules/electron/install.js`. O ícone
(`desktop/build/`) é gerado por `python desktop/scripts/make-icon.py`; o build local não grava o ícone no `.exe`
(isso exige o modo de desenvolvedor do Windows), o do GitHub grava.

## Desempenho

Os blocos são desenhados de frente para trás (os pixels escondidos são descartados antes de serem pintados), e um
clique desenha só a região em volta do cursor, não o modelo inteiro. O que mais pesa é a placa de vídeo: o SBR tem 55,6 milhões de triângulos. Em notebooks com duas placas, o Windows
costuma pôr o navegador na integrada (Intel). No SBR, girando o modelo inteiro: **Intel UHD ≈ 4 quadros/s**,
**NVIDIA RTX 2060 ≈ 22 quadros/s** (35 na qualidade “rápida”). O painel **Exibição › Mostrar desempenho** (tecla P)
mostra qual placa está em uso e avisa quando é a integrada. Para o navegador usar a dedicada: Configurações do
Windows › Sistema › Tela › Elementos gráficos › escolher o Chrome/Edge › **Alto desempenho**, e reabrir o navegador.
A versão desktop já pede a dedicada sozinha.

Também ajudam: **Qualidade** (Exibição) automática ou rápida, que deixa de desenhar peças pequenas enquanto a câmera
se move — a automática se ajusta sozinha à máquina: mede o tempo entre os quadros e desenha mais ou menos detalhe
(e, em último caso, menos resolução) para manter o movimento fluido; carregar só as seções necessárias; deixar SSAO e arestas desligados em máquinas fracas; e usar a pasta
convertida pelo `build.py`, que abre em segundos.

## Recursos

- **Árvore** da montagem com visibilidade por nó; **propriedades** e miniatura da peça selecionada.
- **Busca** de texto na estrutura (ou `/regex/`), com lista de **bigramas** pronta para escolher e opção de buscar
  também nas propriedades. Em texto, maiúsculas, acentos, traços e espaços não contam (`LPREX` acha `LPR-EX20003`);
  várias palavras = todas precisam aparecer. Ações em todos os resultados (selecionar, isolar, ocultar, colorir, zoom, listar).
  **Por propriedade**, na mesma caixa: `Material=S355*` (`*` qualquer texto, `?` um caractere), `Thickness>10`
  (`>` `<` `>=` `<=`, vírgula ou ponto decimal, unidade depois do número aceita), `Thickness=8|10|12` (um ou outro),
  `Description~TUBE` (contém), `Material!=S355` (tem a propriedade, com outro valor). Nome de propriedade com espaço
  entre aspas: `"Unit weight">50`. Maiúsculas, acentos e separadores no nome da propriedade não contam
  (`unit_weight>50` também vale). Condições e palavras se somam (`bomba Material=S355*`). Só vira condição o que tem
  à esquerda o nome de uma propriedade do modelo; o resto é buscado como texto, como antes. A linha de resultados
  mostra as condições entendidas (“condição: Thickness > 10”). **Buscas salvas**: “Salvar busca” guarda a busca
  (texto, bigrama, tipo de item e a opção das propriedades) com um nome; escolhê-la na lista busca de novo. Vale para
  qualquer modelo e para uma nova versão do mesmo modelo (guarda a busca, não os números das peças).
- **Barra lateral redimensionável**: arraste a linha entre ela e o modelo (duplo clique volta a 340 px); a largura fica salva.
- **Seleção**: clique, Ctrl+clique (soma/remove), Shift+arrastar (área), Alt+clique (sobe um nível); inverter,
  pai/filhos/irmãos, mesma cor, mesmo valor de uma propriedade.
- **Cores**: colorir e mudar a opacidade da seleção, modo fantasma, colorir por regra (material, espessura, seção,
  subsistema…) com legenda clicável, restaurar cores.
- **Conjuntos** de seleção e **esquemas de cores** com nome, salvos no navegador.
- **Exportar para outros programas**: botão direito num item (ou na seleção) › **Exportar em glTF (.glb)…** ou
  **Exportar em IFC…**, e os botões em Minha estrutura (a seleção, ou tudo o que está visível). glTF: qualquer
  visualizador 3D na web ou o Blender, com a árvore da montagem, as cores e as propriedades. IFC4: ferramentas BIM
  (Navisworks, Solibri, BIMcollab…), cada peça um elemento com a malha, a cor e as propriedades (inclusive o
  bigrama e o caminho na árvore). A geometria é a mesma malha triangulada do visualizador, em metros.
- **Lista de peças** com filtro, ordenação e exportação CSV; **estatísticas** por grupo (contagem e soma de Unit weight).
- **Exibição**: sombreado (suave ou plano), sombreado + arestas do CAD, linhas ocultas, só arestas, raio-X;
  oclusão ambiente (SSAO); fundo e iluminação configuráveis (ficam salvos no navegador).
- **Corte**: planos X/Y/Z com dois limites cada, caixa de corte (inclusive em volta da seleção), inverter,
  tampa hachurada nas peças cortadas. **Plano em qualquer direção**: “Plano por uma face…” e um clique numa face
  (parede, piso, lateral de um equipamento) cria um plano que passa por ela, na direção dela; a profundidade leva o
  plano para dentro, “Inverter lado” e “Olhar de frente” (bom para ver o corte). Fica nas vistas salvas.
- **Rótulos** (Exibição › Rótulos, tecla **R**, “Rótulos” no celular): o código de cada equipamento visível flutua
  sobre ele — sobre a parte que aparece, sem rótulos para o que está escondido nem rótulos sobrepostos (os maiores
  primeiro). Somem enquanto a câmera se move e voltam quando ela para. Clicar num rótulo seleciona o equipamento.
- **Marcações à mão** (botão **Marcar**): caneta, seta, caixa e texto sobre a vista, em seis cores e três espessuras,
  com desfazer. Ficam presas à vista em que foram feitas (ao girar o modelo somem; “Voltar à vista das marcações”);
  “Salvar como vista” guarda junto da vista salva (e do link e do arquivo da vista) e elas entram no PNG.
- **Manequim** (botão **Manequim**): pessoa de 1,60, 1,75 ou 1,90 m em pé, agachada ou com os braços para cima,
  posta com um clique num piso, de frente para a câmera; gira de 15 em 15°. “Verificar contato” compara o corpo com
  as peças em volta: lista as peças em que encosta (ele fica vermelho) ou a folga mínima até a mais próxima (o piso
  em que está não conta). Fica nas vistas salvas.
- **Rota de retirada** (botão **Retirada**): selecione o equipamento e toque em “Usar a seleção”; marque o caminho
  com pontos clicados no modelo (ele vai até eles mantendo a altura, ou com a altura) e Subir / Descer; o equipamento
  percorre o caminho na tela. “Verificar a rota” testa o caminho em passos pequenos contra a malha real das peças:
  lista os trechos onde ele bate e com o quê (tocar num trecho leva o equipamento até lá), marca esses pontos em
  vermelho e dá a folga mínima quando passa. O que já encosta nele onde está (base, piso) conta como apoio.
- **Ir até** (botão **Ir até**): o caminho a pé de um equipamento (ou de onde se está na caminhada, ou de um ponto
  tocado) até outro, no piso do modelo, com instruções, “Seguir” na caminhada e as setas na realidade aumentada (veja
  “No celular”). Usa o mapa de caminhada, calculado do próprio modelo e guardado no navegador. Para experimentar sem
  um modelo real: `python tools/navsample.py viewer/data` cria uma instalação de teste (dois conveses, escada, escada
  de marinheiro, porta, grade, equipamentos `LPR-…`) que abre com `python viewer/serve.py`.
- **Vista 2D com cotas** (botão **Vista 2D**): planta, frente, lateral ou a vista atual, como desenho de linhas —
  arestas do CAD e contornos das superfícies curvas, só o que se vê (linhas ocultas removidas) —, com os cortes:
  onde um plano de corte está de frente para a vista, o contorno das peças cortadas sai em linha grossa. Cotas
  gerais, as distâncias do painel Medir como cotas e, se quiser, os códigos dos equipamentos; folha A4 a A1 em
  escala escolhida ou ajustada, com carimbo. Salva em **PDF**, **SVG** ou **DXF** (milímetros, 1:1, por camadas).
  Para a planta de um pavimento: corte em Z (ou plano por uma face no piso) e escolha Planta.
- **Camadas** (tecla K): as camadas do Creo, lidas dos `.ol`, com quantas peças cada uma tem; ligar/desligar,
  selecionar as peças de uma camada. A **camada 99** (espaço que um equipamento pode ocupar, como o giro de uma
  porta) começa desligada; a escolha fica salva por modelo e entra nas vistas salvas. Medição, folga e
  interferência ignoram as camadas desligadas.
- **Bigramas** (tecla B): o bigrama são as duas letras do código do equipamento que dizem a que sistema
  (diagrama) ele pertence (`LPR-DT20003` → `DT`). O PVS não guarda isso como campo, só dentro do código
  (`part_objectid` / nome); o visualizador extrai ao carregar e grava como a propriedade **Bigrama**, que
  aparece em Propriedades, Busca, "Mesmo valor de", Cores por propriedade e Lista de peças. O painel lista
  cada bigrama com a quantidade de peças e permite mostrar/ocultar, isolar (**Só**) ou selecionar. A peça
  herda o bigrama do conjunto acima quando não tem código próprio; códigos com três letras
  (`LPR-GBA04C`) seguem outro padrão e ficam sem bigrama.
- **Vizinhança** (tecla N): mostra só as peças selecionadas e o que está em volta, numa esfera ou num cubo
  (medidas iguais ou por eixo) de tamanho ajustável, com centro na seleção ou num ponto clicado; peças inteiras
  (conferidas pela geometria real) ou recortadas exatamente na forma; vizinhas semitransparentes; “Sair” volta à
  visibilidade de antes.
- **Vista explodida** por seção, subsistema, nível 3 ou peça.
- **Navegação**: gira em torno do ponto clicado, cubo de vistas, transições suaves ao enquadrar e trocar de vista,
  teclado (setas, + e −, Home, 1 a 5), **vista anterior / seguinte** (Backspace) e modo caminhada em primeira pessoa
  com **Posicionar** (ficar em pé num ponto do modelo), **Chão** (altura fixa de 1,6 m sobre o piso) e **Colisão**,
  e **minimapa** (botão **Mapa** na barra da caminhada): planta vista de cima, cortada pouco acima dos olhos (mostra o
  pavimento em que se está), com “você está aqui” e o cone de visão; tocar no mapa leva até o ponto.
- **Realidade aumentada** (Android): o modelo, como está na tela, sobre a mesa ou o piso, em escala de mesa, 1:20,
  1:50, 1:100 ou real; na mesa um dedo move e dois dedos aumentam e giram; em tamanho real um controle anda, ▲ ▼
  trocam de pavimento e você começa onde estava na caminhada ou ao lado da seleção (botão **Na mesa (RA)**);
  **Buscar** em tamanho real mostra uma seta até a peça, com a distância (como um AirTag), e **Acertar posição** põe
  o modelo no lugar real tocando no pé de equipamentos.
- **Tags NFC** (Android): gravar a peça e a vista de agora numa tag adesiva; encostar o celular na tag (com o
  visualizador aberto ou fechado) abre o modelo nessa vista, com a peça selecionada e piscando.
- **Realce**: a peça sob o cursor fica mais clara e mostra o nome (Exibição › Realçar a peça sob o cursor).
- **Desfazer / refazer** (Ctrl+Z, Ctrl+Y): ocultar, isolar, mostrar tudo, colorir e mudar a opacidade.
- **Medir**: distância (com ΔX/ΔY/ΔZ), ângulo, coordenadas de um ponto, raio e diâmetro de arestas circulares,
  folga entre duas peças, dimensões e peso da seleção (Unit weight, que é a massa da peça em kg, mais volume ×
  densidade para as peças sem ele). Os pontos se ajustam a vértices e arestas.
- **Vistas**: vistas salvas (câmera, visibilidade, cores, estilo, corte, explosão, seleção, notas e medições),
  link e arquivo para compartilhar, PNG em alta resolução, notas 3D e as **figuras do Creo View** (`ann*.ast`) da
  pasta do modelo. Medições, marcações à mão e manequins só ficam guardados numa vista (ou no link / arquivo dela):
  no navegador, fechar a aba, recarregar ou abrir outro modelo com algum deles mudado desde a última vista salva faz o
  navegador perguntar antes de sair. (Notas 3D, Minha estrutura e animações se salvam sozinhas.)
- **Análise**: comparação com outra versão do `.pvs` (alteradas, removidas, novas) e verificação de interferências e
  contatos entre a seleção e as peças visíveis.

Interface: barra única, sempre em uma linha (quando a janela é estreita os rótulos somem e as ferramentas menos
usadas vão para o menu **Mais**), tema claro/escuro (botão da lua), barra lateral recolhível, painéis flutuantes arrastáveis (um por vez; duplo clique no título volta à posição inicial),
placa de vídeo em uso na barra de status e lista de atalhos no botão do teclado.

Mouse: esquerdo gira em torno do ponto sob o cursor, direito/meio desloca, roda dá zoom no cursor. Clique seleciona,
duplo clique enquadra a peça (no fundo, enquadra tudo), botão direito abre o menu da peça. Cubo de vistas: clique
numa face, aresta ou canto.
Teclas: F enquadrar · Z zoom na seleção · I isolar · H ocultar · A mostrar tudo · G fantasma · L lista · R rótulos ·
E arestas · X raio-X · C corte · N vizinhança · K camadas · M medir · P desempenho · Esc limpar seleção ·
Ctrl+Z desfazer · Ctrl+Y refazer.
Navegação pelo teclado: setas giram a vista (com Shift, deslocam) · + e − zoom · Home enquadra tudo · 1 frente ·
2 lado · 3 topo · 4 isométrica · 5 ortográfica · Backspace vista anterior (com Shift, a seguinte).
Caminhada (botão **Caminhar**): começa como voo livre a partir da vista atual. W/S frente e trás, A/D lados, Q/E desce
e sobe, arraste para olhar, Shift corre, roda muda a velocidade, Esc sai. **P** (Posicionar) e um clique num piso
colocam você em pé nesse ponto e ligam **G** (Chão) e **C** (Colisão), que também podem ser ligados e desligados à parte.

Uma pasta convertida por uma versão anterior do `build.py` ainda abre, mas sem o que veio depois (arestas,
sombreado suave, LOD, camadas); rode o `build.py` de novo para ter tudo.

Funcionalidades planejadas: [ROADMAP.md](ROADMAP.md).

## Desenvolvimento

O visualizador roda direto do código-fonte, sem build nem dependências npm (`python viewer/serve.py`, ou o
aplicativo desktop). As ferramentas ficam no `package.json` da raiz (`npm install` uma vez):

```
npm run lint                     # ESLint em todo o JavaScript
cd desktop && npm test           # testes Node (parsers, geometria, spools, segurança do desktop…)
python -m unittest discover -s tools -p "test_*.py"   # testes Python (inclui a paridade dos spools com o JS)
npm run test:browser             # o site montado no Chromium com o modelo de tests/fixtures (PVS_SOURCE=1: o código-fonte)
npm run build                    # monta o site publicado em _site/ (bundle com hash, service worker, CSP)
```

O **site (GitHub Pages)** é publicado pelo workflow [`pages.yml`](.github/workflows/pages.yml) a cada push no `main`,
só depois de ESLint, testes e testes no navegador passarem; o site sai de `tools/build-site.mjs` (só `index.html` e
`viewer/`, nos mesmos endereços). Em Settings › Pages, a fonte precisa ser “GitHub Actions”. Os testes rodam em todo
push e pull request ([`tests.yml`](.github/workflows/tests.yml)). Uma versão só para tudo: `VERSION` em
`viewer/ui/util.js`, igual em `desktop/package.json` e `tools/pvs_spools.py` (um teste confere). O registro das
mudanças e do que foi medido fica em [MELHORIAS.md](MELHORIAS.md).

## Como funciona

| Arquivo | Formato | Leitores |
|---|---|---|
| `.pvs` | `PV-PVS0301C` + membros gzip; tags de 16 bits (id 9 bits, tamanho, flags, filhos), varints LEB128, tabela de símbolos. Tag 0x20 componente, 0x21 instância (posição em double + matriz 3×3), 0x23 arquivo `.ol` + bbox, 0x26 miniatura; tag 3 propriedades (0x2a por componente, 0x2b nome + valor) | `tools/pvs.py`, `viewer/lib/pvs.js` |
| `.ol` | `DIV-OL07BL`, índice de seções gzip; registros `u32 tag / i32 tamanho`. Seção 0 materiais, seção 1 malhas (face 0x0D → vértices 0x16 com normais → malha 0x18 → strips 0x1A / triângulos 0x1B / fans 0x19), seção 2 arestas (aresta 0x12 → pontos 0x16 → polilinha 0x1C / pares 0x1D). Camadas: na seção 0, tag 0x03 = {texto “Layer”, u32 n, n nomes}; cada face tem um filho 0x0A {0, u32 n, índices nesses nomes}. As arestas não têm camada: recebem a da face cujo vértice coincide com o seu primeiro ponto | `tools/ol.py`, `viewer/lib/ol.js` |
| `ann*.ast` | `!/EMK V7.0  !/`, nome da figura, lista de caminhos `/@@PV-AUTO-ID@@NNN/...` (NNN = número do filho na montagem), depois um membro gzip com a câmera e um registro por componente: `0x96` caminho, marcadores até `0xCA` (`0x9A` visível, `0x97` cor 3×f32, `0xAF` opacidade). Componentes fora da lista ficam ocultos | `viewer/lib/ast.js` |

O formato foi obtido por engenharia reversa de `libpvsparser_vs16.dll` e `libolparser_vs16.dll` (Creo View Express).
No SBR todas as instâncias têm transformação identidade, ou seja, a geometria dos `.ol` já está em coordenadas
globais; transformações não identidade ainda não são aplicadas.

A geometria é agrupada em blocos de até 65.535 vértices (posições quantizadas em uint16, vértices duplicados
fundidos, índice da peça em cada vértice) — em Python (`tools/build.py`) ou em Web Workers no navegador
(`viewer/lib/olworker.js`). Só as faces curvas guardam normal (int8); as faces planas usam o sombreado plano,
que é exato, e se fundem com os vizinhos, o que deixa a malha só ~6% maior. As arestas do CAD são pares de índices
nos mesmos vértices e só vão para a GPU quando um estilo com arestas é usado. O visualizador (Three.js/WebGL2)
calcula o sombreamento na GPU, seleciona por *GPU picking*, controla visibilidade, seleção e deslocamento
(vista explodida) por peça em texturas e corta no fragment shader; a tampa do corte é a face interna das peças
fechadas (os triângulos seguem as normais do CAD).

As peças são separadas em três classes de tamanho (pequenas, médias e grandes, em relação ao modelo), cada uma
nos seus próprios blocos; o tamanho da maior peça de cada bloco permite deixar de desenhar os blocos cujas peças
ficariam com poucos pixels na tela (LOD). Medição, folga e interferência leem de novo a geometria de cada peça
(dos `.ol` ou dos blocos convertidos) e calculam numa árvore de caixas (BVH) num Web Worker (`viewer/lib/geom.js`).
