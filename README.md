# Plataforma de estudos

Aplicação web pessoal que transforma uma pasta local de cursos em uma plataforma de estudos: biblioteca, módulos e aulas ordenados, material de apoio ao lado do vídeo e progresso salvo. Um processo Node serve a API, o streaming de vídeo (HTTP Range) e a interface React. O acesso é só pela rede privada do Tailscale, sem login e sem nada exposto à internet pública. A pasta de cursos é aberta somente para leitura: o app nunca altera os seus arquivos.

Especificação: `docs/superpowers/specs/2026-12-09-plataforma-estudos-design.md`. Proposta de design da interface: `docs/design/2026-12-09-proposta-ux-ui.md`.

## Para que serve

**O problema.** Cursos guardados no computador (vídeo-aulas e materiais de apoio) costumam ficar espalhados em pastas soltas. Fica difícil saber onde você parou, qual é a próxima aula, quanto falta para terminar, e o material de apoio mora longe da aula a que se refere. No celular, fora de casa, é pior ainda.

**A ideia.** Transformar essa pasta numa pequena "área de membros" pessoal, no estilo das plataformas de curso: biblioteca de cursos, módulos e aulas na ordem certa, tela de aula com o vídeo e os materiais ao lado, progresso salvo automaticamente e um botão "Continuar" que leva à aula em que você parou. Tudo isso **direto sobre os arquivos que você já tem**: sem enviar nada para a nuvem, sem custo de armazenamento e sem cadastrar aulas à mão.

**Casos de uso**

- **Continuar de onde parou**, no computador ou no celular, com o mesmo progresso nos dois.
- **Estudar de qualquer lugar**, pelo celular, acessando o seu próprio computador por uma rede privada, sem expor nada à internet.
- **Ter o material de apoio junto da aula**, sem procurar em pastas.
- **Acompanhar o andamento** de cada curso: porcentagem concluída, aulas feitas e tempo restante.
- **Encontrar conteúdo** buscando aulas e materiais pelo nome.
- **Reunir vários cursos** numa única biblioteca, cada um com o seu progresso.
- **Estudar no seu ritmo**, com controle de velocidade, avançar e voltar alguns segundos e passagem automática para a próxima aula.

**Para quem é.** Para uma pessoa que tem cursos em arquivos no próprio computador, que usa só para si e que se sente à vontade para rodar alguns comandos no terminal.

**O que o projeto não é**

