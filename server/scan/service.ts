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

interface Unreadable {
  rel: string;
  code: string | null;
}

const errCode = (err: unknown): string | null => {
  const code = (err as NodeJS.ErrnoException | null)?.code;
  return typeof code === 'string' && code ? code : null;
};

function unreadableWarning(dir: string, items: Unreadable[]): string {
  const codes = [...new Set(items.map((i) => i.code).filter((c): c is string => c !== null))];
  const examples = items.slice(0, 3).map((i) => i.rel.split(path.sep).join('/'));
  return (
    `${dir}: ${items.length} arquivo(s) ilegível(is) (${codes.length ? codes.join(', ') : 'erro desconhecido'}). ` +
    `Exemplos: ${examples.join('; ')}. ` +
    'Se forem arquivos do OneDrive, use "Manter sempre neste dispositivo" na pasta de cursos.'
  );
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
    const { root, db } = this.deps;
    const dirs = await listCourseDirs(root);
    const warnings: string[] = [];
    const info: string[] = [];
    const present: string[] = [];
    let newCourses = 0;

    for (const dir of dirs) {
      try {
        const found = await this.scanCourse(dir, warnings, info, () => {
          newCourses += 1;
        });
        if (found) present.push(dir);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        warnings.push(`${dir}: curso ignorado nesta varredura: ${msg.split('\n')[0].slice(0, 200)}`);
        present.push(dir); // falha de varredura não é ausência: não marcar como ausente
      }
    }

    markCoursesMissing(db, present);
    return { courses: present.length, newCourses, warnings, info };
  }

  private async scanCourse(dir: string, warnings: string[], info: string[], onNew: () => void): Promise<boolean> {
    const { root, db, probe } = this.deps;
    const now = this.deps.now ?? Date.now;
    const abs = path.join(root, dir);
    const unreadable: Unreadable[] = [];
    const nodes = await walkDir(abs, (p, err) =>
      unreadable.push({ rel: path.relative(abs, p) || '.', code: errCode(err) }),
    );
    const course = buildCourse(dir, nodes, getOverrides(db, dir));
    const flat = flattenCourse(course);
    // Pasta sem nenhuma aula nem anexo visível não é um curso.
    if (flat.lessons.length + flat.attachments.length === 0) return false;
    warnings.push(...course.warnings.map((w) => `${dir}: ${w}`));
    info.push(...course.notes.map((n) => `${dir}: ${n}`));

    const fingerprints = await this.fingerprints(abs, dir, course, unreadable);
    if (unreadable.length > 0) warnings.push(unreadableWarning(dir, unreadable));
    const applied = applyScan(db, { dirName: dir, course, fingerprints, now: now() });
    if (applied.isNew) onNew();

    for (const lesson of applied.lessonsToProbe) {
      const result = await probe.probe(path.join(abs, lesson.relPath));
      const bitrate =
        result.durationSec && result.durationSec > 0 ? Math.round((lesson.size * 8) / result.durationSec) : null;
      setLessonProbe(db, lesson.id, result.durationSec, bitrate, result.indexAtEnd ? ['indice_no_fim'] : []);
    }

    const counts = lessonWarningCounts(db, applied.courseId);
    if (counts.indexAtEnd > 0) {
      info.push(
        `${dir}: ${counts.indexAtEnd} aula(s) com o índice no fim do arquivo; o vídeo toca normalmente, só pode demorar um pouco mais para começar`,
      );
    }
    if (counts.noDuration > 0) {
      warnings.push(`${dir}: ${counts.noDuration} aula(s) sem duração medida (ffprobe indisponível ou falhou)`);
    }
    const stats = bitrateStats(db, applied.courseId);
    if (stats) info.push(`${dir}: bitrate médio ${stats.avgKbps} kbps, máximo ${stats.maxKbps} kbps`);
    return true;
  }

  private async fingerprints(
    abs: string,
    dir: string,
    course: ScannedCourse,
    unreadable: Unreadable[],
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
      } catch (err) {
        out.set(file.path, `unreadable:${file.path}`);
        unreadable.push({ rel: file.path, code: errCode(err) });
      }
    }
    return out;
  }
}
