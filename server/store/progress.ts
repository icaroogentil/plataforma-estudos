import type { ProgressDto, SaveProgressBody } from '../../shared/dto';
import type { Db } from './db';

const AUTO_COMPLETE_RATIO = 0.9;
/** Tolerância para relógio adiantado no aparelho: carimbos além de now + 5 min são limitados. */
const MAX_CLOCK_SKEW_MS = 5 * 60_000;

interface Row {
  position_sec: number;
  duration_sec: number;
  completed: number;
  auto_suppressed: number;
  updated_at: number;
}

export function getProgress(db: Db, lessonId: number): ProgressDto | null {
  const r = db.prepare('SELECT position_sec, duration_sec, completed FROM progress WHERE lesson_id = ?').get(lessonId) as
    | Row
    | undefined;
  return r ? { positionSec: r.position_sec, durationSec: r.duration_sec, completed: r.completed === 1 } : null;
}

export function saveProgress(db: Db, lessonId: number, input: SaveProgressBody, now: number): ProgressDto {
  const prev = db
    .prepare('SELECT position_sec, duration_sec, completed, auto_suppressed, updated_at FROM progress WHERE lesson_id = ?')
    .get(lessonId) as Row | undefined;

  // Vale a gravação mais recente (pelo momento da observação no aparelho); empate grava.
  const updatedAt = input.clientUpdatedAt === undefined ? now : Math.min(input.clientUpdatedAt, now + MAX_CLOCK_SKEW_MS);
  if (prev && input.clientUpdatedAt !== undefined && prev.updated_at > updatedAt) {
    return { positionSec: prev.position_sec, durationSec: prev.duration_sec, completed: prev.completed === 1 };
  }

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
  ).run(lessonId, input.positionSec, input.durationSec, completed, suppressed, updatedAt);

  return { positionSec: input.positionSec, durationSec: input.durationSec, completed: completed === 1 };
}
