import React from 'react';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'classified' | 'danger' | 'warning' | 'neutral' | 'secret';
  size?: 'sm' | 'md';
  withDot?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'classified',
  size = 'md',
  withDot = false,
  className = '',
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center font-mono uppercase font-semibold tracking-wider rounded border transition-colors select-none';

  const sizeStyles = {
    sm: 'text-[10px] px-2 py-0.5 gap-1.5',
    md: 'text-xs px-2.5 py-1 gap-2',
  };

  const variantStyles = {
    classified: 'bg-agency-accent/10 border-agency-accent/30 text-agency-accent',
    danger: 'bg-agency-danger/10 border-agency-danger/30 text-agency-danger',
    warning: 'bg-agency-amber/10 border-agency-amber/30 text-agency-amber',
    neutral: 'bg-agency-surface border-agency-border text-agency-muted',
    secret: 'bg-agency-danger/10 border-agency-danger/45 text-agency-danger font-extrabold tracking-widest',
  };

  const dotColors = {
    classified: 'bg-agency-accent',
    danger: 'bg-agency-danger',
    warning: 'bg-agency-amber',
    neutral: 'bg-agency-muted',
    secret: 'bg-agency-danger animate-pulse',
  };

  return (
    <span
      className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
      {...props}
    >
      {withDot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors[variant]}`}
          aria-hidden="true"
        />
      )}
      <span>{children}</span>
    </span>
  );
};
