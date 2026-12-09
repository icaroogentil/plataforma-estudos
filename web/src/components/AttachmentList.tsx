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
