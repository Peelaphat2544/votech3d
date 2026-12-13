import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangleIcon, CheckCircleIcon, SpinnerIcon } from '../icons/SvgIcons';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  isLoading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel = 'ยกเลิก',
  variant = 'primary',
  isLoading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const titleId = useId();
  const messageId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);
  const isLoadingRef = useRef(isLoading);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    isLoadingRef.current = isLoading;
  }, [isLoading]);

  // Body scroll lock + initial accessible focus & restoration when opening/closing
  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTarget = variant === 'danger' ? cancelBtnRef.current : confirmBtnRef.current;
    const rafId = window.requestAnimationFrame(() => {
      focusTarget?.focus();
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      document.body.style.overflow = prevOverflow;
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [isOpen, variant]);

  // Escape key dismissal + Tab focus trap
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (!isLoadingRef.current) {
          event.preventDefault();
          onCancelRef.current();
        }
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      );
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !dialogRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !dialogRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  function handleBackdropClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !isLoading) {
      onCancel();
    }
  }

  const isDanger = variant === 'danger';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      onClick={handleBackdropClick}
      className="animate-backdrop-fade fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
    >
      <div
        ref={dialogRef}
        className={`lab-card animate-modal-pop max-h-[90dvh] w-full max-w-md space-y-5 overflow-y-auto rounded-3xl p-5 shadow-2xl sm:p-6 ${
          isDanger ? 'border-rose-200/90' : 'border-blue-200/80'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border shadow-xs ${
              isDanger
                ? 'border-rose-200 bg-rose-50 text-rose-600'
                : 'border-blue-200 bg-blue-50 text-blue-600'
            }`}
          >
            {isDanger ? (
              <AlertTriangleIcon className="h-5 w-5" />
            ) : (
              <CheckCircleIcon className="h-5 w-5" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
            <h3 id={titleId} className="font-display-tight text-lg font-bold text-slate-900">
              {title}
            </h3>
            <p id={messageId} className="text-sm leading-relaxed text-slate-600">
              {message}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 border-t border-slate-200/80 pt-4 sm:flex sm:justify-end">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={isLoading}
            onClick={onCancel}
            className="lab-btn-secondary inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className={`${
              isDanger ? 'lab-btn-danger' : 'lab-btn-primary'
            } inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60`}
          >
            {isLoading && <SpinnerIcon className="h-4 w-4 shrink-0" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
