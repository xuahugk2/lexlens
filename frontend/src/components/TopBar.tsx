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
      <div className="brand-lockup" aria-label="LexLens">
        <span className="brand-symbol" aria-hidden="true">
          <svg viewBox="0 0 36 36" fill="none">
            <path d="M7 7.5h14.5A7.5 7.5 0 0 1 29 15v13.5H14.5A7.5 7.5 0 0 1 7 21V7.5Z" stroke="currentColor" strokeWidth="1.8"/>
            <path d="M12 13h10M12 18h7M12 23h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
            <circle cx="26.5" cy="26.5" r="5.5" fill="var(--surface)" stroke="currentColor" strokeWidth="1.8"/>
            <path d="m30.5 30.5 3 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        </span>
        <span className="brand-wordmark"><strong>LexLens</strong><small>DOCUMENT INTELLIGENCE</small></span>
      </div>
      <div className="top-bar-search-wrap">
        <SearchBox value={q} onCommit={onSearch} />
        <span className="search-hint"><kbd>/</kbd></span>
      </div>
      <div className="top-bar-actions">
        <button type="button" className="command-trigger" onClick={onOpenCommands} aria-label="Open command palette">
          <span>Commands</span><kbd>Ctrl K</kbd>
        </button>
        <Button className="rescan-action" onClick={onRescan}>
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M16.2 8A6.4 6.4 0 0 0 5.1 5.4L3.8 7M3.8 7V3.8M3.8 7H7M3.8 12a6.4 6.4 0 0 0 11.1 2.6l1.3-1.6m0 0v3.2m0-3.2H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
          <span>Rescan storage</span>
        </Button>
        <Button className="upload-action" variant="primary" onClick={onUpload}>
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 13V3m0 0L6.5 6.5M10 3l3.5 3.5M4 12.5v3A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5v-3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
          <span>Upload document</span>
        </Button>
        <ThemeToggle />
        <StorageMenu />
      </div>
    </header>
  );
}
