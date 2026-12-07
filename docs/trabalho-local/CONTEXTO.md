# Contexto institucional e objetivos

> Última atualização: 03/12/2026. Fontes: `CLAUDE.md`, `site/README.md`, `site/LEIA-ME.md`, `site/MODELAGEM-DADOS.md`, `site/docs/*`.

## O Instituto

O Instituto Mais Amor é um projeto social brasileiro, com atuação no Distrito Federal, dedicado a inclusão, acolhimento, solidariedade e transformação social.

**Público atendido:** pessoas com deficiência, pessoas com TEA, pessoas com síndrome de Down, mães atípicas, crianças e pessoas em situação de vulnerabilidade social.

**Canais oficiais encontrados no código** (`site/config.json`):
- E-mail: institutoima2026@gmail.com
- Instagram: https://www.instagram.com/inst_maisamor/
- WhatsApp, endereço e horário: **vazios** (precisam ser confirmados pela direção).

## Apoios realmente informados pela direção

Segundo `site/MODELAGEM-DADOS.md`:
- Cesta básica (medida em cestas);
- Acolhimento com roupas (medida em peças);
- Utensílios para casa (medida em itens);
- Bazar beneficente: **ação institucional**, não é apoio contabilizado no CRM.

**Não há parcerias confirmadas.** O sistema permite cadastrar parceiros, mas nenhum deve ser criado como existente sem confirmação.

## Projetos

O site importa **oito propostas originais** de `site/content.json`, todas com situação inicial "Em planejamento", e o projeto "Ações Mais Amor" (criado pela migração `0022`). Um levantamento anterior (`site/docs/01-integracao-site-existente.md`) cita: Mãe, Você Não Está Sozinha; Infância Sem Barreiras; Rede Mais Amor; Corrente do Bem.

**Não confirmado:** datas, locais, públicos e resultados de cada projeto. Não publicar números ou atividades sem validação da direção.

## Equipe

O acolhimento é feito pelo responsável do projeto e por uma **pequena equipe** (confirmado em `site/docs/03-backlog-priorizado.md`).

## Objetivo da plataforma

Uma plataforma institucional moderna, acessível, segura e escalável que reúna:
1. O site público (apresentação, projetos, ações, formulários, impacto).
2. Uma central administrativa (CRM de acolhimento, voluntariado, entregas, agenda, publicações, documentos e indicadores).

## Princípios que não mudam

- Não inventar números, parcerias ou resultados.
- Os dados originais de quem pede ajuda são preservados e não podem ser sobrescritos.
- Só entregas realizadas entram nos indicadores.
- O sistema não é prontuário: não registrar diagnósticos, laudos ou dados de saúde em texto livre.
- Respeitar a LGPD.
