import { Fragment } from 'react';
import { splitByQuery } from '../courseTree';

/** Texto com o termo buscado em <mark> (sem acento/maiúsculas); sem termo, só o texto. */
export function Highlight({ text, query }: { text: string; query?: string }) {
  if (!query || !query.trim()) return <>{text}</>;
  return (
    <>
      {splitByQuery(text, query).map((p, i) =>
        p.match ? (
          <mark key={i} className="hl">
            {p.text}
          </mark>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}
