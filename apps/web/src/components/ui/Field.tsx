import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { cn } from '../../lib/cn';

const control =
  'h-10 w-full rounded-lg border bg-surface px-3 text-sm text-ink placeholder:text-muted/70 outline-none transition-colors focus:border-board-3 dark:focus:border-gold';

interface FieldProps {
  label: string;
  error?: string;
  hint?: ReactNode;
}

export const TextField = forwardRef<HTMLInputElement, FieldProps & InputHTMLAttributes<HTMLInputElement>>(
  function TextField({ label, error, hint, className, id, ...rest }, ref) {
    const auto = useId();
    const fid = id ?? auto;
    const msgId = `${fid}-msg`;
    return (
      <div className={cn('space-y-1.5', className)}>
        <label htmlFor={fid} className="block text-sm font-medium">
          {label}
        </label>
        <input
          ref={ref}
          id={fid}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? msgId : undefined}
          className={cn(control, error ? 'border-bad' : 'border-line')}
          {...rest}
        />
        {(error || hint) && (
          <p id={msgId} className={cn('text-xs', error ? 'text-bad' : 'text-muted')}>
            {error ?? hint}
          </p>
        )}
      </div>
    );
  },
);

export const SelectField = forwardRef<
  HTMLSelectElement,
  FieldProps & SelectHTMLAttributes<HTMLSelectElement>
>(function SelectField({ label, error, hint, className, id, children, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  const msgId = `${fid}-msg`;
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={fid} className="block text-sm font-medium">
        {label}
      </label>
      <select
        ref={ref}
        id={fid}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? msgId : undefined}
        className={cn(control, error ? 'border-bad' : 'border-line')}
        {...rest}
      >
        {children}
      </select>
      {(error || hint) && (
        <p id={msgId} className={cn('text-xs', error ? 'text-bad' : 'text-muted')}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
});
