export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

/** Tamanho em pt-BR ("1,5 MB"). */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  const digitos = v >= 100 ? 0 : 1;
  const numero = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: digitos, maximumFractionDigits: digitos }).format(v);
  return `${numero} ${units[i]}`;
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

/** Tempo restante legível: "12 h 40 min", "45 min", "menos de 1 min". */
export function formatRestante(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  if (s === 0) return '0 min';
  if (s < 60) return 'menos de 1 min';
  if (s < 3600) {
    const m = Math.ceil(s / 60);
    return m >= 60 ? '1 h' : `${m} min`;
  }
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return m > 0 ? `${h} h ${m} min` : `${h} h`;
}

function partes(totalSec: number): { h: number; m: number; s: number } {
  const t = Math.max(0, Math.round(totalSec));
  return { h: Math.floor(t / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 };
}

/** Duração ISO 8601 para `<time datetime>`: "PT8M32S". */
export function durationIso(totalSec: number): string {
  const { h, m, s } = partes(totalSec);
  return `PT${h > 0 ? `${h}H` : ''}${h > 0 || m > 0 ? `${m}M` : ''}${s}S`;
}

/** Duração por extenso para leitores de tela: "8 minutos e 32 segundos". */
export function durationSpoken(totalSec: number): string {
  const { h, m, s } = partes(totalSec);
  const lista = [
    h > 0 ? plural(h, 'hora', 'horas') : '',
    m > 0 ? plural(m, 'minuto', 'minutos') : '',
    s > 0 ? plural(s, 'segundo', 'segundos') : '',
  ].filter(Boolean);
  if (lista.length === 0) return '0 segundos';
  if (lista.length === 1) return lista[0];
  return `${lista.slice(0, -1).join(', ')} e ${lista[lista.length - 1]}`;
}
