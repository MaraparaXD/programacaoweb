# Contrato interno do front-end

Módulos ES nativos, sem build nem dependências. O arquivo `public/js/api.js` exporta:

- `sessao`: objeto `{usuario,csrf}`; `pode(rotina,acao='consultar')` consulta permissões efetivas.
- `api(rota,metodo='GET',dados,opcoes={})`: prefixa `/api`, usa cookies e CSRF, lança erro legível com `.status`.

`public/js/componentes.js` exporta:

- `escapar(valor)` para HTML/atributos; `icone(nome)` SVG local em string; `moeda(centavos)`, `data(valor)`, `status(valor)` retornam texto ou HTML badge (status HTML).
- `notificar(texto,tipo='sucesso')`, `carregando(raiz)` e `erroTela(raiz,erro,tentarNovamente)`.
- `cabecalho(raiz,{titulo,descricao,codigo,acao,aoAcionar})`: título e botão opcional.
- `tabela(raiz,{colunas,registros,acoes,vazio})`: colunas `{titulo,chave,render?,numerico?}`; render retorna HTML seguro; ações `{rotulo,icone?,classe?,permitida? (registro),executar(registro)}`. Cria tabela e trata rejeição de ação com mensagem. `acoes` pode ser função que retorna lista por registro.
- `campo({nome,rotulo,tipo='text',opcoes=[],obrigatorio,min,max,step,maxlength,valor,largura,ajuda,disabled,autocomplete})`: HTML seguro de label+controle; select opcoes `{valor,rotulo}`, checkbox booleana, grupo-checks array de IDs. Valor pode ser array.
- `formularioDialogo({titulo,descricao,campos,valores={},salvar,rotuloSalvar='Salvar',largo=false})`: abre dialog nativo com formulário, campos via campo; callback salvar(dados,form) recebe Object.fromEntries e checkboxes booleanos/grupos array; mantém erros inline, fecha no sucesso, retorna resultado ou null em cancelamento. `campos` array; se campos for função async, resolver antes de chamar. `salvar` retorna resposta da API.
- `confirmar(titulo,descricao,rotulo='Confirmar',perigo=false)`: Promise<boolean>.
- `mostrarDetalhes(titulo,dados)`: dialog com campos legíveis e arrays em tabelas; `detalhar(rota,titulo)` faz GET e mostra.
- `mostrarSegredo(titulo,segredo)`: dialog temporário sem log/localStorage.
- `listagem(raiz,{recurso,colunas,acoes,ordens,filtros=[],busca=true,aoNovo,novoRotulo,novoPermitido=true,aoCarregar})`: GET recurso com pagina/limite20/ordem/direcao/busca; servidor retorna array ou {itens,total}; mantém busca/filtros/página no hash query. Retorna `{recarregar}`. Filtros descriptors de campo; ordens `{valor,rotulo}`. Ações e colunas como tabela.

Cada módulo exporta `async renderizar(raiz,contexto)`. Contexto `{rota,codigo,parametros,atualizar,navegar}`; `atualizar()` recarrega somente rota atual; `navegar(caminho)` altera hash. Módulos não tocam sidebar/topbar/global, não leem .env e não alteram estado comercial fora das APIs.

Classes CSS acordadas: app-shell,sidebar,brand,brand-mark,nav-group,nav-label,nav-link,nav-code,nav-text,sidebar-footer,workspace,topbar,breadcrumbs,routine-search,account-menu,page-content,page-heading,page-title,page-description,page-actions,button,button-primary,button-secondary,button-danger,icon-button,icon,toolbar,filters,search-field,field,field-wide,field-help,form-grid,form-section,form-actions,table-region,data-table,table-actions,pagination,badge,badge-success,badge-warning,badge-danger,badge-neutral,empty-state,loading-state,notice,toast,dialog,dialog-wide,dialog-header,dialog-body,dialog-footer,dialog-error,detail-grid,metrics-strip,metric,dashboard-columns,work-panel,quick-links,summary-row,order-layout,order-main,order-summary,order-items,permission-module,permission-table,checkbox-group,access-denied.
