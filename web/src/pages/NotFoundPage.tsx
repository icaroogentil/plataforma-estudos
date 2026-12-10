import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { usePageTitle } from '../hooks/usePageTitle';

export function NotFoundPage() {
  usePageTitle('Página não encontrada');
  return (
    <section className="not-found">
      <Icon name="search" size={32} />
      <h1>Página não encontrada</h1>
      <p>O endereço que você abriu não existe ou foi movido.</p>
      <Link to="/">Voltar aos cursos</Link>
    </section>
  );
}
