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

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.mcpUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      // Clipboard blocked: the address stays selectable in the read-only field.
    }
  };

  return (
    <>
      <h1 className="text-2xl font-semibold">{t('agentConnect.title', { agent })}</h1>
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
          <ol className="list-decimal space-y-2 pl-5">
            <li>{t('agentConnect.step1', { agent })}</li>
            <li>{t('agentConnect.step2')}</li>
            <li>{t('agentConnect.step3', { code: link.linkCode })}</li>
          </ol>
          <div>
            <Label htmlFor="agent-mcp-url">{t('agentConnect.address')}</Label>
            <div className="mt-1 flex gap-2">
              <Input
                id="agent-mcp-url"
                data-testid="agent-mcp-url"
                readOnly
                value={link.mcpUrl}
                onFocus={(event) => event.currentTarget.select()}
              />
              <Button variant="outline" data-testid="agent-copy-url" onClick={() => void copy()}>
                {copied ? t('agentConnect.copied') : t('agentConnect.copy')}
              </Button>
            </div>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">{t('agentConnect.code')}</p>
            <span
              data-testid="agent-link-code"
              className="mt-1 inline-block rounded-md border border-border px-4 py-2 font-mono text-3xl tracking-widest"
            >
              {link.linkCode}
            </span>
            <p className="mt-1 text-sm text-muted-foreground">{t('agentConnect.expiry')}</p>
          </div>
          <p data-testid="agent-link-status" aria-live="polite" className="font-semibold">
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
        className="mt-6 inline-block min-h-11 underline"
      >
        {t('agentConnect.fallback')}
      </a>
    </>
  );
}
