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

function inicioDoDia(ts: number): Date {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function plural(n: number, singular: string, pluralForm: string): string {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

/** Tempo relativo em português ("hoje", "ontem", "há 3 dias", "há 2 semanas"), por dia do calendário. */
export function formatRelativo(ts: number, now: number = Date.now()): string {
  if (!Number.isFinite(ts)) return 'hoje';
  const dias = Math.round((inicioDoDia(now).getTime() - inicioDoDia(ts).getTime()) / 86_400_000);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'ontem';
  if (dias < 7) return `há ${dias} dias`;
  if (dias < 30) return `há ${plural(Math.floor(dias / 7), 'semana', 'semanas')}`;
  if (dias < 365) return `há ${plural(Math.floor(dias / 30), 'mês', 'meses')}`;
  return `há ${plural(Math.floor(dias / 365), 'ano', 'anos')}`;
}

/** "hoje, 14:02", "ontem, 08:05" ou "01/11/2026, 08:05". */
export function formatDataHora(ts: number, now: number = Date.now()): string {
  const d = new Date(ts);
  const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const rel = formatRelativo(ts, now);
  if (rel === 'hoje' || rel === 'ontem') return `${rel}, ${hora}`;
  const data = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  return `${data}, ${hora}`;
}
