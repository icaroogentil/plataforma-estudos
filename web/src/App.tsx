import { Link, Route, Routes } from 'react-router-dom';
import { ThemeMenu } from './components/ThemeMenu';
import { CoursePage } from './pages/CoursePage';
import { LessonPage } from './pages/LessonPage';
import { LibraryPage } from './pages/LibraryPage';
import { ReviewPage } from './pages/ReviewPage';

export function App() {
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/">Estudos</Link>
        <ThemeMenu />
      </header>
      <main>
        <Routes>
          <Route path="/" element={<LibraryPage />} />
          <Route path="/curso/:id" element={<CoursePage />} />
          <Route path="/aula/:id" element={<LessonPage />} />
          <Route path="/revisao/:id" element={<ReviewPage />} />
          <Route path="*" element={<p>Página não encontrada.</p>} />
        </Routes>
      </main>
    </div>
  );
}
