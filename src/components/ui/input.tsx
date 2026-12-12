import * as React from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'mt-1.5 block h-12 w-full rounded-xl border border-border bg-card px-4 text-base',
        'placeholder:text-muted-foreground/70 transition-colors hover:border-primary/40',
        'focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        'aria-[invalid=true]:border-destructive',
        className,
      )}
      {...props}
    />
  );
}
