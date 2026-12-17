import type { ComponentPropsWithRef } from 'react';

type Variant = 'primary' | 'secondary' | 'danger';

export function Button({
  variant = 'secondary',
  className = '',
  type = 'button',
  ...rest
}: ComponentPropsWithRef<'button'> & { variant?: Variant }) {
  return <button type={type} className={`ui-button ui-button-${variant} ${className}`} {...rest} />;
}
