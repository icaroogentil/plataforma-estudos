# Plataforma de estudos pessoal — Design e especificação

Data: 2026-12-09 · Status: aguardando revisão do autor

## 1. Resumo

Aplicação web pessoal, de um único usuário, que transforma uma pasta local de cursos (dezenas de GB, centenas de vídeos) em uma área de membros: biblioteca de cursos, módulos ordenados, tela de aula com vídeo e materiais, progresso salvo e acesso remoto seguro. Os arquivos nunca saem da máquina do autor.

Critério de sucesso: apontar a pasta `Cursos`, abrir no navegador e começar a estudar, com módulos ordenados, anexos vinculados e progresso salvo, em casa ou pelo celular fora dela.

## 2. Decisões tomadas

| Tema | Decisão | Motivo |
|---|---|---|
| Construir ou usar pronto | Construir. Jellyfin foi descartado. | Não vincula PDFs à aula nem mostra % do curso, e exige nomes no padrão dele. |
| Onde roda | Processo Node/TypeScript nativo no Windows onde estão os arquivos. | Leitura rápida do disco, sem camada de WSL, sem problemas de rede. |
| Hospedagem em nuvem | Não. | Contradiz "sem upload para a nuvem"; a RAM necessária é pequena. |
| Transcodificação | Fora do escopo. | Todos os vídeos medidos são H.264 + AAC, tocam direto no navegador e no celular. |
| Acesso | Somente via Tailscale, sem login. | Um usuário; o Tailscale controla quem chega. |
| Raiz dos cursos | Cada pasta direta da raiz configurada é um curso. | Simples e previsível; o autor separa cursos em pastas distintas. |
| Identidade das aulas | Impressão digital do conteúdo (tamanho + hash parcial). | Sobrevive a renomear e mover arquivos. |
| Atualização | Varredura sob demanda (ao iniciar e por botão). | Monitoramento de pasta não é confiável de forma geral e a varredura é rápida. |
| Banco | SQLite, um arquivo. | Baixa manutenção, backup trivial. |

## 3. Escopo do MVP

Entra:
1. Varrer a raiz de cursos e montar Curso → Grupos → Aulas sem cadastro manual.
2. Tela de aula: vídeo, anexos da aula, anexos do grupo, navegação anterior/próxima.
3. Marcar concluída, salvar o ponto do vídeo automaticamente, mostrar % do curso e botão "Continuar".
4. Acesso remoto e local pela mesma URL HTTPS do Tailscale, com o mesmo progresso.
5. Player de áudio embutido para anexos de áudio; PDFs abrem em nova aba; demais arquivos baixam.
6. Arquivo de ajustes por curso e prévia da árvore interpretada.

Fora do MVP (fases seguintes): leitor de PDF embutido (pdf.js), busca, tema escuro, atalhos de teclado, editor de ajustes na interface, monitoramento automático da pasta, notas por aula, leitor de `.apkg`, transcodificação, login/usuários, E2E automatizado.

## 4. Arquitetura

Um repositório, um processo, uma porta. `server/` (Fastify) serve API, streaming e o build estático de `web/` (React + Vite).

| Módulo | Responsabilidade | Depende de |
|---|---|---|
| Scanner | Lê a raiz (somente leitura) e devolve a árvore de curso, grupos, aulas e anexos. Aplica regras genéricas e ajustes. Não conhece o banco. | disco |
| Identity | Calcula a impressão digital e concilia arquivos novos com registros existentes. | disco |
| Store | SQLite: biblioteca, progresso, ajustes. Aplica o resultado do Scanner e do Identity. | Scanner, Identity |
| API + Streaming | Rotas de leitura, progresso e arquivos; Range para mídia. | Store |
| Web | SPA React: biblioteca, curso, aula, prévia. | API |

Fluxo: ao iniciar ou ao acionar "Atualizar", Scanner → Identity → Store. O front consulta a biblioteca; na aula, o player toca `/media/:id` e envia o progresso.

## 5. Varredura (Scanner)

Saída: `Curso → Grupo (aninháveis) → Aula`, com anexos ligados a uma aula ou a um grupo. Cada pasta direta da raiz é um curso.

