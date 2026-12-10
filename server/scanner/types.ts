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
  /** Problemas reais (ex.: padrão de código inválido). */
  warnings: string[];
  /** Informações sem gravidade (ex.: arquivos sem vínculo). */
  notes: string[];
}