- Não é um serviço público nem multiusuário: **não tem login nem contas**. Quem alcança o servidor tem acesso a tudo (veja [Segurança](#segurança)).
- Não fornece, baixa nem distribui cursos. Ele só organiza e toca arquivos que você já possui. Use apenas conteúdo que você tem o direito de usar.
- Não converte vídeos (eles precisam tocar no navegador, por exemplo H.264 com áudio AAC) e não altera a sua pasta: ela é aberta somente para leitura.

**Exemplo de pasta que ele entende.** Cada subpasta direta da pasta configurada vira um curso. Dentro dela, módulos e aulas podem seguir a organização que você já usa; os nomes abaixo são inventados:

```
Cursos/
├── Curso de Exemplo/
│   ├── Módulo 01/
│   │   ├── Aula 01 - Introdução.mp4
│   │   ├── Aula 02 - Primeiros passos.mp4
│   │   ├── Aula 02 - Primeiros passos.pdf
│   │   └── Materiais/
│   │       └── Exercícios.pdf
│   └── Módulo 02/
│       └── ...
└── Outro Curso/
    └── ...
```

Os vídeos viram aulas, na ordem numérica dos nomes. Os demais arquivos são ligados à aula (pelo nome igual ou por um código em comum) ou ao módulo (quando estão numa pasta de materiais). Nenhum arquivo some: o que não casa vai para os materiais do módulo.

## Segurança

O app foi desenhado para **uso pessoal numa rede privada**, e por isso não tem autenticação.

- O servidor escuta só em `127.0.0.1` (o próprio computador). Ele não é alcançável pela sua rede local nem pela internet.
- O acesso remoto é feito pelo `tailscale serve`, que publica o app **somente dentro da sua rede Tailscale**, com HTTPS. Quem não é um dispositivo seu na tailnet não chega nem na tela inicial. Se você compartilha a sua tailnet com outras pessoas, restrinja o acesso com as regras (ACLs) do Tailscale.
- **Nunca** exponha a porta à internet (não use `tailscale funnel`, não faça redirecionamento de porta no roteador, não mude o endereço de escuta). Sem login, qualquer pessoa que alcançasse o servidor veria todos os seus cursos.
- A pasta de cursos é aberta só para leitura, e a API nunca recebe caminhos de arquivo (só identificadores), o que impede que alguém peça arquivos fora dela.
- O banco de progresso (`data/estudos.sqlite`) e o `.env` ficam só na sua máquina e não fazem parte do repositório.

## Como funciona

1. Você aponta o app para uma pasta que contém **uma subpasta por curso**.
2. Ele varre a pasta, monta módulos e aulas na ordem certa e liga os materiais de apoio (PDFs, áudios e outros arquivos) às aulas e aos módulos, sem cadastro manual.
3. O progresso (aulas concluídas e ponto do vídeo) fica num arquivo SQLite local, o mesmo no PC e no celular.
4. No celular, você acessa o app pelo Tailscale (veja [Acesso pelo celular](#acesso-pelo-celular-tailscale)).

## Requisitos

Em todos os comandos abaixo, use um **PowerShell normal** (não "Executar como administrador"). O `winget` recusa instalar alguns pacotes numa janela elevada.

| O quê | Para quê | Como instalar no Windows |
|---|---|---|
| Node 22.13 ou mais novo | rodar o servidor (o banco usa o SQLite embutido do Node, então não há nada para compilar) | `winget install OpenJS.NodeJS.LTS` |
| Git | baixar o código e atualizar | `winget install Git.Git` |
| FFmpeg (`ffprobe`) | medir a duração dos vídeos | `winget install Gyan.FFmpeg` |
| Tailscale, no PC **e** no celular, na **mesma conta** | acesso remoto seguro | baixe em tailscale.com |

Depois de instalar qualquer um deles, **feche e reabra o PowerShell** para o PATH atualizar. Confira com:

```
node --version
```

```
git --version
```

```
ffprobe -version
```

Se o `ffprobe` ficar fora do PATH, defina `FFPROBE_PATH` no `.env`. Sem ele o app funciona, mas as aulas ficam sem duração e a varredura as examina de novo toda vez.

## Instalação

Escolha uma pasta fora do OneDrive e de pastas sincronizadas, por exemplo `C:\dev`. O `node_modules` tem dezenas de milhares de arquivos e a sincronização atrapalha a instalação.

```
git clone <URL-do-repositório> C:\dev\plataforma-estudos
```

```
cd C:\dev\plataforma-estudos
```

```
npm install
```

Se o repositório for privado, faça antes `gh auth login` (GitHub CLI) ou use as credenciais do Git. Se a instalação ficar parada por muito tempo, confira qual registry o npm usa com `npm config get registry`: deve ser `https://registry.npmjs.org/`.

Crie o arquivo de configuração:

```
Copy-Item .env.example .env
```

```
notepad .env
```

| Variável | Obrigatória | Significado |
|---|---|---|
| `COURSES_ROOT` | sim | pasta que contém uma subpasta por curso. Use `/` no caminho, mesmo no Windows (exemplo: `F:/Cursos`) |
| `DATA_DIR` | não | onde ficam o banco e o log (padrão `./data`) |
| `PORT` | não | porta local (padrão `3000`) |
| `FFPROBE_PATH` | não | caminho do `ffprobe`, se ele não estiver no PATH |

Compile a interface e inicie o servidor:

```
npm run build
```

```
npm start
```

Esperado: `Servidor em http://127.0.0.1:3000`. Deixe essa janela aberta e abra esse endereço no navegador do próprio PC. O servidor escuta só em `127.0.0.1`: nada na sua rede local nem na internet o alcança diretamente. Para parar, use `Ctrl+C`.

## Acesso pelo celular (Tailscale)

Esta é a forma recomendada de usar no celular, em casa ou fora, com o mesmo progresso do PC. O Tailscale cria uma rede privada entre os seus aparelhos, e o comando `tailscale serve` publica o app nela com HTTPS.

### Antes de começar

- O Tailscale precisa estar instalado e **conectado** no PC e no celular, **na mesma conta**.
- O app precisa estar rodando no PC (`npm start`).
- No painel do Tailscale (login.tailscale.com), o **MagicDNS** deve estar ligado e os **certificados HTTPS** habilitados (seção DNS). Se faltar algo, o próprio `tailscale serve` mostra um link para habilitar.

### Publicar o app (uma vez, no PC)

Abra um segundo PowerShell normal e rode:

```
tailscale serve --bg 3000
```

Para **descobrir a URL** que o Tailscale gerou, rode:

```
tailscale serve status
```

Esperado: uma linha parecida com `https://nome-do-pc.algumacoisa.ts.net`, apontando para `http://127.0.0.1:3000`. **Essa é a URL que você abre no celular.** O comando `tailscale serve status` pode ser repetido sempre que você esquecer o endereço.

A publicação costuma permanecer depois de reiniciar o PC. Confirme com o mesmo `tailscale serve status`. Para desfazer:

```
tailscale serve reset
```

**Não use `tailscale funnel`:** ele expõe o serviço à internet pública.

### Abrir no celular

1. Abra o app do Tailscale e confirme que está conectado.
2. Abra a URL do `tailscale serve status` no navegador (Safari no iPhone, Chrome no Android).
3. Para testar de verdade fora de casa, desligue o Wi-Fi e use os dados móveis, com o Tailscale ligado. Deve aparecer a mesma Biblioteca, com o mesmo progresso.
4. Com o Tailscale **desligado** no celular, a URL não deve abrir. É assim que deve ser.

### Instalar como app

O site pode ser instalado como app (tela cheia, sem a barra do navegador). A instalação exige HTTPS, que o `tailscale serve` já fornece.

- **iPhone:** abra a URL no **Safari** e use Compartilhar, depois **Adicionar à Tela de Início**.
- **Android:** **instale pelo Chrome.** Abra a URL no Chrome, toque no menu (⋮) e escolha **Instalar app**. Se a janela oferecer "Criar atalho" e "Instalar", escolha **Instalar**.

> **Importante no Android:** outros navegadores, como o Samsung Internet, só criam um **atalho** na tela inicial. O atalho funciona, mas não é um app instalado: ele **não aparece na gaveta de aplicativos** nem em Configurações > Aplicativos. Se o app instalado não aparecer na gaveta de um celular Samsung, remova o atalho, instale de novo **pelo Chrome** e, se precisar, procure "Estudos" na busca da gaveta ou reinicie o celular para o launcher atualizar.

No iPhone, o app instalado guarda armazenamento separado do Safari: preferências como tema e velocidade não são compartilhadas entre os dois. O progresso das aulas fica no servidor e continua o mesmo.

### Se não abrir

| Sintoma | O que verificar |
|---|---|
| A URL não carrega ou dá erro de conexão | O PC está ligado, sem suspender, e o `npm start` ainda está rodando? |
| O navegador não acha o endereço | O Tailscale do celular está conectado, na mesma conta do PC? O MagicDNS está ligado? |
| `tailscale serve` pede algo ou dá erro de HTTPS | Habilite os certificados HTTPS no painel do Tailscale (use o link que o comando mostra) e rode de novo |
| Funciona, mas é lento | Rode `tailscale status` no PC: se o celular aparecer como `relay` em vez de `direct`, a conexão passa por um servidor intermediário. Mudar de rede costuma resolver |
| O vídeo demora a começar | Alguns arquivos têm o índice no fim do arquivo. Eles tocam normalmente, só começam um pouco mais devagar, principalmente fora de casa |

## Iniciar com o Windows

Para o servidor subir sozinho quando você entrar no Windows, no PowerShell, na pasta do repositório:

```
.\scripts\install-task.ps1
```

Se o PowerShell reclamar de política de execução, use `powershell -ExecutionPolicy Bypass -File .\scripts\install-task.ps1`. Para iniciar a tarefa sem reiniciar, use `Start-ScheduledTask -TaskName PlataformaEstudos`.

## Energia

O PC precisa estar ligado e sem suspender enquanto você estuda, inclusive quando você usa o celular. Se ele suspender no meio de uma aula, o vídeo para. Ajuste em Configurações > Sistema > Energia, ou, se preferir nunca suspender na tomada: `powercfg /change standby-timeout-ac 0` (altera uma configuração global do Windows).

## Atualizar o app

Quando houver uma versão nova, na pasta do repositório, com o servidor parado (`Ctrl+C`):

```
git pull
```

```
npm install
```

```
npm run build
```

```
npm start
```

O seu `.env` e a pasta `data` (com o progresso) não fazem parte do repositório, então ficam intactos.

## Atualizar a lista de cursos

Clique em "Atualizar" na biblioteca. A varredura também roda ao iniciar. Cursos novos aparecem com o selo "Novo" e uma tela de revisão da árvore interpretada, para você conferir se a pasta foi lida como esperava.

### Limitações conhecidas

- Renomear a PASTA de um curso o trata como um curso novo, e o progresso do curso antigo fica órfão. Renomear arquivos de aula é seguro; renomear a pasta do curso não.
- No OneDrive, marque a pasta de cursos com "Manter sempre neste dispositivo". Caso contrário, a varredura pode baixar arquivos ou mostrar "arquivo ilegível" para os que ainda estão só na nuvem.
- Pastas sem nenhum arquivo (vazias, só com subpastas vazias ou só com arquivos de sistema) são ignoradas e não aparecem como curso. Se um curso já cadastrado ficar vazio, ele aparece como ausente e o progresso é preservado.
- Vídeos precisam ser tocáveis pelo navegador (por exemplo H.264 com áudio AAC, em `.mp4`). O app não converte vídeos.

## Corrigir a interpretação de um curso

Crie um arquivo JSON (fora do repositório) com as regras desejadas e aplique:

```
npm run ajustes -- "Nome da pasta do curso" caminho/ajustes.json
```

Chaves aceitas: `ignore` (caminhos relativos ao curso a ignorar), `forceGroup` (pastas "Materiais..." que devem virar grupo), `codePattern` (expressão regular do código que liga anexo e aula). Sem o arquivo, o comando mostra os ajustes atuais. Depois clique em "Atualizar".

## Dicas de uso

- Aperte `?` na tela de aula (no computador) para ver os atalhos de teclado.
- O ícone de aparência no topo alterna entre tema Claro, Escuro e Automático (segue o sistema).
- O botão "Continuar" na Biblioteca leva direto à aula em que você parou, nos dois aparelhos.

## Backup

Copie `data/estudos.sqlite` (progresso e ajustes). Uma varredura reconstrói o resto.

## Desenvolvimento

```
npm test
```

```
npm run typecheck
```

```
npm run dev:server
```

```
npm run dev:web
```

Os dois últimos sobem o servidor com recarga automática e o front com proxy para o servidor (porta 5173).

Nada de nomes ou arquivos reais de cursos deve ir para o repositório. Fixtures de teste usam nomes inventados.
