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
    const sameCode = code ? meta.filter((m) => m.code === code) : [];
    let target = sameCode.length === 1 ? sameCode[0] : undefined;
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
  const notes: string[] = [];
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
  if (ctx.unlinked === 1) notes.push('1 arquivo foi para o grupo por não ter vínculo');
  else if (ctx.unlinked > 1) notes.push(`${ctx.unlinked} arquivos foram para o grupo por não terem vínculo`);
  return { name, root, warnings, notes };
}
