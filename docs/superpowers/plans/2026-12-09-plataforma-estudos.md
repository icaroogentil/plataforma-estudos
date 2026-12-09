# Plataforma de estudos — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir o MVP descrito em `docs/superpowers/specs/2026-12-09-plataforma-estudos-design.md`: um servidor Node/TypeScript que varre uma pasta de cursos, serve vídeos com HTTP Range, guarda progresso em SQLite e entrega uma SPA React, acessível só pela tailnet.

**Architecture:** Um processo Fastify (API + streaming + front estático). Módulos de fronteira clara: Scanner (puro, sem banco), Identity (impressão digital e conciliação), Store (SQLite), ScanService (orquestra), API. Front React (Vite) em `web/`, DTOs compartilhados em `shared/`.

**Tech Stack:** Node ≥ 22, TypeScript, Fastify 5, `@fastify/static`, better-sqlite3, Vitest, React, React Router, TanStack Query, Vite, Testing Library, ffprobe (externo).

**Convenções para quem executa:**
- Todos os comandos rodam na raiz do repositório (`~/plataforma-estudos` ou onde ele estiver clonado).
- Commits sem assinatura: `git -c commit.gpgsign=false commit -m "..."`.
- O código deste plano **não foi executado** quando foi escrito; os passos "rode e veja falhar/passar" são a verificação. Se um teste falhar por detalhe de ambiente (versão de biblioteca), corrija o código mantendo o comportamento descrito no teste.
- Nunca coloque nomes, caminhos ou arquivos reais do acervo no repositório. Fixtures usam nomes inventados.

---

## Estrutura de arquivos

```
.env.example                      valores fictícios de configuração
.gitignore
package.json  tsconfig.json  vitest.config.ts
README.md                         instalação, Tailscale, energia, backup, ajustes
scripts/install-task.ps1          registra o servidor no Agendador de Tarefas
shared/dto.ts                     tipos trocados entre servidor e front
server/
  config.ts                       lê e valida variáveis de ambiente
  scanner/
    types.ts                      FsNode, Scanned*, CourseOverrides
    natural.ts                    ordenação natural
    classify.ts                   vídeo, tipo de anexo, ignorados, pasta de materiais
    code.ts                       código da aula e título
    build.ts                      buildCourse: árvore → Curso/Grupos/Aulas/Anexos (puro)
    flatten.ts                    lista plana de grupos, aulas e anexos
    overrides.ts                  valida o arquivo de ajustes
    walk.ts                       lê o disco e gera FsNode
  identity/
    fingerprint.ts                tamanho + hash parcial
    reconcile.ts                  decide quem é quem entre varreduras (puro)
  store/
    db.ts                         abre SQLite e cria o esquema
    courses.ts                    ajustes, curso novo/ausente, sondagem
    apply-scan.ts                 grava o resultado da varredura
    library.ts                    consultas de leitura (biblioteca, curso, aula)
    progress.ts                   grava e lê progresso
    fixtures.ts                   dados sintéticos usados só em testes
  media/
    range.ts                      parseRange
    paths.ts                      resolveSafe
    mime.ts                       tipo e disposição por extensão
    file-response.ts              resposta com Range (pura, sem Fastify)
    probe.ts                      ffprobe + detecção de índice no fim
  scan/service.ts                 ScanService
  app.ts                          rotas Fastify
  main.ts                         inicialização
  cli/ajustes.ts                  grava ajustes por curso
web/
  index.html  vite.config.ts  tsconfig.json
  src/
    main.tsx  App.tsx  api.ts  format.ts  progressReporter.ts  styles.css  test-utils.tsx
    components/ ProgressBar.tsx  AttachmentList.tsx  GroupView.tsx  VideoPlayer.tsx
    pages/ LibraryPage.tsx  CoursePage.tsx  ReviewPage.tsx  LessonPage.tsx
```

Decisão de ordem dentro de um grupo (usada na API, no front e na navegação anterior/próxima): primeiro as aulas do grupo, depois os subgrupos, tudo em ordem natural.

---

### Task 0: Esqueleto do repositório

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `.env.example`

- [ ] **Step 1: Criar o `package.json` e instalar dependências**

Crie `package.json`:

```json
{
  "name": "plataforma-estudos",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "dev:server": "node --env-file=.env --watch --import tsx server/main.ts",
    "dev:web": "vite web",
    "build": "vite build web",
    "start": "node --env-file=.env --import tsx server/main.ts",
    "ajustes": "node --env-file=.env --import tsx server/cli/ajustes.ts",
    "test": "vitest run",
    "typecheck": "tsc --noEmit -p tsconfig.json && tsc --noEmit -p web/tsconfig.json"
  }
}
```

Rode:

```bash
npm install fastify @fastify/static better-sqlite3 react react-dom react-router-dom @tanstack/react-query
```

```bash
npm install -D typescript tsx vitest vite @vitejs/plugin-react @types/node @types/better-sqlite3 @types/react @types/react-dom jsdom @testing-library/react @testing-library/dom @testing-library/jest-dom
```

Esperado: instala sem erro (o `better-sqlite3` baixa um binário pronto para o seu Node; se tentar compilar e falhar no Windows, instale as "Build Tools" do Visual Studio ou use um Node LTS mais novo).

- [ ] **Step 2: Criar `tsconfig.json` (servidor e shared)**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["node"]
  },
  "include": ["server", "shared", "vitest.config.ts"]
}
```

- [ ] **Step 3: Criar `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    globals: true,
    include: ['server/**/*.test.ts', 'shared/**/*.test.ts', 'web/src/**/*.test.{ts,tsx}'],
  },
});
```

- [ ] **Step 4: Criar `.gitignore` e `.env.example`**

`.gitignore`:

```
node_modules/
dist/
web/dist/
data/
.env
*.log
coverage/
```

`.env.example`:

```
# Pasta que contém uma subpasta por curso (use "/" mesmo no Windows)
COURSES_ROOT=C:/caminho/para/Cursos
# Onde ficam o banco SQLite e o log (padrão: ./data)
DATA_DIR=./data
PORT=3000
# Opcional: caminho do ffprobe se ele não estiver no PATH
# FFPROBE_PATH=C:/ffmpeg/bin/ffprobe.exe
```

- [ ] **Step 5: Verificar que o Vitest roda**

Run: `npx vitest run --passWithNoTests`
Expected: termina com código 0 e a mensagem "No test files found".

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json tsconfig.json vitest.config.ts .gitignore .env.example
git -c commit.gpgsign=false commit -m "chore: scaffold project tooling"
```

---

### Task 1: Configuração

**Files:**
- Create: `server/config.ts`
- Test: `server/config.test.ts`

- [ ] **Step 1: Escrever o teste que falha**

`server/config.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from './config';

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-'));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('loadConfig', () => {
  it('exige COURSES_ROOT', () => {
    expect(() => loadConfig({})).toThrow(/COURSES_ROOT/);
  });

  it('rejeita uma pasta que não existe', () => {
    expect(() => loadConfig({ COURSES_ROOT: path.join(dir, 'nao-existe') })).toThrow(/não é uma pasta/);
  });

  it('aplica os valores padrão', () => {
    const cfg = loadConfig({ COURSES_ROOT: dir });
    expect(cfg.coursesRoot).toBe(path.resolve(dir));
    expect(cfg.port).toBe(3000);
    expect(cfg.host).toBe('127.0.0.1');
    expect(cfg.ffprobePath).toBe('ffprobe');
    expect(cfg.dataDir).toBe(path.resolve('./data'));
  });

  it('respeita as variáveis informadas', () => {
    const cfg = loadConfig({ COURSES_ROOT: dir, PORT: '4100', DATA_DIR: path.join(dir, 'd'), FFPROBE_PATH: 'X' });
    expect(cfg.port).toBe(4100);
    expect(cfg.dataDir).toBe(path.join(dir, 'd'));
    expect(cfg.ffprobePath).toBe('X');
  });

  it('valida PORT', () => {
    expect(() => loadConfig({ COURSES_ROOT: dir, PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadConfig({ COURSES_ROOT: dir, PORT: '70000' })).toThrow(/PORT/);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run server/config.test.ts`
Expected: FAIL (não encontra `./config`).

- [ ] **Step 3: Implementar**

`server/config.ts`:

```ts
import fs from 'node:fs';
import path from 'node:path';

export interface Config {
  coursesRoot: string;
  dataDir: string;
  port: number;
  host: '127.0.0.1';
  ffprobePath: string;
  webDist: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const root = env.COURSES_ROOT;
  if (!root) throw new Error('COURSES_ROOT não definido (veja .env.example)');
  const coursesRoot = path.resolve(root);
  if (!fs.existsSync(coursesRoot) || !fs.statSync(coursesRoot).isDirectory()) {
    throw new Error(`COURSES_ROOT não é uma pasta: ${coursesRoot}`);
  }
  const port = env.PORT ? Number(env.PORT) : 3000;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT inválida: ${env.PORT}`);
  }
  return {
    coursesRoot,
    dataDir: path.resolve(env.DATA_DIR ?? './data'),
    port,
    host: '127.0.0.1',
    ffprobePath: env.FFPROBE_PATH ?? 'ffprobe',
    webDist: path.resolve('web/dist'),
  };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run server/config.test.ts`
Expected: 5 passed.

- [ ] **Step 5: Commit**

```bash
git add server/config.ts server/config.test.ts
git -c commit.gpgsign=false commit -m "feat: add config loader"
```

---

### Task 2: Utilitários do Scanner (ordenação, classificação, código)

**Files:**
- Create: `server/scanner/natural.ts`, `server/scanner/classify.ts`, `server/scanner/code.ts`
- Test: `server/scanner/natural.test.ts`, `server/scanner/classify.test.ts`, `server/scanner/code.test.ts`

- [ ] **Step 1: Escrever os três testes**

`server/scanner/natural.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { compareNatural } from './natural';

const sorted = (xs: string[]) => [...xs].sort(compareNatural);

describe('compareNatural', () => {
  it('compara números como números (10th depois de 1st)', () => {
    expect(sorted(['10th week 09-07-2019', '1st week 26-02-2019', '2nd week 05-03-2019'])).toEqual([
      '1st week 26-02-2019',
      '2nd week 05-03-2019',
      '10th week 09-07-2019',
    ]);
  });

  it('coloca nomes com número antes dos sem número', () => {
    expect(sorted(['Bônus', '02 - B', '01 - A'])).toEqual(['01 - A', '02 - B', 'Bônus']);
  });

  it('ignora acentos e maiúsculas e ordena pelo número', () => {
    expect(sorted(['Modulo 04', 'Módulo 03'])).toEqual(['Módulo 03', 'Modulo 04']);
  });

  it('desempata pelo nome completo quando o primeiro número é igual', () => {
    expect(sorted(['M01V10 x', 'M01V09 y', 'M01V02 z'])).toEqual(['M01V02 z', 'M01V09 y', 'M01V10 x']);
  });
});
```

`server/scanner/classify.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { attachmentKind, baseName, isIgnoredName, isMaterialDirName, isVideo } from './classify';

describe('classify', () => {
  it('reconhece vídeos por extensão, sem diferenciar maiúsculas', () => {
    expect(isVideo('a.MP4')).toBe(true);
    expect(isVideo('a.mkv')).toBe(true);
    expect(isVideo('a.pdf')).toBe(false);
  });

  it('classifica anexos', () => {
    expect(attachmentKind('x.PDF')).toBe('pdf');
    expect(attachmentKind('x.mp3')).toBe('audio');
    expect(attachmentKind('x.m4a')).toBe('audio');
    expect(attachmentKind('x.apkg')).toBe('arquivo');
    expect(attachmentKind('x.mp4')).toBe('arquivo');
  });

  it('ignora arquivos ocultos e de sistema', () => {
    expect(isIgnoredName('.DS_Store')).toBe(true);
    expect(isIgnoredName('Thumbs.db')).toBe(true);
    expect(isIgnoredName('desktop.ini')).toBe(true);
    expect(isIgnoredName('.oculto')).toBe(true);
    expect(isIgnoredName('aula.mp4')).toBe(false);
  });

  it('reconhece pastas de materiais', () => {
    expect(isMaterialDirName('Materiais do Módulo 01')).toBe(true);
    expect(isMaterialDirName('Material de apoio')).toBe(true);
    expect(isMaterialDirName('MATERIAIS')).toBe(true);
    expect(isMaterialDirName('Módulo 01')).toBe(false);
  });

  it('baseName remove só a última extensão', () => {
    expect(baseName('Aula 1.5.mp4')).toBe('Aula 1.5');
    expect(baseName('semextensao')).toBe('semextensao');
  });
});
```

`server/scanner/code.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { extractCode, lessonTitle } from './code';

describe('extractCode', () => {
  it('extrai prefixo alfanumérico seguido de número', () => {
    expect(extractCode('M01V03 - A técnica.mp4')).toBe('M01V03');
    expect(extractCode('m01v03 roteiro.pdf')).toBe('M01V03');
  });

  it('devolve null quando não há código', () => {
    expect(extractCode('AULA 1 - PRIMEIROS PASSOS.mp4')).toBeNull();
    expect(extractCode('KITCHEN+SENTENCE+PACK+01.apkg')).toBeNull();
    expect(extractCode('Fichário1.pdf')).toBeNull();
    expect(extractCode('01 - Baralho.apkg')).toBeNull();
  });

  it('aceita padrão customizado (primeiro grupo de captura)', () => {
    expect(extractCode('01 - Aula.mp4', /^(\d+)/i)).toBe('01');
  });
});

