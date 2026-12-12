'use client';

/**
 * Inline confirmation for destructive actions (meetings plan steps 2, 4 and 5). Rendered in place
 * as an alertdialog; focus moves to the safe choice, Escape closes it.
 */
import { useEffect, useId, useRef } from 'react';
import { Button } from '@/components/ui/button';

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const bodyId = useId();
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => keep.current?.focus(), []);

  return (
    <div
      role="alertdialog"
      aria-modal="false"
      aria-labelledby={titleId}
      aria-describedby={body ? bodyId : undefined}
      data-testid="confirm-dialog"
      className="mt-3 rounded-md border border-border bg-muted p-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
    >
      <p id={titleId} className="font-medium">
        {title}
      </p>
      {body && (
        <p id={bodyId} className="mt-1 text-sm text-muted-foreground">
          {body}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          data-testid="confirm-dialog-confirm"
          onClick={onConfirm}
          disabled={busy}
          aria-busy={busy}
        >
          {confirmLabel}
        </Button>
        <Button
          ref={keep}
          variant="outline"
          data-testid="confirm-dialog-cancel"
          onClick={onCancel}
          disabled={busy}
        >
          {cancelLabel}
        </Button>
      </div>
    </div>
  );
}
