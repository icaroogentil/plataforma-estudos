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
