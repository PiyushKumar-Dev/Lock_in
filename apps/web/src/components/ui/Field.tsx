import {
  forwardRef,
  useId,
  useState,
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

type TextFieldProps = FieldProps & InputHTMLAttributes<HTMLInputElement>;

export const TextField = forwardRef<HTMLInputElement, TextFieldProps & { action?: ReactNode }>(
  function TextField({ label, error, hint, className, id, action, ...rest }, ref) {
    const auto = useId();
    const fid = id ?? auto;
    const msgId = `${fid}-msg`;
    return (
      <div className={cn('space-y-1.5', className)}>
        <label htmlFor={fid} className="block text-sm font-medium">
          {label}
        </label>
        <div className="relative">
          <input
            ref={ref}
            id={fid}
            aria-invalid={error ? true : undefined}
            aria-describedby={error || hint ? msgId : undefined}
            className={cn(control, error ? 'border-bad' : 'border-line', Boolean(action) && 'pr-11')}
            {...rest}
          />
          {action}
        </div>
        {(error || hint) && (
          <p id={msgId} className={cn('text-xs', error ? 'text-bad' : 'text-muted')}>
            {error ?? hint}
          </p>
        )}
      </div>
    );
  },
);

/** A password box with an eye button that shows what you typed. It starts hidden every time. */
export const PasswordField = forwardRef<HTMLInputElement, Omit<TextFieldProps, 'type'>>(
  function PasswordField(props, ref) {
    const [shown, setShown] = useState(false);
    const verb = shown ? 'Hide' : 'Show';
    return (
      <TextField
        ref={ref}
        {...props}
        type={shown ? 'text' : 'password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        action={
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={`${verb} ${props.label.toLowerCase()}`}
            title={verb}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-muted hover:text-ink"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              {shown && <path d="m4 20 16-16" />}
            </svg>
          </button>
        }
      />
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