describe('lessonTitle', () => {
  it('remove o código e separadores iniciais', () => {
    expect(lessonTitle('M01V07 -  Como instalar.mp4', 'M01V07')).toBe('Como instalar');
  });

  it('mantém o nome quando não há código', () => {
    expect(lessonTitle('Aula.mp4', null)).toBe('Aula');
  });

  it('volta ao nome base quando sobra título vazio', () => {
    expect(lessonTitle('M01V09.mp4', 'M01V09')).toBe('M01V09');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run server/scanner`
Expected: FAIL (módulos não encontrados).

- [ ] **Step 3: Implementar os três módulos**

`server/scanner/natural.ts`:

```ts
const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

export function firstNumber(name: string): number | null {
  const m = name.match(/\d+/);
  return m ? Number(m[0]) : null;
}

/** Ordem natural: primeiro número decide; sem número vem depois; desempate pelo nome completo. */
export function compareNatural(a: string, b: string): number {
  const na = firstNumber(a);
  const nb = firstNumber(b);
  if (na !== null && nb !== null && na !== nb) return na - nb;
  if (na !== null && nb === null) return -1;
  if (na === null && nb !== null) return 1;
  return collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
}
```

`server/scanner/classify.ts`:

```ts
export type AttachmentKind = 'audio' | 'pdf' | 'arquivo';

const VIDEO = new Set(['.mp4', '.mkv', '.mov', '.webm', '.m4v', '.avi']);
const AUDIO = new Set(['.mp3', '.m4a', '.ogg', '.wav']);
const IGNORED_NAMES = new Set(['thumbs.db', 'desktop.ini', '.ds_store']);

export function extOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i <= 0 ? '' : name.slice(i).toLowerCase();
}

export function baseName(name: string): string {
  const i = name.lastIndexOf('.');
  return i <= 0 ? name : name.slice(0, i);
}

export function isVideo(name: string): boolean {
  return VIDEO.has(extOf(name));
}

export function attachmentKind(name: string): AttachmentKind {
  const ext = extOf(name);
  if (ext === '.pdf') return 'pdf';
  if (AUDIO.has(ext)) return 'audio';
  return 'arquivo';
}

export function isIgnoredName(name: string): boolean {
  return name.startsWith('.') || IGNORED_NAMES.has(name.toLowerCase());
}

export function isMaterialDirName(name: string): boolean {
  const n = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return n.startsWith('material') || n.startsWith('materiais');
}
```

`server/scanner/code.ts`:

```ts
import { baseName } from './classify';

const DEFAULT_CODE = /^[A-Za-z]+\d+(?:[A-Za-z]+\d+)*/;

export function extractCode(fileName: string, pattern?: RegExp): string | null {
  const m = baseName(fileName).match(pattern ?? DEFAULT_CODE);
  if (!m) return null;
  return (m[1] ?? m[0]).toUpperCase();
}

export function lessonTitle(fileName: string, code: string | null): string {
  const base = baseName(fileName);
  let t = base;
  if (code && base.toUpperCase().startsWith(code)) t = base.slice(code.length);
  t = t.replace(/^[\s\-–—_:.]+/, '').replace(/\s+/g, ' ').trim();
  return t || base;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run server/scanner`
Expected: todos passam.

- [ ] **Step 5: Commit**

```bash
git add server/scanner
git -c commit.gpgsign=false commit -m "feat(scanner): natural sort, classification and lesson codes"
```

---

### Task 3: Tipos do Scanner e `buildCourse`

**Files:**
- Create: `server/scanner/types.ts`, `server/scanner/build.ts`
- Test: `server/scanner/build.test.ts`

- [ ] **Step 1: Criar os tipos**

`server/scanner/types.ts`:

```ts
import type { AttachmentKind } from './classify';

export interface FsFile {
  type: 'file';
  name: string;
  size: number;
}
export interface FsDir {
  type: 'dir';
  name: string;
  children: FsNode[];
}
export type FsNode = FsFile | FsDir;

export interface CourseOverrides {
  /** Caminhos relativos ao curso a ignorar (a pasta ou o arquivo e tudo dentro). */
  ignore?: string[];
  /** Pastas cujo nome parece "materiais" mas que devem ser tratadas como grupo. */
  forceGroup?: string[];
  /** Expressão regular (texto) para extrair o código; usa o 1º grupo de captura ou o trecho todo. */
  codePattern?: string;
}

export interface ScannedAttachment {
  relPath: string;
  name: string;
  size: number;
  kind: AttachmentKind;
}
export interface ScannedLesson {
  relPath: string;
  title: string;
  size: number;
  attachments: ScannedAttachment[];
}
export interface ScannedGroup {
  relPath: string;
  name: string;
  groups: ScannedGroup[];
  lessons: ScannedLesson[];
  attachments: ScannedAttachment[];
  onlyAttachments: boolean;
}
export interface ScannedCourse {
  name: string;
  root: ScannedGroup;
  warnings: string[];
}
```

- [ ] **Step 2: Escrever o teste que falha**

`server/scanner/build.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildCourse } from './build';
import type { FsNode } from './types';

const f = (name: string, size = 1): FsNode => ({ type: 'file', name, size });
const d = (name: string, ...children: FsNode[]): FsNode => ({ type: 'dir', name, children });

describe('buildCourse', () => {
  it('monta módulo com aulas ordenadas, pasta de materiais e vínculo por código', () => {
    const course = buildCourse('Curso Exemplo', [
      d(
        'Módulo 01',
        f('M01V02 - Segunda aula.mp4'),
        f('M01V01 - Introdução.mp4'),
        d(
          'Materiais do Módulo 01',
          f('Fichário.pdf'),
          f('M01V02 Roteiro.pdf'),
          f('Pacote.apkg'),
          d('Audios 1', f('AUDIO Narrador B.mp3'), f('AUDIO Narrador A.mp3')),
        ),
      ),
    ]);
    const mod = course.root.groups[0];
    expect(mod.name).toBe('Módulo 01');
    expect(mod.relPath).toBe('Módulo 01');
    expect(mod.lessons.map((l) => l.title)).toEqual(['Introdução', 'Segunda aula']);
    expect(mod.lessons[0].relPath).toBe('Módulo 01/M01V01 - Introdução.mp4');
    expect(mod.lessons[1].attachments.map((a) => a.name)).toEqual(['M01V02 Roteiro.pdf']);
    expect(mod.lessons[1].attachments[0].kind).toBe('pdf');
    expect(mod.attachments.map((a) => [a.name, a.kind])).toEqual([
      ['AUDIO Narrador A.mp3', 'audio'],
      ['AUDIO Narrador B.mp3', 'audio'],
      ['Fichário.pdf', 'pdf'],
      ['Pacote.apkg', 'arquivo'],
    ]);
    expect(mod.attachments[0].relPath).toBe('Módulo 01/Materiais do Módulo 01/Audios 1/AUDIO Narrador A.mp3');
    expect(course.warnings).toEqual([]);
  });

  it('ordena grupos por número e marca grupos só de anexos', () => {
    const course = buildCourse('Vocab', [
      d('10th week 09-07-2019', f('KITCHEN+PACK+02+BILINGUAL.apkg')),
      d('1st week 26-02-2019', f('AULA 1 - PRIMEIROS PASSOS.mp4'), f('KITCHEN+PACK+01.apkg')),
    ]);
    expect(course.root.groups.map((g) => g.name)).toEqual(['1st week 26-02-2019', '10th week 09-07-2019']);
    const [first, tenth] = course.root.groups;
    expect(first.onlyAttachments).toBe(false);
    expect(tenth.onlyAttachments).toBe(true);
    expect(tenth.lessons).toEqual([]);
    expect(tenth.attachments).toHaveLength(1);
    // o deck solto ao lado de uma aula sem vínculo gera aviso; o grupo só de anexos não
    expect(course.warnings).toEqual(['1 arquivo foi para o grupo por não ter vínculo']);
  });

  it('vincula por nome-base quando não há código', () => {
    const course = buildCourse('C', [d('Aulas', f('Aula 3.mp4'), f('Aula 3.pdf'), f('Extra.pdf'))]);
    const g = course.root.groups[0];
    expect(g.lessons[0].attachments.map((a) => a.name)).toEqual(['Aula 3.pdf']);
    expect(g.attachments.map((a) => a.name)).toEqual(['Extra.pdf']);
  });

  it('ignora arquivos ocultos e de sistema', () => {
    const course = buildCourse('C', [f('Thumbs.db'), f('.DS_Store'), f('desktop.ini'), f('aula.mp4')]);
    expect(course.root.lessons).toHaveLength(1);
    expect(course.root.attachments).toEqual([]);
  });

  it('aplica ajustes: ignore, forceGroup e codePattern', () => {
    const tree = [
      d('Módulo 01', f('01 - Aula.mp4'), f('01 - Aula resumo.pdf'), d('Rascunho', f('lixo.mp4'))),
      d('Materiais extras', f('extra.mp4')),
    ];

    const plain = buildCourse('C', tree);
    expect(plain.root.groups[0].lessons[0].attachments).toEqual([]);
    expect(plain.root.attachments.map((a) => a.name)).toEqual(['extra.mp4']);

    const tuned = buildCourse('C', tree, {
      ignore: ['Módulo 01/Rascunho'],
      forceGroup: ['Materiais extras'],
      codePattern: '^\\d+',
    });
    const mod = tuned.root.groups.find((g) => g.name === 'Módulo 01')!;
    expect(mod.groups).toEqual([]);
    expect(mod.lessons[0].attachments.map((a) => a.name)).toEqual(['01 - Aula resumo.pdf']);
    const extra = tuned.root.groups.find((g) => g.name === 'Materiais extras')!;
    expect(extra.lessons.map((l) => l.title)).toEqual(['extra']);
  });

  it('avisa e usa o padrão padrão quando codePattern é inválido', () => {
    const course = buildCourse('C', [f('M01V01 - A.mp4')], { codePattern: '(' });
    expect(course.warnings[0]).toMatch(/Padrão de código inválido/);
    expect(course.root.lessons[0].title).toBe('A');
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `npx vitest run server/scanner/build.test.ts`
Expected: FAIL (`./build` não existe).

- [ ] **Step 4: Implementar**

`server/scanner/build.ts`:

```ts
import { attachmentKind, baseName, isIgnoredName, isMaterialDirName, isVideo } from './classify';
import { extractCode, lessonTitle } from './code';
import { compareNatural } from './natural';
import type {
  CourseOverrides,
  FsDir,
  FsFile,
  FsNode,
  ScannedAttachment,
  ScannedCourse,
  ScannedGroup,
  ScannedLesson,
} from './types';

interface Ctx {
  ignore: string[];
  forceGroup: string[];
  codePattern: RegExp | undefined;
  unlinked: number;
}

const join = (parent: string, name: string): string => (parent ? `${parent}/${name}` : name);
const byName = (a: { name: string }, b: { name: string }) => compareNatural(a.name, b.name);

function isIgnoredPath(rel: string, ignore: string[]): boolean {
  return ignore.some((p) => rel === p || rel.startsWith(`${p}/`));
}

function visible(nodes: FsNode[], parentRel: string, ctx: Ctx): FsNode[] {
  return nodes.filter((n) => !isIgnoredName(n.name) && !isIgnoredPath(join(parentRel, n.name), ctx.ignore));
}

function toAttachment(parentRel: string, file: FsFile): ScannedAttachment {
  return { relPath: join(parentRel, file.name), name: file.name, size: file.size, kind: attachmentKind(file.name) };
}

/** Todos os arquivos de uma pasta de materiais, recursivamente, como anexos. */
function flattenMaterial(dir: FsDir, dirRel: string, ctx: Ctx): ScannedAttachment[] {
  const out: ScannedAttachment[] = [];
  for (const n of visible(dir.children, dirRel, ctx)) {
    if (n.type === 'file') out.push(toAttachment(dirRel, n));
    else out.push(...flattenMaterial(n, join(dirRel, n.name), ctx));
  }
  return out;
}

interface Candidate {
  attachment: ScannedAttachment;
  source: 'direct' | 'material';
}

function buildGroup(name: string, relPath: string, nodes: FsNode[], ctx: Ctx): ScannedGroup {
  const nodesHere = visible(nodes, relPath, ctx);
  const files = nodesHere.filter((n): n is FsFile => n.type === 'file');
  const dirs = nodesHere.filter((n): n is FsDir => n.type === 'dir').sort(byName);

  const videos = files.filter((x) => isVideo(x.name)).sort(byName);
  const meta = videos.map((v) => {
    const code = extractCode(v.name, ctx.codePattern);
    const lesson: ScannedLesson = {
      relPath: join(relPath, v.name),
      title: lessonTitle(v.name, code),
      size: v.size,
      attachments: [],
    };
    return { lesson, code, base: baseName(v.name).toLowerCase() };
  });

  const candidates: Candidate[] = files
    .filter((x) => !isVideo(x.name))
    .map((x) => ({ attachment: toAttachment(relPath, x), source: 'direct' as const }));

  const groups: ScannedGroup[] = [];
  for (const dir of dirs) {
    const rel = join(relPath, dir.name);
    if (isMaterialDirName(dir.name) && !ctx.forceGroup.includes(rel)) {
      for (const a of flattenMaterial(dir, rel, ctx)) candidates.push({ attachment: a, source: 'material' });
    } else {
      groups.push(buildGroup(dir.name, rel, dir.children, ctx));
    }
  }

  const groupAttachments: ScannedAttachment[] = [];
  for (const c of candidates) {
    const a = c.attachment;
    const code = extractCode(a.name, ctx.codePattern);
    let target = code ? meta.find((m) => m.code === code) : undefined;
    if (!target) {
      const base = baseName(a.name).toLowerCase();
      target = meta.find((m) => m.base === base);
    }
    if (target) {
      target.lesson.attachments.push(a);
    } else {
      groupAttachments.push(a);
      if (c.source === 'direct' && meta.length > 0) ctx.unlinked += 1;
    }
  }

  const lessons = meta.map((m) => {
    m.lesson.attachments.sort(byName);
    return m.lesson;
  });
  groupAttachments.sort(byName);

  return {
    relPath,
    name,
    groups,
    lessons,
    attachments: groupAttachments,
    onlyAttachments: lessons.length === 0 && groups.every((g) => g.onlyAttachments),
  };
}

export function buildCourse(name: string, children: FsNode[], overrides: CourseOverrides = {}): ScannedCourse {
  const warnings: string[] = [];
  let codePattern: RegExp | undefined;
  if (overrides.codePattern) {
    try {
      codePattern = new RegExp(overrides.codePattern, 'i');
    } catch {
      warnings.push(`Padrão de código inválido nos ajustes: ${overrides.codePattern}`);
    }
  }
  const ctx: Ctx = {
    ignore: overrides.ignore ?? [],
    forceGroup: overrides.forceGroup ?? [],
    codePattern,
    unlinked: 0,
  };
  const root = buildGroup(name, '', children, ctx);
  if (ctx.unlinked === 1) warnings.push('1 arquivo foi para o grupo por não ter vínculo');
  else if (ctx.unlinked > 1) warnings.push(`${ctx.unlinked} arquivos foram para o grupo por não terem vínculo`);
  return { name, root, warnings };
}
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run server/scanner`
Expected: todos passam (utilitários e `build`).

- [ ] **Step 6: Commit**

```bash
git add server/scanner/types.ts server/scanner/build.ts server/scanner/build.test.ts
git -c commit.gpgsign=false commit -m "feat(scanner): build course tree with attachment linking cascade"
```

---

### Task 4: `flattenCourse` e validação dos ajustes

**Files:**
- Create: `server/scanner/flatten.ts`, `server/scanner/overrides.ts`
- Test: `server/scanner/flatten.test.ts`, `server/scanner/overrides.test.ts`

- [ ] **Step 1: Escrever os testes**

`server/scanner/flatten.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildCourse } from './build';
import { flattenCourse } from './flatten';
import type { FsNode } from './types';

const f = (name: string, size = 1): FsNode => ({ type: 'file', name, size });
const d = (name: string, ...children: FsNode[]): FsNode => ({ type: 'dir', name, children });

describe('flattenCourse', () => {
  it('lista grupos em pré-ordem, aulas e anexos com seus donos', () => {
    const course = buildCourse('Curso Exemplo', [
      d('Módulo 01', f('M01V01 - A.mp4', 10), d('Materiais', f('M01V01 Notas.pdf', 5), f('Pacote.apkg', 7))),
      d('Módulo 02', f('M02V01 - B.mp4', 20)),
    ]);
    const flat = flattenCourse(course);

    expect(flat.groups.map((g) => [g.path, g.parentPath, g.sortKey])).toEqual([
      ['', null, 0],
      ['Módulo 01', '', 0],
      ['Módulo 02', '', 1],
    ]);
    expect(flat.lessons.map((l) => [l.path, l.groupPath])).toEqual([
      ['Módulo 01/M01V01 - A.mp4', 'Módulo 01'],
      ['Módulo 02/M02V01 - B.mp4', 'Módulo 02'],
    ]);
    expect(flat.attachments.map((a) => [a.path, a.lessonPath])).toEqual([
      ['Módulo 01/Materiais/M01V01 Notas.pdf', 'Módulo 01/M01V01 - A.mp4'],
      ['Módulo 01/Materiais/Pacote.apkg', null],
    ]);
  });
});
```

`server/scanner/overrides.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseOverrides } from './overrides';

describe('parseOverrides', () => {
  it('aceita um objeto válido', () => {
    expect(parseOverrides({ ignore: ['a'], forceGroup: ['b'], codePattern: '^\\d+' })).toEqual({
      ignore: ['a'],
      forceGroup: ['b'],
      codePattern: '^\\d+',
    });
  });

  it('aceita objeto vazio', () => {
    expect(parseOverrides({})).toEqual({});
  });

  it('rejeita o que não é objeto', () => {
    expect(() => parseOverrides([])).toThrow(/objeto/);
    expect(() => parseOverrides(null)).toThrow(/objeto/);
  });

  it('rejeita chaves desconhecidas (evita erro de digitação)', () => {
    expect(() => parseOverrides({ ignorar: ['a'] })).toThrow(/desconhecido/);
  });

  it('valida os tipos', () => {
    expect(() => parseOverrides({ ignore: 'a' })).toThrow(/lista de textos/);
    expect(() => parseOverrides({ forceGroup: [1] })).toThrow(/lista de textos/);
    expect(() => parseOverrides({ codePattern: 3 })).toThrow(/texto/);
    expect(() => parseOverrides({ codePattern: '(' })).toThrow();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run server/scanner/flatten.test.ts server/scanner/overrides.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`server/scanner/flatten.ts`:

```ts
import type { AttachmentKind } from './classify';
import type { ScannedCourse, ScannedGroup } from './types';

export interface FlatGroup {
  path: string;
  parentPath: string | null;
  name: string;
  sortKey: number;
  onlyAttachments: boolean;
}
export interface FlatLesson {
  path: string;
  groupPath: string;
  title: string;
  size: number;
  sortKey: number;
}
export interface FlatAttachment {
  path: string;
  groupPath: string;
  lessonPath: string | null;
  name: string;
  size: number;
  kind: AttachmentKind;
  sortKey: number;
}
export interface FlatCourse {
  groups: FlatGroup[];
  lessons: FlatLesson[];
  attachments: FlatAttachment[];
}

export function flattenCourse(course: ScannedCourse): FlatCourse {
  const out: FlatCourse = { groups: [], lessons: [], attachments: [] };
  const visit = (g: ScannedGroup, parentPath: string | null, sortKey: number): void => {
    out.groups.push({ path: g.relPath, parentPath, name: g.name, sortKey, onlyAttachments: g.onlyAttachments });
    g.lessons.forEach((l, i) => {
      out.lessons.push({ path: l.relPath, groupPath: g.relPath, title: l.title, size: l.size, sortKey: i });
      l.attachments.forEach((a, j) =>
        out.attachments.push({
          path: a.relPath,
          groupPath: g.relPath,
          lessonPath: l.relPath,
          name: a.name,
          size: a.size,
          kind: a.kind,
          sortKey: j,
        }),
      );
    });
    g.attachments.forEach((a, j) =>
      out.attachments.push({
        path: a.relPath,
        groupPath: g.relPath,
        lessonPath: null,
        name: a.name,
        size: a.size,
        kind: a.kind,
        sortKey: j,
      }),
    );
    g.groups.forEach((child, i) => visit(child, g.relPath, i));
  };
  visit(course.root, null, 0);
  return out;
}
```

`server/scanner/overrides.ts`:

```ts
import type { CourseOverrides } from './types';

const KEYS = new Set(['ignore', 'forceGroup', 'codePattern']);

function stringList(value: unknown, key: string): string[] {
  if (!Array.isArray(value) || !value.every((x) => typeof x === 'string')) {
    throw new Error(`"${key}" deve ser uma lista de textos`);
  }
  return value as string[];
}

export function parseOverrides(raw: unknown): CourseOverrides {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Ajustes devem ser um objeto JSON');
  }
  const o = raw as Record<string, unknown>;
  for (const key of Object.keys(o)) {
    if (!KEYS.has(key)) throw new Error(`Ajuste desconhecido: "${key}"`);
  }
  const out: CourseOverrides = {};
  if (o.ignore !== undefined) out.ignore = stringList(o.ignore, 'ignore');
  if (o.forceGroup !== undefined) out.forceGroup = stringList(o.forceGroup, 'forceGroup');
  if (o.codePattern !== undefined) {
    if (typeof o.codePattern !== 'string') throw new Error('"codePattern" deve ser um texto');
    new RegExp(o.codePattern); // lança se inválido
    out.codePattern = o.codePattern;
  }
  return out;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run server/scanner`
Expected: todos passam.

- [ ] **Step 5: Commit**

```bash
git add server/scanner/flatten.ts server/scanner/flatten.test.ts server/scanner/overrides.ts server/scanner/overrides.test.ts
git -c commit.gpgsign=false commit -m "feat(scanner): flatten course and validate overrides"
```

---

### Task 5: Leitura do disco (`walkDir`, `listCourseDirs`)

**Files:**
- Create: `server/scanner/walk.ts`
- Test: `server/scanner/walk.test.ts`

- [ ] **Step 1: Escrever o teste que falha**

`server/scanner/walk.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listCourseDirs, walkDir } from './walk';

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'walk-'));
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('walkDir', () => {
  it('devolve arquivos com tamanho e pastas aninhadas', async () => {
    fs.mkdirSync(path.join(root, 'Módulo 01', 'Materiais'), { recursive: true });
    fs.writeFileSync(path.join(root, 'Módulo 01', 'a.mp4'), '12345');
    fs.writeFileSync(path.join(root, 'Módulo 01', 'Materiais', 'b.pdf'), '12');

    const nodes = await walkDir(root);
    expect(nodes).toHaveLength(1);
    const mod = nodes[0];
    expect(mod.type).toBe('dir');
    if (mod.type !== 'dir') throw new Error('esperava pasta');
    expect(mod.name).toBe('Módulo 01');
    const names = mod.children.map((c) => c.name).sort();
    expect(names).toEqual(['Materiais', 'a.mp4']);
    const video = mod.children.find((c) => c.name === 'a.mp4');
    expect(video).toEqual({ type: 'file', name: 'a.mp4', size: 5 });
  });
});

describe('listCourseDirs', () => {
  it('lista só as pastas diretas, em ordem natural, sem ocultas', async () => {
    fs.mkdirSync(path.join(root, 'Curso 10'));
    fs.mkdirSync(path.join(root, 'Curso 2'));
    fs.mkdirSync(path.join(root, '.oculta'));
    fs.writeFileSync(path.join(root, 'solto.txt'), 'x');
    expect(await listCourseDirs(root)).toEqual(['Curso 2', 'Curso 10']);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run server/scanner/walk.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`server/scanner/walk.ts`:

```ts
import fs from 'node:fs/promises';
import path from 'node:path';
import { isIgnoredName } from './classify';
import { compareNatural } from './natural';
import type { FsNode } from './types';

/** Lê uma pasta recursivamente. Links simbólicos e itens especiais são ignorados. Só leitura. */
export async function walkDir(abs: string): Promise<FsNode[]> {
  const entries = await fs.readdir(abs, { withFileTypes: true });
  const out: FsNode[] = [];
  for (const e of entries) {
    const p = path.join(abs, e.name);
    if (e.isDirectory()) {
      out.push({ type: 'dir', name: e.name, children: await walkDir(p) });
    } else if (e.isFile()) {
      out.push({ type: 'file', name: e.name, size: (await fs.stat(p)).size });
    }
  }
  return out;
}

/** Cada pasta direta da raiz é um curso. */
export async function listCourseDirs(root: string): Promise<string[]> {
  const entries = await fs.readdir(root, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() && !isIgnoredName(e.name))
    .map((e) => e.name)
    .sort(compareNatural);
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run server/scanner/walk.test.ts`
Expected: 2 passed.

- [ ] **Step 5: Commit**

```bash
git add server/scanner/walk.ts server/scanner/walk.test.ts
git -c commit.gpgsign=false commit -m "feat(scanner): read-only directory walker"
```

---

### Task 6: Impressão digital

**Files:**
- Create: `server/identity/fingerprint.ts`
- Test: `server/identity/fingerprint.test.ts`

- [ ] **Step 1: Escrever o teste que falha**

`server/identity/fingerprint.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fingerprint } from './fingerprint';

const MiB = 1024 * 1024;
let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-'));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const write = (name: string, data: Buffer | string) => {
  const p = path.join(dir, name);
  fs.writeFileSync(p, data);
  return p;
};

describe('fingerprint', () => {
  it('é igual para o mesmo conteúdo com nome diferente', async () => {
    const a = write('a.bin', 'conteudo');
    const b = write('b.bin', 'conteudo');
    expect(await fingerprint(a)).toBe(await fingerprint(b));
  });

  it('muda quando o conteúdo de um arquivo pequeno muda', async () => {
    const a = write('a.bin', 'conteudo-1');
    const b = write('b.bin', 'conteudo-2');
    expect(await fingerprint(a)).not.toBe(await fingerprint(b));
  });

  it('em arquivo grande, lê o começo e o fim', async () => {
    const base = Buffer.alloc(5 * MiB, 1);
    const changedHead = Buffer.from(base);
    changedHead[0] = 9;
    const changedTail = Buffer.from(base);
    changedTail[changedTail.length - 1] = 9;
    const fp = await fingerprint(write('base.bin', base));
    expect(await fingerprint(write('head.bin', changedHead))).not.toBe(fp);
    expect(await fingerprint(write('tail.bin', changedTail))).not.toBe(fp);
  });

  it('inclui o tamanho no resultado', async () => {
    const fp = await fingerprint(write('t.bin', '12345'));
    expect(fp.startsWith('5:')).toBe(true);
  });

  it('aceita arquivo vazio', async () => {
    const fp = await fingerprint(write('vazio.bin', ''));
    expect(fp.startsWith('0:')).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run server/identity/fingerprint.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`server/identity/fingerprint.ts`:

```ts
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';

const CHUNK = 1024 * 1024;

async function readAt(fh: fs.FileHandle, length: number, position: number): Promise<Buffer> {
  const buf = Buffer.alloc(length);
  let offset = 0;
  while (offset < length) {
    const { bytesRead } = await fh.read(buf, offset, length - offset, position + offset);
    if (bytesRead === 0) break;
    offset += bytesRead;
  }
  return buf.subarray(0, offset);
}

/** `${tamanho}:${sha256 dos primeiros e últimos 1 MiB}` (arquivo inteiro se tiver até 2 MiB). */
export async function fingerprint(absPath: string): Promise<string> {
  const fh = await fs.open(absPath, 'r');
  try {
    const { size } = await fh.stat();
    const hash = createHash('sha256');
    if (size <= 2 * CHUNK) {
      hash.update(await readAt(fh, size, 0));
    } else {
      hash.update(await readAt(fh, CHUNK, 0));
      hash.update(await readAt(fh, CHUNK, size - CHUNK));
    }
    return `${size}:${hash.digest('hex')}`;
  } finally {
    await fh.close();
  }
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run server/identity/fingerprint.test.ts`
Expected: 5 passed.

- [ ] **Step 5: Commit**

```bash
git add server/identity/fingerprint.ts server/identity/fingerprint.test.ts
git -c commit.gpgsign=false commit -m "feat(identity): partial-content fingerprint"
```

---

### Task 7: Conciliação (`reconcile`)

**Files:**
- Create: `server/identity/reconcile.ts`
- Test: `server/identity/reconcile.test.ts`

- [ ] **Step 1: Escrever o teste que falha**

`server/identity/reconcile.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { reconcile } from './reconcile';

describe('reconcile', () => {
  it('mantém o id quando o caminho é o mesmo', () => {
    const r = reconcile([{ id: 1, path: 'a.mp4', fingerprint: 'x' }], [{ path: 'a.mp4', fingerprint: 'x' }]);
    expect(r.idByPath.get('a.mp4')).toBe(1);
    expect(r.missingIds).toEqual([]);
  });

  it('mantém o id quando o caminho é o mesmo mesmo com conteúdo novo', () => {
    const r = reconcile([{ id: 1, path: 'a.mp4', fingerprint: 'x' }], [{ path: 'a.mp4', fingerprint: 'y' }]);
    expect(r.idByPath.get('a.mp4')).toBe(1);
  });

  it('reconhece renomeação ou movimentação pela impressão digital única', () => {
    const r = reconcile([{ id: 7, path: 'velho.mp4', fingerprint: 'fp' }], [{ path: 'novo/nome.mp4', fingerprint: 'fp' }]);
    expect(r.idByPath.get('novo/nome.mp4')).toBe(7);
    expect(r.missingIds).toEqual([]);
  });

  it('trata arquivo sem correspondência como novo', () => {
    const r = reconcile([], [{ path: 'a.mp4', fingerprint: 'x' }]);
    expect(r.idByPath.get('a.mp4')).toBeNull();
  });

  it('marca como ausente o que sumiu sem correspondência', () => {
    const r = reconcile([{ id: 1, path: 'a.mp4', fingerprint: 'x' }], []);
    expect(r.missingIds).toEqual([1]);
  });

  it('não transfere quando a impressão digital é ambígua (arquivos idênticos)', () => {
    const r = reconcile(
      [
        { id: 1, path: 'a.mp4', fingerprint: 'igual' },
        { id: 2, path: 'b.mp4', fingerprint: 'igual' },
      ],
      [
        { path: 'c.mp4', fingerprint: 'igual' },
        { path: 'd.mp4', fingerprint: 'igual' },
      ],
    );
    expect(r.idByPath.get('c.mp4')).toBeNull();
    expect(r.idByPath.get('d.mp4')).toBeNull();
    expect(r.missingIds.sort()).toEqual([1, 2]);
  });

  it('reaproveita um registro ausente que reapareceu em outro caminho', () => {
    const r = reconcile([{ id: 3, path: 'sumiu.mp4', fingerprint: 'fp' }], [{ path: 'voltou.mp4', fingerprint: 'fp' }]);
    expect(r.idByPath.get('voltou.mp4')).toBe(3);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run server/identity/reconcile.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`server/identity/reconcile.ts`:

```ts
export interface KnownItem {
  id: number;
  path: string;
  fingerprint: string;
}
export interface ScannedItem {
  path: string;
  fingerprint: string;
}
export interface ReconcileResult {
  /** Caminho escaneado → id existente, ou null se for um item novo. */
  idByPath: Map<string, number | null>;
  /** Ids conhecidos que não apareceram na varredura. */
  missingIds: number[];
}

function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    const list = m.get(k);
    if (list) list.push(it);
    else m.set(k, [it]);
  }
  return m;
}

export function reconcile(known: KnownItem[], scanned: ScannedItem[]): ReconcileResult {
  const idByPath = new Map<string, number | null>();
  const knownByPath = new Map(known.map((k) => [k.path, k]));
  const used = new Set<number>();
  const pending: ScannedItem[] = [];

  for (const s of scanned) {
    const k = knownByPath.get(s.path);
    if (k) {
      idByPath.set(s.path, k.id);
      used.add(k.id);
    } else {
      pending.push(s);
    }
  }

  const orphans = known.filter((k) => !used.has(k.id));
  const orphansByFp = groupBy(orphans, (k) => k.fingerprint);
  const pendingByFp = groupBy(pending, (s) => s.fingerprint);

  for (const s of pending) {
    const o = orphansByFp.get(s.fingerprint);
    const p = pendingByFp.get(s.fingerprint);
    if (o?.length === 1 && p?.length === 1) {
      idByPath.set(s.path, o[0].id);
      used.add(o[0].id);
    } else {
      idByPath.set(s.path, null);
    }
  }

  return { idByPath, missingIds: known.filter((k) => !used.has(k.id)).map((k) => k.id) };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run server/identity`
Expected: todos passam.

- [ ] **Step 5: Commit**

```bash
git add server/identity/reconcile.ts server/identity/reconcile.test.ts
git -c commit.gpgsign=false commit -m "feat(identity): reconcile scans against known items"
```

---

### Task 8: DTOs compartilhados, banco e funções de curso

**Files:**
- Create: `shared/dto.ts`, `server/store/db.ts`, `server/store/courses.ts`
- Test: `server/store/courses.test.ts`

- [ ] **Step 1: Criar os DTOs compartilhados**

`shared/dto.ts`:

```ts
export type AttachmentKindDto = 'audio' | 'pdf' | 'arquivo';

export interface LibraryCourseDto {
  id: number;
  name: string;
  status: 'novo' | 'confirmado';
  missing: boolean;
  percent: number;
  totalLessons: number;
  completedLessons: number;
  continueLessonId: number | null;
}

export interface TreeAttachmentDto {
  id: number;
  name: string;
  kind: AttachmentKindDto;
  size: number;
}

export interface TreeLessonDto {
  id: number;
  title: string;
  durationSec: number | null;
  positionSec: number;
  completed: boolean;
  missing: boolean;
  warnings: string[];
}

export interface TreeGroupDto {
  id: number;
  name: string;
  kind: 'normal' | 'so_anexos';
  lessons: TreeLessonDto[];
  attachments: TreeAttachmentDto[];
  groups: TreeGroupDto[];
}

export interface CourseTreeDto {
  id: number;
  name: string;
  status: 'novo' | 'confirmado';
  missing: boolean;
  percent: number;
  totalLessons: number;
  completedLessons: number;
  warnings: string[];
  root: TreeGroupDto;
}

export interface LessonDetailDto {
  id: number;
  courseId: number;
  courseName: string;
  groupName: string;
  title: string;
  durationSec: number | null;
  missing: boolean;
  positionSec: number;
  completed: boolean;
  attachments: TreeAttachmentDto[];
  groupAttachments: TreeAttachmentDto[];
  prevId: number | null;
  nextId: number | null;
}

export interface ProgressDto {
  positionSec: number;
  durationSec: number;
  completed: boolean;
}

export interface SaveProgressBody {
  positionSec: number;
  durationSec: number;
  completed?: boolean;
}

export interface ScanResultDto {
  courses: number;
  newCourses: number;
  warnings: string[];
  info: string[];
}

export interface ScanStatusDto {
  running: boolean;
  startedAt: number | null;
  finishedAt: number | null;
  error: string | null;
  result: ScanResultDto | null;
}
```

- [ ] **Step 2: Escrever o teste que falha**

`server/store/courses.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { openDb } from './db';
import {
  confirmCourse,
  findCourseByDir,
  getOverrides,
  knownFiles,
  markCoursesMissing,
  setOverrides,
} from './courses';

const insertCourse = (db: ReturnType<typeof openDb>, dir: string) =>
  Number(db.prepare("INSERT INTO course (dir_name, name) VALUES (?, ?)").run(dir, dir).lastInsertRowid);

describe('openDb', () => {
  it('cria o esquema', () => {
    const db = openDb(':memory:');
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];
    const names = tables.map((t) => t.name);
    for (const t of ['course', 'course_override', 'grp', 'lesson', 'attachment', 'progress']) {
      expect(names).toContain(t);
    }
  });
});

describe('ajustes por curso', () => {
  it('grava e lê, e devolve {} quando não há ajustes', () => {
    const db = openDb(':memory:');
    const id = insertCourse(db, 'Curso A');
    expect(getOverrides(db, 'Curso A')).toEqual({});
    setOverrides(db, id, { ignore: ['x'], codePattern: '^\\d+' });
    expect(getOverrides(db, 'Curso A')).toEqual({ ignore: ['x'], codePattern: '^\\d+' });
    setOverrides(db, id, { forceGroup: ['y'] });
    expect(getOverrides(db, 'Curso A')).toEqual({ forceGroup: ['y'] });
  });
});

describe('curso', () => {
  it('findCourseByDir encontra ou devolve undefined', () => {
    const db = openDb(':memory:');
    const id = insertCourse(db, 'Curso A');
    expect(findCourseByDir(db, 'Curso A')).toEqual({ id });
    expect(findCourseByDir(db, 'Outro')).toBeUndefined();
  });

  it('markCoursesMissing marca os que não estão na lista', () => {
    const db = openDb(':memory:');
    insertCourse(db, 'A');
    insertCourse(db, 'B');
    markCoursesMissing(db, ['A']);
    const rows = db.prepare('SELECT dir_name, missing FROM course ORDER BY dir_name').all();
    expect(rows).toEqual([
      { dir_name: 'A', missing: 0 },
      { dir_name: 'B', missing: 1 },
    ]);
    markCoursesMissing(db, []);
    expect(db.prepare('SELECT COUNT(*) AS n FROM course WHERE missing = 1').get()).toEqual({ n: 2 });
  });

  it('confirmCourse troca o status e informa se achou o curso', () => {
    const db = openDb(':memory:');
    const id = insertCourse(db, 'A');
    expect(confirmCourse(db, id)).toBe(true);
    expect(db.prepare('SELECT status FROM course WHERE id = ?').get(id)).toEqual({ status: 'confirmado' });
    expect(confirmCourse(db, 999)).toBe(false);
  });

  it('knownFiles é vazio para curso desconhecido', () => {
    const db = openDb(':memory:');
    expect(knownFiles(db, 'Nada').size).toBe(0);
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `npx vitest run server/store/courses.test.ts`
Expected: FAIL.

- [ ] **Step 4: Implementar `db.ts`**

`server/store/db.ts`:

```ts
import Database from 'better-sqlite3';

export type Db = Database.Database;

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS course (
  id INTEGER PRIMARY KEY,
  dir_name TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'novo',
  last_scanned_at INTEGER,
  missing INTEGER NOT NULL DEFAULT 0,
  warnings_json TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS course_override (
  course_id INTEGER PRIMARY KEY REFERENCES course(id) ON DELETE CASCADE,
  rules_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS grp (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  parent_id INTEGER,
  path TEXT NOT NULL,
  name TEXT NOT NULL,
  sort_key INTEGER NOT NULL,
  kind TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS grp_course ON grp(course_id);
CREATE TABLE IF NOT EXISTS lesson (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  group_id INTEGER NOT NULL,
  path TEXT NOT NULL,
  title TEXT NOT NULL,
  sort_key INTEGER NOT NULL,
  size INTEGER NOT NULL,
  fingerprint TEXT NOT NULL,
  duration_sec REAL,
  bitrate INTEGER,
  warnings_json TEXT NOT NULL DEFAULT '[]',
  missing INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS lesson_course ON lesson(course_id);
CREATE TABLE IF NOT EXISTS attachment (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  lesson_id INTEGER,
  group_id INTEGER NOT NULL,
  path TEXT NOT NULL,
  name TEXT NOT NULL,
  size INTEGER NOT NULL,
  fingerprint TEXT NOT NULL,
  kind TEXT NOT NULL,
  sort_key INTEGER NOT NULL,
  missing INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS attachment_course ON attachment(course_id);
CREATE TABLE IF NOT EXISTS progress (
  lesson_id INTEGER PRIMARY KEY REFERENCES lesson(id) ON DELETE CASCADE,
  position_sec REAL NOT NULL DEFAULT 0,
  duration_sec REAL NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  auto_suppressed INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
`;

export function openDb(file: string): Db {
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  return db;
}
```

- [ ] **Step 5: Implementar `courses.ts`**

`server/store/courses.ts`:

```ts
import type { Db } from './db';
import { parseOverrides } from '../scanner/overrides';
import type { CourseOverrides } from '../scanner/types';

export function findCourseByDir(db: Db, dirName: string): { id: number } | undefined {
  return db.prepare('SELECT id FROM course WHERE dir_name = ?').get(dirName) as { id: number } | undefined;
}

export function getOverrides(db: Db, dirName: string): CourseOverrides {
  const row = db
    .prepare('SELECT o.rules_json AS rules FROM course_override o JOIN course c ON c.id = o.course_id WHERE c.dir_name = ?')
    .get(dirName) as { rules: string } | undefined;
  return row ? parseOverrides(JSON.parse(row.rules)) : {};
}

export function setOverrides(db: Db, courseId: number, rules: CourseOverrides): void {
  db.prepare(
    'INSERT INTO course_override (course_id, rules_json) VALUES (?, ?) ON CONFLICT(course_id) DO UPDATE SET rules_json = excluded.rules_json',
  ).run(courseId, JSON.stringify(rules));
}

/** Caminho relativo → tamanho e impressão digital já conhecidos (aulas e anexos). */
export function knownFiles(db: Db, dirName: string): Map<string, { size: number; fingerprint: string }> {
  const course = findCourseByDir(db, dirName);
  const out = new Map<string, { size: number; fingerprint: string }>();
  if (!course) return out;
  const rows = db
    .prepare(
      `SELECT path, size, fingerprint FROM lesson WHERE course_id = ?
       UNION ALL
       SELECT path, size, fingerprint FROM attachment WHERE course_id = ?`,
    )
    .all(course.id, course.id) as { path: string; size: number; fingerprint: string }[];
  for (const r of rows) out.set(r.path, { size: r.size, fingerprint: r.fingerprint });
  return out;
}

export function markCoursesMissing(db: Db, presentDirNames: string[]): void {
  if (presentDirNames.length === 0) {
    db.prepare('UPDATE course SET missing = 1').run();
    return;
  }
  const marks = presentDirNames.map(() => '?').join(',');
  db.prepare(`UPDATE course SET missing = 1 WHERE dir_name NOT IN (${marks})`).run(...presentDirNames);
}

export function confirmCourse(db: Db, courseId: number): boolean {
  return db.prepare("UPDATE course SET status = 'confirmado' WHERE id = ?").run(courseId).changes > 0;
}

export function setLessonProbe(
  db: Db,
  lessonId: number,
  durationSec: number | null,
  bitrate: number | null,
  warnings: string[],
): void {
  db.prepare('UPDATE lesson SET duration_sec = ?, bitrate = ?, warnings_json = ? WHERE id = ?').run(
    durationSec,
    bitrate,
    JSON.stringify(warnings),
    lessonId,
  );
}

export function lessonWarningCounts(db: Db, courseId: number): { indexAtEnd: number; noDuration: number } {
  const r = db
    .prepare(
      `SELECT
         SUM(CASE WHEN warnings_json LIKE '%indice_no_fim%' THEN 1 ELSE 0 END) AS indexAtEnd,
         SUM(CASE WHEN duration_sec IS NULL THEN 1 ELSE 0 END) AS noDuration
       FROM lesson WHERE course_id = ? AND missing = 0`,
    )
    .get(courseId) as { indexAtEnd: number | null; noDuration: number | null };
  return { indexAtEnd: r.indexAtEnd ?? 0, noDuration: r.noDuration ?? 0 };
}

/** Bitrate médio e máximo (kbps) das aulas já medidas, ou null se nenhuma foi medida. */
export function bitrateStats(db: Db, courseId: number): { avgKbps: number; maxKbps: number } | null {
  const r = db
    .prepare('SELECT AVG(bitrate) AS avg, MAX(bitrate) AS max FROM lesson WHERE course_id = ? AND missing = 0 AND bitrate IS NOT NULL')
    .get(courseId) as { avg: number | null; max: number | null };
  if (r.avg === null || r.max === null) return null;
  return { avgKbps: Math.round(r.avg / 1000), maxKbps: Math.round(r.max / 1000) };
}
```

- [ ] **Step 6: Rodar e ver passar**

Run: `npx vitest run server/store/courses.test.ts`
Expected: todos passam.

- [ ] **Step 7: Commit**

```bash
git add shared server/store/db.ts server/store/courses.ts server/store/courses.test.ts
git -c commit.gpgsign=false commit -m "feat(store): sqlite schema, shared DTOs and course helpers"
```

---

### Task 9: Gravar a varredura (`applyScan`)

**Files:**
- Create: `server/store/apply-scan.ts`, `server/store/fixtures.ts`
- Test: `server/store/apply-scan.test.ts`

- [ ] **Step 1: Criar as fixtures sintéticas de teste**

`server/store/fixtures.ts`:

```ts
import { buildCourse } from '../scanner/build';
import type { FsNode } from '../scanner/types';
import { applyScan } from './apply-scan';
import type { Db } from './db';

export const f = (name: string, size = 1): FsNode => ({ type: 'file', name, size });
export const d = (name: string, ...children: FsNode[]): FsNode => ({ type: 'dir', name, children });

export const SEED_FINGERPRINTS = new Map<string, string>([
  ['Módulo 01/M01V01 - Introdução.mp4', 'fp1'],
  ['Módulo 01/M01V02 - Segunda aula.mp4', 'fp2'],
  ['Módulo 01/Materiais do Módulo 01/M01V02 Roteiro.pdf', 'fp3'],
  ['Módulo 01/Materiais do Módulo 01/Pacote.apkg', 'fp4'],
  ['Módulo 02/M02V01 - Terceira aula.mp4', 'fp5'],
]);

export function seedTree(): FsNode[] {
  return [
    d(
      'Módulo 01',
      f('M01V01 - Introdução.mp4', 10),
      f('M01V02 - Segunda aula.mp4', 20),
      d('Materiais do Módulo 01', f('M01V02 Roteiro.pdf', 5), f('Pacote.apkg', 7)),
    ),
    d('Módulo 02', f('M02V01 - Terceira aula.mp4', 30)),
  ];
}

/** Cria o curso "Curso Exemplo". Aulas ganham ids 1, 2, 3 nesta ordem. */
export function seedCourse(db: Db, dirName = 'Curso Exemplo') {
  const course = buildCourse(dirName, seedTree());
  return applyScan(db, { dirName, course, fingerprints: SEED_FINGERPRINTS, now: 1000 });
}
```

- [ ] **Step 2: Escrever o teste que falha**

`server/store/apply-scan.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildCourse } from '../scanner/build';
import { applyScan } from './apply-scan';
import { bitrateStats, lessonWarningCounts, setLessonProbe } from './courses';
import { openDb } from './db';
import { d, f, seedCourse, SEED_FINGERPRINTS } from './fixtures';

const count = (db: ReturnType<typeof openDb>, sql: string) => (db.prepare(sql).get() as { n: number }).n;

describe('applyScan', () => {
  it('cria curso novo com grupos, aulas e anexos', () => {
    const db = openDb(':memory:');
    const r = seedCourse(db);
    expect(r.isNew).toBe(true);
    expect(r.lessonsToProbe.map((l) => l.id)).toEqual([1, 2, 3]);
    expect(count(db, 'SELECT COUNT(*) AS n FROM lesson')).toBe(3);
    expect(count(db, 'SELECT COUNT(*) AS n FROM grp')).toBe(3);
    expect(count(db, 'SELECT COUNT(*) AS n FROM attachment WHERE lesson_id IS NOT NULL')).toBe(1);
    expect(count(db, 'SELECT COUNT(*) AS n FROM attachment WHERE lesson_id IS NULL')).toBe(1);
    expect(db.prepare('SELECT status FROM course').get()).toEqual({ status: 'novo' });
  });

  it('mantém o id e o progresso quando uma aula é renomeada', () => {
    const db = openDb(':memory:');
    seedCourse(db);
    db.prepare('INSERT INTO progress (lesson_id, position_sec, duration_sec, completed, auto_suppressed, updated_at) VALUES (1, 50, 100, 1, 0, 1)').run();

    const renamed = buildCourse('Curso Exemplo', [
      d('Módulo 01', f('M01V01 - Aula de abertura.mp4', 10), f('M01V02 - Segunda aula.mp4', 20)),
      d('Módulo 02', f('M02V01 - Terceira aula.mp4', 30)),
    ]);
    const fps = new Map(SEED_FINGERPRINTS);
    fps.delete('Módulo 01/M01V01 - Introdução.mp4');
    fps.set('Módulo 01/M01V01 - Aula de abertura.mp4', 'fp1');

    const r = applyScan(db, { dirName: 'Curso Exemplo', course: renamed, fingerprints: fps, now: 2000 });
    expect(r.isNew).toBe(false);
    expect(count(db, 'SELECT COUNT(*) AS n FROM lesson')).toBe(3);
    expect(db.prepare('SELECT title, path, missing FROM lesson WHERE id = 1').get()).toEqual({
      title: 'Aula de abertura',
      path: 'Módulo 01/M01V01 - Aula de abertura.mp4',
      missing: 0,
    });
    expect(db.prepare('SELECT completed FROM progress WHERE lesson_id = 1').get()).toEqual({ completed: 1 });
  });

  it('marca como ausente o que sumiu e restaura quando volta', () => {
    const db = openDb(':memory:');
    seedCourse(db);
    const without = buildCourse('Curso Exemplo', [
      d('Módulo 01', f('M01V01 - Introdução.mp4', 10), f('M01V02 - Segunda aula.mp4', 20)),
    ]);
    applyScan(db, { dirName: 'Curso Exemplo', course: without, fingerprints: SEED_FINGERPRINTS, now: 2000 });
    expect(db.prepare('SELECT missing FROM lesson WHERE id = 3').get()).toEqual({ missing: 1 });

    seedCourse(db);
    expect(db.prepare('SELECT missing FROM lesson WHERE id = 3').get()).toEqual({ missing: 0 });
    expect(count(db, 'SELECT COUNT(*) AS n FROM lesson')).toBe(3);
  });

  it('só pede nova sondagem quando o conteúdo mudou', () => {
    const db = openDb(':memory:');
    seedCourse(db);
    setLessonProbe(db, 1, 100, 800_000, []);
    setLessonProbe(db, 2, 200, 900_000, ['indice_no_fim']);
    setLessonProbe(db, 3, 300, 1_000_000, []);

    const again = seedCourse(db);
    expect(again.lessonsToProbe).toEqual([]);

    const changed = new Map(SEED_FINGERPRINTS);
    changed.set('Módulo 01/M01V01 - Introdução.mp4', 'fp1-novo');
    const course = buildCourse('Curso Exemplo', [
      d(
        'Módulo 01',
        f('M01V01 - Introdução.mp4', 11),
        f('M01V02 - Segunda aula.mp4', 20),
        d('Materiais do Módulo 01', f('M01V02 Roteiro.pdf', 5), f('Pacote.apkg', 7)),
      ),
      d('Módulo 02', f('M02V01 - Terceira aula.mp4', 30)),
    ]);
    const r = applyScan(db, { dirName: 'Curso Exemplo', course, fingerprints: changed, now: 3000 });
    expect(r.lessonsToProbe.map((l) => l.id)).toEqual([1]);
  });

  it('conta avisos e estatísticas de bitrate', () => {
    const db = openDb(':memory:');
    const { courseId } = seedCourse(db);
    setLessonProbe(db, 1, 100, 800_000, []);
    setLessonProbe(db, 2, 200, 1_200_000, ['indice_no_fim']);
    expect(lessonWarningCounts(db, courseId)).toEqual({ indexAtEnd: 1, noDuration: 1 });
    expect(bitrateStats(db, courseId)).toEqual({ avgKbps: 1000, maxKbps: 1200 });
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `npx vitest run server/store/apply-scan.test.ts`
Expected: FAIL (`./apply-scan` não existe).

- [ ] **Step 4: Implementar**

`server/store/apply-scan.ts`:

```ts
import { reconcile, type KnownItem } from '../identity/reconcile';
import { flattenCourse } from '../scanner/flatten';
import type { ScannedCourse } from '../scanner/types';
import type { Db } from './db';

export interface ApplyInput {
  dirName: string;
  course: ScannedCourse;
  /** Caminho relativo → impressão digital de cada aula e anexo. */
  fingerprints: Map<string, string>;
  now: number;
}

export interface ApplyResult {
  courseId: number;
  isNew: boolean;
  lessonsToProbe: { id: number; relPath: string; size: number }[];
}

export function applyScan(db: Db, input: ApplyInput): ApplyResult {
  const run = db.transaction((): ApplyResult => {
    const { dirName, course, fingerprints, now } = input;
    const flat = flattenCourse(course);
    const fp = (p: string): string => fingerprints.get(p) ?? '';

    // 1. curso
    const warningsJson = JSON.stringify(course.warnings);
    const existing = db.prepare('SELECT id FROM course WHERE dir_name = ?').get(dirName) as { id: number } | undefined;
    let courseId: number;
    let isNew = false;
    if (existing) {
      courseId = existing.id;
      db.prepare('UPDATE course SET name = ?, last_scanned_at = ?, missing = 0, warnings_json = ? WHERE id = ?').run(
        course.name,
        now,
        warningsJson,
        courseId,
      );
    } else {
      isNew = true;
      courseId = Number(
        db
          .prepare("INSERT INTO course (dir_name, name, status, last_scanned_at, warnings_json) VALUES (?, ?, 'novo', ?, ?)")
          .run(dirName, course.name, now, warningsJson).lastInsertRowid,
      );
    }

    // 2. grupos são recriados a cada varredura (nada referencia o id deles de fora)
    db.prepare('DELETE FROM grp WHERE course_id = ?').run(courseId);
    const groupId = new Map<string, number>();
    const insGroup = db.prepare('INSERT INTO grp (course_id, parent_id, path, name, sort_key, kind) VALUES (?, ?, ?, ?, ?, ?)');
    for (const g of flat.groups) {
      const parent = g.parentPath === null ? null : (groupId.get(g.parentPath) ?? null);
      const id = Number(
        insGroup.run(courseId, parent, g.path, g.name, g.sortKey, g.onlyAttachments ? 'so_anexos' : 'normal').lastInsertRowid,
      );
      groupId.set(g.path, id);
    }

    // 3. aulas
    const knownLessons = db
      .prepare('SELECT id, path, fingerprint FROM lesson WHERE course_id = ?')
      .all(courseId) as KnownItem[];
    const recL = reconcile(
      knownLessons,
      flat.lessons.map((l) => ({ path: l.path, fingerprint: fp(l.path) })),
    );
    const updLesson = db.prepare(
      `UPDATE lesson SET group_id = ?, path = ?, title = ?, sort_key = ?, size = ?, missing = 0,
         duration_sec = CASE WHEN fingerprint = ? THEN duration_sec ELSE NULL END,
         bitrate = CASE WHEN fingerprint = ? THEN bitrate ELSE NULL END,
         warnings_json = CASE WHEN fingerprint = ? THEN warnings_json ELSE '[]' END,
         fingerprint = ?
       WHERE id = ?`,
    );
    const insLesson = db.prepare(
      'INSERT INTO lesson (course_id, group_id, path, title, sort_key, size, fingerprint) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    const lessonIdByPath = new Map<string, number>();
    for (const l of flat.lessons) {
      const gid = groupId.get(l.groupPath) as number;
      const f = fp(l.path);
      const existingId = recL.idByPath.get(l.path);
      if (existingId != null) {
        updLesson.run(gid, l.path, l.title, l.sortKey, l.size, f, f, f, f, existingId);
        lessonIdByPath.set(l.path, existingId);
      } else {
        const id = Number(insLesson.run(courseId, gid, l.path, l.title, l.sortKey, l.size, f).lastInsertRowid);
        lessonIdByPath.set(l.path, id);
      }
    }
    for (const id of recL.missingIds) db.prepare('UPDATE lesson SET missing = 1 WHERE id = ?').run(id);

    // 4. anexos
    const knownAtt = db
      .prepare('SELECT id, path, fingerprint FROM attachment WHERE course_id = ?')
      .all(courseId) as KnownItem[];
    const recA = reconcile(
      knownAtt,
      flat.attachments.map((a) => ({ path: a.path, fingerprint: fp(a.path) })),
    );
    const updAtt = db.prepare(
      'UPDATE attachment SET lesson_id = ?, group_id = ?, path = ?, name = ?, size = ?, fingerprint = ?, kind = ?, sort_key = ?, missing = 0 WHERE id = ?',
    );
    const insAtt = db.prepare(
      'INSERT INTO attachment (course_id, lesson_id, group_id, path, name, size, fingerprint, kind, sort_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const a of flat.attachments) {
      const gid = groupId.get(a.groupPath) as number;
      const lid = a.lessonPath === null ? null : (lessonIdByPath.get(a.lessonPath) ?? null);
      const f = fp(a.path);
      const existingId = recA.idByPath.get(a.path);
      if (existingId != null) updAtt.run(lid, gid, a.path, a.name, a.size, f, a.kind, a.sortKey, existingId);
      else insAtt.run(courseId, lid, gid, a.path, a.name, a.size, f, a.kind, a.sortKey);
    }
    for (const id of recA.missingIds) db.prepare('UPDATE attachment SET missing = 1 WHERE id = ?').run(id);

    // 5. o que ainda precisa de sondagem (ffprobe)
    const lessonsToProbe = db
      .prepare('SELECT id, path AS relPath, size FROM lesson WHERE course_id = ? AND missing = 0 AND duration_sec IS NULL ORDER BY id')
      .all(courseId) as { id: number; relPath: string; size: number }[];

    return { courseId, isNew, lessonsToProbe };
  });
  return run();
}
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run server/store`
Expected: todos passam.

- [ ] **Step 6: Commit**

```bash
git add server/store/apply-scan.ts server/store/apply-scan.test.ts server/store/fixtures.ts
git -c commit.gpgsign=false commit -m "feat(store): apply scan results with identity reconciliation"
```

---

### Task 10: Consultas de leitura (biblioteca, curso, aula)

**Files:**
- Create: `server/store/library.ts`
- Test: `server/store/library.test.ts`

- [ ] **Step 1: Escrever o teste que falha**

`server/store/library.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { openDb } from './db';
import { seedCourse } from './fixtures';
import {
  getAttachmentFile,
  getCourseTree,
  getLessonDetail,
  getLessonFile,
  getLibrary,
  orderedLessonIds,
} from './library';

const setup = () => {
  const db = openDb(':memory:');
  const { courseId } = seedCourse(db);
  return { db, courseId };
};
const progress = (db: ReturnType<typeof openDb>, lessonId: number, completed: number, updatedAt: number, pos = 0, dur = 100) =>
  db
    .prepare('INSERT INTO progress (lesson_id, position_sec, duration_sec, completed, auto_suppressed, updated_at) VALUES (?, ?, ?, ?, 0, ?)')
    .run(lessonId, pos, dur, completed, updatedAt);

describe('getLibrary', () => {
  it('mostra % e a aula para continuar', () => {
    const { db, courseId } = setup();
    expect(getLibrary(db)).toEqual([
      {
        id: courseId,
        name: 'Curso Exemplo',
        status: 'novo',
        missing: false,
        percent: 0,
        totalLessons: 3,
        completedLessons: 0,
        continueLessonId: 1,
      },
    ]);
    progress(db, 1, 1, 1000);
    progress(db, 2, 0, 2000, 40);
    const [c] = getLibrary(db);
    expect(c.percent).toBe(33);
    expect(c.completedLessons).toBe(1);
    expect(c.continueLessonId).toBe(2);
  });

  it('não conta aulas ausentes no total', () => {
    const { db } = setup();
    db.prepare('UPDATE lesson SET missing = 1 WHERE id = 3').run();
    progress(db, 1, 1, 1000);
    const [c] = getLibrary(db);
    expect(c.totalLessons).toBe(2);
    expect(c.percent).toBe(50);
  });
});

describe('orderedLessonIds', () => {
  it('percorre aulas do grupo e depois subgrupos, em ordem', () => {
    const { db, courseId } = setup();
    expect(orderedLessonIds(db, courseId)).toEqual([1, 2, 3]);
  });
});

describe('getCourseTree', () => {
  it('devolve a árvore com progresso e anexos do grupo', () => {
    const { db, courseId } = setup();
    progress(db, 2, 0, 1000, 30);
    const tree = getCourseTree(db, courseId)!;
    expect(tree.name).toBe('Curso Exemplo');
    expect(tree.root.groups.map((g) => g.name)).toEqual(['Módulo 01', 'Módulo 02']);
    const m1 = tree.root.groups[0];
    expect(m1.lessons.map((l) => l.title)).toEqual(['Introdução', 'Segunda aula']);
    expect(m1.lessons[1].positionSec).toBe(30);
    expect(m1.attachments.map((a) => a.name)).toEqual(['Pacote.apkg']);
    expect(getCourseTree(db, 999)).toBeNull();
  });
});

describe('getLessonDetail', () => {
  it('traz anexos da aula, do grupo e vizinhas', () => {
    const { db } = setup();
    const lesson = getLessonDetail(db, 2)!;
    expect(lesson.title).toBe('Segunda aula');
    expect(lesson.courseName).toBe('Curso Exemplo');
    expect(lesson.groupName).toBe('Módulo 01');
    expect(lesson.attachments.map((a) => a.name)).toEqual(['M01V02 Roteiro.pdf']);
    expect(lesson.groupAttachments.map((a) => a.name)).toEqual(['Pacote.apkg']);
    expect(lesson.prevId).toBe(1);
    expect(lesson.nextId).toBe(3);
    expect(getLessonDetail(db, 3)!.nextId).toBeNull();
    expect(getLessonDetail(db, 1)!.prevId).toBeNull();
    expect(getLessonDetail(db, 999)).toBeNull();
  });

  it('pula aulas ausentes na navegação', () => {
    const { db } = setup();
    db.prepare('UPDATE lesson SET missing = 1 WHERE id = 2').run();
    expect(getLessonDetail(db, 1)!.nextId).toBe(3);
  });
});

describe('arquivos', () => {
  it('resolve aula e anexo para curso + caminho relativo', () => {
    const { db } = setup();
    expect(getLessonFile(db, 1)).toEqual({ dirName: 'Curso Exemplo', relPath: 'Módulo 01/M01V01 - Introdução.mp4' });
    expect(getLessonFile(db, 999)).toBeNull();
    const att = getAttachmentFile(db, 1)!;
    expect(att.dirName).toBe('Curso Exemplo');
    expect(att.relPath.startsWith('Módulo 01/Materiais do Módulo 01/')).toBe(true);
    expect(getAttachmentFile(db, 999)).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run server/store/library.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`server/store/library.ts`:

```ts
import type {
  AttachmentKindDto,
  CourseTreeDto,
  LessonDetailDto,
  LibraryCourseDto,
  TreeAttachmentDto,
  TreeGroupDto,
  TreeLessonDto,
} from '../../shared/dto';
import { compareNatural } from '../scanner/natural';
import type { Db } from './db';

const percentOf = (done: number, total: number): number => (total === 0 ? 0 : Math.round((done * 100) / total));
const bySort = <T extends { sortKey: number }>(a: T, b: T): number => a.sortKey - b.sortKey;

/** Aulas disponíveis na ordem de estudo: aulas do grupo, depois os subgrupos. */
export function orderedLessonIds(db: Db, courseId: number): number[] {
  const groups = db
    .prepare('SELECT id, parent_id AS parentId, sort_key AS sortKey FROM grp WHERE course_id = ?')
    .all(courseId) as { id: number; parentId: number | null; sortKey: number }[];
  const lessons = db
    .prepare('SELECT id, group_id AS groupId, sort_key AS sortKey FROM lesson WHERE course_id = ? AND missing = 0')
    .all(courseId) as { id: number; groupId: number; sortKey: number }[];

  const childrenOf = new Map<number | null, typeof groups>();
  for (const g of groups) {
    const list = childrenOf.get(g.parentId) ?? [];
    list.push(g);
    childrenOf.set(g.parentId, list);
  }
  const lessonsOf = new Map<number, typeof lessons>();
  for (const l of lessons) {
    const list = lessonsOf.get(l.groupId) ?? [];
    list.push(l);
    lessonsOf.set(l.groupId, list);
  }

  const out: number[] = [];
  const visit = (gid: number): void => {
    for (const l of [...(lessonsOf.get(gid) ?? [])].sort(bySort)) out.push(l.id);
    for (const c of [...(childrenOf.get(gid) ?? [])].sort(bySort)) visit(c.id);
  };
  for (const root of [...(childrenOf.get(null) ?? [])].sort(bySort)) visit(root.id);
  return out;
}

export function getLibrary(db: Db): LibraryCourseDto[] {
  const courses = db.prepare('SELECT id, name, status, missing FROM course').all() as {
    id: number;
    name: string;
    status: 'novo' | 'confirmado';
    missing: number;
  }[];
  const stats = db.prepare(
    `SELECT COUNT(*) AS total, COALESCE(SUM(p.completed), 0) AS done
     FROM lesson l LEFT JOIN progress p ON p.lesson_id = l.id
     WHERE l.course_id = ? AND l.missing = 0`,
  );
  const last = db.prepare(
    `SELECT l.id FROM progress p JOIN lesson l ON l.id = p.lesson_id
     WHERE l.course_id = ? AND l.missing = 0
     ORDER BY p.updated_at DESC, l.id DESC LIMIT 1`,
  );
  return courses
    .sort((a, b) => compareNatural(a.name, b.name))
    .map((c) => {
      const s = stats.get(c.id) as { total: number; done: number };
      const lastRow = last.get(c.id) as { id: number } | undefined;
      return {
        id: c.id,
        name: c.name,
        status: c.status,
        missing: c.missing === 1,
        percent: percentOf(s.done, s.total),
        totalLessons: s.total,
        completedLessons: s.done,
        continueLessonId: lastRow?.id ?? orderedLessonIds(db, c.id)[0] ?? null,
      };
    });
}

interface AttachmentRow {
  id: number;
  groupId: number;
  name: string;
  kind: AttachmentKindDto;
  size: number;
}

export function getCourseTree(db: Db, courseId: number): CourseTreeDto | null {
  const c = db
    .prepare('SELECT id, name, status, missing, warnings_json AS warnings FROM course WHERE id = ?')
    .get(courseId) as { id: number; name: string; status: 'novo' | 'confirmado'; missing: number; warnings: string } | undefined;
  if (!c) return null;

  const groups = db
    .prepare('SELECT id, parent_id AS parentId, name, kind, sort_key AS sortKey FROM grp WHERE course_id = ?')
    .all(courseId) as { id: number; parentId: number | null; name: string; kind: 'normal' | 'so_anexos'; sortKey: number }[];
  const lessons = db
    .prepare(
      `SELECT l.id, l.group_id AS groupId, l.title, l.sort_key AS sortKey, l.duration_sec AS durationSec,
              l.missing, l.warnings_json AS warnings,
              COALESCE(p.position_sec, 0) AS positionSec, COALESCE(p.completed, 0) AS completed
       FROM lesson l LEFT JOIN progress p ON p.lesson_id = l.id WHERE l.course_id = ?`,
    )
    .all(courseId) as {
    id: number;
    groupId: number;
    title: string;
    sortKey: number;
    durationSec: number | null;
    missing: number;
    warnings: string;
    positionSec: number;
    completed: number;
  }[];
  const atts = db
    .prepare(
      `SELECT id, group_id AS groupId, name, kind, size FROM attachment
       WHERE course_id = ? AND lesson_id IS NULL AND missing = 0 ORDER BY sort_key`,
    )
    .all(courseId) as AttachmentRow[];

  const nodes = new Map<number, TreeGroupDto>();
  for (const g of groups) {
    nodes.set(g.id, { id: g.id, name: g.name, kind: g.kind, lessons: [], attachments: [], groups: [] });
  }
  for (const l of [...lessons].sort(bySort)) {
    const lesson: TreeLessonDto = {
      id: l.id,
      title: l.title,
      durationSec: l.durationSec,
      positionSec: l.positionSec,
      completed: l.completed === 1,
      missing: l.missing === 1,
      warnings: JSON.parse(l.warnings) as string[],
    };
    nodes.get(l.groupId)?.lessons.push(lesson);
  }
  for (const a of atts) {
    nodes.get(a.groupId)?.attachments.push({ id: a.id, name: a.name, kind: a.kind, size: a.size });
  }
  let root: TreeGroupDto | undefined;
  for (const g of [...groups].sort(bySort)) {
    const node = nodes.get(g.id) as TreeGroupDto;
    if (g.parentId === null) root = node;
    else nodes.get(g.parentId)?.groups.push(node);
  }

  const available = lessons.filter((l) => l.missing === 0);
  const done = available.filter((l) => l.completed === 1).length;
  return {
    id: c.id,
    name: c.name,
    status: c.status,
    missing: c.missing === 1,
    percent: percentOf(done, available.length),
    totalLessons: available.length,
    completedLessons: done,
    warnings: JSON.parse(c.warnings) as string[],
    root: root ?? { id: 0, name: c.name, kind: 'normal', lessons: [], attachments: [], groups: [] },
  };
}

export function getLessonDetail(db: Db, id: number): LessonDetailDto | null {
  const row = db
    .prepare(
      `SELECT l.id, l.course_id AS courseId, l.group_id AS groupId, l.title, l.duration_sec AS durationSec, l.missing,
              c.name AS courseName, g.name AS groupName,
              COALESCE(p.position_sec, 0) AS positionSec, COALESCE(p.completed, 0) AS completed
       FROM lesson l
       JOIN course c ON c.id = l.course_id
       JOIN grp g ON g.id = l.group_id
       LEFT JOIN progress p ON p.lesson_id = l.id
       WHERE l.id = ?`,
    )
    .get(id) as
    | {
        id: number;
        courseId: number;
        groupId: number;
        title: string;
        durationSec: number | null;
        missing: number;
        courseName: string;
        groupName: string;
        positionSec: number;
        completed: number;
      }
    | undefined;
  if (!row) return null;

  const toDto = (a: AttachmentRow): TreeAttachmentDto => ({ id: a.id, name: a.name, kind: a.kind, size: a.size });
  const attachments = db
    .prepare('SELECT id, group_id AS groupId, name, kind, size FROM attachment WHERE lesson_id = ? AND missing = 0 ORDER BY sort_key')
    .all(id) as AttachmentRow[];
  const groupAttachments = db
    .prepare(
      'SELECT id, group_id AS groupId, name, kind, size FROM attachment WHERE group_id = ? AND lesson_id IS NULL AND missing = 0 ORDER BY sort_key',
    )
    .all(row.groupId) as AttachmentRow[];

  const order = orderedLessonIds(db, row.courseId);
  const idx = order.indexOf(id);
  return {
    id: row.id,
    courseId: row.courseId,
    courseName: row.courseName,
    groupName: row.groupName,
    title: row.title,
    durationSec: row.durationSec,
    missing: row.missing === 1,
    positionSec: row.positionSec,
    completed: row.completed === 1,
    attachments: attachments.map(toDto),
    groupAttachments: groupAttachments.map(toDto),
    prevId: idx > 0 ? order[idx - 1] : null,
    nextId: idx >= 0 && idx < order.length - 1 ? order[idx + 1] : null,
  };
}

export function getLessonFile(db: Db, id: number): { dirName: string; relPath: string } | null {
  const row = db
    .prepare('SELECT c.dir_name AS dirName, l.path AS relPath FROM lesson l JOIN course c ON c.id = l.course_id WHERE l.id = ?')
    .get(id) as { dirName: string; relPath: string } | undefined;
  return row ?? null;
}

export function getAttachmentFile(
  db: Db,
  id: number,
): { dirName: string; relPath: string; name: string; kind: AttachmentKindDto } | null {
  const row = db
    .prepare(
      'SELECT c.dir_name AS dirName, a.path AS relPath, a.name AS name, a.kind AS kind FROM attachment a JOIN course c ON c.id = a.course_id WHERE a.id = ?',
    )
    .get(id) as { dirName: string; relPath: string; name: string; kind: AttachmentKindDto } | undefined;
  return row ?? null;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run server/store`
Expected: todos passam.

- [ ] **Step 5: Commit**

```bash
git add server/store/library.ts server/store/library.test.ts
git -c commit.gpgsign=false commit -m "feat(store): library, course tree and lesson queries"
```

---

### Task 11: Progresso

**Files:**
- Create: `server/store/progress.ts`
- Test: `server/store/progress.test.ts`

- [ ] **Step 1: Escrever o teste que falha**

`server/store/progress.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { openDb } from './db';
import { seedCourse } from './fixtures';
import { getProgress, saveProgress } from './progress';

const setup = () => {
  const db = openDb(':memory:');
  seedCourse(db);
  return db;
};

describe('saveProgress', () => {
  it('grava o ponto sem concluir abaixo de 90%', () => {
    const db = setup();
    const p = saveProgress(db, 1, { positionSec: 50, durationSec: 100 }, 5000);
    expect(p).toEqual({ positionSec: 50, durationSec: 100, completed: false });
    expect(getProgress(db, 1)).toEqual(p);
  });

  it('marca como concluída ao passar de 90%', () => {
    const db = setup();
    expect(saveProgress(db, 1, { positionSec: 91, durationSec: 100 }, 5000).completed).toBe(true);
  });

  it('mantém concluída mesmo se o ponto voltar', () => {
    const db = setup();
    saveProgress(db, 1, { positionSec: 95, durationSec: 100 }, 5000);
    const p = saveProgress(db, 1, { positionSec: 10, durationSec: 100 }, 6000);
    expect(p.completed).toBe(true);
    expect(p.positionSec).toBe(10);
  });

  it('desmarcar à mão impede nova marcação automática', () => {
    const db = setup();
    saveProgress(db, 1, { positionSec: 95, durationSec: 100 }, 5000);
    expect(saveProgress(db, 1, { positionSec: 95, durationSec: 100, completed: false }, 6000).completed).toBe(false);
    expect(saveProgress(db, 1, { positionSec: 99, durationSec: 100 }, 7000).completed).toBe(false);
  });

  it('marcar à mão volta a permitir o automático', () => {
    const db = setup();
    saveProgress(db, 1, { positionSec: 10, durationSec: 100, completed: false }, 5000);
    expect(saveProgress(db, 1, { positionSec: 10, durationSec: 100, completed: true }, 6000).completed).toBe(true);
  });

  it('não conclui com duração zero', () => {
    const db = setup();
    expect(saveProgress(db, 1, { positionSec: 5, durationSec: 0 }, 5000).completed).toBe(false);
  });

  it('getProgress devolve null sem registro', () => {
    expect(getProgress(setup(), 1)).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run server/store/progress.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`server/store/progress.ts`:

```ts
import type { ProgressDto, SaveProgressBody } from '../../shared/dto';
import type { Db } from './db';

const AUTO_COMPLETE_RATIO = 0.9;

interface Row {
  position_sec: number;
  duration_sec: number;
  completed: number;
  auto_suppressed: number;
}

export function getProgress(db: Db, lessonId: number): ProgressDto | null {
  const r = db.prepare('SELECT position_sec, duration_sec, completed FROM progress WHERE lesson_id = ?').get(lessonId) as
    | Row
    | undefined;
  return r ? { positionSec: r.position_sec, durationSec: r.duration_sec, completed: r.completed === 1 } : null;
}

export function saveProgress(db: Db, lessonId: number, input: SaveProgressBody, now: number): ProgressDto {
  const prev = db
    .prepare('SELECT position_sec, duration_sec, completed, auto_suppressed FROM progress WHERE lesson_id = ?')
    .get(lessonId) as Row | undefined;

  let completed = prev?.completed ?? 0;
  let suppressed = prev?.auto_suppressed ?? 0;
  if (input.completed === true) {
    completed = 1;
    suppressed = 0;
  } else if (input.completed === false) {
    completed = 0;
    suppressed = 1;
  } else if (!completed && !suppressed && input.durationSec > 0 && input.positionSec / input.durationSec >= AUTO_COMPLETE_RATIO) {
    completed = 1;
  }

  db.prepare(
    `INSERT INTO progress (lesson_id, position_sec, duration_sec, completed, auto_suppressed, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(lesson_id) DO UPDATE SET
       position_sec = excluded.position_sec,
       duration_sec = excluded.duration_sec,
       completed = excluded.completed,
       auto_suppressed = excluded.auto_suppressed,
       updated_at = excluded.updated_at`,
  ).run(lessonId, input.positionSec, input.durationSec, completed, suppressed, now);

  return { positionSec: input.positionSec, durationSec: input.durationSec, completed: completed === 1 };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run server/store`
Expected: todos passam.

- [ ] **Step 5: Commit**

```bash
git add server/store/progress.ts server/store/progress.test.ts
git -c commit.gpgsign=false commit -m "feat(store): progress with auto-complete at 90%"
```

---

### Task 12: Range, caminhos seguros e resposta de arquivo

**Files:**
- Create: `server/media/range.ts`, `server/media/paths.ts`, `server/media/mime.ts`, `server/media/file-response.ts`
- Test: `server/media/range.test.ts`, `server/media/paths.test.ts`, `server/media/file-response.test.ts`

- [ ] **Step 1: Escrever os testes**

`server/media/range.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseRange } from './range';

describe('parseRange', () => {
  it('sem cabeçalho devolve o arquivo todo', () => {
    expect(parseRange(undefined, 100)).toEqual({ kind: 'full' });
  });
  it('intervalo fechado', () => {
    expect(parseRange('bytes=0-9', 100)).toEqual({ kind: 'partial', start: 0, end: 9 });
  });
  it('intervalo aberto até o fim', () => {
    expect(parseRange('bytes=90-', 100)).toEqual({ kind: 'partial', start: 90, end: 99 });
  });
  it('sufixo (últimos N bytes)', () => {
    expect(parseRange('bytes=-10', 100)).toEqual({ kind: 'partial', start: 90, end: 99 });
    expect(parseRange('bytes=-500', 100)).toEqual({ kind: 'partial', start: 0, end: 99 });
  });
  it('limita o fim ao tamanho do arquivo', () => {
    expect(parseRange('bytes=50-500', 100)).toEqual({ kind: 'partial', start: 50, end: 99 });
  });
  it('início além do fim é inválido', () => {
    expect(parseRange('bytes=100-', 100)).toEqual({ kind: 'invalid' });
    expect(parseRange('bytes=500-600', 100)).toEqual({ kind: 'invalid' });
  });
  it('fim antes do início é inválido', () => {
    expect(parseRange('bytes=10-5', 100)).toEqual({ kind: 'invalid' });
  });
  it('"bytes=-" e sufixo zero são inválidos', () => {
    expect(parseRange('bytes=-', 100)).toEqual({ kind: 'invalid' });
    expect(parseRange('bytes=-0', 100)).toEqual({ kind: 'invalid' });
  });
  it('vários intervalos ou sintaxe estranha viram resposta completa', () => {
    expect(parseRange('bytes=0-1,5-6', 100)).toEqual({ kind: 'full' });
    expect(parseRange('lixo', 100)).toEqual({ kind: 'full' });
  });
});
```

`server/media/paths.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { resolveSafe } from './paths';

const root = path.resolve('/tmp/cursos-teste');

describe('resolveSafe', () => {
  it('junta partes dentro da raiz', () => {
    expect(resolveSafe(root, 'Curso', 'Módulo 01', 'a.mp4')).toBe(path.join(root, 'Curso', 'Módulo 01', 'a.mp4'));
  });
  it('bloqueia ../', () => {
    expect(() => resolveSafe(root, 'Curso', '../../etc/passwd')).toThrow(/fora da raiz/);
    expect(() => resolveSafe(root, '..')).toThrow(/fora da raiz/);
  });
  it('bloqueia caminho absoluto', () => {
    expect(() => resolveSafe(root, path.resolve('/etc/passwd'))).toThrow(/fora da raiz/);
  });
  it('bloqueia irmão com o mesmo prefixo', () => {
    expect(() => resolveSafe(root, '..', 'cursos-teste-outro', 'x')).toThrow(/fora da raiz/);
  });
});
```

`server/media/file-response.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFileResponse } from './file-response';
import { contentTypeFor, dispositionFor } from './mime';

let dir: string;
let file: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fr-'));
  file = path.join(dir, 'a.mp4');
  fs.writeFileSync(file, '0123456789');
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

async function text(body: unknown): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of body as AsyncIterable<Buffer>) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}
const opts = { contentType: 'video/mp4' };

describe('buildFileResponse', () => {
  it('200 com o arquivo todo', async () => {
    const r = await buildFileResponse(undefined, file, opts);
    expect(r.status).toBe(200);
    expect(r.headers['Content-Length']).toBe(10);
    expect(r.headers['Accept-Ranges']).toBe('bytes');
    expect(r.headers['Content-Type']).toBe('video/mp4');
    expect(await text(r.body)).toBe('0123456789');
  });

  it('206 com intervalo', async () => {
    const r = await buildFileResponse('bytes=2-5', file, opts);
    expect(r.status).toBe(206);
    expect(r.headers['Content-Range']).toBe('bytes 2-5/10');
    expect(r.headers['Content-Length']).toBe(4);
    expect(await text(r.body)).toBe('2345');
  });

  it('206 com intervalo aberto e com sufixo', async () => {
    expect(await text((await buildFileResponse('bytes=7-', file, opts)).body)).toBe('789');
    expect(await text((await buildFileResponse('bytes=-4', file, opts)).body)).toBe('6789');
  });

  it('416 quando o intervalo está fora', async () => {
    const r = await buildFileResponse('bytes=50-60', file, opts);
    expect(r.status).toBe(416);
    expect(r.headers['Content-Range']).toBe('bytes */10');
  });

  it('404 quando o arquivo não existe ou é uma pasta', async () => {
    expect((await buildFileResponse(undefined, path.join(dir, 'nao.mp4'), opts)).status).toBe(404);
    expect((await buildFileResponse(undefined, dir, opts)).status).toBe(404);
  });

  it('inclui Content-Disposition quando pedido', async () => {
    const r = await buildFileResponse(undefined, file, { ...opts, disposition: 'inline' });
    expect(r.headers['Content-Disposition']).toBe('inline');
  });
});

describe('mime', () => {
  it('tipos por extensão', () => {
    expect(contentTypeFor('a.MP4')).toBe('video/mp4');
    expect(contentTypeFor('a.mp3')).toBe('audio/mpeg');
    expect(contentTypeFor('a.pdf')).toBe('application/pdf');
    expect(contentTypeFor('a.apkg')).toBe('application/octet-stream');
  });
  it('pdf e áudio abrem inline; o resto baixa', () => {
    expect(dispositionFor('Roteiro Ç.pdf', 'pdf')).toBe("inline; filename*=UTF-8''Roteiro%20%C3%87.pdf");
    expect(dispositionFor('a.mp3', 'audio').startsWith('inline;')).toBe(true);
    expect(dispositionFor("it's.zip", 'arquivo')).toBe("attachment; filename*=UTF-8''it%27s.zip");
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run server/media`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`server/media/range.ts`:

```ts
export type RangeResult =
  | { kind: 'full' }
  | { kind: 'partial'; start: number; end: number }
  | { kind: 'invalid' };

export function parseRange(header: string | undefined, size: number): RangeResult {
  if (!header) return { kind: 'full' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return { kind: 'full' }; // vários intervalos ou sintaxe desconhecida: responde tudo
  const [, s, e] = m;
  if (s === '' && e === '') return { kind: 'invalid' };

  if (s === '') {
    const suffix = Number(e);
    if (suffix === 0 || size === 0) return { kind: 'invalid' };
    return { kind: 'partial', start: Math.max(0, size - suffix), end: size - 1 };
  }

  const start = Number(s);
  if (start >= size) return { kind: 'invalid' };
  const end = e === '' ? size - 1 : Number(e);
  if (end < start) return { kind: 'invalid' };
  return { kind: 'partial', start, end: Math.min(end, size - 1) };
}
```

`server/media/paths.ts`:

```ts
import path from 'node:path';

/** Junta partes à raiz e garante que o resultado continua dentro dela. */
export function resolveSafe(root: string, ...parts: string[]): string {
  const base = path.resolve(root);
  const full = path.resolve(base, ...parts);
  if (full !== base && !full.startsWith(base + path.sep)) {
    throw new Error('Caminho fora da raiz de cursos');
  }
  return full;
}
```

`server/media/mime.ts`:

```ts
import type { AttachmentKindDto } from '../../shared/dto';
import { extOf } from '../scanner/classify';

const TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/x-m4v',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.pdf': 'application/pdf',
};

export function contentTypeFor(name: string): string {
  return TYPES[extOf(name)] ?? 'application/octet-stream';
}

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

export function dispositionFor(name: string, kind: AttachmentKindDto): string {
  const type = kind === 'arquivo' ? 'attachment' : 'inline';
  return `${type}; filename*=UTF-8''${encodeRfc5987(name)}`;
}
```

`server/media/file-response.ts`:

```ts
import fs from 'node:fs';
import { parseRange } from './range';

export interface FileResponse {
  status: number;
  headers: Record<string, string | number>;
  body?: fs.ReadStream | { error: string };
}

export async function buildFileResponse(
  rangeHeader: string | undefined,
  absPath: string,
  opts: { contentType: string; disposition?: string },
): Promise<FileResponse> {
  let size: number;
  try {
    const stat = await fs.promises.stat(absPath);
    if (!stat.isFile()) throw new Error('não é arquivo');
    size = stat.size;
  } catch {
    return { status: 404, headers: {}, body: { error: 'arquivo não encontrado' } };
  }

  const headers: Record<string, string | number> = {
    'Accept-Ranges': 'bytes',
    'Content-Type': opts.contentType,
  };
  if (opts.disposition) headers['Content-Disposition'] = opts.disposition;

  const range = parseRange(rangeHeader, size);
  if (range.kind === 'invalid') {
    return { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } };
  }
  if (range.kind === 'partial') {
    return {
      status: 206,
      headers: {
        ...headers,
        'Content-Range': `bytes ${range.start}-${range.end}/${size}`,
        'Content-Length': range.end - range.start + 1,
      },
      body: fs.createReadStream(absPath, { start: range.start, end: range.end }),
    };
  }
  return { status: 200, headers: { ...headers, 'Content-Length': size }, body: fs.createReadStream(absPath) };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run server/media`
Expected: todos passam.

- [ ] **Step 5: Commit**

```bash
git add server/media
git -c commit.gpgsign=false commit -m "feat(media): HTTP range, safe paths and file responses"
```

---

### Task 13: Sondagem de vídeo (ffprobe e índice no fim)

**Files:**
- Create: `server/media/probe.ts`
- Test: `server/media/probe.test.ts`

- [ ] **Step 1: Escrever o teste que falha**

`server/media/probe.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFfprobe, moovBeforeMdat } from './probe';

function atom(type: string, payload = 8): Buffer {
  const b = Buffer.alloc(8 + payload);
  b.writeUInt32BE(8 + payload, 0);
  b.write(type, 4, 'latin1');
  return b;
}

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-'));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});
const write = (name: string, ...parts: Buffer[]) => {
  const p = path.join(dir, name);
  fs.writeFileSync(p, Buffer.concat(parts));
  return p;
};

describe('moovBeforeMdat', () => {
  it('true quando o moov vem antes do mdat', async () => {
    expect(await moovBeforeMdat(write('ok.mp4', atom('ftyp'), atom('moov'), atom('mdat', 100)))).toBe(true);
  });
  it('false quando o mdat vem antes do moov', async () => {
    expect(await moovBeforeMdat(write('fim.mp4', atom('ftyp'), atom('mdat', 100), atom('moov')))).toBe(false);
  });
  it('true quando não encontra nenhum dos dois', async () => {
    expect(await moovBeforeMdat(write('vazio.mp4', atom('ftyp')))).toBe(true);
  });
});

describe('createFfprobe', () => {
  it('não lança quando o ffprobe não existe e ainda detecta índice no fim', async () => {
    const probe = createFfprobe('ffprobe-que-nao-existe-xyz');
    const file = write('x.mp4', atom('ftyp'), atom('mdat', 100), atom('moov'));
    expect(await probe.probe(file)).toEqual({ durationSec: null, indexAtEnd: true });
  });

  it('não procura índice em contêineres que não são MP4', async () => {
    const probe = createFfprobe('ffprobe-que-nao-existe-xyz');
    const file = write('x.mkv', atom('ftyp'), atom('mdat', 100), atom('moov'));
    expect(await probe.probe(file)).toEqual({ durationSec: null, indexAtEnd: false });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run server/media/probe.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`server/media/probe.ts`:

```ts
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { promisify } from 'node:util';
import { extOf } from '../scanner/classify';

const exec = promisify(execFile);

export interface ProbeResult {
  durationSec: number | null;
  indexAtEnd: boolean;
}
export interface Probe {
  probe(absPath: string): Promise<ProbeResult>;
}

/** false só quando o átomo `mdat` aparece antes do `moov` (índice no fim do arquivo). */
export async function moovBeforeMdat(absPath: string): Promise<boolean> {
  const fh = await fs.open(absPath, 'r');
  try {
    const { size } = await fh.stat();
    let pos = 0;
    while (pos + 8 <= size) {
      const head = Buffer.alloc(16);
      const { bytesRead } = await fh.read(head, 0, 16, pos);
      if (bytesRead < 8) return true;
      let atomSize = head.readUInt32BE(0);
      const type = head.toString('latin1', 4, 8);
      if (type === 'moov') return true;
      if (type === 'mdat') return false;
      if (atomSize === 1) {
        if (bytesRead < 16) return true;
        atomSize = Number(head.readBigUInt64BE(8));
      } else if (atomSize === 0) {
        return true;
      }
      if (atomSize < 8) return true; // arquivo estranho: não avisa
      pos += atomSize;
    }
    return true;
  } finally {
    await fh.close();
  }
}

export function createFfprobe(ffprobePath: string): Probe {
  return {
    async probe(absPath) {
      let durationSec: number | null = null;
      try {
        const { stdout } = await exec(
          ffprobePath,
          ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', absPath],
          { timeout: 30_000 },
        );
        const n = Number(stdout.trim());
        durationSec = Number.isFinite(n) && n > 0 ? n : null;
      } catch {
        durationSec = null;
      }
      let indexAtEnd = false;
      if (['.mp4', '.m4v', '.mov'].includes(extOf(absPath))) {
        try {
          indexAtEnd = !(await moovBeforeMdat(absPath));
        } catch {
          indexAtEnd = false;
        }
      }
      return { durationSec, indexAtEnd };
    },
  };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run server/media/probe.test.ts`
Expected: 5 passed.

- [ ] **Step 5: Commit**

```bash
git add server/media/probe.ts server/media/probe.test.ts
git -c commit.gpgsign=false commit -m "feat(media): ffprobe duration and moov-at-end detection"
```

---

### Task 14: `ScanService`

**Files:**
- Create: `server/scan/service.ts`
- Test: `server/scan/service.test.ts`

- [ ] **Step 1: Escrever o teste que falha**

`server/scan/service.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Probe } from '../media/probe';
import { openDb } from '../store/db';
import { getLibrary } from '../store/library';
import { ScanService } from './service';

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
  const mod = path.join(root, 'Curso Exemplo', 'Módulo 01');
  fs.mkdirSync(path.join(mod, 'Materiais'), { recursive: true });
  fs.writeFileSync(path.join(mod, 'M01V01 - Introdução.mp4'), 'video-1');
  fs.writeFileSync(path.join(mod, 'M01V02 - Segunda.mp4'), 'video-22');
  fs.writeFileSync(path.join(mod, 'Materiais', 'M01V01 Notas.pdf'), 'pdf');
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

const probeOf = (result: { durationSec: number | null; indexAtEnd: boolean }): Probe => ({
  probe: async () => result,
});

describe('ScanService', () => {
  it('varre, grava e reporta o resultado', async () => {
    const db = openDb(':memory:');
    const service = new ScanService({ root, db, probe: probeOf({ durationSec: 100, indexAtEnd: false }) });
    const result = await service.run();
    expect(result.courses).toBe(1);
    expect(result.newCourses).toBe(1);
    expect(result.warnings).toEqual([]);
    expect(result.info[0]).toMatch(/Curso Exemplo: bitrate médio/);
    expect(getLibrary(db)[0].totalLessons).toBe(2);
    expect(service.getStatus().running).toBe(false);
    expect(service.getStatus().result).toEqual(result);
  });

  it('não repete a sondagem em uma segunda varredura', async () => {
    const db = openDb(':memory:');
    let calls = 0;
    const probe: Probe = {
      probe: async () => {
        calls += 1;
        return { durationSec: 50, indexAtEnd: false };
      },
    };
    const service = new ScanService({ root, db, probe });
    await service.run();
    expect(calls).toBe(2);
    const again = await service.run();
    expect(calls).toBe(2);
    expect(again.newCourses).toBe(0);
  });

  it('avisa sobre índice no fim e aulas sem duração', async () => {
    const db = openDb(':memory:');
    const a = await new ScanService({ root, db, probe: probeOf({ durationSec: 10, indexAtEnd: true }) }).run();
    expect(a.warnings.join('\n')).toMatch(/Curso Exemplo: 2 aula\(s\) com índice \(moov\) no fim/);

    const db2 = openDb(':memory:');
    const b = await new ScanService({ root, db: db2, probe: probeOf({ durationSec: null, indexAtEnd: false }) }).run();
    expect(b.warnings.join('\n')).toMatch(/Curso Exemplo: 2 aula\(s\) sem duração medida/);
  });

  it('marca como ausente o curso cuja pasta sumiu', async () => {
    const db = openDb(':memory:');
    const service = new ScanService({ root, db, probe: probeOf({ durationSec: 1, indexAtEnd: false }) });
    await service.run();
    fs.rmSync(path.join(root, 'Curso Exemplo'), { recursive: true });
    await service.run();
    expect(getLibrary(db)[0].missing).toBe(true);
  });

  it('duas chamadas simultâneas compartilham a mesma varredura', async () => {
    const db = openDb(':memory:');
    const service = new ScanService({ root, db, probe: probeOf({ durationSec: 1, indexAtEnd: false }) });
    const a = service.run();
    const b = service.run();
    expect(a).toBe(b);
    expect(service.getStatus().running).toBe(true);
    await a;
  });

  it('registra o erro e relança quando a raiz não existe', async () => {
    const db = openDb(':memory:');
    const service = new ScanService({
      root: path.join(root, 'nao-existe'),
      db,
      probe: probeOf({ durationSec: 1, indexAtEnd: false }),
    });
    await expect(service.run()).rejects.toThrow();
    expect(service.getStatus().running).toBe(false);
    expect(service.getStatus().error).toBeTruthy();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run server/scan`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`server/scan/service.ts`:

```ts
import path from 'node:path';
import type { ScanResultDto, ScanStatusDto } from '../../shared/dto';
import { fingerprint } from '../identity/fingerprint';
import type { Probe } from '../media/probe';
import { buildCourse } from '../scanner/build';
import { flattenCourse } from '../scanner/flatten';
import type { ScannedCourse } from '../scanner/types';
import { listCourseDirs, walkDir } from '../scanner/walk';
import { applyScan } from '../store/apply-scan';
import {
  bitrateStats,
  getOverrides,
  knownFiles,
  lessonWarningCounts,
  markCoursesMissing,
  setLessonProbe,
} from '../store/courses';
import type { Db } from '../store/db';

interface Deps {
  root: string;
  db: Db;
  probe: Probe;
  now?: () => number;
}

export class ScanService {
  private status: ScanStatusDto = { running: false, startedAt: null, finishedAt: null, error: null, result: null };
  private current: Promise<ScanResultDto> | null = null;

  constructor(private readonly deps: Deps) {}

  getStatus(): ScanStatusDto {
    return { ...this.status };
  }

  /** Se já houver uma varredura em andamento, devolve a mesma promessa. */
  run(): Promise<ScanResultDto> {
    if (this.current) return this.current;
    const now = this.deps.now ?? Date.now;
    this.status = { running: true, startedAt: now(), finishedAt: null, error: null, result: this.status.result };
    this.current = this.scanAll()
      .then((result) => {
        this.status = { running: false, startedAt: this.status.startedAt, finishedAt: now(), error: null, result };
        return result;
      })
      .catch((err: unknown) => {
        this.status = {
          ...this.status,
          running: false,
          finishedAt: now(),
          error: err instanceof Error ? err.message : String(err),
        };
        throw err;
      })
      .finally(() => {
        this.current = null;
      });
    return this.current;
  }

  private async scanAll(): Promise<ScanResultDto> {
    const { root, db, probe } = this.deps;
    const now = this.deps.now ?? Date.now;
    const dirs = await listCourseDirs(root);
    const warnings: string[] = [];
    const info: string[] = [];
    let newCourses = 0;

    for (const dir of dirs) {
      const abs = path.join(root, dir);
      const nodes = await walkDir(abs);
      const course = buildCourse(dir, nodes, getOverrides(db, dir));
      warnings.push(...course.warnings.map((w) => `${dir}: ${w}`));

      const fingerprints = await this.fingerprints(abs, dir, course, warnings);
      const applied = applyScan(db, { dirName: dir, course, fingerprints, now: now() });
      if (applied.isNew) newCourses += 1;

      for (const lesson of applied.lessonsToProbe) {
        const result = await probe.probe(path.join(abs, lesson.relPath));
        const bitrate =
          result.durationSec && result.durationSec > 0 ? Math.round((lesson.size * 8) / result.durationSec) : null;
        setLessonProbe(db, lesson.id, result.durationSec, bitrate, result.indexAtEnd ? ['indice_no_fim'] : []);
      }

      const counts = lessonWarningCounts(db, applied.courseId);
      if (counts.indexAtEnd > 0) {
        warnings.push(`${dir}: ${counts.indexAtEnd} aula(s) com índice (moov) no fim do arquivo; o início pode demorar`);
      }
      if (counts.noDuration > 0) {
        warnings.push(`${dir}: ${counts.noDuration} aula(s) sem duração medida (ffprobe indisponível ou falhou)`);
      }
      const stats = bitrateStats(db, applied.courseId);
      if (stats) info.push(`${dir}: bitrate médio ${stats.avgKbps} kbps, máximo ${stats.maxKbps} kbps`);
    }

    markCoursesMissing(db, dirs);
    return { courses: dirs.length, newCourses, warnings, info };
  }

  private async fingerprints(
    abs: string,
    dir: string,
    course: ScannedCourse,
    warnings: string[],
  ): Promise<Map<string, string>> {
    const known = knownFiles(this.deps.db, dir);
    const flat = flattenCourse(course);
    const out = new Map<string, string>();
    for (const file of [...flat.lessons, ...flat.attachments]) {
      const cached = known.get(file.path);
      if (cached && cached.size === file.size && !cached.fingerprint.startsWith('unreadable:')) {
        out.set(file.path, cached.fingerprint);
        continue;
      }
      try {
        out.set(file.path, await fingerprint(path.join(abs, file.path)));
      } catch {
        out.set(file.path, `unreadable:${file.path}`);
        warnings.push(`${dir}: arquivo ilegível: ${file.path}`);
      }
    }
    return out;
  }
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run server/scan`
Expected: 6 passed.

- [ ] **Step 5: Commit**

```bash
git add server/scan
git -c commit.gpgsign=false commit -m "feat(scan): orchestrate walk, fingerprint, store and probe"
```

---

### Task 15: API (Fastify) e inicialização

**Files:**
- Create: `server/app.ts`, `server/main.ts`
- Test: `server/app.test.ts`

- [ ] **Step 1: Escrever o teste de integração que falha**

`server/app.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { CourseTreeDto, LessonDetailDto, LibraryCourseDto, ProgressDto } from '../shared/dto';
import { buildApp } from './app';
import { ScanService } from './scan/service';
import { openDb } from './store/db';

let root: string;
let app: FastifyInstance;
let scan: ScanService;

const mod = () => path.join(root, 'Curso Exemplo', 'Módulo 01');

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'app-'));
  fs.mkdirSync(path.join(mod(), 'Materiais do Módulo 01'), { recursive: true });
  fs.writeFileSync(path.join(mod(), 'M01V01 - Introdução.mp4'), '0123456789');
  fs.writeFileSync(path.join(mod(), 'M01V02 - Segunda aula.mp4'), 'abcdefghijklmnop');
  fs.writeFileSync(path.join(mod(), 'Materiais do Módulo 01', 'M01V02 Roteiro.pdf'), '%PDF-fake');
  fs.writeFileSync(path.join(mod(), 'Materiais do Módulo 01', 'Faixa.mp3'), 'ID3fake');
  fs.writeFileSync(path.join(mod(), 'Materiais do Módulo 01', 'Pacote.apkg'), 'apkg');

  const db = openDb(':memory:');
  scan = new ScanService({ root, db, probe: { probe: async () => ({ durationSec: 100, indexAtEnd: false }) } });
  app = await buildApp({ db, scan, coursesRoot: root });
  await scan.run();
});
afterEach(async () => {
  await app.close();
  fs.rmSync(root, { recursive: true, force: true });
});

const json = async <T>(url: string): Promise<T> => (await app.inject({ method: 'GET', url })).json() as T;

describe('API', () => {
  it('lista a biblioteca e a árvore do curso', async () => {
    const lib = await json<LibraryCourseDto[]>('/api/library');
    expect(lib).toHaveLength(1);
    expect(lib[0]).toMatchObject({ name: 'Curso Exemplo', status: 'novo', percent: 0, totalLessons: 2 });
    const tree = await json<CourseTreeDto>(`/api/courses/${lib[0].id}`);
    expect(tree.root.groups[0].lessons.map((l) => l.title)).toEqual(['Introdução', 'Segunda aula']);
    expect((await app.inject({ method: 'GET', url: '/api/courses/999' })).statusCode).toBe(404);
  });

  it('serve vídeo com Range e rejeita ids inválidos', async () => {
    const full = await app.inject({ method: 'GET', url: '/media/1' });
    expect(full.statusCode).toBe(200);
    expect(full.body).toBe('0123456789');

    const part = await app.inject({ method: 'GET', url: '/media/1', headers: { range: 'bytes=2-5' } });
    expect(part.statusCode).toBe(206);
    expect(part.body).toBe('2345');
    expect(part.headers['content-range']).toBe('bytes 2-5/10');

    expect((await app.inject({ method: 'GET', url: '/media/1', headers: { range: 'bytes=99-' } })).statusCode).toBe(416);
    expect((await app.inject({ method: 'GET', url: '/media/999' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/media/abc' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/media/..%2F..%2Fsegredo' })).statusCode).toBe(404);
  });

  it('serve anexos com o tipo e a disposição certos', async () => {
    const lesson = await json<LessonDetailDto>('/api/lessons/2');
    expect(lesson.attachments.map((a) => a.name)).toEqual(['M01V02 Roteiro.pdf']);
    const pdf = await app.inject({ method: 'GET', url: `/files/${lesson.attachments[0].id}` });
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(String(pdf.headers['content-disposition'])).toMatch(/^inline;/);

    const groupAtt = Object.fromEntries(lesson.groupAttachments.map((a) => [a.name, a]));
    const mp3 = await app.inject({ method: 'GET', url: `/files/${groupAtt['Faixa.mp3'].id}`, headers: { range: 'bytes=0-2' } });
    expect(mp3.statusCode).toBe(206);
    expect(mp3.headers['content-type']).toBe('audio/mpeg');
    const apkg = await app.inject({ method: 'GET', url: `/files/${groupAtt['Pacote.apkg'].id}` });
    expect(String(apkg.headers['content-disposition'])).toMatch(/^attachment;/);
    expect((await app.inject({ method: 'GET', url: '/files/999' })).statusCode).toBe(404);
  });

  it('grava progresso, conclui automaticamente e atualiza a biblioteca', async () => {
    const put = await app.inject({ method: 'PUT', url: '/api/progress/1', payload: { positionSec: 95, durationSec: 100 } });
    expect(put.statusCode).toBe(200);
    expect(put.json<ProgressDto>().completed).toBe(true);
    const lib = await json<LibraryCourseDto[]>('/api/library');
    expect(lib[0].percent).toBe(50);
    expect(lib[0].continueLessonId).toBe(1);

    const manual = await app.inject({
      method: 'PUT',
      url: '/api/progress/1',
      payload: { positionSec: 95, durationSec: 100, completed: false },
    });
    expect(manual.json<ProgressDto>().completed).toBe(false);
  });

  it('valida o corpo do progresso e a aula', async () => {
    const bad = await app.inject({ method: 'PUT', url: '/api/progress/1', payload: { positionSec: 'x', durationSec: 1 } });
    expect(bad.statusCode).toBe(400);
    const neg = await app.inject({ method: 'PUT', url: '/api/progress/1', payload: { positionSec: -1, durationSec: 1 } });
    expect(neg.statusCode).toBe(400);
    const none = await app.inject({ method: 'PUT', url: '/api/progress/999', payload: { positionSec: 1, durationSec: 1 } });
    expect(none.statusCode).toBe(404);
  });

  it('mantém o progresso quando um arquivo é renomeado e a pasta é atualizada', async () => {
    await app.inject({ method: 'PUT', url: '/api/progress/1', payload: { positionSec: 20, durationSec: 100, completed: true } });
    fs.renameSync(path.join(mod(), 'M01V01 - Introdução.mp4'), path.join(mod(), 'M01V01 - Abertura.mp4'));

    const started = await app.inject({ method: 'POST', url: '/api/scan' });
    expect(started.statusCode).toBe(202);
    await scan.run();

    const lesson = await json<LessonDetailDto>('/api/lessons/1');
    expect(lesson.title).toBe('Abertura');
    expect(lesson.completed).toBe(true);
    expect((await json<LibraryCourseDto[]>('/api/library'))[0].totalLessons).toBe(2);
  });

  it('confirma o curso novo e expõe o estado da varredura', async () => {
    const [course] = await json<LibraryCourseDto[]>('/api/library');
    expect((await app.inject({ method: 'POST', url: `/api/courses/${course.id}/confirm` })).statusCode).toBe(200);
    expect((await json<LibraryCourseDto[]>('/api/library'))[0].status).toBe('confirmado');
    expect((await app.inject({ method: 'POST', url: '/api/courses/999/confirm' })).statusCode).toBe(404);

    const status = await json<{ running: boolean; result: { courses: number } | null }>('/api/scan');
    expect(status.running).toBe(false);
    expect(status.result?.courses).toBe(1);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run server/app.test.ts`
Expected: FAIL (`./app` não existe).

- [ ] **Step 3: Implementar `app.ts`**

`server/app.ts`:

```ts
import fs from 'node:fs';
import Fastify, { type FastifyInstance, type FastifyReply } from 'fastify';
import fastifyStatic from '@fastify/static';
import type { SaveProgressBody } from '../shared/dto';
import { buildFileResponse } from './media/file-response';
import { contentTypeFor, dispositionFor } from './media/mime';
import { resolveSafe } from './media/paths';
import type { ScanService } from './scan/service';
import { confirmCourse } from './store/courses';
import type { Db } from './store/db';
import { getAttachmentFile, getCourseTree, getLessonDetail, getLessonFile, getLibrary } from './store/library';
import { saveProgress } from './store/progress';

export interface AppDeps {
  db: Db;
  scan: ScanService;
  coursesRoot: string;
  webDist?: string;
  logFile?: string;
}

const idParam = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

function parseProgressBody(raw: unknown): SaveProgressBody | null {
  if (raw === null || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const ok = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  if (!ok(o.positionSec) || !ok(o.durationSec)) return null;
  if (o.completed !== undefined && typeof o.completed !== 'boolean') return null;
  return { positionSec: o.positionSec, durationSec: o.durationSec, completed: o.completed };
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { db, scan, coursesRoot, webDist, logFile } = deps;
  const app = Fastify({ logger: logFile ? { level: 'info', file: logFile } : false });

  const safeAbs = (dirName: string, relPath: string): string | null => {
    try {
      return resolveSafe(coursesRoot, dirName, relPath);
    } catch {
      return null;
    }
  };

  const serve = async (
    reply: FastifyReply,
    rangeHeader: string | undefined,
    abs: string | null,
    opts: { contentType: string; disposition?: string },
  ) => {
    if (!abs) return reply.code(404).send({ error: 'arquivo não encontrado' });
    const r = await buildFileResponse(rangeHeader, abs, opts);
    reply.code(r.status).headers(r.headers);
    return reply.send(r.body);
  };

  app.get('/api/library', async () => getLibrary(db));

  app.get('/api/courses/:id', async (req, reply) => {
    const id = idParam((req.params as { id: string }).id);
    const tree = id ? getCourseTree(db, id) : null;
    if (!tree) return reply.code(404).send({ error: 'curso não encontrado' });
    return tree;
  });

  app.post('/api/courses/:id/confirm', async (req, reply) => {
    const id = idParam((req.params as { id: string }).id);
    if (!id || !confirmCourse(db, id)) return reply.code(404).send({ error: 'curso não encontrado' });
    return { ok: true };
  });

  app.get('/api/lessons/:id', async (req, reply) => {
    const id = idParam((req.params as { id: string }).id);
    const lesson = id ? getLessonDetail(db, id) : null;
    if (!lesson) return reply.code(404).send({ error: 'aula não encontrada' });
    return lesson;
  });

  app.put('/api/progress/:lessonId', async (req, reply) => {
    const id = idParam((req.params as { lessonId: string }).lessonId);
    if (!id || !getLessonFile(db, id)) return reply.code(404).send({ error: 'aula não encontrada' });
    const body = parseProgressBody(req.body);
    if (!body) return reply.code(400).send({ error: 'corpo inválido' });
    return saveProgress(db, id, body, Date.now());
  });

  app.post('/api/scan', async (_req, reply) => {
    scan.run().catch(() => undefined); // o erro fica registrado em GET /api/scan
    return reply.code(202).send({ started: true });
  });
  app.get('/api/scan', async () => scan.getStatus());

  app.get('/media/:id', async (req, reply) => {
    const id = idParam((req.params as { id: string }).id);
    const file = id ? getLessonFile(db, id) : null;
    if (!file) return reply.code(404).send({ error: 'aula não encontrada' });
    return serve(reply, req.headers.range, safeAbs(file.dirName, file.relPath), {
      contentType: contentTypeFor(file.relPath),
    });
  });

  app.get('/files/:id', async (req, reply) => {
    const id = idParam((req.params as { id: string }).id);
    const file = id ? getAttachmentFile(db, id) : null;
    if (!file) return reply.code(404).send({ error: 'anexo não encontrado' });
    return serve(reply, req.headers.range, safeAbs(file.dirName, file.relPath), {
      contentType: contentTypeFor(file.name),
      disposition: dispositionFor(file.name, file.kind),
    });
  });

  if (webDist && fs.existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !/^\/(api|media|files)\//.test(req.url)) return reply.sendFile('index.html');
      return reply.code(404).send({ error: 'não encontrado' });
    });
  }

  return app;
}
```

- [ ] **Step 4: Implementar `main.ts`**

`server/main.ts`:

```ts
import fs from 'node:fs';
import path from 'node:path';
import { buildApp } from './app';
import { loadConfig } from './config';
import { createFfprobe } from './media/probe';
import { ScanService } from './scan/service';
import { openDb } from './store/db';

const config = loadConfig();
fs.mkdirSync(config.dataDir, { recursive: true });

const db = openDb(path.join(config.dataDir, 'estudos.sqlite'));
const scan = new ScanService({ root: config.coursesRoot, db, probe: createFfprobe(config.ffprobePath) });
const app = await buildApp({
  db,
  scan,
  coursesRoot: config.coursesRoot,
  webDist: config.webDist,
  logFile: path.join(config.dataDir, 'servidor.log'),
});

await app.listen({ port: config.port, host: config.host });
console.log(`Servidor em http://${config.host}:${config.port}`);

scan
  .run()
  .then((r) => app.log.info({ scan: r }, 'varredura inicial concluída'))
  .catch((err) => app.log.error({ err }, 'falha na varredura inicial'));
```

- [ ] **Step 5: Rodar e ver passar; rodar toda a suíte e o typecheck do servidor**

Run: `npx vitest run server/app.test.ts`
Expected: 6 passed.

Run: `npx vitest run`
Expected: toda a suíte do servidor passa.

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: sem erros. Se aparecer erro de tipo em `reply.headers(...)` ou em retorno de handler, ajuste a assinatura mantendo o comportamento (os testes definem o contrato).

- [ ] **Step 6: Commit**

```bash
git add server/app.ts server/main.ts server/app.test.ts
git -c commit.gpgsign=false commit -m "feat(api): fastify routes, streaming and server bootstrap"
```

---

### Task 16: CLI de ajustes por curso

**Files:**
- Create: `server/cli/ajustes.ts`

- [ ] **Step 1: Implementar o CLI**

`server/cli/ajustes.ts`:

```ts
import fs from 'node:fs';
import path from 'node:path';
import { parseOverrides } from '../scanner/overrides';
import { findCourseByDir, getOverrides, setOverrides } from '../store/courses';
import { openDb } from '../store/db';

const [dirName, file] = process.argv.slice(2);
if (!dirName) {
  console.error('Uso: npm run ajustes -- "<nome da pasta do curso>" [arquivo.json]');
  process.exit(1);
}

const dataDir = path.resolve(process.env.DATA_DIR ?? './data');
fs.mkdirSync(dataDir, { recursive: true });
const db = openDb(path.join(dataDir, 'estudos.sqlite'));

const course = findCourseByDir(db, dirName);
if (!course) {
  console.error(`Curso "${dirName}" ainda não foi varrido. Inicie o servidor uma vez e tente de novo.`);
  process.exit(1);
}

if (!file) {
  console.log(JSON.stringify(getOverrides(db, dirName), null, 2));
  process.exit(0);
}

try {
  const rules = parseOverrides(JSON.parse(fs.readFileSync(file, 'utf8')));
  setOverrides(db, course.id, rules);
  console.log('Ajustes salvos. Clique em "Atualizar" na interface para reaplicá-los.');
} catch (err) {
  console.error(`Ajustes inválidos: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
```

- [ ] **Step 2: Verificar que compila e que mostra o uso**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: sem erros.

Run: `node --import tsx server/cli/ajustes.ts`
Expected: imprime "Uso: npm run ajustes -- ..." e sai com código 1.

- [ ] **Step 3: Commit**

```bash
git add server/cli/ajustes.ts
git -c commit.gpgsign=false commit -m "feat(cli): per-course overrides command"
```

---

### Task 17: Esqueleto do front, API client e utilitários

**Files:**
- Create: `web/index.html`, `web/vite.config.ts`, `web/tsconfig.json`, `web/src/main.tsx`, `web/src/App.tsx`, `web/src/api.ts`, `web/src/format.ts`, `web/src/progressReporter.ts`, `web/src/styles.css`, `web/src/test-utils.tsx`
- Test: `web/src/format.test.ts`, `web/src/progressReporter.test.ts`

- [ ] **Step 1: Escrever os testes dos utilitários**

`web/src/format.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { formatDuration, formatSize } from './format';

describe('formatDuration', () => {
  it('formata minutos e horas', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3725)).toBe('1:02:05');
  });
});

describe('formatSize', () => {
  it('formata bytes, KB, MB e GB', () => {
    expect(formatSize(512)).toBe('512 B');
    expect(formatSize(1536)).toBe('1.5 KB');
    expect(formatSize(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatSize(3 * 1024 * 1024 * 1024)).toBe('3.0 GB');
  });
});
```

`web/src/progressReporter.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { createProgressReporter } from './progressReporter';

describe('createProgressReporter', () => {
  it('envia no máximo uma vez por intervalo', () => {
    let t = 0;
    const send = vi.fn();
    const r = createProgressReporter(send, 10_000, () => t);
    r.tick(1, 100);
    expect(send).not.toHaveBeenCalled();
    t = 9_999;
    r.tick(2, 100);
    expect(send).not.toHaveBeenCalled();
    t = 10_000;
    r.tick(3, 100);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenLastCalledWith(3, 100);
    t = 15_000;
    r.tick(4, 100);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('flush envia sempre e reinicia o intervalo', () => {
    let t = 0;
    const send = vi.fn();
    const r = createProgressReporter(send, 10_000, () => t);
    t = 3_000;
    r.flush(7, 100);
    expect(send).toHaveBeenCalledWith(7, 100);
    t = 12_999;
    r.tick(8, 100);
    expect(send).toHaveBeenCalledTimes(1);
    t = 13_000;
    r.tick(9, 100);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run web/src`
Expected: FAIL.

- [ ] **Step 3: Implementar os utilitários**

`web/src/format.ts`:

```ts
export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`;
}
```

`web/src/progressReporter.ts`:

```ts
export interface ProgressReporter {
  /** Chamado a cada `timeupdate`; só envia se já passou o intervalo. */
  tick(positionSec: number, durationSec: number): void;
  /** Envia agora (pausa, fim, aba escondida, desmontagem). */
  flush(positionSec: number, durationSec: number): void;
}

export function createProgressReporter(
  send: (positionSec: number, durationSec: number) => void,
  intervalMs: number,
  now: () => number,
): ProgressReporter {
  let lastSentAt = now();
  return {
    tick(positionSec, durationSec) {
      if (now() - lastSentAt >= intervalMs) {
        lastSentAt = now();
        send(positionSec, durationSec);
      }
    },
    flush(positionSec, durationSec) {
      lastSentAt = now();
      send(positionSec, durationSec);
    },
  };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run web/src`
Expected: 4 passed.

- [ ] **Step 5: Criar o esqueleto do Vite/React**

`web/index.html`:

```html
<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Estudos</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`web/vite.config.ts`:

```ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const target = 'http://127.0.0.1:3000';

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': target, '/media': target, '/files': target } },
});
```

`web/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["vitest/globals"]
  },
  "include": ["src", "../shared"]
}
```

`web/src/api.ts`:

```ts
import type {
  CourseTreeDto,
  LessonDetailDto,
  LibraryCourseDto,
  ProgressDto,
  SaveProgressBody,
  ScanStatusDto,
} from '../../shared/dto';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}

export const api = {
  library: () => request<LibraryCourseDto[]>('/api/library'),
  course: (id: number) => request<CourseTreeDto>(`/api/courses/${id}`),
  lesson: (id: number) => request<LessonDetailDto>(`/api/lessons/${id}`),
  saveProgress: (lessonId: number, body: SaveProgressBody) =>
    request<ProgressDto>(`/api/progress/${lessonId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    }),
  startScan: () => request<{ started: boolean }>('/api/scan', { method: 'POST' }),
  scanStatus: () => request<ScanStatusDto>('/api/scan'),
  confirm: (id: number) => request<{ ok: boolean }>(`/api/courses/${id}/confirm`, { method: 'POST' }),
};
```

`web/src/main.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import './styles.css';

const client = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } } });

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
```

`web/src/App.tsx` (as páginas são criadas nas próximas tarefas; este arquivo as importa, então só compila depois da Task 20):

```tsx
import { Link, Route, Routes } from 'react-router-dom';
import { CoursePage } from './pages/CoursePage';
import { LessonPage } from './pages/LessonPage';
import { LibraryPage } from './pages/LibraryPage';
import { ReviewPage } from './pages/ReviewPage';

export function App() {
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/">Estudos</Link>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<LibraryPage />} />
          <Route path="/curso/:id" element={<CoursePage />} />
          <Route path="/aula/:id" element={<LessonPage />} />
          <Route path="/revisao/:id" element={<ReviewPage />} />
          <Route path="*" element={<p>Página não encontrada.</p>} />
        </Routes>
      </main>
    </div>
  );
}
```

`web/src/test-utils.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';

/** Responde ao fetch por URL exata; devolve 404 para o resto. */
export function mockFetch(routes: Record<string, unknown>): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const body = routes[url];
      if (body === undefined) return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
      return { ok: true, status: 200, statusText: 'OK', json: async () => body };
    }),
  );
}

export function renderRoute(element: ReactElement, path: string, url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={path} element={element} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
```

`web/src/styles.css`:

```css
:root { font-family: system-ui, sans-serif; color: #1c1c1e; background: #f5f5f7; }
* { box-sizing: border-box; }
body { margin: 0; }
a { color: #0a58ca; }
.topbar { padding: 0.75rem 1rem; background: #1c1c1e; }
.topbar a { color: #fff; text-decoration: none; font-weight: 600; }
main { max-width: 1200px; margin: 0 auto; padding: 1rem; }
button { font: inherit; padding: 0.5rem 0.9rem; border-radius: 8px; border: 1px solid #c7c7cc; background: #fff; cursor: pointer; }
button:disabled { opacity: 0.6; cursor: default; }
.cards { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); padding: 0; list-style: none; }
.card { background: #fff; border-radius: 12px; padding: 1rem; display: flex; flex-direction: column; gap: 0.5rem; }
.card h2 { margin: 0; font-size: 1.1rem; }
.badge { align-self: flex-start; background: #ffd60a; color: #1c1c1e; border-radius: 999px; padding: 0.1rem 0.6rem; font-size: 0.8rem; text-decoration: none; }
.badge.warn { background: #ff453a; color: #fff; }
.muted { color: #6e6e73; font-size: 0.9rem; }
.bar { height: 6px; background: #e5e5ea; border-radius: 3px; overflow: hidden; }
.bar-fill { height: 100%; background: #30d158; }
.group > summary { cursor: pointer; font-weight: 600; padding: 0.4rem 0; }
.lessons { list-style: none; padding: 0; margin: 0.25rem 0; }
.lessons li { padding: 0.25rem 0; }
.lesson-link { display: flex; gap: 0.5rem; text-decoration: none; color: inherit; align-items: baseline; }
.lesson-link.current { font-weight: 700; }
.lesson-link .dur { margin-left: auto; color: #6e6e73; font-size: 0.85rem; }
.attachments ul { padding-left: 1rem; }
.attachments li { margin: 0.4rem 0; }
.attachments audio { display: block; width: 100%; max-width: 420px; }
.size { color: #6e6e73; font-size: 0.8rem; margin-left: 0.5rem; }
.lesson-layout { display: grid; gap: 1.5rem; grid-template-columns: 1fr; }
@media (min-width: 900px) { .lesson-layout { grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr); } }
.player video { width: 100%; max-height: 70vh; background: #000; border-radius: 8px; }
.lesson-nav { display: flex; gap: 0.75rem; flex-wrap: wrap; margin: 0.75rem 0; align-items: center; }
[role='alert'] { color: #b00020; }
```

- [ ] **Step 6: Commit**

```bash
git add web
git -c commit.gpgsign=false commit -m "feat(web): scaffold, api client, formatting and progress reporter"
```

---

### Task 18: Componentes (barra, anexos, grupos, player)

**Files:**
- Create: `web/src/components/ProgressBar.tsx`, `web/src/components/AttachmentList.tsx`, `web/src/components/GroupView.tsx`, `web/src/components/VideoPlayer.tsx`
- Test: `web/src/components/AttachmentList.test.tsx`, `web/src/components/GroupView.test.tsx`, `web/src/components/VideoPlayer.test.tsx`

- [ ] **Step 1: Escrever os testes**

`web/src/components/AttachmentList.test.tsx`:

```tsx
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AttachmentList } from './AttachmentList';

describe('AttachmentList', () => {
  it('não renderiza nada sem anexos', () => {
    const { container } = render(<AttachmentList title="Anexos" attachments={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('PDF abre em nova aba, áudio tem player e o resto baixa', () => {
    render(
      <AttachmentList
        title="Anexos"
        attachments={[
          { id: 1, name: 'Roteiro.pdf', kind: 'pdf', size: 2048 },
          { id: 2, name: 'Faixa.mp3', kind: 'audio', size: 1024 },
          { id: 3, name: 'Pacote.apkg', kind: 'arquivo', size: 5 * 1024 * 1024 },
        ]}
      />,
    );
    const pdf = screen.getByRole('link', { name: 'Roteiro.pdf' });
    expect(pdf).toHaveAttribute('href', '/files/1');
    expect(pdf).toHaveAttribute('target', '_blank');
    const file = screen.getByRole('link', { name: 'Pacote.apkg' });
    expect(file).toHaveAttribute('href', '/files/3');
    expect(file).toHaveAttribute('download');
    const audio = document.querySelector('audio');
    expect(audio).toHaveAttribute('src', '/files/2');
    expect(screen.getByText('Faixa.mp3')).toBeInTheDocument();
  });
});
```

`web/src/components/GroupView.test.tsx`:

```tsx
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { TreeGroupDto } from '../../../shared/dto';
import { GroupView } from './GroupView';

const lesson = (id: number, over: Partial<TreeGroupDto['lessons'][number]> = {}) => ({
  id,
  title: `Aula ${id}`,
  durationSec: 600,
  positionSec: 0,
  completed: false,
  missing: false,
  warnings: [],
  ...over,
});

const root: TreeGroupDto = {
  id: 1,
  name: 'Curso',
  kind: 'normal',
  lessons: [],
  attachments: [],
  groups: [
    {
      id: 2,
      name: 'Módulo 01',
      kind: 'normal',
      lessons: [lesson(1, { completed: true }), lesson(2, { positionSec: 300 }), lesson(3, { missing: true })],
      attachments: [{ id: 9, name: 'Pacote.apkg', kind: 'arquivo', size: 10 }],
      groups: [],
    },
    { id: 3, name: 'Semana 1', kind: 'so_anexos', lessons: [], attachments: [], groups: [] },
  ],
};

describe('GroupView', () => {
  it('mostra o estado de cada aula e os materiais do grupo', () => {
    render(
      <MemoryRouter>
        <GroupView group={root} />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('concluída')).toBeInTheDocument();
    expect(screen.getByLabelText('não iniciada')).toBeInTheDocument();
    expect(screen.getByLabelText('ausente')).toBeInTheDocument();
    expect(screen.getByText('arquivo ausente')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Aula 2/ })).toHaveAttribute('href', '/aula/2');
    expect(screen.getByRole('link', { name: 'Pacote.apkg' })).toBeInTheDocument();
    expect(screen.getByText(/Semana 1/)).toHaveTextContent('só materiais');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  });
});
```

`web/src/components/VideoPlayer.test.tsx`:

```tsx
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VideoPlayer } from './VideoPlayer';

function setup(startAt: number) {
  const onProgress = vi.fn();
  render(<VideoPlayer src="/media/1" startAt={startAt} onProgress={onProgress} />);
  const video = document.querySelector('video') as HTMLVideoElement;
  Object.defineProperty(video, 'currentTime', { writable: true, value: 0 });
  Object.defineProperty(video, 'duration', { writable: true, value: 600 });
  Object.defineProperty(video, 'playbackRate', { writable: true, value: 1 });
  return { video, onProgress };
}

describe('VideoPlayer', () => {
  it('retoma 3 segundos antes do ponto salvo', () => {
    const { video } = setup(100);
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(97);
  });

  it('não vai para tempo negativo', () => {
    const { video } = setup(2);
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(0);
  });

  it('não mexe no ponto quando não há progresso salvo', () => {
    const { video } = setup(0);
    video.currentTime = 5;
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(5);
  });

  it('envia o progresso ao pausar e ao terminar', () => {
    const { video, onProgress } = setup(100);
    fireEvent.loadedMetadata(video);
    fireEvent.pause(video);
    expect(onProgress).toHaveBeenCalledWith(97, 600);
    fireEvent.ended(video);
    expect(onProgress).toHaveBeenCalledTimes(2);
  });

  it('muda a velocidade de reprodução', () => {
    const { video } = setup(0);
    fireEvent.change(screen.getByLabelText(/Velocidade/), { target: { value: '1.5' } });
    expect(video.playbackRate).toBe(1.5);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run web/src/components`
Expected: FAIL.

- [ ] **Step 3: Implementar os componentes**

`web/src/components/ProgressBar.tsx`:

```tsx
export function ProgressBar({ percent, label }: { percent: number; label?: string }) {
  return (
    <div className="bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Progresso'}>
      <div className="bar-fill" style={{ width: `${percent}%` }} />
    </div>
  );
}
```

`web/src/components/AttachmentList.tsx`:

```tsx
import type { TreeAttachmentDto } from '../../../shared/dto';
import { formatSize } from '../format';

export function AttachmentList({ attachments, title }: { attachments: TreeAttachmentDto[]; title: string }) {
  if (attachments.length === 0) return null;
  return (
    <section className="attachments">
      <h3>{title}</h3>
      <ul>
        {attachments.map((a) => (
          <li key={a.id}>
            {a.kind === 'audio' ? (
              <>
                <span>{a.name}</span>
                <audio controls preload="none" src={`/files/${a.id}`} />
              </>
            ) : a.kind === 'pdf' ? (
              <a href={`/files/${a.id}`} target="_blank" rel="noopener noreferrer">
                {a.name}
              </a>
            ) : (
              <a href={`/files/${a.id}`} download>
                {a.name}
              </a>
            )}
            <span className="size">{formatSize(a.size)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
```

`web/src/components/GroupView.tsx`:

```tsx
import { Link } from 'react-router-dom';
import type { TreeGroupDto, TreeLessonDto } from '../../../shared/dto';
import { formatDuration } from '../format';
import { AttachmentList } from './AttachmentList';
import { ProgressBar } from './ProgressBar';

function containsLesson(group: TreeGroupDto, lessonId: number): boolean {
  return group.lessons.some((l) => l.id === lessonId) || group.groups.some((g) => containsLesson(g, lessonId));
}

function stateOf(l: TreeLessonDto): { icon: string; label: string } {
  if (l.missing) return { icon: '⚠', label: 'ausente' };
  if (l.completed) return { icon: '✓', label: 'concluída' };
  return { icon: '○', label: 'não iniciada' };
}

function LessonRow({ lesson, current }: { lesson: TreeLessonDto; current: boolean }) {
  const state = stateOf(lesson);
  const partial =
    !lesson.completed && !lesson.missing && lesson.positionSec > 0 && lesson.durationSec
      ? Math.min(100, Math.round((lesson.positionSec * 100) / lesson.durationSec))
      : null;
  return (
    <li>
      <Link to={`/aula/${lesson.id}`} className={`lesson-link${current ? ' current' : ''}`}>
        <span aria-label={state.label}>{state.icon}</span>
        <span>{lesson.title}</span>
        {lesson.durationSec ? <span className="dur">{formatDuration(lesson.durationSec)}</span> : null}
      </Link>
      {lesson.missing ? <span className="muted">arquivo ausente</span> : null}
      {partial !== null ? <ProgressBar percent={partial} label={`Progresso de ${lesson.title}`} /> : null}
    </li>
  );
}

export function GroupView({
  group,
  currentLessonId,
  depth = 0,
}: {
  group: TreeGroupDto;
  currentLessonId?: number;
  depth?: number;
}) {
  const body = (
    <>
      {group.lessons.length > 0 && (
        <ul className="lessons">
          {group.lessons.map((l) => (
            <LessonRow key={l.id} lesson={l} current={l.id === currentLessonId} />
          ))}
        </ul>
      )}
      <AttachmentList attachments={group.attachments} title="Materiais" />
      {group.groups.map((g) => (
        <GroupView key={g.id} group={g} currentLessonId={currentLessonId} depth={depth + 1} />
      ))}
    </>
  );
  if (depth === 0) return <div className="group">{body}</div>;
  const open = currentLessonId === undefined ? depth <= 1 : containsLesson(group, currentLessonId);
  return (
    <details className="group" open={open}>
      <summary>
        {group.name}
        {group.kind === 'so_anexos' ? ' — só materiais' : ''}
      </summary>
      {body}
    </details>
  );
}
```

`web/src/components/VideoPlayer.tsx`:

```tsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { createProgressReporter } from '../progressReporter';

const RATES = [1, 1.25, 1.5, 1.75, 2];

interface Props {
  src: string;
  /** Ponto salvo, em segundos; 0 se não houver. */
  startAt: number;
  onProgress: (positionSec: number, durationSec: number) => void;
}

export function VideoPlayer({ src, startAt, onProgress }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const latest = useRef(onProgress);
  latest.current = onProgress;
  const [rate, setRate] = useState(1);

  const reporter = useMemo(() => createProgressReporter((p, d) => latest.current(p, d), 10_000, () => Date.now()), []);

  useEffect(() => {
    const video = ref.current;
    const flush = () => {
      if (video && Number.isFinite(video.duration) && video.duration > 0) reporter.flush(video.currentTime, video.duration);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [reporter]);

  const flushFromEvent = (v: HTMLVideoElement) => {
    if (Number.isFinite(v.duration) && v.duration > 0) reporter.flush(v.currentTime, v.duration);
  };

  return (
    <div className="player">
      <video
        ref={ref}
        src={src}
        controls
        playsInline
        preload="metadata"
        onLoadedMetadata={(e) => {
          if (startAt > 0) e.currentTarget.currentTime = Math.max(0, startAt - 3);
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (Number.isFinite(v.duration) && v.duration > 0) reporter.tick(v.currentTime, v.duration);
        }}
        onPause={(e) => flushFromEvent(e.currentTarget)}
        onEnded={(e) => flushFromEvent(e.currentTarget)}
      />
      <label className="speed">
        Velocidade{' '}
        <select
          value={rate}
          onChange={(e) => {
            const next = Number(e.target.value);
            setRate(next);
            if (ref.current) ref.current.playbackRate = next;
          }}
        >
          {RATES.map((r) => (
            <option key={r} value={r}>
              {r}x
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run web/src/components`
Expected: todos passam. Se `getByLabelText(/Velocidade/)` não achar o `select`, confirme que o `<label>` envolve o `<select>` como acima.

- [ ] **Step 5: Commit**

```bash
git add web/src/components
git -c commit.gpgsign=false commit -m "feat(web): progress bar, attachments, group tree and video player"
```

---

### Task 19: Páginas Biblioteca, Curso e Revisão

**Files:**
- Create: `web/src/pages/LibraryPage.tsx`, `web/src/pages/CoursePage.tsx`, `web/src/pages/ReviewPage.tsx`
- Test: `web/src/pages/LibraryPage.test.tsx`, `web/src/pages/CoursePage.test.tsx`

- [ ] **Step 1: Escrever os testes**

`web/src/pages/LibraryPage.test.tsx`:

```tsx
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderRoute } from '../test-utils';
import { LibraryPage } from './LibraryPage';

const idle = { running: false, startedAt: null, finishedAt: null, error: null, result: null };

describe('LibraryPage', () => {
  it('mostra cursos com % e o botão Continuar', async () => {
    mockFetch({
      '/api/library': [
        { id: 1, name: 'Curso Exemplo', status: 'confirmado', missing: false, percent: 42, totalLessons: 10, completedLessons: 4, continueLessonId: 7 },
        { id: 2, name: 'Curso Novo', status: 'novo', missing: false, percent: 0, totalLessons: 3, completedLessons: 0, continueLessonId: 9 },
      ],
      '/api/scan': idle,
    });
    renderRoute(<LibraryPage />, '/', '/');
    expect(await screen.findByText('Curso Exemplo')).toBeInTheDocument();
    expect(screen.getByText('42%')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Continuar' });
    expect(links[0]).toHaveAttribute('href', '/aula/7');
    expect(screen.getByRole('link', { name: 'Novo' })).toHaveAttribute('href', '/revisao/2');
    expect(screen.getByRole('button', { name: 'Atualizar' })).toBeEnabled();
  });

  it('mostra avisos e informações da última varredura', async () => {
    mockFetch({
      '/api/library': [],
      '/api/scan': {
        ...idle,
        finishedAt: 1,
        result: { courses: 0, newCourses: 0, warnings: ['Curso X: 2 aula(s) sem duração medida'], info: ['Curso X: bitrate médio 900 kbps, máximo 1500 kbps'] },
      },
    });
    renderRoute(<LibraryPage />, '/', '/');
    expect(await screen.findByText(/sem duração medida/)).toBeInTheDocument();
    expect(screen.getByText(/bitrate médio 900 kbps/)).toBeInTheDocument();
  });

  it('desabilita o botão enquanto varre', async () => {
    mockFetch({ '/api/library': [], '/api/scan': { ...idle, running: true, startedAt: 1 } });
    renderRoute(<LibraryPage />, '/', '/');
    expect(await screen.findByRole('button', { name: 'Atualizando…' })).toBeDisabled();
  });
});
```

`web/src/pages/CoursePage.test.tsx`:

```tsx
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderRoute } from '../test-utils';
import { CoursePage } from './CoursePage';

describe('CoursePage', () => {
  it('mostra a % do curso e as aulas', async () => {
    mockFetch({
      '/api/courses/5': {
        id: 5,
        name: 'Curso Exemplo',
        status: 'confirmado',
        missing: false,
        percent: 50,
        totalLessons: 2,
        completedLessons: 1,
        warnings: [],
        root: {
          id: 1,
          name: 'Curso Exemplo',
          kind: 'normal',
          lessons: [
            { id: 1, title: 'Primeira', durationSec: 60, positionSec: 0, completed: true, missing: false, warnings: [] },
            { id: 2, title: 'Segunda', durationSec: 60, positionSec: 0, completed: false, missing: false, warnings: [] },
          ],
          attachments: [],
          groups: [],
        },
      },
    });
    renderRoute(<CoursePage />, '/curso/:id', '/curso/5');
    expect(await screen.findByRole('heading', { name: 'Curso Exemplo' })).toBeInTheDocument();
    expect(screen.getByText(/50% concluído \(1\/2 aulas\)/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Segunda/ })).toHaveAttribute('href', '/aula/2');
  });

  it('mostra erro quando o curso não carrega', async () => {
    mockFetch({});
    renderRoute(<CoursePage />, '/curso/:id', '/curso/5');
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar o curso.');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run web/src/pages`
Expected: FAIL.

- [ ] **Step 3: Implementar as páginas**

`web/src/pages/LibraryPage.tsx`:

```tsx
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { ProgressBar } from '../components/ProgressBar';

export function LibraryPage() {
  const qc = useQueryClient();
  const library = useQuery({ queryKey: ['library'], queryFn: api.library });
  const scan = useQuery({
    queryKey: ['scan'],
    queryFn: api.scanStatus,
    refetchInterval: (query) => (query.state.data?.running ? 1500 : false),
  });
  const start = useMutation({
    mutationFn: api.startScan,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['scan'] }),
  });

  const running = scan.data?.running ?? false;
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !running) void qc.invalidateQueries({ queryKey: ['library'] });
    wasRunning.current = running;
  }, [running, qc]);

  const result = scan.data?.result;
  return (
    <section>
      <header className="lesson-nav">
        <h1>Cursos</h1>
        <button type="button" disabled={running || start.isPending} onClick={() => start.mutate()}>
          {running ? 'Atualizando…' : 'Atualizar'}
        </button>
      </header>
      {scan.data?.error ? <p role="alert">Falha na varredura: {scan.data.error}</p> : null}
      {result?.warnings.map((w) => (
        <p key={w} role="status">⚠ {w}</p>
      ))}
      {result?.info.map((i) => (
        <p key={i} className="muted">{i}</p>
      ))}
      {library.isPending ? <p>Carregando…</p> : null}
      {library.isError ? <p role="alert">Não foi possível carregar a biblioteca.</p> : null}
      {library.data?.length === 0 ? <p>Nenhum curso encontrado na pasta configurada.</p> : null}
      <ul className="cards">
        {library.data?.map((c) => (
          <li key={c.id} className="card">
            <h2>{c.name}</h2>
            {c.status === 'novo' ? (
              <Link to={`/revisao/${c.id}`} className="badge">Novo</Link>
            ) : null}
            {c.missing ? <span className="badge warn">pasta ausente</span> : null}
            <ProgressBar percent={c.percent} label={`Progresso de ${c.name}`} />
            <span>{c.percent}%</span>
            <span className="muted">
              {c.completedLessons}/{c.totalLessons} aulas
            </span>
            <Link to={`/curso/${c.id}`}>Abrir curso</Link>
            {c.continueLessonId ? <Link to={`/aula/${c.continueLessonId}`}>Continuar</Link> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
```

`web/src/pages/CoursePage.tsx`:

```tsx
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { GroupView } from '../components/GroupView';
import { ProgressBar } from '../components/ProgressBar';

export function CoursePage() {
  const id = Number(useParams().id);
  const q = useQuery({ queryKey: ['course', id], queryFn: () => api.course(id) });
  if (q.isPending) return <p>Carregando…</p>;
  if (q.isError) return <p role="alert">Não foi possível carregar o curso.</p>;
  const c = q.data;
  return (
    <section>
      <Link to="/">← Cursos</Link>
      <h1>{c.name}</h1>
      <p>
        {c.percent}% concluído ({c.completedLessons}/{c.totalLessons} aulas)
      </p>
      <ProgressBar percent={c.percent} label={`Progresso de ${c.name}`} />
      {c.missing ? <p role="alert">A pasta deste curso não foi encontrada.</p> : null}
      <GroupView group={c.root} />
    </section>
  );
}
```

`web/src/pages/ReviewPage.tsx`:

```tsx
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { GroupView } from '../components/GroupView';

export function ReviewPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['course', id], queryFn: () => api.course(id) });
  const confirm = useMutation({
    mutationFn: () => api.confirm(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['library'] });
      navigate(`/curso/${id}`);
    },
  });
  if (q.isPending) return <p>Carregando…</p>;
  if (q.isError) return <p role="alert">Não foi possível carregar o curso.</p>;
  const c = q.data;
  return (
    <section>
      <Link to="/">← Cursos</Link>
      <h1>Revisar: {c.name}</h1>
      <p className="muted">Veja como o app interpretou a pasta. Confirmar só remove o selo "novo"; você pode estudar antes.</p>
      {c.warnings.map((w) => (
        <p key={w} role="status">⚠ {w}</p>
      ))}
      <button type="button" disabled={confirm.isPending || c.status === 'confirmado'} onClick={() => confirm.mutate()}>
        Confirmar
      </button>
      <GroupView group={c.root} />
    </section>
  );
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run web/src/pages`
Expected: 5 passed.

- [ ] **Step 5: Commit**

```bash
git add web/src/pages/LibraryPage.tsx web/src/pages/LibraryPage.test.tsx web/src/pages/CoursePage.tsx web/src/pages/CoursePage.test.tsx web/src/pages/ReviewPage.tsx
git -c commit.gpgsign=false commit -m "feat(web): library, course and review pages"
```

---

### Task 20: Página da aula

**Files:**
- Create: `web/src/pages/LessonPage.tsx`
- Test: `web/src/pages/LessonPage.test.tsx`

- [ ] **Step 1: Escrever o teste que falha**

`web/src/pages/LessonPage.test.tsx`:

```tsx
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderRoute } from '../test-utils';
import { LessonPage } from './LessonPage';

const lesson = {
  id: 2,
  courseId: 5,
  courseName: 'Curso Exemplo',
  groupName: 'Módulo 01',
  title: 'Segunda aula',
  durationSec: 600,
  missing: false,
  positionSec: 120,
  completed: false,
  attachments: [{ id: 11, name: 'Roteiro.pdf', kind: 'pdf', size: 100 }],
  groupAttachments: [{ id: 12, name: 'Pacote.apkg', kind: 'arquivo', size: 100 }],
  prevId: 1,
  nextId: 3,
};
const course = {
  id: 5,
  name: 'Curso Exemplo',
  status: 'confirmado',
  missing: false,
  percent: 0,
  totalLessons: 3,
  completedLessons: 0,
  warnings: [],
  root: { id: 1, name: 'Curso Exemplo', kind: 'normal', lessons: [], attachments: [], groups: [] },
};

function stubFetch() {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const ok = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body });
      if (url === '/api/lessons/2') return ok(lesson);
      if (url === '/api/courses/5') return ok(course);
      if (url === '/api/progress/2') return ok({ positionSec: 120, durationSec: 600, completed: true });
      return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
    }),
  );
  return calls;
}

describe('LessonPage', () => {
  it('mostra o player, os anexos e a navegação', async () => {
    stubFetch();
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    expect(await screen.findByRole('heading', { name: 'Segunda aula' })).toBeInTheDocument();
    expect(document.querySelector('video')).toHaveAttribute('src', '/media/2');
    expect(screen.getByRole('link', { name: 'Roteiro.pdf' })).toHaveAttribute('href', '/files/11');
    expect(screen.getByRole('link', { name: 'Pacote.apkg' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Anterior/ })).toHaveAttribute('href', '/aula/1');
    expect(screen.getByRole('link', { name: /Próxima/ })).toHaveAttribute('href', '/aula/3');
  });

  it('marca como concluída enviando completed=true', async () => {
    const calls = stubFetch();
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como concluída' }));
    await waitFor(() => {
      const put = calls.find((c) => c.url === '/api/progress/2');
      expect(put).toBeDefined();
      expect(JSON.parse(String(put!.init!.body))).toEqual({ positionSec: 120, durationSec: 600, completed: true });
    });
    expect(await screen.findByRole('button', { name: 'Desmarcar como concluída' })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run web/src/pages/LessonPage.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`web/src/pages/LessonPage.tsx`:

```tsx
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { LessonDetailDto } from '../../../shared/dto';
import { api } from '../api';
import { AttachmentList } from '../components/AttachmentList';
import { GroupView } from '../components/GroupView';
import { VideoPlayer } from '../components/VideoPlayer';

export function LessonPage() {
  const id = Number(useParams().id);
  const qc = useQueryClient();
  const lessonQ = useQuery({ queryKey: ['lesson', id], queryFn: () => api.lesson(id) });
  const courseId = lessonQ.data?.courseId;
  const courseQ = useQuery({
    queryKey: ['course', courseId],
    queryFn: () => api.course(courseId as number),
    enabled: courseId !== undefined,
  });
  const last = useRef({ pos: 0, dur: 0 });
  const [saveFailed, setSaveFailed] = useState(false);

  if (lessonQ.isPending) return <p>Carregando…</p>;
  if (lessonQ.isError) return <p role="alert">Não foi possível carregar a aula.</p>;
  const lesson = lessonQ.data;

  const save = async (pos: number, dur: number, completed?: boolean) => {
    try {
      const p = await api.saveProgress(lesson.id, { positionSec: pos, durationSec: dur, completed });
      qc.setQueryData<LessonDetailDto>(['lesson', lesson.id], (old) => (old ? { ...old, completed: p.completed } : old));
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  };

  const toggleCompleted = async () => {
    const pos = last.current.pos || lesson.positionSec;
    const dur = last.current.dur || lesson.durationSec || 0;
    await save(pos, dur, !lesson.completed);
    await qc.invalidateQueries({ queryKey: ['course', lesson.courseId] });
  };

  return (
    <div>
      <p>
        <Link to={`/curso/${lesson.courseId}`}>← {lesson.courseName}</Link> · <span className="muted">{lesson.groupName}</span>
      </p>
      <div className="lesson-layout">
        <div>
          <h1>{lesson.title}</h1>
          {lesson.missing ? (
            <p role="alert">O arquivo desta aula não foi encontrado na pasta.</p>
          ) : (
            <VideoPlayer
              key={lesson.id}
              src={`/media/${lesson.id}`}
              startAt={lesson.positionSec}
              onProgress={(pos, dur) => {
                last.current = { pos, dur };
                void save(pos, dur);
              }}
            />
          )}
          {saveFailed ? <p role="alert">Não foi possível salvar o progresso.</p> : null}
          <div className="lesson-nav">
            {lesson.prevId ? <Link to={`/aula/${lesson.prevId}`}>← Anterior</Link> : null}
            <button type="button" onClick={() => void toggleCompleted()}>
              {lesson.completed ? 'Desmarcar como concluída' : 'Marcar como concluída'}
            </button>
            {lesson.nextId ? <Link to={`/aula/${lesson.nextId}`}>Próxima →</Link> : null}
          </div>
          <AttachmentList attachments={lesson.attachments} title="Anexos da aula" />
          <AttachmentList attachments={lesson.groupAttachments} title="Materiais do módulo" />
        </div>
        {courseQ.data ? (
          <aside>
            <GroupView group={courseQ.data.root} currentLessonId={lesson.id} />
          </aside>
        ) : null}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Rodar e ver passar; rodar suíte completa e typecheck do front e do servidor**

Run: `npx vitest run web/src/pages/LessonPage.test.tsx`
Expected: 2 passed.

Run: `npx vitest run`
Expected: toda a suíte (servidor e front) passa.

Run: `npm run typecheck`
Expected: sem erros. Se o `tsc` do front reclamar de `import.meta`/tipos de JSX, confirme o `web/tsconfig.json` do Step 5 da Task 17.

- [ ] **Step 5: Commit**

```bash
git add web/src/pages/LessonPage.tsx web/src/pages/LessonPage.test.tsx
git -c commit.gpgsign=false commit -m "feat(web): lesson page with player, attachments and completion toggle"
```

---

### Task 21: Build, operação e documentação

**Files:**
- Create: `scripts/install-task.ps1`, `README.md`

- [ ] **Step 1: Verificar o build do front**

Run: `npm run build`
Expected: Vite gera `web/dist/index.html` e `web/dist/assets/`, sem erros.

- [ ] **Step 2: Criar o script do Agendador de Tarefas**

`scripts/install-task.ps1`:

```powershell
# Registra o servidor no Agendador de Tarefas do Windows (inicia no login do usuário atual).
# Rode no PowerShell, dentro da pasta do repositório: .\scripts\install-task.ps1
$repo = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node).Source
$action = New-ScheduledTaskAction -Execute $node -Argument "--env-file=.env --import tsx server/main.ts" -WorkingDirectory $repo
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName "PlataformaEstudos" -Action $action -Trigger $trigger -Settings $settings -Description "Servidor da plataforma de estudos" -Force
Write-Host "Tarefa 'PlataformaEstudos' registrada. Ela inicia no próximo login; para iniciar agora: Start-ScheduledTask -TaskName PlataformaEstudos"
```

- [ ] **Step 3: Criar o README**

`README.md`:

````markdown
# Plataforma de estudos

Área de membros pessoal sobre uma pasta local de cursos. Um processo Node serve a API, o streaming de vídeo (HTTP Range) e a interface React. Acesso só pela tailnet do Tailscale. A pasta de cursos é aberta somente para leitura.

Especificação: `docs/superpowers/specs/2026-12-09-plataforma-estudos-design.md`.

## Requisitos

- Node 22 ou mais novo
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

## Iniciar com o Windows

No PowerShell, na pasta do repositório:

```
.\scripts\install-task.ps1
```

## Energia

O PC precisa estar ligado e sem suspender enquanto você estuda. Se ele suspender no meio de uma aula, o vídeo para. Ajuste em Configurações > Sistema > Energia, ou, se preferir nunca suspender na tomada: `powercfg /change standby-timeout-ac 0` (altera uma configuração global do Windows).

## Atualizar a lista de cursos

Clique em "Atualizar" na biblioteca. A varredura também roda ao iniciar. Cursos novos aparecem com o selo "Novo" e uma tela de revisão da árvore interpretada.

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
````

- [ ] **Step 4: Rodar toda a verificação**

Run: `npm test`
Expected: todos os testes passam.

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add README.md scripts/install-task.ps1
git -c commit.gpgsign=false commit -m "docs: add README and Windows scheduled task script"
```

---

### Task 22: Verificação de aceite na máquina real

Esta tarefa é manual e confirma os critérios da seção 15 da especificação. Nada dela vai para o repositório.

- [ ] **Step 1: Configurar e subir**

Crie `.env` a partir de `.env.example` apontando `COURSES_ROOT` para a pasta real de cursos. Rode `npm run build` e `npm start`. Abra `http://127.0.0.1:3000`.
Esperado: a biblioteca lista um card por pasta direta, com o selo "Novo". A varredura inicial aparece como "Atualizando…" e termina.

- [ ] **Step 2: Conferir a interpretação**

Abra "Novo" em cada curso (tela de revisão). Esperado: módulos em ordem numérica (`10th` depois de `1st`, `Modulo`/`Módulo` juntos), PDFs ligados à aula pelo código, decks e áudios nos materiais do módulo, nenhum arquivo faltando. Se algo estiver errado, grave um arquivo de ajustes (README) e clique em "Atualizar".

- [ ] **Step 3: Estudar no PC**

Abra uma aula: o vídeo toca, o seek funciona, o ponto retoma ~3 s antes depois de recarregar a página, ao passar de 90% a aula fica concluída, o botão desmarca, a % do curso sobe na biblioteca, e o áudio de um anexo toca no player.

- [ ] **Step 4: Renomear mantém o progresso**

Renomeie um arquivo de aula concluída na pasta (cópia de teste ou nome real que você aceite mudar), clique em "Atualizar". Esperado: a aula aparece com o novo título e continua concluída; o total de aulas não muda.

- [ ] **Step 5: Acesso remoto**

Rode `tailscale serve --bg 3000`. No celular, com Wi-Fi desligado (dados móveis) e Tailscale ligado, abra a URL `https://<máquina>.<tailnet>.ts.net`. Esperado: a mesma biblioteca e o mesmo progresso; o vídeo toca e permite pular; fechar o navegador no meio e reabrir retoma perto do ponto. Confira também que a URL não abre fora da tailnet (com o Tailscale desligado no celular).

- [ ] **Step 6: Medir os riscos não verificados**

- **Banda:** na biblioteca, leia a linha "bitrate médio … máximo … kbps" de cada curso e compare o máximo com o upload da sua internet (teste de velocidade). O upload precisa ser maior que o bitrate máximo com folga.
- **Conexão direta:** no celular, rode `tailscale status` (ou veja o app) e confirme se a conexão com o PC é "direct" e não "relay".
- **Primeira varredura:** anote o tempo da primeira varredura (o `data/servidor.log` registra o fim) e o de uma segunda.
- **Início lento:** se aparecer o aviso de "índice (moov) no fim", teste uma dessas aulas no celular e anote o tempo até começar.
- **Suspensão:** deixe o PC suspender e confirme que ele volta a servir depois de ligado.

- [ ] **Step 7: Registrar o resultado**

Se tudo passar, o MVP está aceito. Se algum critério falhar, abra uma nota de bug descrevendo o passo, o esperado e o observado, e corrija antes de seguir para a fase 2 (leitor de PDF embutido, busca, tema escuro, atalhos).
