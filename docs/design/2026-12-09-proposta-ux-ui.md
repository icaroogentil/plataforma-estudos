# Plataforma de estudos: proposta de UX/UI

Data: 2026-12-09 · Status: proposta para revisão do autor · Escopo: interface (`web/`). Não altera o back-end, exceto onde está marcado **[back-end]**.

Base: especificação `docs/superpowers/specs/2026-12-09-plataforma-estudos-design.md` e o código atual de `web/src` (4 telas, 4 componentes, DTOs em `shared/dto.ts`).

> Convenções deste documento
> - **[front]**: dá para fazer só no front, com os endpoints de hoje.
> - **[back-end]**: exige mudança no servidor (sempre pequena e classificada).
> - Esforço: **P** (até meio dia), **M** (1 a 2 dias), **G** (3 dias ou mais), para uma pessoa que já conhece o código.
> - Nomes de exemplo: "Curso Exemplo", "Módulo 01", "Aula 12". Nenhum nome real de curso aparece aqui.

---

## 0. Direção visual em uma frase

**"Caderno de estudos"**: papel quente no claro, grafite quente no escuro, uma única cor de tinta (verde-pinho) para tudo que significa *avançar* (continuar, concluir, progresso), e títulos com serifa do sistema. Calmo como uma biblioteca, e não "vitrine de streaming". O elemento que fica na memória é o **mapa do curso**: uma barra de progresso segmentada por módulo, que mostra numa olhada onde você está e o que falta, e que se repete (em tamanho menor) na lateral da aula.

Por que essa direção:
- Quem usa é **uma pessoa estudando todo dia**, não alguém escolhendo o que assistir. Netflix otimiza descoberta; aqui o que importa é **continuidade e orientação**. Isso pede pouca cor, hierarquia forte e uma ação principal por tela.
- Uma cor de destaque só, com significado fixo, ensina a interface sozinha: verde é sempre "seguir em frente". Alertas usam âmbar e vermelho e nunca concorrem com o verde.
- A serifa nos títulos (Iowan/Charter no iPhone e no Mac, Sitka/Cambria no Windows, Noto Serif no Android) dá caráter editorial **sem baixar nenhuma fonte**, o que respeita a restrição de usar fontes do sistema.

---

## 1. Princípios e jornadas de estudo

### 1.1 Trabalhos a fazer (jobs to be done)

| # | Trabalho | Hoje | Meta | Como a proposta resolve |
|---|---|---|---|---|
| J1 | **Continuar de onde parei** | Biblioteca → achar o card → link "Continuar" (texto pequeno, sem dizer qual aula). | **2 toques** a partir da abertura do app: abrir → "Continuar" → o vídeo retoma no ponto. | Bloco "Continuar estudando" no topo da Biblioteca com o nome da aula e do módulo. O vídeo retoma 3 s antes do ponto salvo e mostra a pílula "Retomando de 12:40". |
| J2 | **Saber o que falta e quanto** | Só "% e N/M aulas". | Em 1 olhada: %, aulas restantes, **tempo restante**, em que módulo estou. | Mapa do curso segmentado por módulo, "≈ 31 h restantes" (calculado no front com `durationSec` e `positionSec`), progresso por módulo ("8 de 24"). |
| J3 | **Achar um material** (PDF, áudio, deck) | Lista de links soltos. | Material da aula logo abaixo do vídeo, com ícone de tipo, tamanho e ação clara ("Abrir PDF", "Ouvir", "Baixar deck"). | Lista de anexos com linha por tipo; materiais do módulo separados; grupos "só materiais" aparecem como módulos com selo "Materiais". Busca/filtro no curso também encontra materiais pelo nome. |
| J4 | **Estudar no celular com uma mão** | Botões pequenos no meio da página; anterior/próxima longe do polegar. | Ações principais na **zona do polegar** (parte de baixo da tela), alvos de 44 px ou mais. | Barra de ações fixa embaixo na aula: Anterior · Concluir · Próxima. Velocidade e "voltar 5 s" logo abaixo do vídeo. |
| J5 | **Retomar depois de dias** | Nada ajuda a lembrar onde estava. | Contexto imediato: qual módulo, quanto já foi, o que vem depois. | O bloco "Continuar" mostra módulo, aula e % do curso; o vídeo abre no ponto; a lateral abre já no módulo atual e rolada até a aula. |
| J6 | **Ouvir e repetir para treinar inglês** (específico deste usuário) | Velocidade de 1x a 2x. | Voltar alguns segundos com 1 toque, ouvir mais devagar. | Botão "↺ 5 s" (e teclas ← e J), velocidade 0,75x incluída. O loop A-B fica nas sugestões (seção 8). |

### 1.2 Princípios de design

1. **Uma ação principal por tela.** Biblioteca: Continuar. Curso: Continuar. Aula: assistir, depois Concluir ou Próxima. Só ela recebe o botão cheio verde; o resto usa botões secundários ou links.
2. **Sempre mostrar onde estou e o que vem depois.** Trilha de navegação (breadcrumb), "Aula 12 de 24 · Módulo 03", próxima aula visível.
3. **Silêncio no sucesso, clareza na falha.** Salvar progresso não exibe nada; falhar exibe aviso persistente com "Tentar de novo". Concluir (manual ou automático) gera uma confirmação curta com "Desfazer".
4. **Celular primeiro, polegar primeiro.** Desenhar a 360 px de largura e só depois expandir. Nada importante depende de hover.
5. **Nativo onde o nativo é bom.** `<video controls>`, `<audio controls>`, `<details>/<summary>`, `<dialog>`. Tela cheia, PiP e controles de tela de bloqueio já vêm de graça e não precisam de manutenção.
6. **Dados honestos.** Mostrar "ausente" e avisos da varredura sem esconder, mas no lugar certo (avisos técnicos ficam recolhidos, e não no caminho do estudo).
7. **Baixa manutenção.** CSS próprio com tokens, cerca de 15 ícones SVG inline, nenhuma biblioteca de UI. Cada preferência em uma chave de `localStorage` com prefixo `estudos.`.

---

## 2. Arquitetura de informação e navegação

### 2.1 Mapa

```
Biblioteca  (/)
├── Continuar estudando  → Aula (/aula/:id)
├── Curso                (/curso/:id)
│   ├── Módulo (aninhável, expansível)  →  Aula
│   └── Módulo "só materiais"  →  anexos (abrem/baixam/tocam)
├── Revisão de curso novo (/revisao/:id)  → Curso
└── Varredura (banner + detalhes recolhidos na própria Biblioteca)

Aula (/aula/:id)
├── Vídeo + ações (Anterior · Concluir · Próxima)
├── Materiais da aula / Materiais do módulo
└── Conteúdo do curso (lateral no desktop; "Neste módulo" + link para o Curso no celular)

Global: Aparência (Claro / Escuro / Automático), atalhos de teclado (desktop: tecla ?)
```

Rotas continuam as mesmas. Um acréscimo **[front]**: âncora `/curso/:id#m-<groupId>` para abrir o curso já no módulo certo, rolado até ele e expandido.

### 2.2 Navegação no desktop (≥ 1024 px)

- **Barra superior** fixa, 56 px: marca "Estudos" (link para `/`) · trilha (`Cursos / Curso Exemplo / Módulo 03`) · à direita: botão "Atualizar" (só na Biblioteca), botão de Aparência (ícone sol/lua/monitor) e botão "Atalhos" (ícone de teclado).
- **Aula**: duas colunas. Conteúdo à esquerda (máx. ~960 px) e **lateral fixa de 360 px** com o conteúdo do curso, com rolagem própria (padrão Udemy/Coursera/Alura). A lateral pode ser recolhida (tecla `T`, "modo teatro"), e a preferência é salva.
- Sem menu lateral global: há só 2 níveis reais (Biblioteca → Curso → Aula), e a trilha basta.

### 2.3 Navegação no celular (< 768 px)

- **Barra superior** de 52 px (mais a área segura): botão Voltar (seta, alvo de 44 px) que sobe um nível (Aula → Curso → Biblioteca, e não "histórico"), título truncado em 1 linha e botão de Aparência. Na Biblioteca, a seta dá lugar à marca.
- **Sem barra de abas embaixo.** Com 1 usuário e 2 destinos reais, a barra de abas ocuparia 56 px permanentes para pouco ganho. O "Continuar" já está a 1 toque na Biblioteca.
- **Barra de ações fixa embaixo só na Aula** (Anterior · Concluir · Próxima), onde o polegar alcança.
- Voltar sobe um nível porque quem chega pela tela de bloqueio ou por link direto não tem histórico; "subir" é previsível (padrão do Android e do iOS para navegação hierárquica).

### 2.4 Pontos de quebra

| Nome | Largura | Mudança principal |
|---|---|---|
| base | 0 a 767 px | 1 coluna, vídeo sem margens laterais, barra de ações embaixo |
| `md` | 768 a 1023 px | Margens de 24 px, vídeo com cantos arredondados, conteúdo do curso abaixo dos materiais |
| `lg` | ≥ 1024 px | Lateral fixa na aula, Biblioteca em 2 colunas |
| `xl` | ≥ 1440 px | Largura máxima de 1280 px no conteúdo (aula: vídeo de até 1040 px + lateral) |

Use container queries (`@container`) no card de curso e na linha de aula, para que funcionem tanto na lateral estreita quanto na página do curso.

---

## 3. Tela a tela

### 3.1 Biblioteca (`/`)

**Objetivo:** voltar a estudar em 1 toque; ver o estado de todos os cursos; saber se a varredura achou algo.

**Hierarquia:** (1) Continuar estudando → (2) Lista de cursos → (3) Estado da varredura (banner só quando há algo relevante) → (4) Botão Atualizar (secundário).

**Desktop**

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ ● Estudos                                         [↻ Atualizar]  [☀︎]  [⌨]    │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Continuar estudando                                                         │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │ ┌──────┐  CURSO EXEMPLO · MÓDULO 03                                    │  │
│  │ │  CE  │  Aula 12 · Present Perfect na prática          [▶ Continuar]  │  │
│  │ │      │  ▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░  39% · 142 de 365 aulas        │  │
│  │ └──────┘                                                               │  │
│  └────────────────────────────────────────────────────────────────────────┘  │
│                                                                              │
│  Seus cursos (3)                                                             │
│  ┌──────────────────────────────────┐  ┌──────────────────────────────────┐  │
│  │ ┌────┐ Curso Exemplo             │  │ ┌────┐ Curso Exemplo B   [Novo]  │  │
│  │ │ CE │ 142 de 365 aulas          │  │ │ CB │ 0 de 88 aulas             │  │
│  │ └────┘ ▓▓▓▓▓▓░░░░░░░░░░░  39%    │  │ └────┘ ░░░░░░░░░░░░░░░░░   0%    │  │
│  │        [Continuar]  Ver curso →  │  │        [Revisar]  Começar →      │  │
│  └──────────────────────────────────┘  └──────────────────────────────────┘  │
│  ┌──────────────────────────────────┐                                        │
│  │ ┌────┐ Curso Exemplo C           │                                        │
│  │ │ CC │ ⚠ Pasta não encontrada    │                                        │
│  │ └────┘ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ 100%    │                                        │
│  └──────────────────────────────────┘                                        │
│                                                                              │
│  ⓘ Última varredura: hoje, 14:02 · 3 cursos · 2 avisos  [Ver detalhes ▾]     │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Celular**

