import type { ComponentPropsWithRef, ReactNode } from 'react';

type IconButtonProps = Omit<ComponentPropsWithRef<'button'>, 'aria-label'> & {
  label: string;
  children: ReactNode;
};

/** Icon-only action with a required accessible name and shared hit-area styling. */
export function IconButton({
  label,
  className = '',
  type = 'button',
  children,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={`ui-icon-button ${className}`.trim()}
      aria-label={label}
      {...rest}
    >
      {children}
    </button>
  );
}
