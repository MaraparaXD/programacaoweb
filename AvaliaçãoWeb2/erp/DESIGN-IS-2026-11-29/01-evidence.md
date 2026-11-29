# Evidências anteriores ao redesign

Coleta por agentes de estrutura, visual, texto/acessibilidade e peso/requisições. Medições no Chrome local com dados temporários; nenhuma credencial real usada nas capturas.

## Estrutura

`public/index.html:15–231`: 134 controles estáticos, 17 formulários e 17 tabelas; profundidade DOM máxima 11. Após login: 11 seções renderizadas, 528 controles com retângulos de layout e documento de 14.673 px em 1366×768. A contagem inclui controles abaixo da dobra.

## Visual

`public/style.css:13–15,465–466`: login herda grid de 230 px; formulário mede 182 px de largura no desktop. `style.css:48–51` reutiliza texto #b6c6d5 em fundo branco no subtítulo, contraste 1,75:1. CSS contém 42 cores hex, 26 valores de espaçamento e 10 tamanhos de fonte declarados. `style.css:282–285` oferece foco; há estados de erro, sucesso, vazio, loading e disabled, mas sem carregamento individual de tabela.

## Texto e acessibilidade

`public/app.js:538–541`: detalhes mostram colunas técnicas e JSON. `app.js:84–99`: edição e filiais usam prompts e IDs. `index.html:111–131`: 316 e 336 dividem o mesmo bloco. `app.js:399,413,416,514,519`: itens dinâmicos sem rótulos acessíveis. Não há skip-link; após login foco é BODY. Ações de tabela medem 30 px de altura. `app.js:364,865`: nome de dataset divergente quebra transições de carga.

## Peso e atrito

JavaScript inicial: 56.102 bytes. CSS: 9.143 bytes. HTML: 23.079 bytes. Quatro requisições iniciais observadas, além de favicon 404. Depois do submit: login e 25 consultas de dados, cinco delas de catálogo de produtos. `app.js:268–295` carrega módulos e seletores juntos; `app.js:69–147` carrega toda a administração. Login até indicador de API pronta: 563 ms local; não é TTI padronizado. Nenhuma animação ativa ou modal inicial.

## Lacunas

Não foram medidos TTI padronizado, CPU ou leitor de tela. A lista de strings foi coletada no ambiente de ferramentas; textos dinâmicos dependem da API. Evidências de contagem não implicam que cada ação repetida por registro seja dispensável.
