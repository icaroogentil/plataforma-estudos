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
