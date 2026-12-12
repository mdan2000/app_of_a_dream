'use client';

/**
 * S4 Connect Muse / Dots (U6, US2.2): numbered steps, the MCP server address (read-only, Copy),
 * the one-time code in a large badge, and a live status line that polls /api/agent-link every
 * 2 s (FR3.4: under 5 s). On "Connected" S5 opens after 1.5 s, saying so when some details
 * were estimated for the person (they can check them on S5).
 */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AgentType } from '@/contracts/identity';

export const LINK_POLL_MS = 2_000;
export const CONNECTED_DELAY_MS = 1_500;
const COPIED_MS = 2_000;
/** S5 (ROUTES.me). */
const S5_PATH = '/me';

const AGENT_NAMES: Record<AgentType, string> = { muse: 'Muse', dots: 'Dots' };

interface Link {
  linkCode: string;
  mcpUrl: string;
}

/** The text the person pastes into their agent (English: the agent reads it). */
export function agentMessage(link: Link): string {
  return (
    `Please introduce me to Connect, a platform that sets up small in-person meetups. ` +
    `Connect to its MCP server at ${link.mcpUrl} and call introduce_person with my code ` +
    `${link.linkCode}. Fill in my profile yourself from what you know about me and give your ` +
    `best guess where unsure; don't ask me, unless you don't know which city I live in.`
  );
}

type Phase = 'loading' | 'error' | 'waiting' | 'connected';

export function ConnectAgent({
  agentType,
  pollMs = LINK_POLL_MS,
  connectedDelayMs = CONNECTED_DELAY_MS,
  onConnected,
}: {
  agentType: AgentType;
  pollMs?: number;
  connectedDelayMs?: number;
  onConnected?: () => void;
}) {
  const { t } = useI18n();
  const agent = AGENT_NAMES[agentType];
  const [link, setLink] = useState<Link | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [copied, setCopied] = useState(false);
  const [estimated, setEstimated] = useState(false);
  const router = useRouter();
  const requested = useRef(false);
  const connectedRef = useRef(onConnected ?? (() => router.push(S5_PATH)));
  useEffect(() => {
    connectedRef.current = onConnected ?? (() => router.push(S5_PATH));
  }, [onConnected, router]);

  const requestCode = useCallback(async () => {
    setPhase('loading');
    try {
      const response = await fetch('/api/agent-link', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ agentType }),
      });
      if (!response.ok) throw new Error(`agent-link ${response.status}`);
      setLink((await response.json()) as Link);
      setPhase('waiting');
    } catch {
      setPhase('error');
    }
  }, [agentType]);

  // One code per visit (guards React's double effect in development).
  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    void requestCode();
  }, [requestCode]);

  useEffect(() => {
    if (phase !== 'waiting') return;
    const timer = setInterval(async () => {
      try {
        const response = await fetch('/api/agent-link', { cache: 'no-store' });
        if (!response.ok) return;
        const body = (await response.json()) as {
          status: 'waiting' | 'connected';
          estimatedFields?: string[];
        };
        if (body.status === 'connected') {
          setEstimated((body.estimatedFields?.length ?? 0) > 0);
          setPhase('connected');
        }
      } catch {
        // Keep waiting; the next poll retries.
      }
    }, pollMs);
    return () => clearInterval(timer);
  }, [phase, pollMs]);

  useEffect(() => {
    if (phase !== 'connected') return;
    const timer = setTimeout(() => connectedRef.current(), connectedDelayMs);
    return () => clearTimeout(timer);
  }, [phase, connectedDelayMs]);

  // One ready message the person pastes into their agent: it carries the address and the code,
  // and tells the agent to answer for the person. Kept in English: agents read it, not people.
  const message = link ? agentMessage(link) : '';

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      // Clipboard blocked: the message stays selectable in the read-only field.
    }
  };

  return (
    <>
      <h1 className="text-3xl font-extrabold tracking-tight">
        {t('agentConnect.title', { agent })}
      </h1>
      {phase === 'loading' && <p className="mt-4">{t('agentConnect.loading')}</p>}
      {phase === 'error' && (
        <div className="mt-4 space-y-3">
          <p role="alert" className="text-destructive">
            {t('error.generic')}
          </p>
          <Button data-testid="agent-link-retry" onClick={() => void requestCode()}>
            {t('agentConnect.retry')}
          </Button>
        </div>
      )}
      {link && (phase === 'waiting' || phase === 'connected') && (
        <Card className="mt-6 space-y-4">
          <ol className="space-y-3">
            {[
              t('agentConnect.step1'),
              t('agentConnect.step2', { agent }),
              t('agentConnect.step3'),
            ].map((step, i) => (
              <li key={i} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground"
                >
                  {i + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
          <div>
            <Label htmlFor="agent-message">{t('agentConnect.message')}</Label>
            <textarea
              id="agent-message"
              data-testid="agent-message"
              readOnly
              rows={5}
              value={message}
              onFocus={(event) => event.currentTarget.select()}
              className="mt-1.5 w-full rounded-xl border border-border bg-muted p-3 font-mono text-xs leading-relaxed"
            />
            <Button
              className="mt-2 h-12 w-full text-base"
              data-testid="agent-copy-message"
              onClick={() => void copy()}
            >
              {copied ? t('agentConnect.copied') : t('agentConnect.copyMessage')}
            </Button>
            <p className="mt-1 text-sm text-muted-foreground">{t('agentConnect.expiry')}</p>
          </div>
          <details className="text-sm">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold text-muted-foreground hover:text-foreground">
              {t('agentConnect.byHand')}
            </summary>
            <div className="mt-3 space-y-3">
              <p className="text-muted-foreground">{t('agentConnect.byHandHelp', { agent })}</p>
              <div>
                <Label htmlFor="agent-mcp-url">{t('agentConnect.address')}</Label>
                <Input
                  id="agent-mcp-url"
                  data-testid="agent-mcp-url"
                  readOnly
                  className="mt-1"
                  value={link.mcpUrl}
                  onFocus={(event) => event.currentTarget.select()}
                />
              </div>
              <div>
                <p className="text-muted-foreground">{t('agentConnect.code')}</p>
                <span
                  data-testid="agent-link-code"
                  className="mt-1 inline-block rounded-md border border-border px-3 py-1 font-mono text-xl tracking-widest"
                >
                  {link.linkCode}
                </span>
              </div>
            </div>
          </details>
          <p
            data-testid="agent-link-status"
            aria-live="polite"
            className={`rounded-xl px-4 py-3 font-semibold ${
              phase === 'connected'
                ? 'bg-success-soft text-success'
                : 'bg-primary-soft text-primary'
            }`}
          >
            {phase === 'connected' ? t('agentConnect.connected') : t('agentConnect.waiting')}
          </p>
          {phase === 'connected' && estimated && (
            <p data-testid="agent-link-estimated" className="text-sm text-muted-foreground">
              {t('agentConnect.estimated')}
            </p>
          )}
        </Card>
      )}
      <a
        href="/chat"
        data-testid="connect-agent-fallback"
        className="mt-6 inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline"
      >
        {t('agentConnect.fallback')}
      </a>
    </>
  );
}
