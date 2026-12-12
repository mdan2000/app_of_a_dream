'use client';

import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui/button';
import { PHRASES, type PartKey } from '@/modules/profile-agent/chat/phrases';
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
  initialHistory?: Bubble[];
  initialPart?: PartKey;
  initialDone: number;
  initialComplete: boolean;
  initialOutOfArea: boolean;
}

/** S3 — chat with our agent. Hydrate the latest saved turns and resume the next unanswered question. */
export function ChatPanel({
  initialHistory = [],
  initialPart,
  initialDone,
  initialComplete,
  initialOutOfArea,
}: ChatPanelProps) {
  const { lang } = useI18n();
  const p = PHRASES[lang];
  const [messages, setMessages] = useState<Bubble[]>(initialHistory);
  const opening =
    initialHistory.length || initialDone === 0
      ? p.greeting
      : p.welcomeBack + ' ' + (initialPart ? p.questions[initialPart] : p.complete);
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
    <section className="mt-4 flex flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-sm">
      <div className="space-y-3 bg-primary px-5 py-4 text-primary-foreground">
        <p
          aria-live="polite"
          data-testid="chat-progress"
          className="text-sm font-semibold tracking-wide text-teal-100"
        >
          {progressLabel}
        </p>
        <div
          role="progressbar"
          aria-label={progressLabel}
          aria-valuemin={0}
          aria-valuemax={5}
          aria-valuenow={done}
          className="h-2 w-full overflow-hidden rounded-full bg-white/20"
        >
          <div
            className="h-full bg-teal-300 transition-all"
            style={{ width: `${(done / 5) * 100}%` }}
          />
        </div>
      </div>

      <div
        role="log"
        aria-live="polite"
        className="flex max-h-[50dvh] min-h-60 flex-col gap-3 overflow-y-auto bg-stone-50 p-4 sm:p-5"
      >
        <p className="max-w-[90%] self-start rounded-2xl rounded-bl-sm border border-stone-200 bg-white px-4 py-3 text-sm leading-relaxed">
          {opening}
        </p>
        {messages.map((m, i) => (
          <p
            key={i}
            className={cn(
              'max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-relaxed',
              m.role === 'user'
                ? 'self-end rounded-br-sm bg-teal-800 text-white'
                : 'self-start rounded-bl-sm border border-stone-200 bg-white',
            )}
          >
            {m.role === 'agent'
              ? m.text.replace(PHRASES.es.outOfArea, '').replace(PHRASES.en.outOfArea, '').trim()
              : m.text}
          </p>
        ))}
        {busy && (
          <p
            data-testid="typing"
            className="self-start rounded-2xl bg-muted px-3 py-2 text-sm text-muted-foreground"
          >
            <span aria-hidden="true" className="motion-safe:animate-pulse">
              •••
            </span>
            <span className="sr-only">{p.typing}</span>
          </p>
        )}
        <div ref={endRef} />
      </div>

      {outOfArea && (
        <p role="status" className="mx-4 my-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          {p.outOfArea}
        </p>
      )}

      {failedText !== null && (
        <div
          role="alert"
          className="m-4 flex flex-wrap items-center gap-3 text-sm text-destructive"
        >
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
          href="/me/profile"
          className="m-4 inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          {p.seeLearned}
        </a>
      )}

      {!complete && (
        <div className="flex items-end gap-2 border-t border-border p-3">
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
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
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
      )}
    </section>
  );
}