```
┌────────────────────────────┐
│ ● Estudos        [↻]  [☀︎] │
├────────────────────────────┤
│ Continuar estudando        │
│ ┌────────────────────────┐ │
│ │ CURSO EXEMPLO · MÓD. 03│ │
│ │ Aula 12 · Present      │ │
│ │ Perfect na prática     │ │
│ │ ▓▓▓▓▓▓▓░░░░░░░  39%    │ │
│ │ ┌────────────────────┐ │ │
│ │ │    ▶  Continuar    │ │ │  ← botão de largura total, 48 px
│ │ └────────────────────┘ │ │
│ └────────────────────────┘ │
│                            │
│ Seus cursos (3)            │
│ ┌────────────────────────┐ │
│ │[CE] Curso Exemplo    › │ │  ← a linha inteira abre o curso
│ │     142/365 · 39%      │ │
│ │     ▓▓▓▓▓▓░░░░░░░░░    │ │
│ ├────────────────────────┤ │
│ │[CB] Curso Exemplo B  › │ │
│ │     [Novo] · 0/88      │ │
│ ├────────────────────────┤ │
│ │[CC] Curso Exemplo C  › │ │
│ │     ⚠ Pasta ausente    │ │
│ └────────────────────────┘ │
│                            │
│ ⓘ 2 avisos da varredura ▾  │
└────────────────────────────┘
```

**Comportamento**

- **Bloco "Continuar estudando"**: aparece se algum curso tiver `continueLessonId`. Qual curso mostrar:
  - Hoje **[front]**: o último curso aberto **neste aparelho** (`localStorage estudos.ultimoCurso`, gravado ao abrir uma aula). Se não houver, o primeiro curso com progresso entre 1% e 99%. Se também não houver, o primeiro curso com `continueLessonId`.
  - Título e módulo da aula: o DTO da Biblioteca não traz isso. **[front]** buscar `GET /api/courses/:id` só desse curso (a árvore já fica em cache para a tela do curso) e localizar a aula na árvore. Enquanto carrega, mostrar "Continuar no Curso Exemplo" sem o título.
  - Ideal **[back-end, P]**: acrescentar `continueLessonTitle`, `continueGroupName` e `lastStudiedAt` a `LibraryCourseDto` (seção 8). Isso elimina a requisição extra e permite ordenar por "estudado recentemente" e sincronizar entre PC e celular.
- **Lista de cursos**: com poucos cursos (o caso real), lista em linhas no celular e 2 colunas no desktop. Uma grade de muitos cards iguais seria o padrão genérico e esconderia informação.
  - Ordem hoje: a da API (alfabética natural). Com `lastStudiedAt`: os recentes primeiro.
  - **Capa gerada** **[front]**: quadrado de 56 px (48 px no celular) com as iniciais do curso (até 2 letras) sobre uma de 6 cores de fundo suaves, escolhida por hash do `id`. Ela diferencia os cursos sem miniaturas nem ffmpeg. As cores ficam nos tokens `--cover-1..6`.
  - Ações do card: curso em andamento → `[Continuar]` (secundário, pois o primário já está no bloco de cima) e "Ver curso →". Curso `novo` → `[Revisar]` e "Começar →". Curso concluído (100%) → selo "Concluído" e "Rever curso →".
  - `missing: true` → selo de perigo "Pasta não encontrada"; a barra fica em `--text-3`; o card continua clicável (o progresso foi preservado).
- **Atualizar** (varredura): botão secundário com ícone. Durante a execução o rótulo vira "Atualizando…" com ícone girando (desligado com `prefers-reduced-motion`) e um banner discreto aparece: "Atualizando a biblioteca… você pode continuar estudando." (`role="status"`).
  - Ao terminar, o resumo vira uma linha recolhível: "Última varredura: hoje, 14:02 · 3 cursos · 1 novo · 2 avisos [Ver detalhes]". `finishedAt` é formatado com `Intl.DateTimeFormat('pt-BR')`; use "hoje"/"ontem" quando couber.
  - "Ver detalhes" abre um `<details>` com os avisos **agrupados por curso**. As mensagens vêm como `"<curso>: <texto>"`; divida no primeiro `": "`. Os alertas (`warnings`) ficam com ícone âmbar; as informações (`info`, ex.: bitrate) ficam numa subseção "Informações técnicas", recolhida.
  - Erro de varredura (`error`) → banner vermelho persistente: "A varredura falhou: <erro>. [Tentar de novo]".
  - Por quê: avisos técnicos (moov no fim, bitrate) interessam ao dono do servidor, não ao estudante. Eles ficam disponíveis, mas não podem empurrar o "Continuar" para baixo.

**Dados usados:** `LibraryCourseDto` (todos os campos), `ScanStatusDto` (`running`, `finishedAt`, `error`, `result.courses/newCourses/warnings/info`), `CourseTreeDto` do curso em destaque.

### 3.2 Curso (`/curso/:id`)

**Objetivo:** saber onde estou e o que falta; continuar; navegar até qualquer aula ou material.

**Hierarquia:** cabeçalho (nome, mapa do curso, números, Continuar) → ferramentas da lista (buscar, ocultar concluídas, expandir/recolher tudo) → módulos.

**Desktop**

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ ● Estudos   Cursos / Curso Exemplo                              [☀︎]  [⌨]    │
├──────────────────────────────────────────────────────────────────────────────┤
│  Curso Exemplo                                                               │
│  39% concluído · 142 de 365 aulas · ≈ 31 h restantes                         │
│  ▓▓▓▓│▓▓▓▓▓│▓▓▓▓▓▓│▓▓░░░░│░░░░░│░░░░│░░░░░░░│░░░│░░░░░  ← mapa por módulo    │
│                    ▲ você está aqui                                          │
│  ┌──────────────────────────────────────────────┐                            │
│  │ ▶ Continuar · Módulo 03 · Aula 12 · Present… │   (primário)               │
│  └──────────────────────────────────────────────┘                            │
│                                                                              │
│  [🔍 Buscar aula ou material…        ]  [☐ Ocultar concluídas]  Expandir tudo │
│                                                                              │
│  ▸ Módulo 01 · Boas-vindas                       ✓ 12 de 12   ▓▓▓▓▓▓▓  1h40  │
│  ▸ Módulo 02 · Fundamentos                       ✓ 30 de 30   ▓▓▓▓▓▓▓  4h05  │
│  ▾ Módulo 03 · Tempos verbais                      11 de 24   ▓▓▓░░░░  3h10  │
│    ┌──────────────────────────────────────────────────────────────────────┐  │
│    │ ●✓ 10  Present Perfect: introdução               2 materiais   8:32  │  │
│    │ ●✓ 11  Present Perfect: exemplos                               9:15  │  │
│    │ ◐  12  Present Perfect na prática     ASSISTINDO  ▓▓▓░░ 45%   12:04  │  │
│    │ ○  13  Present Perfect Continuous                              7:48  │  │
│    │ ⚠  14  Revisão do módulo              Arquivo não encontrado    —    │  │
│    │ ▸ Submódulo 03.1 · Exercícios                    0 de 6              │  │
│    │ 📎 Materiais do módulo (3)                                           │  │
│    │    PDF  Apostila do Módulo 03.pdf                 2,4 MB  Abrir ↗    │  │
│    │    ♪    Listening 03.mp3                          5,1 MB  [▶ Ouvir]  │  │
│    └──────────────────────────────────────────────────────────────────────┘  │
│  ▸ Módulo 04 · Vocabulário                         0 de 40   ░░░░░░░  5h20   │
│  ▸ Decks do Anki                         [Materiais]  8 arquivos             │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Celular**

```
┌────────────────────────────┐
│ ←  Curso Exemplo     [☀︎]  │
├────────────────────────────┤
│ Curso Exemplo              │  ← título com serifa, 28 px
│ 39% · 142 de 365 aulas     │
│ ≈ 31 h restantes           │
│ ▓▓│▓▓▓│▓▓▓│▓░░│░░│░░│░░░  │
│ ┌────────────────────────┐ │
│ │ ▶ Continuar            │ │
│ │   Mód. 03 · Aula 12    │ │
│ └────────────────────────┘ │
│ [🔍 Buscar…        ] [⚙︎]  │  ← ⚙︎ = "Ocultar concluídas" (switch)
│                            │
│ ▸ Módulo 01        ✓ 12/12 │
│ ▸ Módulo 02        ✓ 30/30 │
│ ▾ Módulo 03          11/24 │
│   ✓ 10 Present Perfect: │  │
│        introdução   8:32 │ │
│   ✓ 11 Present Perfect: │  │
│        exemplos     9:15 │ │
│ ┃ ◐ 12 Present Perfect na  │  ← aula atual: fundo verde suave
│ ┃      prática  12:04  45% │
│   ○ 13 Present Perfect     │
│        Continuous   7:48   │
│   ⚠ 14 Revisão do módulo   │
│        Arquivo ausente     │
│   ▸ Submódulo 03.1    0/6  │
│   Materiais do módulo (3)  │
│ ▸ Módulo 04          0/40  │
│ ▸ Decks do Anki [Materiais]│
└────────────────────────────┘
```

**Comportamento**

- **Mapa do curso** **[front]**: barra única de 8 px (10 px no desktop) dividida em segmentos proporcionais ao número de aulas de cada módulo de **primeiro nível** (grupos `so_anexos` e sem aulas não entram). Cada segmento é preenchido pela fração concluída. Há 2 px de espaço entre segmentos (`gap`), e um marcador triangular fica sob o segmento da aula de "Continuar".
  - Mais de 30 módulos de primeiro nível → cai para a barra contínua (segmentos menores que 8 px viram ruído).
  - Acessibilidade: o mapa é decorativo (`aria-hidden`). O texto "39% concluído · 142 de 365 aulas" vem antes e o `<ProgressBar>` acessível continua existindo (visualmente oculto, ou como a própria barra quando contínua).
  - No desktop, cada segmento é clicável e leva ao módulo (`title` com "Módulo 03 · 11 de 24").
- **Tempo restante** **[front]**: soma de `durationSec - positionSec` das aulas não concluídas e não ausentes. Formato "≈ 31 h restantes"; abaixo de 1 h, "≈ 45 min restantes"; se mais de 20% das aulas não têm `durationSec`, omitir (não mostrar número enganoso). Por módulo: soma das durações do módulo (ex.: "3h10"), visível a partir de `md`.
- **Continuar**: usa `continueLessonId` do cache `['library']`; se o cache estiver vazio, chama `api.library()` (resposta pequena). Rótulo: "Continuar · Módulo 03 · Aula 12 · <título truncado>". Curso sem progresso → "Começar curso" (primeira aula). 100% → "Rever do início" (secundário) e selo "Curso concluído".
- **Módulos** com `<details>/<summary>` nativo, com `id="m-<groupId>"`.
  - Estado inicial: expandido só o módulo (e ancestrais) que contém a aula de Continuar; os outros, recolhidos. Depois disso vale a preferência salva em `localStorage estudos.curso.<id>.abertos` (lista de IDs de grupo).
  - Linha do módulo: chevron, nome, à direita "11 de 24" (ou ✓ verde se completo), minibarra de 48 px e duração. Em grupos `so_anexos`: selo "Materiais" e "8 arquivos", sem contagem de aulas.
  - Submódulos com recuo de 16 px por nível (máximo de 3 recuos visuais; níveis mais profundos não recuam mais, evitando estreitar o texto no celular).
  - "Expandir tudo / Recolher tudo" (botão de texto) altera todos e salva.
- **Linha de aula** (componente `LessonRow`, seção 4.9): ícone de estado, número da aula no módulo (posição 1-based dentro do grupo, `tabular-nums`), título (até 2 linhas), metadados e duração. Aula atual (`continueLessonId`) recebe o rótulo "Continuar" e fundo `--accent-soft`.
- **Buscar** **[front]**: campo que filtra, enquanto se digita, aulas e anexos pelo nome (sem acento e sem maiúsculas, com `normalize('NFD')`). Os módulos que têm resultados abrem automaticamente; o termo aparece em `<mark>`. A contagem "7 resultados" fica num `aria-live="polite"`. Esc limpa. Atalho `/` no desktop. Isso cobre o J3 ("achar um material") sem back-end.
- **Ocultar concluídas** **[front]**: switch; esconde aulas `completed` e módulos 100% (que viram uma linha "Módulo 01 · concluído" recolhida). Salvo em `estudos.ocultarConcluidas`. É o filtro mais pedido em plataformas de curso, e com 365 aulas faz diferença.
- `missing` do curso → banner de perigo no topo: "A pasta deste curso não foi encontrada. Seu progresso está guardado. Se você moveu a pasta, atualize a biblioteca. [Atualizar]".
- `status: 'novo'` → banner informativo: "Curso novo. Confira como as pastas foram interpretadas. [Revisar]" (dispensável; não bloqueia).
- **Desempenho com 365 aulas**: módulos recolhidos não montam as linhas (renderizar o conteúdo de `<details>` só quando aberto, ou na primeira vez que abrir). Use `content-visibility: auto; contain-intrinsic-size: auto 56px` nas linhas. Não é preciso virtualização nem dependência.

