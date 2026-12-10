import { coverFor } from '../cover';

/** Capa gerada: iniciais sobre uma cor derivada do nome. Decorativa (o nome do curso está ao lado). */
export function CourseCover({ name }: { name: string }) {
  const { initials, index, shape } = coverFor(name);
  return (
    <span className="course-cover" data-cover={index} data-shape={shape} aria-hidden="true">
      {initials}
    </span>
  );
}
