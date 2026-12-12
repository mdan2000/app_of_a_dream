'use client';

import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui/button';
import { PHRASES } from '@/modules/profile-agent/chat/phrases';
import { cn } from '@/lib/utils';

interface Bubble {
  role: 'agent' | 'user';
  text: string;
}
interface ChatResponse {
  reply: string;
  progress: { done: number; of: 5 };
  complete: boolean;
  outOfArea?: boolean;
}

const CLIENT_TIMEOUT_MS = 25_000;

export interface ChatPanelProps {
  initialDone: number;
  initialComplete: boolean;
  initialOutOfArea: boolean;
}

/** S3 — chat with our agent. The conversation lives in the browser; answers live in the profile. */
export function ChatPanel({ initialDone, initialComplete, initialOutOfArea }: ChatPanelProps) {
  const { lang } = useI18n();
  const p = PHRASES[lang];
  const resumed = initialDone > 0;
  const [messages, setMessages] = useState<Bubble[]>(() => [
    { role: 'agent', text: resumed ? PHRASES[lang].welcomeBack : PHRASES[lang].greeting },
  ]);
  const [done, setDone] = useState(initialDone);
  const [complete, setComplete] = useState(initialComplete);
  const [outOfArea, setOutOfArea] = useState(initialOutOfArea);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [failedText, setFailedText] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages, busy]);

  async function deliver(text: string) {
    setBusy(true);
    setFailedText(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
    try {
      const response = await fetch('/api/chat/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = (await response.json()) as ChatResponse;
      setMessages((all) => [...all, { role: 'agent', text: body.reply }]);
      setDone(body.progress.done);
      setComplete(body.complete);
      setOutOfArea((was) => body.outOfArea ?? was);
    } catch {
      setFailedText(text);
    } finally {
      clearTimeout(timer);
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  function send() {
    const text = draft.trim();
    if (!text || busy) return;
    setMessages((all) => [...all, { role: 'user', text }]);
    setDraft('');
    void deliver(text);
  }

  const progressLabel = p.progress.replace('{done}', String(done));

  return (
    <section className="mt-4 flex flex-col gap-3">
      <div className="space-y-1">
        <p aria-live="polite" data-testid="chat-progress" className="text-sm text-muted-foreground">
          {progressLabel}
        </p>
        <div
          role="progressbar"
          aria-label={progressLabel}
          aria-valuemin={0}
          aria-valuemax={5}
          aria-valuenow={done}
          className="h-2 w-full overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${(done / 5) * 100}%` }}
          />
        </div>
      </div>

      <div
        role="log"
        aria-live="polite"
        className="flex max-h-[55vh] min-h-48 flex-col gap-2 overflow-y-auto rounded-lg border border-border p-3"
      >
        {messages.map((m, i) => (
          <p
            key={i}
            className={cn(
              'max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm',
              m.role === 'user'
                ? 'self-end bg-primary text-primary-foreground'
                : 'self-start bg-muted',
            )}
          >
            {m.text}
          </p>
        ))}
        {busy && (
          <p
            data-testid="typing"
            className="self-start rounded-2xl bg-muted px-3 py-2 text-sm text-muted-foreground"
          >
            <span aria-hidden="true">…</span>
            <span className="sr-only">{p.typing}</span>
          </p>
        )}
        <div ref={endRef} />
      </div>

      {outOfArea && <p className="text-sm">{p.outOfArea}</p>}

      {failedText !== null && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
          <span>
            <span aria-hidden="true">⚠ </span>
            {p.error}
          </span>
          <Button variant="outline" onClick={() => void deliver(failedText)} disabled={busy}>
            {p.retry}
          </Button>
        </div>
      )}

      {complete && (
        <a
          href="/me"
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          {p.seeLearned}
        </a>
      )}

      <div className="flex items-end gap-2">
        <label htmlFor="chat-input" className="sr-only">
          {p.messageLabel}
        </label>
        <textarea
          id="chat-input"
          ref={inputRef}
          rows={2}
          maxLength={2000}
          value={draft}
          placeholder={p.placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          className="min-h-11 w-full flex-1 rounded-md border border-border bg-background p-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        <Button onClick={send} disabled={busy || draft.trim() === ''}>
          {p.send}
        </Button>
      </div>
    </section>
  );
}