**Dados usados:** `CourseTreeDto` (`percent`, `completedLessons`, `totalLessons`, `missing`, `status`, `root` com grupos, aulas e anexos), `TreeLessonDto` (`durationSec`, `positionSec`, `completed`, `missing`, `warnings`), `LibraryCourseDto.continueLessonId`.

### 3.3 Aula (`/aula/:id`)

**Objetivo:** assistir sem distração, ter os materiais à mão, concluir e seguir.

**Hierarquia:** vídeo → título e contexto → ações (Concluir, Próxima) → materiais da aula → materiais do módulo → conteúdo do curso.

**Desktop**

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ ● Estudos   Cursos / Curso Exemplo / Módulo 03                          [☀︎]  [⌨]    │
├───────────────────────────────────────────────────────┬──────────────────────────────┤
│ ┌───────────────────────────────────────────────────┐ │ Curso Exemplo           [⇤]  │
│ │                                                   │ │ 39% · 142/365                │
│ │                    <video>  16:9                  │ │ ▓▓│▓▓▓│▓▓▓│▓░░│░░│░░│░░░    │
│ │       ┌─────────────────────────────────┐         │ │ [🔍 Buscar…              ]   │
│ │       │ Retomando de 12:40 · Do início  │         │ │                              │
│ │       └─────────────────────────────────┘         │ │ ▸ Módulo 01      ✓ 12/12     │
│ │  ▶ ━━━━━━━━━━━━●──────────── 12:40 / 27:10  ⛶    │ │ ▸ Módulo 02      ✓ 30/30     │
│ └───────────────────────────────────────────────────┘ │ ▾ Módulo 03        11/24     │
│  [↺ 5 s] [10 s ↻]   Velocidade (0,75)(1)(1,25)(1,5)…  │   ✓ 10 Present Perf… 8:32    │
│                                                       │   ✓ 11 Present Perf… 9:15    │
│  MÓDULO 03 · AULA 12 DE 24                            │ ┃ ▶ 12 Present Perf… 12:04   │
│  Present Perfect na prática                           │   ○ 13 Present Perf… 7:48    │
│  27:10 · 45% assistido                                │   ⚠ 14 Revisão do m…  —      │
│                                                       │   ▸ Submódulo 03.1   0/6     │
│  [← Anterior]   [✓ Marcar como concluída]  [Próxima →]│ ▸ Módulo 04        0/40      │
│                                                       │ ▸ Decks do Anki [Materiais]  │
│  Materiais da aula (2)                                │                              │
│  ┌───────────────────────────────────────────────────┐│                              │
│  │ PDF  Exercícios da aula 12.pdf    320 KB  Abrir ↗ ││                              │
│  │ ♪    Áudio da aula 12.mp3         4,8 MB  [▶ Ouvir]││                              │
│  │      ▶ ━━━━━●────────── 0:42 / 3:10 (ao tocar)    ││                              │
│  └───────────────────────────────────────────────────┘│                              │
│  Materiais do módulo (3)                              │                              │
│  ┌───────────────────────────────────────────────────┐│                              │
│  │ PDF  Apostila do Módulo 03.pdf   2,4 MB  Abrir ↗  ││                              │
│  │ 🗂   Deck Módulo 03.apkg          1,1 MB  Baixar ↓ ││                              │
│  └───────────────────────────────────────────────────┘│                              │
└───────────────────────────────────────────────────────┴──────────────────────────────┘
```

**Celular (retrato)**

```
┌────────────────────────────┐
│ ←  Módulo 03         [☀︎]  │  ← volta para /curso/:id#m-<grupo>
├────────────────────────────┤
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒  <video> 16:9  ▒▒▒▒▒│  ← sem margens laterais
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│
├────────────────────────────┤
│ [↺5s] [10s↻]   [1,25x ▾]   │  ← 44 px de altura
│                            │
│ MÓDULO 03 · AULA 12 DE 24  │
│ Present Perfect na         │
│ prática                    │
│ 27:10 · 45% assistido      │
│                            │
│ Materiais da aula (2)      │
│ ┌────────────────────────┐ │
│ │PDF Exercícios…   Abrir↗│ │
│ │♪  Áudio da aula  [▶]   │ │
│ └────────────────────────┘ │
│ Materiais do módulo (3)  ▸ │  ← recolhido por padrão se > 3 itens
│                            │
│ Neste módulo               │
│   ✓ 11 Present Perf… 9:15  │
│ ┃ ▶ 12 Present Perf… 12:04 │
│   ○ 13 Present Perf… 7:48  │
│   ○ 14 …                   │
│ Ver todos os módulos →     │
│                            │
├────────────────────────────┤
│ [ ‹ ]  [✓ Concluir]  [ › ] │  ← barra fixa + área segura inferior
└────────────────────────────┘
```

**Comportamento**

- **Player**: `<video controls playsInline preload="metadata">` dentro de uma caixa com `aspect-ratio: 16/9` (reserva espaço e evita salto de layout) e fundo `--player-bg`. No celular, sangra até as bordas. No desktop, `max-height: calc(100dvh - 220px)`, para título e ações caberem sem rolar em telas de 768 px de altura.
- **Pílula de retomada** **[front]**: se `startAt > 0`, mostra sobre o vídeo, no canto inferior esquerdo e acima dos controles nativos, "Retomando de 12:40 · [Do início]" por 6 s ou até o primeiro play. "Do início" faz `currentTime = 0`. Padrão Netflix/YouTube; dá controle sem um diálogo.
- **Barra de controles extra** (abaixo do vídeo, fora dos controles nativos para não brigar com eles):
  - `↺ 5 s` e `10 s ↻` (botões de 44 px). Voltar 5 s é o gesto mais útil para treinar escuta em inglês.
  - **Velocidade**: no desktop, grupo de botões segmentados `0,75 · 1 · 1,25 · 1,5 · 1,75 · 2` (`role="radiogroup"`); no celular, um `<select>` estilizado ("1,25x ▾"), que abre o seletor nativo e ocupa pouco espaço. A velocidade é **global e persistida** (`estudos.velocidade`) e reaplicada a cada aula. O player sincroniza com o evento `ratechange`, porque o menu nativo do Chrome/Safari também muda a velocidade.
  - Desktop, à direita: botão PiP (se `document.pictureInPictureEnabled`) e "Modo teatro" (recolhe a lateral).
- **Cabeçalho da aula**: sobretítulo em versalete "MÓDULO 03 · AULA 12 DE 24" (posição calculada na árvore em cache; `groupName` já vem no DTO), título em serifa e metadados "27:10 · 45% assistido" ou "Concluída".
- **Ações**:
  - Desktop: em linha, abaixo do título. "Marcar como concluída" é secundário até o vídeo passar de 90% ou terminar; depois "Próxima →" vira o primário.
  - Celular: **barra fixa embaixo**, de 64 px mais `env(safe-area-inset-bottom)`, com fundo `--surface` e borda superior. Três alvos: `‹` (Anterior, 48×48, `aria-label="Aula anterior"`), "Concluir" (centro, flexível; "Concluída ✓" quando marcada) e `›` (Próxima). Anterior/Próxima desabilitados quando `prevId`/`nextId` são nulos.
  - Concluir é um botão de alternância com `aria-pressed`. Atualização otimista: o estado muda na hora; se a requisição falhar, volta ao estado anterior e mostra o aviso.
- **Materiais**: "Materiais da aula" (`attachments`) logo abaixo das ações; "Materiais do módulo" (`groupAttachments`) depois, recolhido no celular quando tem mais de 3 itens. Se não houver nenhum, a seção não aparece (nada de "Nenhum material"). Detalhes na seção 4.10.
- **Conteúdo do curso**:
  - Desktop: lateral fixa com o mesmo componente da tela do curso, em modo compacto (linhas de 40 px, sem materiais nos módulos, só a contagem "📎 3"). Abre no módulo atual e rola até a aula atual com `scrollIntoView({ block: 'center' })`, só na primeira renderização. Busca no topo.
  - Celular: **"Neste módulo"** (só as aulas do grupo atual, no máximo 10 visíveis em volta da atual, mais "Ver todas as 24") e o link "Ver todos os módulos →", que leva a `/curso/:id#m-<grupo>`. Por quê: despejar 365 linhas abaixo do vídeo (como hoje) enterra os materiais e deixa a página pesada.
- **Ao terminar o vídeo**: cartão de fim (seção 5.4).
- **Guardar o curso atual**: ao montar a página, gravar `estudos.ultimoCurso = courseId` (usado na Biblioteca).

**Dados usados:** `LessonDetailDto` (todos os campos), `CourseTreeDto` (lateral, posição "Aula 12 de 24", próxima aula com título), `ProgressDto` na resposta do `PUT` (detectar conclusão automática).

### 3.4 Revisão de curso novo (`/revisao/:id`)

**Objetivo:** conferir rapidamente se as pastas foram interpretadas corretamente, e confirmar ou começar a estudar.

**Hierarquia:** resumo numérico → avisos → árvore compacta → ações (Confirmar · Começar a estudar).

