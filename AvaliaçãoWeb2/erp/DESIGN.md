---
name: "Mini ERP Comercial"
description: "Mesa operacional sóbria para vendas, estoque, logística e administração."
colors:
  primary: "#2563eb"
  primary-hover: "#1d4ed8"
  primary-soft: "#eff6ff"
  navy: "#0f172a"
  canvas: "#f8fafc"
  surface: "#ffffff"
  border: "#e2e8f0"
  control-border: "#cbd5e1"
  secondary-text: "#64748b"
  success: "#166534"
  warning: "#92400e"
  danger: "#b91c1c"
typography:
  headline:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 650
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  title:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 650
    lineHeight: 1.25
  body:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.25
rounded:
  control: "0.375rem"
  dialog: "0.625rem"
spacing:
  xs: "0.25rem"
  sm: "0.5rem"
  md: "1rem"
  lg: "1.5rem"
  xl: "2rem"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "0.5rem 0.875rem"
    height: "2.25rem"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.navy}"
    rounded: "{rounded.control}"
    padding: "0.5rem 0.75rem"
    height: "2.5rem"
---

# Design System: Mini ERP Comercial

## Overview

**Creative North Star: "Mesa operacional"**

O sistema se comporta como uma área de trabalho diária: localização persistente, uma rotina por vez e densidade suficiente para operar sem parecer uma planilha improvisada. A aparência é empresarial, direta e silenciosa; a hierarquia nasce do contraste entre navegação marinho, tela fria e superfícies brancas.

Pedidos e operação comercial recebem a expressão mais completa do sistema, com cabeçalho, itens e resumo no mesmo contexto. Ornamento, gradientes, cartões excessivos e animação decorativa não fazem parte desta identidade.

**Key Characteristics:**

- Navegação por rotina e código sempre reconhecível.
- Azul reservado para seleção, foco e ação principal.
- Bordas finas e camadas tonais no lugar de sombras constantes.
- Dados numéricos tabulares, tabelas compactas e formulários legíveis.
- Redução responsiva para gaveta lateral e rolagem contida nas tabelas.

## Colors

A paleta combina marinho operacional, azul de ação e neutros frios; cores semânticas aparecem apenas em estados e mensagens.

### Primary

- **Azul de Ação:** conduz botões principais, links, seleção e foco.
- **Azul Profundo:** marca hover e seleção de texto.
- **Azul de Contexto:** sustenta estados selecionados e avisos informativos sem competir com a tarefa.

### Neutral

- **Marinho Operacional:** navegação, títulos e texto de maior contraste.
- **Tela Fria:** fundo contínuo da área de trabalho.
- **Superfície Branca:** formulários, tabelas, diálogos e painéis.
- **Linha Fria:** divisores e contornos; a borda de controles é um passo mais forte.
- **Texto Secundário:** descrições, ajuda e metadados.

**The One Accent Rule.** O azul é a única voz de ação; não introduza uma segunda cor de marca.

## Typography

**Display Font:** system-ui com fallback Segoe UI
**Body Font:** system-ui com fallback Segoe UI

**Character:** a mesma família atende títulos e operação para reduzir latência visual. Peso e tamanho, não troca de fonte, estabelecem hierarquia.

### Hierarchy

- **Headline** (650, 1.75rem, 1.25): título único da rotina.
- **Title** (650, 1.25rem, 1.25): seções e painéis.
- **Body** (400, 1rem, 1.5): instruções e leitura; parágrafos limitados a 72 caracteres.
- **Label** (600, 0.875rem, 1.25): campos, botões e cabeçalhos operacionais.

**The Numeric Clarity Rule.** Valores, quantidades e códigos usam algarismos tabulares e alinhamento à direita quando comparáveis em coluna.

## Layout

No desktop, a sidebar mede 14rem e a barra superior 4rem; o conteúdo usa uma coluna fluida e espaçamento de 1.5rem. A rotina 316 é a assinatura estrutural: área principal flexível e resumo lateral de 17rem. Em até 1024px, resumos e grades reduzem para duas ou uma coluna. Em até 768px, a sidebar vira gaveta; a tela não cria rolagem horizontal e as tabelas rolam apenas dentro da região identificada.

## Elevation & Depth

O sistema é plano por padrão. Fundo, superfície e borda estabelecem profundidade; sombras ambientes ficam restritas a diálogos, menu de conta, resultados de pesquisa e mensagens flutuantes.

**The Flat-by-Default Rule.** Um painel em repouso usa borda, não sombra.

## Shapes

Controles e painéis usam cantos discretos de 0.375rem. Diálogos recebem 0.625rem apenas para separá-los da grade operacional. Pílulas são reservadas a badges de estado; cartões e botões não usam raio exagerado.

## Components

### Buttons

- **Shape:** retângulo compacto de cantos discretos, altura mínima de 2.25rem.
- **Primary:** azul de ação com texto branco; um principal por contexto decisório.
- **Hover / Focus:** azul profundo no hover e contorno azul de 3px no foco visível.
- **Secondary / Danger:** superfície branca com borda; vermelho aparece apenas em ação destrutiva confirmada.

### Cards / Containers

- **Corner Style:** raio discreto.
- **Background:** branco sobre tela fria.
- **Shadow Strategy:** sem sombra em repouso.
- **Border:** linha fria de 1px.
- **Internal Padding:** normalmente 1rem a 1.5rem.

### Inputs / Fields

- **Style:** superfície branca, borda de controle e altura mínima de 2.5rem.
- **Focus:** borda azul mais contorno global visível.
- **Error / Disabled:** vermelho semântico para erro; cinza frio e cursor bloqueado para desabilitado.

### Navigation

A sidebar marinho agrupa rotinas expansíveis. O item ativo recebe fundo azul-marinho mais claro e borda sutil. Busca global aceita código ou nome. No celular, um botão abre a gaveta com sobreposição e retenção de foco.

### Order Workspace

Cabeçalho comercial, itens e resumo permanecem na mesma página. O resumo lateral é fixo somente quando há espaço; em telas menores ele entra no fluxo. Preço e disponibilidade exibidos são informativos, e o servidor continua autoridade final.

## Do's and Don'ts

### Do:

- **Do** manter uma única rotina e um único título principal por tela.
- **Do** reutilizar os componentes compartilhados para filtros, tabelas, diálogos, mensagens e confirmação.
- **Do** manter ações destrutivas atrás de confirmação explícita e retorno legível.
- **Do** preservar foco visível, rótulos associados e alvos de toque maiores no celular.

### Don't:

- **Don't** montar novamente uma página longa com vários módulos simultâneos.
- **Don't** usar gradientes, emojis, ícones remotos, animação ociosa ou sombras em todos os painéis.
- **Don't** fixar métricas, tendências ou dados comerciais no HTML.
- **Don't** usar cartões como substituto de estrutura quando uma tabela, faixa de métricas ou seção simples resolve.
