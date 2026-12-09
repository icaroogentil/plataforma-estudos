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