**Desktop**

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ ● Estudos   Cursos / Revisar curso novo                         [☀︎]  [⌨]    │
├──────────────────────────────────────────────────────────────────────────────┤
│  Revisar: Curso Exemplo B                                                    │
│  Veja como as pastas foram interpretadas. Confirmar só remove o selo "Novo". │
│                                                                              │
│  ┌──────────┬──────────┬──────────┬──────────┬──────────┐                    │
│  │ 12       │ 88       │ 41       │ 2        │ 11 h 20  │                    │
│  │ módulos  │ aulas    │ materiais│ só mat.  │ duração  │                    │
│  └──────────┴──────────┴──────────┴──────────┴──────────┘                    │
│                                                                              │
│  ⚠ 1 aviso                                                                   │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │ ⚠ 6 arquivos foram para o grupo por não terem vínculo.                 │  │
│  │   Eles aparecem como "Materiais do módulo" no grupo mais próximo.      │  │
│  └────────────────────────────────────────────────────────────────────────┘  │
│                                                                              │
│  Estrutura                                     Expandir tudo · Recolher tudo │
│  ▾ Módulo 01 · Introdução                   6 aulas · 2 materiais            │
│      01  Boas-vindas                         5:10   📎 1                      │
│      02  Como estudar                        7:32                            │
│      Materiais do módulo: Apostila 01.pdf, Deck 01.apkg                      │
│  ▸ Módulo 02 · ...                          10 aulas · 4 materiais           │
│  ▸ Decks do Anki                [Materiais] 8 arquivos                       │
│                                                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│                       [Começar a estudar]   [✓ Está certo, confirmar]        │ ← barra fixa
└──────────────────────────────────────────────────────────────────────────────┘
```

**Celular**

```
┌────────────────────────────┐
│ ←  Revisar curso     [☀︎]  │
├────────────────────────────┤
│ Curso Exemplo B            │
│ Confirmar só remove o selo │
│ "Novo"; dá para estudar já.│
│                            │
│ 12 módulos · 88 aulas      │
│ 41 materiais · 11 h 20     │
│                            │
│ ┌────────────────────────┐ │
│ │⚠ 6 arquivos sem vínculo│ │
│ │  foram para o grupo.   │ │
│ └────────────────────────┘ │
│ ▾ Módulo 01      6 · 📎 2  │
│     01 Boas-vindas   5:10  │
│     02 Como estudar  7:32  │
│ ▸ Módulo 02     10 · 📎 4  │
│ ▸ Decks do Anki [Materiais]│
├────────────────────────────┤
│ [Estudar]  [✓ Confirmar]   │
└────────────────────────────┘
```

**Comportamento**

- O resumo vem da árvore **[front]**: conta grupos, aulas, anexos, grupos `so_anexos` e soma `durationSec`. Se faltar duração para alguma aula, mostra "duração parcial".
- Avisos: `CourseTreeDto.warnings` em uma caixa âmbar, com uma frase de explicação em linguagem simples para os textos conhecidos (ex.: "arquivos foram para o grupo" → "Eles aparecem como Materiais do módulo no grupo mais próximo"). Textos desconhecidos são mostrados como vieram.
- Aulas com `warnings` contendo `indice_no_fim` ganham um ícone ⓘ com o texto "Este vídeo pode demorar alguns segundos para começar". Aulas `missing` aparecem em âmbar.
- Árvore em modo **revisão**: todos os módulos de primeiro nível expandidos se o curso tiver até 100 aulas; acima disso, todos recolhidos e com contagens visíveis (a contagem já basta para conferir a estrutura). Os nomes de anexo aparecem inline e em fonte menor, para permitir conferir os vínculos.
- Barra fixa: "Começar a estudar" (secundário, vai para a primeira aula) e "Está certo, confirmar" (primário). Após confirmar: navega para `/curso/:id` e mostra a confirmação "Curso confirmado". Se `status === 'confirmado'`, a barra mostra só "Ir para o curso".
- Ajustes (ignorar caminho, forçar grupo) ainda são feitos pelo CLI `npm run ajustes`. Um texto de ajuda no rodapé diz isso: "Algo errado? Ajuste com `npm run ajustes` e atualize a biblioteca."

### 3.5 Estados transversais

| Estado | Onde | Tratamento |
|---|---|---|
| **Carregando** | Todas as telas | Esqueletos com a forma final (blocos `--surface-2` com brilho suave de 1,2 s, desligado com `prefers-reduced-motion`). Mostrar só após 150 ms, para evitar piscar em rede local rápida. No player: a caixa 16:9 escura com um spinner fino, centralizado. |
| **Erro de carregamento** | Todas | Bloco centralizado: ícone, "Não foi possível carregar o curso.", causa provável ("O servidor pode estar desligado ou o Tailscale desconectado.") e `[Tentar de novo]` (`refetch`). `role="alert"`. |
| **Biblioteca vazia** | Biblioteca | "Nenhum curso encontrado. Coloque cada curso em uma pasta dentro da pasta de cursos configurada e toque em Atualizar." + `[Atualizar]`. Ensina, não só informa. |
| **Varredura rodando** | Biblioteca | Banner `role="status"` + botão desabilitado com "Atualizando…". |
| **Avisos da varredura** | Biblioteca | Linha-resumo recolhível (seção 3.1). |
| **Curso: pasta ausente** | Card, Curso, Aula | Selo de perigo no card; banner no curso; na aula, o mesmo estado de "aula ausente". |
| **Aula ausente** | Linha, Aula | Linha: ícone ⚠ âmbar, título em `--text-2`, "Arquivo não encontrado" no lugar da duração; continua clicável. Aula: a caixa 16:9 vira um painel `--surface-2` com "O arquivo desta aula não foi encontrado. Seu progresso foi preservado. Se você moveu ou renomeou o arquivo, atualize a biblioteca." + `[Atualizar biblioteca]` + `[Próxima aula →]`. Os materiais continuam visíveis (podem existir). |
| **Erro de reprodução** | Aula | Evento `error` do `<video>`: o painel diz "Não foi possível reproduzir este vídeo." e oferece `[Tentar de novo]` e `[Baixar o arquivo]` (`/media/:id`). |
| **Vídeo lento para começar** (`indice_no_fim`) | Aula | Se `waiting` durar mais de 3 s antes do primeiro quadro: texto discreto sob o vídeo, "Este arquivo demora a começar (índice no fim do arquivo)." |
| **Falha ao salvar progresso** | Aula | Faixa âmbar fixa sob o vídeo: "Progresso não salvo. Tentando de novo…". Tenta de novo com espera crescente (5 s, 15 s, 30 s) e ao voltar a conexão (evento `online`). Guarda a última posição em `estudos.pendente.<lessonId>` e envia na próxima carga. Some quando um envio funciona. |
| **Sem conexão** | Global | `navigator.onLine === false` → faixa no topo: "Sem conexão com o servidor." Útil fora de casa, no Tailscale. |
| **Rota inexistente** | Global | "Página não encontrada." + link "Voltar aos cursos". |

---

## 4. Sistema visual

### 4.1 Paleta e tokens

Neutros com leve tom quente (papel/grafite) e uma cor de destaque. Nada de preto ou branco puros. Os valores foram **verificados por cálculo** com a fórmula de luminância relativa da WCAG 2.x.

**Claro**

| Token | Hex | Uso | Contraste verificado |
|---|---|---|---|
| `--bg` | `#F7F5F0` | Fundo da página | — |
| `--surface` | `#FFFDF9` | Cards, listas, barras | — |
| `--surface-2` | `#EFECE4` | Hover, esqueleto, campo | — |
| `--surface-3` | `#E6E2D8` | Pressionado | — |
| `--border` | `#DDD8CC` | Divisórias (decorativas) | — |
| `--border-strong` | `#8A8477` | Borda de controles (campo, switch, círculo "não iniciada") | 3,66 em surface; 3,41 em bg (≥ 3 ✔) |
| `--text` | `#1D1B17` | Texto principal | 16,92 em surface; 15,78 em bg |
| `--text-2` | `#57524A` | Texto secundário | 7,62 em surface; 6,56 em surface-2 |
| `--text-3` | `#6B655A` | Metadados (duração, tamanho) | 5,69 em surface; 5,30 em bg; 4,89 em surface-2; 4,82 em accent-soft (≥ 4,5 ✔) |
| `--accent` | `#1E6B4E` | Botão primário, link, progresso, check | 6,32 em surface; 5,90 em bg; 5,44 em surface-2 |
| `--accent-hover` | `#175A41` | Hover/pressionado do primário | — |
| `--on-accent` | `#FFFDF9` | Texto no primário | 6,32 em accent; 8,03 em accent-hover |
| `--accent-soft` | `#DCEFE5` | Fundo da aula atual, selo concluído | `--text` 14,35 sobre ele |
| `--accent-soft-text` | `#14513A` | Texto em accent-soft | 7,73 |
| `--track` | `#E2DED3` | Trilho da barra de progresso | preenchimento accent 4,78 sobre ele (≥ 3 ✔) |
| `--focus` | `#1F5FA8` | Anel de foco | 6,34 em surface; 5,91 em bg |
| `--warn-bg` / `--warn-text` | `#FBEFD3` / `#7A4B00` | Avisos | 6,49 |
| `--warn-icon` | `#9A5B00` | Ícone ⚠ sobre surface | 5,34 |
| `--danger-bg` / `--danger-text` | `#FBE4E1` / `#A1231B` | Erros | 6,24 |
| `--danger` | `#B3261E` | Texto/ícone de erro em surface | 6,43 |
| `--info-bg` / `--info-text` | `#E2ECF8` / `#1A4F8C` | Selo "Novo", informações | 6,92 (8,13 em surface) |

**Escuro**

| Token | Hex | Contraste verificado |
|---|---|---|
| `--bg` | `#151412` | — |
| `--surface` | `#1D1B18` | — |
| `--surface-2` | `#26241F` | — |
| `--surface-3` | `#302D28` | — |
| `--border` | `#36332D` | — |
| `--border-strong` | `#6E685D` | 3,11 em surface; 3,33 em bg (≥ 3 ✔) |
| `--text` | `#EDE9E1` | 14,19 em surface; 15,20 em bg |
| `--text-2` | `#B8B1A5` | 8,08 em surface; 7,29 em surface-2 |
| `--text-3` | `#968F83` | 5,36 em surface; 5,75 em bg; 4,84 em surface-2. **Atenção:** 4,33 em accent-soft (falha). Na linha da aula atual, use `--text-2` nos metadados. |
| `--accent` | `#5FC497` | 8,04 em surface; 8,62 em bg; 7,26 em surface-2 |
| `--accent-hover` | `#7AD3AB` | — |
| `--on-accent` | `#0F1A14` | 8,34 em accent; 9,96 em accent-hover |
| `--accent-soft` / `--accent-soft-text` | `#1B3127` / `#8FDDB8` | 8,71 (`--text` 11,45 sobre accent-soft) |
| `--track` | `#2F2C27` | preenchimento 6,51 |
| `--focus` | `#8DB8F0` | 8,38 em surface; 8,98 em bg |
| `--warn-bg` / `--warn-text` | `#3A2E14` / `#F2C46B` | 8,15 |
| `--warn-icon` | `#E8B04B` | 8,79 em surface |
| `--danger-bg` / `--danger-text` | `#3D1C19` / `#FF9A90` | 7,45 |
| `--danger` | `#FF8A80` | 7,53 em surface |
| `--info-bg` / `--info-text` | `#1A2A40` / `#9DC2F2` | 7,89 |

Notas:
- No escuro, o destaque fica mais claro (`#5FC497`) e o texto sobre ele fica escuro. Inverter só a luminosidade, e não o matiz, mantém a identidade e o contraste.
- No escuro, a elevação vem de **superfícies mais claras**, e não de sombra (sombra quase não aparece em fundo escuro; padrão Material/Apple).
- O texto desabilitado (`--text-disabled`: `#A39D91` claro, `#5E594F` escuro) fica abaixo de 4,5, o que é permitido pela WCAG para controles inativos, mas **nunca** deve carregar informação essencial.
- Anel de foco: 2 px sólido `--focus` com 2 px de afastamento. Como o anel fica sobre o fundo, o contraste que conta é com `bg`/`surface` (≥ 5,9), inclusive em volta do botão verde.

### 4.2 Tipografia

Fontes do sistema, sem download:

```css
--font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif;
--font-serif: "Iowan Old Style", "Charter", "Sitka Text", Cambria, "Noto Serif", Georgia, ui-serif, serif;
--font-mono: ui-monospace, "SF Mono", "Cascadia Mono", Consolas, monospace; /* só nos atalhos (kbd) */
```

- **Serifa** só em: título da página (h1), título da aula e nome do curso no bloco Continuar. Todo o resto é sans. A serifa dá identidade; a sans garante leitura em listas densas.
- **Números** (%, contagens, durações, tamanhos): `font-variant-numeric: tabular-nums`, para as colunas de duração alinharem.
- Base de 16 px (nunca menor em campos de formulário, o que evita o zoom automático do iOS).

| Token | Tamanho (celular → desktop) | Altura de linha | Peso | Uso |
|---|---|---|---|---|
| `--fs-display` | `clamp(1.75rem, 1.3rem + 2vw, 2.25rem)` (28→36) | 1,15 | 600 serifa | h1 de Curso/Revisão |
| `--fs-title` | `clamp(1.375rem, 1.1rem + 1.2vw, 1.75rem)` (22→28) | 1,2 | 600 serifa | Título da aula, h1 da Biblioteca |
| `--fs-h2` | 1.125rem (18) | 1,3 | 650 sans | Títulos de seção ("Seus cursos", "Materiais da aula") |
| `--fs-body` | 1rem (16) | 1,5 | 400 | Texto, títulos de aula na lista |
| `--fs-sm` | 0.875rem (14) | 1,45 | 400/500 | Metadados, botões pequenos |
| `--fs-xs` | 0.75rem (12) | 1,4 | 600, `letter-spacing: .06em`, maiúsculas | Sobretítulo ("MÓDULO 03 · AULA 12 DE 24"), selos |

Use `text-wrap: balance` em h1/h2 e `text-wrap: pretty` em parágrafos. Títulos longos de aula: 2 linhas com `-webkit-line-clamp: 2` na lista e título completo no `title`/leitor de tela. Na página da aula, o título nunca é cortado.

