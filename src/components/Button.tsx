import type { ButtonHTMLAttributes } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'secondary' | 'primary' };
export function Button({ variant = 'secondary', type = 'button', className = '', ...props }: Props) {
  return <button type={type} className={['outline', variant === 'primary' ? 'button-primary' : '', className].filter(Boolean).join(' ')} {...props}/>;
}
