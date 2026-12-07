# Design system

> Última atualização: 03/12/2026. Este documento descreve o que **existe no código** e aponta onde ele diverge do `CLAUDE.md`. Divergências precisam de decisão do usuário.

## Logomarca
- Arquivos: `site/dist/assets/logo-oficial.png` e `site/dist/assets/logo-instituto-mais-amor.jpeg` (mesma imagem de `WhatsApp Image 2026-11-07 at 14.23.58.jpeg` na raiz, mesmo tamanho: 196.462 bytes).
- **Nunca alterar sem autorização.**

## Tipografia
| Uso | No código | No CLAUDE.md |
|---|---|---|
| Títulos | **Outfit** 500–900 (`assets/fonts/outfit-*.ttf`) | Sora |
| Texto | **Plus Jakarta Sans** 400–700 | Inter |

**Decisão pendente:** manter Outfit + Plus Jakarta Sans (o que está publicado) ou trocar para Sora + Inter. Recomendação: perguntar à direção qual é a identidade oficial antes de mudar.

## Cores
### Tema público atual (`site/dist/brand-blue.css`, classe `.ima-blue-site`)
- Fundo: degradê azul `#064aa8 → #2451bf → #474099`, com brilhos roxo (`#7651c5`) e ciano (`#008eaa`).
- Texto: branco `#fff`, apoio `#e3edff` / `#d6e5ff`.
- Destaque: amarelo `#ffe57a`.
- Cabeçalho: `#123c8e → #244eac → #3a4698`.

### Painel (`site/dist/admin.css`)
- `--blue: #164cff`, `--ink: #17294d`, `--muted: #536683`, `--line: #ccd7ef`, `--panel: #eaf0ff`, `--yellow: #ffe52c`, `--red: #ae1746`.
- Barra lateral azul `#173ddb`, item ativo amarelo.

### `site/config.json`
`#064BFF` (azul), `#E91E8B` (rosa), `#FF861C` (laranja), `#FFE522` (amarelo), `#6A1BD2` (roxo), `#CD123F` (vermelho), `#FFFFFF`.

### Paleta aprovada citada em `site/docs/01`
Azul `#1469BD`, amarelo `#FFD447`, branco `#FFFFFF`, vermelho `#EA4E55`, azul-escuro `#173552`.

### O que o CLAUDE.md pede
Azul-marinho profundo, branco quente, amarelo, vermelho e verde.

**Decisão pendente:** há quatro paletas diferentes. Proposta: unificar em tokens CSS (`:root`) com azul-marinho `#173552` como base, branco quente, amarelo `#FFD447`, vermelho `#EA4E55` e um verde a definir; aplicar primeiro no painel e depois no site, sem trocar a logo.

## Componentes existentes (painel)
Botões `.button.primary/.secondary/.danger`, `.badge` (published/pending/draft), `.metric-card`, `.panel`, `dialog` lateral, `.notice`, tabelas com rolagem, link "pular para o conteúdo" (`.skip`), foco visível roxo (`#8737cd`).

## Acessibilidade já presente
Página `acessibilidade.html`, legendas de vídeo (`chamada-inclusao.vtt`), texto alternativo obrigatório para capas, foco visível, `sr-only`. **Sem certificação WCAG.**

## Mídia
| Uso | Medida | Formato |
|---|---|---|
| Vídeo de abertura | 1920×1080 | MP4 H.264, até 100 MB |
| Capa de projeto | 1600×1067 (3:2) | JPG/PNG/WebP, até 5 MB |
| Galeria de ações | 1600×1200 | JPG/PNG/WebP, até 5 MB |