### 4.3 Espaçamento

Base de 4 px: `--sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; --sp-5: 24px; --sp-6: 32px; --sp-7: 48px; --sp-8: 64px`.

Ritmo: os itens dentro de um bloco ficam juntos (8 a 12 px) e os blocos ficam bem separados (32 a 48 px). Margem lateral da página: `clamp(16px, 4vw, 32px)`. A seção "Continuar estudando" ganha 48 px abaixo, para se destacar sem precisar de cor.

### 4.4 Raios

`--radius-sm: 6px` (selos, campos), `--radius-md: 10px` (botões, linhas destacadas), `--radius-lg: 14px` (cards, painéis, player no desktop), `--radius-pill: 999px` (pílulas, chips de velocidade). Player no celular: 0 (sangra até as bordas).

### 4.5 Elevação

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `--shadow-1` | `0 1px 2px rgb(40 32 20 / .06), 0 1px 1px rgb(40 32 20 / .04)` | `none` (usa `--surface`) | Cards |
| `--shadow-2` | `0 4px 16px rgb(40 32 20 / .08), 0 1px 3px rgb(40 32 20 / .06)` | `0 0 0 1px var(--border)` | Bloco Continuar, menu de aparência, cartão de fim |
| `--shadow-bar` | `0 -1px 0 var(--border), 0 -6px 16px rgb(40 32 20 / .05)` | `0 -1px 0 var(--border)` | Barra de ações fixa |

Sombras com tom quente (marrom, e não preto) combinam com o papel. Não use desfoque de vidro (glassmorphism) nas barras fixas: ele pesa no celular e piora o contraste.

### 4.6 Estados de interação

| Estado | Regra |
|---|---|
| Hover (só com `@media (hover: hover)`) | Linhas e botões secundários: fundo `--surface-2`. Primário: `--accent-hover`. Links: sublinhado de 1 px com `text-underline-offset: 3px`. |
| Foco visível | `:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }`. Em linhas de lista, `outline-offset: -2px` (por dentro, para não cortar na lateral com rolagem). Nunca remover sem substituto. |
| Ativo/pressionado | Fundo `--surface-3` e `transform: scale(.98)` em 80 ms (sem escala com movimento reduzido). |
| Selecionado/atual | `--accent-soft` + `aria-current="page"` (aula atual) ou `aria-checked` (velocidade). Nunca só cor: a aula atual também ganha o rótulo "Assistindo" e o ícone ▶. |
| Desabilitado | `--text-disabled`, sem hover, `cursor: not-allowed`, `aria-disabled` quando o elemento precisa continuar focável para explicar o motivo (ex.: "Próxima" na última aula, com tooltip "Esta é a última aula"). |
| Carregando (botão) | Rótulo com reticências ("Confirmando…"), spinner de 16 px, largura fixa (sem salto). |

Geral: `touch-action: manipulation` em botões e links; `-webkit-tap-highlight-color: transparent` (o estado ativo próprio substitui o realce); transições só em `background-color, color, border-color, opacity, transform`, de 120 a 200 ms com `cubic-bezier(.22, 1, .36, 1)` (ease-out-quint). Nunca `transition: all`.

### 4.7 Ícones

Um arquivo `web/src/components/Icon.tsx` com cerca de 16 SVGs inline (traço de 1,75 px, 20×20, `currentColor`, `aria-hidden="true"`): play, check, check-circle (cheio), circle, half-circle (andamento), alert-triangle, info, chevron-right/down, arrow-left, rotate-ccw (voltar 5 s), rotate-cw, file-text (PDF), music (áudio), layers (deck), download, external, search, sun, moon, monitor, keyboard, refresh, sidebar, pip. Os desenhos podem ser copiados do Lucide (licença ISC, permite cópia com aviso) **sem instalar o pacote**. Justificativa: zero dependência e cerca de 4 KB.

Emojis dos wireframes (📎, 🗂, 🔍) são só ilustração; na implementação, use os SVGs.

### 4.8 Componentes-chave

**Botões**

| Variante | Visual | Uso |
|---|---|---|
| Primário | Fundo `--accent`, texto `--on-accent`, 600, altura 44 px (48 no celular quando é largura total), `--radius-md`, padding 0 20 px | Continuar, Confirmar, Próxima (após o fim) |
| Secundário | Fundo `--surface`, borda 1 px `--border-strong`, texto `--text` | Concluir (antes dos 90%), Atualizar, Revisar |
| Fantasma | Sem fundo nem borda, texto `--text-2`, hover `--surface-2` | Ações terciárias, Expandir tudo |
| Ícone | 44×44, só ícone, `aria-label` obrigatório | Voltar, Aparência, Anterior/Próxima no celular |
| Link de ação | Texto `--accent`, 500, seta → | "Ver curso →", "Ver todos os módulos →" |

**Selos (badges)**: altura 22 px, `--fs-xs`, `--radius-sm`, padding 0 8 px.
- "Novo": `--info-bg`/`--info-text`.
- "Concluído": `--accent-soft`/`--accent-soft-text`, com ícone de check.
- "Materiais": `--surface-2`/`--text-2`.
- "Pasta não encontrada": `--danger-bg`/`--danger-text`, com ícone ⚠.
- Selos clicáveis (ex.: "Novo" que leva à revisão) não existem: a ação fica num botão ao lado. Um selo que parece etiqueta mas é link confunde (o código atual faz isso).

**Barra de progresso** (`ProgressBar`, que já existe e é ampliada):
- Tamanhos `sm` (4 px, linha de aula e minibarra), `md` (8 px, cards) e `lg` (10 px, curso). Trilho `--track`, preenchimento `--accent`, cantos arredondados `--radius-pill`.
- Mantém `role="progressbar"` com `aria-valuenow`, `aria-valuemin`, `aria-valuemax` e `aria-label`; acrescenta `aria-valuetext="39%, 142 de 365 aulas"`.
- A largura do preenchimento anima via `transform: scaleX()` com `transform-origin: left` (200 ms), e não via `width`.
- Variante **segmentada** (`SegmentedProgress`, o mapa do curso): `display: flex; gap: 2px`; cada segmento com `flex-grow` igual ao número de aulas do módulo; o preenchimento interno usa `scaleX(fração)`.

**Card de curso** (`CourseCard`): `--surface`, `--radius-lg`, `--shadow-1`, padding 16 px. Grade interna: capa gerada de 56 px | nome (h3, 600, 2 linhas no máximo) + linha de status + barra `md` + ações. A área inteira é clicável (link "Ver curso" esticado com `::after { inset: 0 }`), mas os botões internos ficam acima (`position: relative; z-index: 1`) e continuam alvos separados.

**Bloco Continuar** (`ContinueHero`): é o único card com `--shadow-2`, e o único com o título em serifa. Sobretítulo `--fs-xs` "CURSO EXEMPLO · MÓDULO 03"; título da aula `--fs-title` serifa; barra `md` com o % do curso; botão primário "▶ Continuar" (largura total no celular, à direita no desktop). Não usar gradiente nem imagem de fundo.

**Linha de aula** (`LessonRow`):
- Altura mínima de 56 px (40 px no modo compacto da lateral; o alvo de toque continua ≥ 44 px no celular, porque a lateral compacta só existe no desktop). Grade: `[ícone 20px] [nº 2ch] [título + meta] [duração]`, com gap de 12 px.
- Ícones de estado: não iniciada = círculo vazado `--border-strong`; em andamento = meio círculo `--accent` (e minibarra de 4 px com % na linha de meta); concluída = círculo cheio `--accent` com check `--on-accent`; ausente = triângulo `--warn-icon`; atual = ▶ `--accent`.
- O ícone tem `aria-hidden`; o estado vai em texto visualmente oculto antes do título ("Concluída:", "Em andamento, 45%:", "Arquivo ausente:"), para que o leitor de tela leia "Concluída: Present Perfect: introdução, 8 minutos e 32 segundos".
- Metadados (linha 2, `--fs-sm` `--text-3`): "2 materiais" (quantidade de anexos da aula, contada na árvore) · "45% visto" · "Pode demorar a começar" (se `indice_no_fim`).
- A linha inteira é um `<Link>` (suporta Ctrl+clique e abrir em nova aba).

**Seletor de tema** (`ThemeMenu`): botão de ícone na barra superior (o ícone reflete a escolha: sol, lua ou monitor) que abre um menu (popover ancorado, e não modal) com 3 opções em `role="menuitemradio"`: "Claro", "Escuro", "Automático (segue o sistema)". Marca de check na opção atual. Fecha com Esc, clique fora ou seleção. No HTML moderno, `popover` + `popovertarget` resolvem o fechamento sem JavaScript extra.

**Lista de anexos** (`AttachmentList`, ampliada): ver 4.10.

**Player e controles**: ver 3.3 e 5.

**Banner** (`Banner`): faixa com ícone, texto e ação opcional; variantes `info | warn | danger`; `role="status"` (info/warn) ou `role="alert"` (danger); padding 12×16, `--radius-md`; botão "Dispensar" opcional.

**Toast** (`Toast`): para confirmações efêmeras ("Aula concluída · Desfazer", "Curso confirmado"). Uma por vez; embaixo e centralizada no celular (acima da barra de ações), e embaixo à esquerda no desktop. Dura 5 s (10 s se tiver ação) e pausa com hover ou foco. A região fica sempre montada com `aria-live="polite"`.

### 4.9 Capa gerada

Seis pares fundo/texto, todos com contraste ≥ 7 (tons pastel no claro, tons profundos no escuro): verde-sálvia, azul-ardósia, terracota, ocre, ameixa e areia. A cor é escolhida por `id % 6`; o conteúdo são as iniciais das 2 primeiras palavras significativas do nome (ignorando "de", "do", "da", "e", "curso"), em serifa 600. É simples, estável e reconhecível. Pares do claro (verificados: entre 8,77 e 9,66): `#DDE8DF/#24402E`, `#DCE4EE/#233A55`, `#F2DDD3/#5A2A18`, `#F1E6C8/#4D3A0A`, `#E8DCEA/#43284A`, `#ECE6DA/#3F382B`. No escuro, basta inverter cada par (texto claro sobre fundo escuro: mesmo contraste); se preferir fundos menos claros no escuro, use os mesmos matizes com fundo de L ≈ 22% e texto de L ≈ 85%, e verifique os novos valores com o mesmo cálculo.

### 4.10 Lista de anexos

```
┌───────────────────────────────────────────────────────────────┐
│ [PDF]  Exercícios da aula 12.pdf                 Abrir ↗      │
│        PDF · 320 KB                                           │
├───────────────────────────────────────────────────────────────┤
│ [ ♪ ]  Áudio da aula 12.mp3                      [▶ Ouvir]    │
│        Áudio · 4,8 MB                                         │
│        ▶ ━━━━━━●────────────── 0:42 / 3:10   (após tocar)     │
├───────────────────────────────────────────────────────────────┤
│ [ ▤ ]  Deck Módulo 03.apkg                       Baixar ↓     │
│        Deck do Anki · 1,1 MB                                  │
└───────────────────────────────────────────────────────────────┘
```

- Linha de 56 px ou mais: ícone em quadrado de 36 px com `--surface-2` e o rótulo do tipo; nome (quebra em 2 linhas, `overflow-wrap: anywhere` para nomes sem espaços); metadados "PDF · 320 KB"; ação à direita.
- Tipos e ações:
  - `pdf` → "Abrir ↗", `target="_blank"` e `rel="noopener"`, com o texto oculto "(abre em nova aba)".
  - `audio` → "▶ Ouvir": **não** carrega o `<audio>` até o toque (mantém `preload="none"` e evita 10 players nativos empilhados). Ao tocar, monta `<audio controls autoplay>` naquela linha, com largura total. Só um áudio toca por vez: ao tocar um, os outros e o vídeo pausam (escutar o evento `play` no documento, na fase de captura).
  - `arquivo` → "Baixar ↓" com `download`. Subtipo pela extensão do nome (só apresentação, no front): `.apkg` → ícone de deck e rótulo "Deck do Anki" (no Android, o AnkiDroid abre o arquivo baixado); `.zip`, `.docx` etc. → rótulo genérico "Arquivo".
