import { Button } from './ui/Button';
import { SearchBox } from './SearchBox';
import { ThemeToggle } from './ThemeToggle';

export function TopBar({
  q,
  onSearch,
  onUpload,
  inert,
}: {
  q: string;
  onSearch: (q: string) => void;
  onUpload: () => void;
  inert?: boolean;
}) {
  return (
    <header className="top-bar" inert={inert}>
      <h1 className="logo">LexLens</h1>
      <SearchBox value={q} onCommit={onSearch} />
      <Button variant="primary" onClick={onUpload}>
        Upload document
      </Button>
      <ThemeToggle />
    </header>
  );
}
