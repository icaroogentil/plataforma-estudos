# Plataforma de estudos

Área de membros pessoal sobre uma pasta local de cursos. Um processo Node serve a API, o streaming de vídeo (HTTP Range) e a interface React. Acesso só pela tailnet do Tailscale. A pasta de cursos é aberta somente para leitura.

Especificação: `docs/superpowers/specs/2026-12-09-plataforma-estudos-design.md`.

## Requisitos

- Node 22.13 ou mais novo (o banco usa o SQLite embutido do Node, `node:sqlite`, experimental no Node 22; o aviso foi silenciado nos scripts, então nada precisa ser compilado)
- `ffprobe` (vem com o FFmpeg) no PATH, ou `FFPROBE_PATH` no `.env`
- Tailscale instalado e logado nesta máquina

## Instalação

```
npm install
```

Copie `.env.example` para `.env` e ajuste `COURSES_ROOT` para a pasta que contém **uma subpasta por curso** (use `/` no caminho, mesmo no Windows).

```
npm run build
npm start
```

Abra `http://127.0.0.1:3000` na própria máquina. O servidor escuta só em `127.0.0.1`.

## Acesso pelo celular (Tailscale)

Publique a porta local em HTTPS dentro da tailnet:

```
tailscale serve --bg 3000
```

Confirme com `tailscale serve status`. A URL `https://<nome-da-maquina>.<tailnet>.ts.net` funciona em casa e fora, com o mesmo progresso. Não use `tailscale funnel` (exporia o serviço à internet pública).

## Instalar como app

O site pode ser instalado como app (tela cheia, sem barra do navegador, sem service worker). No iPhone, abra a URL do `tailscale serve` no Safari e use Compartilhar > Adicionar à Tela de Início. No Android, abra no Chrome e use o menu > Instalar app. A instalação exige HTTPS, que o `tailscale serve` já fornece. No iOS o app instalado guarda armazenamento separado do Safari: preferências como tema e velocidade não são compartilhadas entre os dois (o progresso das aulas fica no servidor e continua o mesmo).

## Iniciar com o Windows

No PowerShell, na pasta do repositório:

```
.\scripts\install-task.ps1
```

## Energia

O PC precisa estar ligado e sem suspender enquanto você estuda. Se ele suspender no meio de uma aula, o vídeo para. Ajuste em Configurações > Sistema > Energia, ou, se preferir nunca suspender na tomada: `powercfg /change standby-timeout-ac 0` (altera uma configuração global do Windows).

## Atualizar a lista de cursos

Clique em "Atualizar" na biblioteca. A varredura também roda ao iniciar. Cursos novos aparecem com o selo "Novo" e uma tela de revisão da árvore interpretada.

### Limitações conhecidas

- Renomear a PASTA de um curso o trata como um curso novo, e o progresso do curso antigo fica órfão. Renomear arquivos de aula é seguro; renomear a pasta do curso não.
- No OneDrive, marque a pasta de cursos com "Manter sempre neste dispositivo". Caso contrário, a varredura pode baixar arquivos.
- Pastas sem nenhum arquivo (vazias, só com subpastas vazias ou só com arquivos de sistema) são ignoradas e não aparecem como curso. Se um curso já cadastrado ficar vazio, ele aparece como ausente e o progresso é preservado.

## Corrigir a interpretação de um curso

Crie um arquivo JSON (fora do repositório) com as regras desejadas e aplique:

```
npm run ajustes -- "Nome da pasta do curso" caminho/ajustes.json
```

Chaves aceitas: `ignore` (caminhos relativos ao curso a ignorar), `forceGroup` (pastas "Materiais..." que devem virar grupo), `codePattern` (expressão regular do código que liga anexo e aula). Sem o arquivo, o comando mostra os ajustes atuais. Depois clique em "Atualizar".

## Backup

Copie `data/estudos.sqlite` (progresso e ajustes). Uma varredura reconstrói o resto.

## Desenvolvimento

```
npm test           # testes (servidor e front)
npm run typecheck
npm run dev:server # servidor com reload
npm run dev:web    # front com proxy para o servidor (porta 5173)
```

Nada de nomes ou arquivos reais de cursos deve ir para o repositório. Fixtures de teste usam nomes inventados.