- Tamanhos com `formatSize` (que já existe), trocando o ponto por vírgula com `Intl.NumberFormat('pt-BR')` ("2,4 MB") e espaço inseparável antes da unidade.

### 4.11 Bloco de tokens (CSS)

Arquivo sugerido: `web/src/styles/tokens.css`, importado antes do resto.

```css
/* ===== Tokens: tema claro (padrão) ===== */
:root,
:root[data-theme="light"] {
  color-scheme: light;

  --bg: #F7F5F0;
  --surface: #FFFDF9;
  --surface-2: #EFECE4;
  --surface-3: #E6E2D8;
  --border: #DDD8CC;
  --border-strong: #8A8477;

  --text: #1D1B17;
  --text-2: #57524A;
  --text-3: #6B655A;
  --text-disabled: #A39D91;

  --accent: #1E6B4E;
  --accent-hover: #175A41;
  --on-accent: #FFFDF9;
  --accent-soft: #DCEFE5;
  --accent-soft-text: #14513A;
  --track: #E2DED3;

  --focus: #1F5FA8;

  --warn-bg: #FBEFD3;
  --warn-text: #7A4B00;
  --warn-icon: #9A5B00;
  --danger-bg: #FBE4E1;
  --danger-text: #A1231B;
  --danger: #B3261E;
  --info-bg: #E2ECF8;
  --info-text: #1A4F8C;

  --player-bg: #0E0D0B;
  --overlay: rgb(14 13 11 / .72);   /* fundo da pílula/cartão sobre o vídeo; texto #F4F1EA */
  --on-overlay: #F4F1EA;

  --shadow-1: 0 1px 2px rgb(40 32 20 / .06), 0 1px 1px rgb(40 32 20 / .04);
  --shadow-2: 0 4px 16px rgb(40 32 20 / .08), 0 1px 3px rgb(40 32 20 / .06);
  --shadow-bar: 0 -1px 0 var(--border), 0 -6px 16px rgb(40 32 20 / .05);
}

/* ===== Tokens: tema escuro ===== */
:root[data-theme="dark"] {
  color-scheme: dark;

  --bg: #151412;
  --surface: #1D1B18;
  --surface-2: #26241F;
  --surface-3: #302D28;
  --border: #36332D;
  --border-strong: #6E685D;

  --text: #EDE9E1;
  --text-2: #B8B1A5;
  --text-3: #968F83;
  --text-disabled: #5E594F;

  --accent: #5FC497;
  --accent-hover: #7AD3AB;
  --on-accent: #0F1A14;
  --accent-soft: #1B3127;
  --accent-soft-text: #8FDDB8;
  --track: #2F2C27;

  --focus: #8DB8F0;

  --warn-bg: #3A2E14;
  --warn-text: #F2C46B;
  --warn-icon: #E8B04B;
  --danger-bg: #3D1C19;
  --danger-text: #FF9A90;
  --danger: #FF8A80;
  --info-bg: #1A2A40;
  --info-text: #9DC2F2;

  --player-bg: #000000;   /* exceção consciente: as bordas do vídeo somem no escuro */
  --overlay: rgb(0 0 0 / .72);
  --on-overlay: #F4F1EA;

  --shadow-1: none;
  --shadow-2: 0 0 0 1px var(--border);
  --shadow-bar: 0 -1px 0 var(--border);
}

/* ===== Escalas independentes de tema ===== */
:root {
  --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif;
  --font-serif: "Iowan Old Style", "Charter", "Sitka Text", Cambria, "Noto Serif", Georgia, ui-serif, serif;
  --font-mono: ui-monospace, "SF Mono", "Cascadia Mono", Consolas, monospace;

  --fs-display: clamp(1.75rem, 1.3rem + 2vw, 2.25rem);
  --fs-title: clamp(1.375rem, 1.1rem + 1.2vw, 1.75rem);
  --fs-h2: 1.125rem;
  --fs-body: 1rem;
  --fs-sm: 0.875rem;
  --fs-xs: 0.75rem;

  --sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px;
  --sp-5: 24px; --sp-6: 32px; --sp-7: 48px; --sp-8: 64px;
  --page-x: clamp(16px, 4vw, 32px);

  --radius-sm: 6px; --radius-md: 10px; --radius-lg: 14px; --radius-pill: 999px;

  --tap: 44px;
  --topbar-h: 56px;
  --actionbar-h: 64px;
  --sidebar-w: 360px;

  --ease-out: cubic-bezier(.22, 1, .36, 1);
  --dur-fast: 120ms;
  --dur-base: 200ms;
}

@media (max-width: 767px) { :root { --topbar-h: 52px; } }

@media (prefers-reduced-motion: reduce) {
  :root { --dur-fast: 0ms; --dur-base: 0ms; }
  *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; scroll-behavior: auto !important; }
}

/* Modo de alto contraste do Windows: devolve as cores do sistema */
@media (forced-colors: active) {
  .progress-fill, .seg-fill { background: Highlight; }
  .btn-primary { border: 1px solid ButtonText; }
}
```

**Aplicação do tema sem "piscar"** (no `<head>` de `web/index.html`, antes do CSS):

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#F7F5F0" />
<script>
  (function () {
    var pref = localStorage.getItem('estudos.tema') || 'auto';
    var dark = pref === 'dark' || (pref === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    var t = dark ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]').content = dark ? '#151412' : '#F7F5F0';
  })();