1. **Aula** é todo arquivo de vídeo (`mp4, mkv, mov, webm, m4v, avi`). O título vem do nome sem extensão e sem o prefixo de código.
2. **Ordenação** natural: números comparados como números, sem diferenciar acentos nem maiúsculas. Datas dentro do nome não participam; só o primeiro número. Desempate pelo nome completo.
3. **Vínculo de anexo**, em cascata, vale a primeira regra que bater:
   1. Código igual: o anexo começa com o mesmo código (prefixo alfanumérico seguido de número) que o vídeo.
   2. Mesmo nome-base na mesma pasta.
   3. Pasta irmã cujo nome começa com "Material"/"Materiais": os arquivos vão para o **grupo**.
   4. Sobra: vai para o grupo mais próximo. Nenhum arquivo é descartado.
4. **Tipo do anexo** pela extensão: `audio` (`mp3, m4a, ogg, wav`), `pdf`, `arquivo` (demais).
5. **Grupo sem vídeo** é um grupo só de anexos e não conta no cálculo de %.
6. **Ignorados:** arquivos ocultos, `Thumbs.db`, `desktop.ini`, `.DS_Store`.
7. **Ajustes por curso** (guardados no banco): ignorar um caminho, forçar "esta pasta é um grupo", trocar o padrão de código.
8. **Prévia:** curso recém-descoberto aparece na biblioteca com selo "novo" e uma tela de revisão com a árvore interpretada e o aviso "N arquivos foram para o grupo por não terem vínculo". A confirmação apenas remove o selo e não bloqueia o estudo.
9. **Varredura:** além de montar a árvore, mede o bitrate de cada vídeo com `ffprobe` e detecta MP4 com índice (`moov`) no fim do arquivo, registrando avisos. Roda em segundo plano, sem travar a interface.

## 6. Identidade e conciliação (Identity)

- Impressão digital = tamanho do arquivo + SHA-256 dos primeiros 1 MiB e dos últimos 1 MiB (arquivo inteiro se for menor que 2 MiB).
- Cada aula tem um ID estável no banco. Na conciliação:
  1. Mesmo caminho relativo → mesma aula.
  2. Caminho novo cuja impressão digital corresponde, de forma única, a uma aula ausente → é a mesma aula movida ou renomeada; o registro e o progresso são mantidos.
  3. Impressão digital ambígua (arquivos idênticos) → trata como aula nova, sem transferir progresso.
  4. Aula ausente sem correspondência → marcada como "ausente", com o progresso preservado.
- Anexos seguem a mesma regra, sem progresso.

## 7. Modelo de dados (SQLite)

- `course(id, name, root_path, status[novo|confirmado], last_scanned_at)`
- `course_override(course_id, rules_json)`
- `grp(id, course_id, parent_id, name, sort_key, kind[normal|so_anexos])`
- `lesson(id, group_id, title, sort_key, path, size, fingerprint, duration_sec, bitrate, warnings, missing)`
- `attachment(id, lesson_id NULL, group_id, name, path, size, fingerprint, kind, missing)`
- `progress(lesson_id PK, position_sec, duration_sec, completed, auto_completed_suppressed, updated_at)`

Caminhos reais ficam só no banco; a API trabalha com IDs.

## 8. API

| Método e rota | Função |
|---|---|
| `GET /api/library` | Cursos com % e última aula tocada |
| `GET /api/courses/:id` | Árvore do curso com progresso |
| `GET /api/lessons/:id` | Aula, anexos, vizinhas e progresso |
| `PUT /api/progress/:lessonId` | Grava `{ position, duration }` e o estado de concluída |
| `POST /api/scan` | Dispara varredura; `GET /api/scan` devolve o estado |
| `POST /api/courses/:id/confirm` | Remove o selo "novo" |
| `GET /media/:lessonId` | Vídeo com HTTP Range |
| `GET /files/:attachmentId` | PDF e áudio inline; demais como download; áudio com Range |

A API nunca recebe caminho do cliente. O servidor resolve ID → caminho a partir do banco e confere que o resultado está dentro da raiz configurada.

## 9. Streaming e progresso

- **Range:** `206` com `Content-Range` e `Accept-Ranges: bytes`, leitura em fluxo; intervalo inválido `416`; arquivo ausente `404`; `Content-Type` correto por extensão.
- **Gravação do progresso:** no máximo a cada 10 s durante a reprodução, e também ao pausar, ao terminar e ao esconder a aba ou fechar a página (`pagehide` com `fetch keepalive`).
- **Retomada:** abre 3 s antes do ponto salvo.
- **Concluída:** botão manual (marca/desmarca) e marcação automática ao passar de 90%. Se o usuário desmarcar, não marca de novo na sessão.
- **Dois dispositivos:** vale a gravação mais recente.
- **% do curso** = aulas concluídas ÷ aulas totais (grupos só de anexos não contam).

## 10. Interface

