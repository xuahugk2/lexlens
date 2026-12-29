import { Button } from './ui/Button';
import { SearchBox } from './SearchBox';
import { StorageMenu } from './StorageMenu';
import { ThemeToggle } from './ThemeToggle';

export function TopBar({
  q,
  onSearch,
  onUpload,
  onRescan,
  onOpenCommands,
  inert,
}: {
  q: string;
  onSearch: (q: string) => void;
  onUpload: () => void;
  onRescan: () => void;
  onOpenCommands: () => void;
  inert?: boolean;
}) {
  return (
    <header className="top-bar" inert={inert}>
      <h1 className="logo">LexLens</h1>
      <SearchBox value={q} onCommit={onSearch} />
      <button type="button" className="command-trigger" onClick={onOpenCommands} aria-label="Open command palette">
        <span>Commands</span><kbd>Ctrl K</kbd>
      </button>
      <Button onClick={onRescan}>Rescan storage</Button>
      <Button variant="primary" onClick={onUpload}>
        Upload document
      </Button>
      <ThemeToggle />
      <StorageMenu />
    </header>
  );
}