</script>
```

No React, um hook `useTheme()` lê e grava `estudos.tema` (`'light' | 'dark' | 'auto'`), atualiza `data-theme` e `meta[name=theme-color]` e, em `auto`, escuta `matchMedia('(prefers-color-scheme: dark)').addEventListener('change', …)`. Por que `data-theme` e não só `light-dark()`/`prefers-color-scheme`: o usuário pode forçar o tema contra o sistema. Com o atributo resolvido no `<head>`, um único conjunto de seletores atende os três modos. `<select>` nativos recebem `background-color: var(--surface); color: var(--text)` explícitos (o modo escuro do Windows não os ajusta sozinho).

---

## 5. Interações e microinterações

### 5.1 Retomar do ponto

- Já existe: abre em `positionSec - 3` e reinicia do zero se a aula estava concluída com ≥ 90%. Manter.
- Acrescentar a **pílula "Retomando de 12:40 · Do início"** (3.3). Ela some com `opacity` em 200 ms.
- **Não dar autoplay** ao abrir uma aula pela navegação comum (o celular bloqueia o autoplay com som, e começar sozinho assusta). Exceções: (a) avanço automático para a próxima aula pelo cartão de fim, que é continuação de um gesto do usuário (os navegadores permitem na mesma aba); (b) o botão "Continuar" passa `?play=1` na URL e o player tenta `play()`, aceitando a recusa sem erro (cai para o estado parado com o botão grande de play). Isso deixa o J1 com 2 toques reais.

### 5.2 Concluir aula

- Manual: o botão alterna de forma otimista. O ícone de check entra com escala de 0,6 → 1 em 200 ms e a linha da aula na lateral vira ✓ ao mesmo tempo (atualizar o cache `['course', id]` localmente com `setQueryData`, em vez de só invalidar, para não haver espera).
- Automático (servidor marca ao passar de 90%): quando a resposta do `PUT` traz `completed: true` e antes era `false`, mostrar o toast "Aula marcada como concluída · Desfazer". "Desfazer" envia `completed: false` (o servidor suprime nova marcação automática na sessão, conforme a especificação).
- Ao concluir manualmente com uma próxima aula disponível, o botão "Próxima →" vira primário (o foco **não** muda sozinho; só o destaque visual).
- Último item de um módulo concluído: toast "Módulo 03 concluído · 24 de 24". Curso 100%: o cartão de fim mostra "Curso concluído" (ver 5.4). Sem confete: é discreto e respeita quem estuda todo dia.

### 5.3 Ir para a próxima

- Anterior/Próxima com `prevId`/`nextId`. No desktop, o botão mostra o título da próxima aula como dica ("Próxima: Present Perfect Continuous").
- Ao trocar de aula: rolar ao topo, mover o foco para o `<h1>` (com `tabIndex={-1}`) e anunciar o título; a lateral rola para a nova aula atual.
- Preservar a tela cheia no Android/desktop ao avançar **[front, M]**: hoje `VideoPlayer` usa `key={lesson.id}` e é recriado (o que sai da tela cheia). Sugestão: manter o mesmo elemento `<video>` e trocar só `src` (resetar estado interno em um `useEffect` sobre `src`). No iOS, a tela cheia nativa sai de qualquer forma; aceitável.

### 5.4 Ao terminar o vídeo (cartão de fim)

Sobre a área do vídeo (fundo `--overlay`, texto `--on-overlay`), sem ser um modal:

```
┌───────────────────────────────────────────────┐
│                                               │
│   A seguir · Módulo 03 · Aula 13              │
│   Present Perfect Continuous · 7:48           │
│                                               │
│   (◔ 8)  [▶ Assistir agora]   [Cancelar]      │
│                                               │
│   [↺ Assistir de novo]                        │
└───────────────────────────────────────────────┘
```

- Com **reprodução automática ligada** (preferência `estudos.autoProxima`, padrão a confirmar na seção 9): contagem regressiva de 8 s com um anel (com movimento reduzido, só o número), e depois navega para a próxima com `?play=1`. "Cancelar" para a contagem e deixa os botões; qualquer interação com o vídeo (seek, play) também cancela.
- Desligada: o mesmo cartão sem contagem.
- Próxima aula em **outro módulo**: o sobretítulo diz "Próximo módulo · Módulo 04". A contagem continua igual, mas antes vem a linha "Módulo 03 concluído" se ele foi 100% concluído.
- Próxima aula ausente: pula para a próxima disponível e informa "(1 aula ausente pulada)".
- Última aula do curso: "Você chegou ao fim do Curso Exemplo · 365 de 365 aulas" ou, se houver aulas não concluídas, "Faltam 3 aulas não concluídas · [Ver quais]" (leva ao curso com "Ocultar concluídas" ligado).
- Em tela cheia nativa o cartão não aparece (limitação do `<video controls>`). A contagem roda mesmo assim e navega; no desktop/Android, com o item 5.3, a tela cheia continua.
- Por quê: Udemy, Coursera e Netflix usam um cartão com contagem cancelável. Ele reduz o atrito sem tirar o controle; 8 s dão tempo de cancelar sem parecer espera.

### 5.5 Velocidade

Opções: 0,75 · 1 · 1,25 · 1,5 · 1,75 · 2. Global, persistida em `estudos.velocidade`, aplicada em `loadedmetadata` (alguns navegadores voltam a 1x ao trocar `src`). Teclado: `Shift+>` e `Shift+<` (padrão do YouTube). Mudar a velocidade mostra por 1 s um rótulo central "1,5x" sobre o vídeo.

### 5.6 Persistência de preferências

| Chave (`localStorage`) | Valores | Padrão |
|---|---|---|
| `estudos.tema` | `light` · `dark` · `auto` | `auto` |
| `estudos.velocidade` | número | `1` |
| `estudos.autoProxima` | `true` · `false` | ver seção 9 |
| `estudos.ocultarConcluidas` | `true` · `false` | `false` |
| `estudos.curso.<id>.abertos` | lista de IDs de grupo | módulo da aula atual |
| `estudos.lateral` | `aberta` · `fechada` | `aberta` |
| `estudos.ultimoCurso` | ID | — |
| `estudos.volume` / `estudos.mudo` | 0–1 / bool | 1 / false |
| `estudos.pendente.<lessonId>` | `{pos, dur, ts}` | — (fila de progresso não enviado) |

Um único módulo `web/src/prefs.ts` com `get/set` tipados e um `try/catch` (o modo privado do Safari pode lançar exceção). As preferências ficam por aparelho, o que é intencional: o tema e a velocidade podem ser diferentes no PC e no celular.

### 5.7 Feedback de salvamento

- Sucesso: **sem feedback visível** (salvar a cada 10 s não é notícia). Exceção: no tooltip do metadado "45% assistido" no desktop, "Salvo há 8 s" para quem quiser conferir.
- Falha: faixa âmbar persistente (3.5) com tentativa automática e fila local; some sozinha ao voltar a funcionar e confirma com o toast "Progresso salvo".
- Concluir e desfazer: toast.

### 5.8 Atalhos de teclado (desktop)

Ativos na página da aula quando o foco **não** está em campo de texto, `select` ou `contenteditable`. Ficam documentados num `<dialog>` aberto com `?` (a exceção justificada à regra "evite modais": é uma referência rápida que se fecha com Esc).

| Tecla | Ação | Referência |
|---|---|---|
| `Espaço` / `K` | Tocar/pausar | YouTube |
| `←` / `→` | Voltar/avançar 5 s | YouTube |
| `J` / `L` | Voltar/avançar 10 s | YouTube |
| `Shift + <` / `Shift + >` | Diminuir/aumentar velocidade | YouTube |
| `0`–`9` | Ir para 0%–90% | YouTube |
| `M` | Mudo | YouTube |
| `F` | Tela cheia | YouTube |
| `I` | Picture-in-Picture | YouTube (miniplayer) |
| `Shift + N` / `Shift + P` | Próxima/anterior aula | YouTube (playlist) |
| `Shift + C` | Marcar/desmarcar concluída | próprio |
| `T` | Modo teatro (recolher a lateral) | YouTube |
| `/` | Buscar no conteúdo do curso | GitHub, YouTube |
| `?` | Mostrar atalhos | GitHub, Gmail |
| `Esc` | Fechar menu/diálogo; cancelar a contagem do cartão de fim | — |

Implementação: um `keydown` no `document`, com `preventDefault` só nas teclas tratadas e ignorando quando há `ctrlKey`/`metaKey`/`altKey`. Atenção: se o `<video>` nativo estiver focado, ele já trata Espaço e setas; nesse caso não duplicar (verificar `document.activeElement === video`).

---

## 6. Mobile e acessibilidade

### 6.1 Toque e polegar

- Alvo mínimo de **44×44 px** (Apple HIG; o mínimo AA da WCAG 2.2, 2.5.8, é 24 px, e aqui vamos além). Ações primárias no celular com 48 px. Espaço de 8 px ou mais entre alvos adjacentes.
- Ações frequentes embaixo: barra de ações da aula e botão Continuar de largura total.
- Nada depende de hover nem de gesto escondido. Não implementar duplo toque para pular no vídeo: conflita com os controles nativos; os botões ↺5 s/10 s↻ fazem esse papel.
- `overscroll-behavior: contain` na lateral e no menu de tema.

### 6.2 Áreas seguras e altura da tela

- `viewport-fit=cover` + `padding: env(safe-area-inset-*)` na barra superior (topo e laterais) e na barra de ações (embaixo: `padding-bottom: max(8px, env(safe-area-inset-bottom))`).
- Use `100dvh` (e não `100vh`) em alturas de tela, para não esconder conteúdo atrás da barra do navegador no iOS.
- `scroll-padding-top: var(--topbar-h)` e `scroll-padding-bottom: var(--actionbar-h)`, para âncoras e foco não ficarem sob as barras fixas.
- **Nunca** `user-scalable=no` nem `maximum-scale=1`.

### 6.3 Paisagem e tela cheia

- Celular em paisagem (`@media (orientation: landscape) and (max-height: 500px)`) na página da aula: esconder a barra superior e a barra de ações e deixar o vídeo com `height: 100dvh` e `width: auto` (centralizado, fundo `--player-bg`). Ao rolar, aparecem título, ações e materiais normalmente. Assim, girar o celular já dá uma experiência "quase tela cheia" sem tocar no botão.
- Tela cheia nativa pelo botão do `<video>`. No Android, opcionalmente, ao entrar em tela cheia chamar `screen.orientation.lock('landscape')` dentro de `try/catch` (não há suporte no iOS; ignorar a falha).
- `playsInline` continua (já existe): no iPhone, o vídeo toca embutido até o usuário pedir a tela cheia.

### 6.4 Teclado e foco

- **Link "Pular para o conteúdo"** como primeiro elemento focável (visível só com foco).
- Ordem de tabulação seguindo a ordem visual. Na aula: barra superior → player → controles extras → ações → materiais → lateral.
- Ao navegar entre rotas: foco no `<h1>` da nova página (SPA não faz isso sozinha) e `document.title` = "Present Perfect na prática · Curso Exemplo · Estudos".
- Menus com Esc devolvem o foco ao botão que os abriu.
- `:focus-visible` com anel de 2 px `--focus` em tudo, inclusive `summary` e linhas de aula.

### 6.5 Leitores de tela

- Pontos de referência: `<header>` (banner), `<nav aria-label="Trilha">`, `<main>`, `<aside aria-label="Conteúdo do curso">`.
- Títulos hierárquicos: h1 por página; h2 nas seções ("Materiais da aula", "Seus cursos"); módulos como `summary` contendo um h3.
- Aula atual na lista com `aria-current="page"`; estados por texto oculto (4.8), e não por ícone ou cor.
- `ProgressBar` com `aria-valuetext` legível; o mapa segmentado com `aria-hidden` (a informação já está no texto).
- Regiões vivas: uma `aria-live="polite"` global para toasts e resultados de busca; `role="alert"` só para erros que exigem ação.
- Botões só com ícone com `aria-label` específico ("Aula anterior", "Voltar 5 segundos", "Aparência: automático").
- Links que abrem nova aba avisam: "(abre em nova aba)" visualmente oculto.
- Durações legíveis: `<time datetime="PT8M32S">8:32</time>` com `aria-label="8 minutos e 32 segundos"` nas linhas.

### 6.6 Movimento

- `prefers-reduced-motion: reduce` zera durações (bloco de tokens), desliga o brilho dos esqueletos, o giro do ícone de Atualizar, o anel da contagem (fica o número) e a rolagem suave (`scrollIntoView` com `behavior: 'auto'`).
- Movimento só para comunicar mudança de estado: check que entra, barra que avança, toast que sobe 8 px com fade. Nada de entrada escalonada em listas de 365 itens.

### 6.7 Recursos do navegador

| Recurso | Uso | Suporte e observações | Recomendação |
|---|---|---|---|
| **Media Session API** | `navigator.mediaSession.metadata = new MediaMetadata({ title: aula, artist: curso, album: módulo, artwork: [capa gerada em PNG por canvas → dataURL] })`; handlers `play`, `pause`, `seekbackward` (5 s), `seekforward` (10 s), `seekto`, `previoustrack`/`nexttrack` → navegar para `prevId`/`nextId`; `setPositionState` no `timeupdate` (com moderação). | Chrome Android e Safari iOS mostram os controles na tela de bloqueio e na central de controle. No iOS, um **vídeo** costuma pausar ao bloquear a tela (diferente de áudio). Verificar no aparelho. | Fazer (P). Também vale para os áudios anexos. |
| **Picture-in-Picture** | Botão próprio no desktop (`video.requestPictureInPicture()`); no iOS, o botão PiP já está nos controles nativos. | Chrome, Edge e Safari: sim; Firefox: só o botão próprio dele. | Fazer (P). Útil para estudar com o PDF aberto ao lado. |
| **Screen Wake Lock** | — | Vídeo tocando já impede a tela de apagar. | Não fazer. |
| **Screen Orientation lock** | Paisagem ao entrar em tela cheia. | Só Android. | Opcional (P). |
| **Web App Manifest** (PWA instalável) | "Adicionar à tela inicial" abre em tela cheia, sem a barra do navegador, com ícone próprio. Sem service worker. | iOS e Android, sobre HTTPS (o Tailscale já fornece). | Fazer (P). Ganho grande com o celular. Ver seção 8. |
| **`navigator.onLine` + `online`/`offline`** | Faixa "sem conexão" e reenvio da fila de progresso. | Universal. | Fazer (P). |
| **`<dialog>` e `popover`** | Atalhos e menu de tema sem biblioteca. | Navegadores atuais. | Fazer. |
| **`interpolate-size` / `::details-content`** | Animar a abertura de `<details>`. | Só Chromium recente; melhoria progressiva. | Opcional; sem animação, está bom. |

---

## 7. Plano de implementação visual (só front, endpoints atuais)

Cada fatia termina com os testes existentes passando (`npm test`, `npm run typecheck`), testes novos de componente quando houver lógica, e uma conferência manual no celular. As fatias podem ir para produção uma a uma.

| # | Fatia | Conteúdo | Arquivos principais | Teste/aceite | Esforço |
|---|---|---|---|---|---|
| 1 | **Fundação: tokens + tema** | `tokens.css`, reset/base (tipografia, foco, links, botões), script anti-piscar no `index.html`, `prefs.ts`, `useTheme`, `ThemeMenu`, `theme-color`. | `web/index.html`, `styles/*.css`, `prefs.ts`, `components/ThemeMenu.tsx` | Alternar os 3 modos; recarregar mantém; sem piscar; `auto` segue o sistema ao vivo. | M |
| 2 | **Casca e ícones** | `Icon.tsx`, barra superior com trilha e voltar hierárquico, link de pular, foco no h1 ao trocar de rota, `document.title`, áreas seguras, 404. | `App.tsx`, `components/AppShell.tsx`, `Icon.tsx` | Navegação por teclado; leitor de tela anuncia a página. | P |
| 3 | **Primitivos** | `Button`, `Badge`, `ProgressBar` (tamanhos + `aria-valuetext` + scaleX), `SegmentedProgress`, `Banner`, `Toast` + região viva, `Skeleton`, `ErrorState`. Utilitários de árvore em `courseTree.ts`: `findLesson`, `lessonPosition`, `remainingSec`, `groupStats`, `moduleSegments`, `filterTree`. | `components/*`, `courseTree.ts` (+ testes unitários) | Testes de `courseTree` cobrindo aninhamento, `so_anexos`, ausentes e durações nulas. | M |
| 4 | **Biblioteca** | `ContinueHero` (curso por `ultimoCurso` → heurística), `CourseCard` com capa gerada, estados (vazio, erro, ausente, novo, concluído), resumo da varredura com avisos agrupados por curso. | `pages/LibraryPage.tsx`, `components/CourseCard.tsx`, `ContinueHero.tsx`, `ScanSummary.tsx` | Continuar em 2 toques; avisos recolhidos; botão Atualizar com estados. | M |
| 5 | **Curso: cabeçalho e lista** | Cabeçalho com mapa, tempo restante, Continuar (via cache da biblioteca); `ModuleSection` com contagens e duração; `LessonRow` novo; módulos abertos persistidos; âncora `#m-<id>`; renderização preguiçosa dos módulos recolhidos. | `pages/CoursePage.tsx`, `components/GroupView.tsx` (refatorado em `ModuleSection` + `LessonRow`) | Abrir em um curso de 365 aulas sem travar no celular; abre no módulo atual. | M |
| 6 | **Curso: buscar e filtrar** | Campo de busca (sem acento), `<mark>`, contagem viva, "Ocultar concluídas" persistido, Expandir/Recolher tudo. | `CoursePage.tsx`, `components/CourseToolbar.tsx` | Achar um PDF pelo nome em 1 busca; filtro sobrevive a recarregar. | P |
| 7 | **Aula: layout** | Duas colunas com lateral fixa recolhível (desktop); "Neste módulo" + link (celular); cabeçalho "Módulo 03 · Aula 12 de 24"; barra de ações fixa no celular; Concluir otimista com `setQueryData`; paisagem. | `pages/LessonPage.tsx`, `components/LessonActions.tsx`, `CourseOutline.tsx` | Uso com uma mão; nada fica sob as barras fixas; lateral rola até a aula. | M |
| 8 | **Aula: materiais** | Nova `AttachmentList` (tipo, ícone, áudio montado sob demanda, um áudio por vez, rótulo de deck, nova aba avisada). | `components/AttachmentList.tsx` | Tocar dois áudios seguidos → o primeiro pausa; o vídeo pausa ao tocar um áudio. | P |
| 9 | **Player: controles** | ↺5 s/10 s↻, velocidade persistida e sincronizada com `ratechange` (0,75 incluída), pílula de retomada, `?play=1`, PiP, volume persistido, rótulo de velocidade. | `components/VideoPlayer.tsx`, `PlayerToolbar.tsx` | Velocidade mantida entre aulas e após recarregar; retomada mostra a pílula. | M |
| 10 | **Player: fim e próxima** | Cartão de fim com contagem cancelável e preferência `autoProxima`; pular aulas ausentes; fim de módulo/curso; manter o `<video>` ao trocar de aula (sem `key`). | `VideoPlayer.tsx`, `components/EndCard.tsx` | Assistir até o fim → próxima começa sozinha; Cancelar funciona; tela cheia mantida no desktop. | M |
| 11 | **Feedback e resiliência** | Toast de conclusão automática com Desfazer; falha de salvamento com nova tentativa e fila local `estudos.pendente.*`; faixa "sem conexão"; erro de reprodução e "demora a começar". | `LessonPage.tsx`, `progressReporter.ts` (fila), `hooks/useOnline.ts` | Desligar a rede no meio da aula → faixa aparece; religar → salva. Testes do reporter. | M |
| 12 | **Teclado e Media Session** | Atalhos (5.8) + `<dialog>` de ajuda; Media Session com metadados, ações e capa gerada. | `hooks/usePlayerShortcuts.ts`, `hooks/useMediaSession.ts`, `components/ShortcutsDialog.tsx` | Todos os atalhos sem conflito com campos; controles na tela de bloqueio do Android. | M |
| 13 | **Revisão** | Resumo numérico, avisos explicados, árvore em modo revisão com anexos inline, barra fixa Confirmar/Estudar, toast. | `pages/ReviewPage.tsx` | Conferir um curso novo e confirmar em menos de 1 minuto. | P |
| 14 | **PWA instalável** | `manifest.webmanifest` (nome "Estudos", `display: standalone`, `theme_color`/`background_color` do tema claro, ícones 192/512 + maskable), `apple-touch-icon`. Sem service worker. | `web/public/*`, `index.html` | "Adicionar à tela inicial" no iPhone e no Android abre sem a barra do navegador. | P |
| 15 | **Passada de qualidade** | Revisão com a skill `web-design-guidelines`; teclado ponta a ponta; VoiceOver/TalkBack nas 4 telas; `forced-colors`; movimento reduzido; zoom de 200%; teste real fora de casa pelo Tailscale. | — | Checklist da seção 6 cumprido. | P |

Ordem recomendada: 1 → 2 → 3 → 7 → 9 → 4 → 5 → 8 → 10 → 11 → 6 → 13 → 12 → 14 → 15. A tela de aula vem antes da Biblioteca porque é onde o tempo de estudo acontece.

Total aproximado: 5 P + 10 M, cerca de 3 semanas em ritmo de projeto pessoal.

---

## 8. Sugestões além do escopo atual

Critério: o que muda de fato a rotina de **uma pessoa estudando inglês por vídeo, no celular, todo dia**. O que é só "bonito de ter" foi marcado como depois ou não fazer.

| Recurso | Valor para este usuário | O que exige | Complex. | Riscos | Recomendação |
|---|---|---|---|---|---|
| **Título da aula e "estudado por último" na Biblioteca** (`continueLessonTitle`, `continueGroupName`, `lastStudiedAt` em `LibraryCourseDto`) | Alto: o bloco Continuar fica correto **entre aparelhos** (começou no PC, continua no celular), sem requisição extra; ordem por recência. | **[back-end]** consulta em `library.ts` (`MAX(progress.updated_at)` por curso + join na aula); 3 campos no DTO. | P | Nenhum relevante. | **Fazer agora.** É a única mudança de back-end que destrava o J1 de verdade. |
| **Filtro "não concluídas" + busca no curso** | Alto com 365 aulas (achar material, ver o que ficou para trás). | **[front]** (já está no plano, fatia 6). | P | — | **Fazer agora.** |
| **Tempo restante** (curso e módulo) | Alto para planejar ("faltam 3 h neste módulo"). | **[front]** (`durationSec` já vem na árvore). | P | Duração ausente se o ffprobe falhou: omitir o número. | **Fazer agora** (fatia 5). |
| **Próxima aula automática** | Alto: tira atrito em sequências longas. | **[front]** (fatia 10). | M | Incomodar quem quer repetir: contagem cancelável + "Assistir de novo". | **Fazer agora.** |
| **PWA instalável** (manifest, sem service worker) | Alto: vira um "app" na tela inicial, abre em tela cheia, 1 toque a menos. | **[front]** manifest + ícones. | P | No iOS, o PWA guarda armazenamento separado do Safari (o `localStorage` não é compartilhado com o Safari). Aceitável. | **Fazer agora** (fatia 14). |
| **Baixar a aula** (link "Baixar vídeo" na aula) | Médio/alto: mitiga o risco "upload doméstico insuficiente" da especificação (baixar antes de sair). | **[front]** `<a href="/media/:id" download>`; opcionalmente **[back-end, P]** `Content-Disposition` com o título quando houver `?download=1`. | P | Arquivos grandes no celular; o progresso de uma aula vista offline no app de vídeo não volta. | **Fazer agora** (no menu "⋯" da aula). |
| **Repetir trecho / loop A-B** (marcar início e fim e repetir; "repetir a última frase") | **Muito alto para inglês** (shadowing, treino de escuta). Diferencial que plataformas genéricas não têm. | **[front]** sobre `timeupdate` (dois botões "A"/"B" e um "Repetir 5 s" contínuo). | M | Precisão do `timeupdate` (~250 ms): suficiente para frases. | **Depois** (logo após o plano principal; é o primeiro item da fila). |
| **Legendas** (`.srt`/`.vtt` ao lado do vídeo) | Muito alto **se existirem**: ler e ouvir ao mesmo tempo acelera o inglês; o toggle de legenda também ajuda o shadowing. | **[back-end]** scanner reconhece legendas com o mesmo nome-base (novo `kind`), conversão SRT → VTT no servidor, rota `/subs/:id`; **[front]** `<track kind="subtitles">` + estilo `::cue`. | M | Codificação de arquivos SRT (Latin-1 vs UTF-8); legendas embutidas no MP4 exigiriam ffmpeg (não fazer). | **Verificar se há arquivos; se houver, fazer cedo.** Ver pergunta 4. |
| **Notas e marcadores com tempo por aula** ("12:40 — expressão *get over*") | Alto para inglês: vocabulário anotado no momento certo, com clique para voltar ao trecho. | **[back-end]** tabela `note(id, lesson_id, position_sec, text, created_at)` + CRUD; **[front]** painel na aula + lista no curso + exportar em Markdown/CSV (e daí para o Anki). | M | Escopo cresce (editor, busca nas notas). Manter só texto puro. | **Depois.** Já está na lista "fora do MVP" da especificação; é o maior ganho após o loop A-B. |
| **Histórico e sequência de estudo** ("estudou 5 dias seguidos", "2 h 10 esta semana") | Médio: motiva quem estuda sozinho, mas pode virar culpa. | **[back-end]** tabela `study_log(date, lesson_id, seconds)` alimentada pelo `PUT` de progresso (diferença de posição); **[front]** um indicador discreto na Biblioteca. | M | Medir tempo pelo delta de posição erra com seek; gamificação excessiva. | **Depois**, só como um número semanal discreto, sem notificações. |
| **Miniaturas reais** (quadro do vídeo como capa do curso/aula) | Baixo/médio: a capa gerada já diferencia os poucos cursos; miniatura por aula num curso de inglês (rosto do professor) pouco informa. | **[back-end]** ffmpeg em segundo plano, cache em `DATA_DIR`, rota de imagem. | M | Tempo de varredura, disco, mais uma dependência operacional. | **Não fazer** por aula. Capa de curso: **depois**, se a capa gerada incomodar. |
| **Prévia ao arrastar a barra** (sprites de miniatura) | Baixo para aulas faladas. | ffmpeg + barra de progresso própria (abandonar os controles nativos). | G | Alto custo de manutenção. | **Não fazer.** |
| **Busca global** (todos os cursos) | Médio quando houver muitos cursos; hoje são poucos. | **[front]** busca nas árvores (N requisições) ou **[back-end]** endpoint de busca. | P/M | — | **Depois**, se passar de ~5 cursos. |
| **Modo foco / teatro** | Médio no desktop. | **[front]** (tecla `T`, já no plano). | P | — | **Fazer agora** (incluso na fatia 7). |
| **Favoritos de aula** | Baixo: notas e marcadores cobrem "voltar aqui depois". | back-end + front. | P | Fragmenta conceitos (favorito vs nota). | **Não fazer.** |
| **Leitor de PDF embutido (pdf.js)** | Baixo: abrir em nova aba funciona bem no celular e no PC; com PiP, dá para ler e ver. | Dependência pesada (~1 MB). | M | Manutenção. | **Não fazer.** |
| **Leitor de `.apkg`** | Baixo: o Anki faz repetição espaçada melhor do que qualquer leitor. | Parse de SQLite dentro de ZIP. | G | Reimplementar o Anki pela metade. | **Não fazer.** Manter "Baixar deck" com instrução de abrir no Anki/AnkiDroid. |
| **Offline completo** (service worker guardando vídeos) | Médio, mas o "Baixar aula" resolve 80% do caso. | Service worker, Cache Storage, cotas (o iOS limita e apaga). | G | Cotas de armazenamento, sincronização do progresso offline. | **Não fazer** agora. |
| **Transcrição automática (Whisper)** | Alto em tese (legendas para tudo), mas pesado. | GPU/CPU por horas, armazenamento, pipeline. | G | Custo e manutenção desproporcionais a um projeto pessoal. | **Não fazer** agora; reavaliar se não houver legendas e o loop A-B não bastar. |
| **Sincronizar tema/velocidade entre aparelhos** | Baixo; preferências por aparelho fazem sentido. | back-end. | P | — | **Não fazer.** |

---

## 9. Decisões em aberto

1. **Aceita a mudança pequena de back-end na Biblioteca** (`continueLessonTitle`, `continueGroupName`, `lastStudiedAt`)?
   *Recomendação: sim.* Sem ela, o "Continuar estudando" depende do aparelho e exige uma requisição extra; com ela, PC e celular mostram a mesma aula e os cursos podem ser ordenados por recência. Esforço P.
2. **Próxima aula automática: ligada ou desligada por padrão?**
   *Recomendação: ligada, com contagem de 8 s cancelável e botão "Assistir de novo".* É o padrão das plataformas de curso e de streaming; quem quiser repetir cancela com 1 toque, e a preferência fica salva.
3. **Tema inicial: Automático, Claro ou Escuro?**
   *Recomendação: Automático (segue o sistema)*, com a escolha manual sempre a 1 toque na barra superior. Respeita a configuração do celular à noite sem exigir nada.
4. **Os cursos têm arquivos de legenda (`.srt`/`.vtt`) junto dos vídeos?**
   *Recomendação: verificar antes de priorizar.* Se houver, legendas passam à frente das notas (alto valor para inglês, esforço M). Se não houver, o loop A-B é o próximo passo depois do plano da seção 7.
5. **Ordem da Biblioteca: alfabética (como hoje) ou "estudados recentemente" primeiro?**
   *Recomendação: recentes primeiro* (depende da decisão 1), com os cursos novos logo abaixo do curso em andamento e os concluídos no fim. Com poucos cursos, a recência acerta o que se quer abrir quase sempre.