SPA React + TypeScript (Vite), React Router, TanStack Query. Mobile first, responsiva.

- `/` Biblioteca: cards com %, botão "Continuar", botão "Atualizar", aviso de curso novo ou arquivo ausente.
- `/curso/:id`: grupos expansíveis em ordem, aulas com estado e barra de progresso; grupos só de anexos listam os arquivos.
- `/aula/:id`: `<video controls>` nativo com velocidade de 1x a 2x, anexos (áudios com `<audio controls>`, PDFs em nova aba, demais para baixar), anterior/próxima, concluir; lista do curso ao lado no desktop e abaixo no celular.
- `/revisao/:id`: árvore interpretada e avisos.
- Estados claros de pasta não encontrada, arquivo ausente e varredura em andamento.

## 11. Segurança

- O servidor escuta apenas em `127.0.0.1`; o `tailscale serve` o publica em HTTPS dentro da tailnet. Nada na internet pública nem na rede local.
- A pasta de cursos é aberta somente para leitura; o app grava apenas no diretório de dados.
- Proteção contra path traversal: o cliente envia IDs, e o caminho resolvido é validado contra a raiz.
- Sem senhas nem tokens no sistema.

## 12. Configuração e repositório sem dados pessoais

- Configuração por variáveis de ambiente (`COURSES_ROOT`, `DATA_DIR`, `PORT`) lidas de um `.env` ignorado pelo git; o repositório traz só `.env.example` com valores fictícios.
- Banco, ajustes, impressões digitais e nomes dos cursos ficam em `DATA_DIR`, fora do repositório.
- Fixtures de teste usam nomes inventados que reproduzem a estrutura (por exemplo `Curso Exemplo/Módulo 01/M01V01 - Introdução.mp4`), nunca nomes ou arquivos reais.

## 13. Operação

- Instalação: `npm install`, `npm run build`; um script registra no Agendador de Tarefas do Windows a inicialização do servidor no login.
- Publicação: `tailscale serve` apontando para a porta local.
- Backup: copiar o arquivo SQLite; uma varredura reconstrói o resto.
- Logs em arquivo no `DATA_DIR`, incluindo os avisos da varredura.
- O PC precisa estar ligado e sem suspender durante o estudo; o ajuste de energia do Windows é documentado no README.

## 14. Testes

1. Scanner com árvores simuladas: ordenação natural, os quatro níveis de vínculo, grupo só de anexos, nomes inconsistentes, arquivos ignorados, tipos de anexo.
2. Identity e conciliação: renomear, mover, remover, arquivos idênticos.
3. Rota de Range: início, fim, intervalo aberto, `416`, arquivo ausente, tentativa de path traversal.
4. Progresso e % com SQLite em memória, incluindo transferência após renomear.
5. Componentes do front com Vitest e Testing Library: cálculo da %, estados da aula, retomada.
6. Verificação manual de aceite: apontar a pasta real, conferir a prévia, estudar uma aula no PC e no celular fora de casa, fechar no meio e confirmar a retomada.

## 15. Critérios de aceite

- A biblioteca mostra todos os cursos da raiz sem cadastro manual, e um curso novo adicionado à raiz aparece após "Atualizar".
- Módulos aparecem em ordem numérica correta, mesmo com nomes inconsistentes.
- Cada PDF, deck e áudio aparece ligado à aula ou ao grupo certo, e nenhum arquivo fica sem aparecer.
- O vídeo permite pular para qualquer ponto, no PC e no celular.
- Fechar o navegador no meio da aula e reabrir retoma perto do ponto, em outro dispositivo também.
- Renomear um arquivo e atualizar mantém o progresso dele.
- O servidor não é acessível fora da tailnet e não escreve na pasta de cursos.

## 16. Riscos e pontos a verificar

| Risco | Mitigação |
|---|---|
| Heurística de vínculo errar em outro curso | Prévia, arquivo de ajustes, nenhum arquivo descartado. |
| MP4 com índice no fim causa início lento | Detectar e avisar na varredura; testar com arquivos reais. Não é corrigível sem escrever na pasta. |
| Upload doméstico insuficiente fora de casa | Medir bitrate real e o upload; se faltar banda, baixar a aula antes de sair. Não verificado. |
| PC suspende durante a aula | Configuração de energia do Windows. |
| Primeira varredura lenta | Hash parcial, execução em segundo plano; medir o tempo real. Não verificado. |
| Tailscale sem conexão direta (rota por relay) | Possível lentidão; avaliar em teste remoto. Não verificado. |
