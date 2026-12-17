import type { ReactNode } from 'react';

export function Banner({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'warn' | 'danger';
  children: ReactNode;
}) {
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={`ui-banner ui-banner-${tone}`}>
      {children}
    </div>
  );
}
