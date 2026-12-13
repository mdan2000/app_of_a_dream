'use client';

/**
 * The connect step of /start: choose an agent, edit the draft, open it where you talk to that
 * agent. The page never sends anything. WhatsApp opens with the text in its input box, the
 * share sheet and the clipboard hand the text to the person, and they press send themselves.
 */
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import {
  MESSAGE_LIMIT,
  defaultMessage,
  guideUrl,
  mcpUrl,
  whatsappUrl,
  type AgentId,
} from './message';
import styles from './start.module.css';

const NOTICE_MS = 4_000;
/** Show the character count once the draft is close to the limit. */
const COUNT_FROM = MESSAGE_LIMIT - 200;

const AGENTS: ReadonlyArray<{ id: AgentId; label: string; name: string }> = [
  { id: 'instinct', label: 'Instinct', name: 'Instinct' },
  { id: 'muse', label: 'Muse', name: 'Muse' },
  { id: 'other', label: 'Other agent', name: 'your agent' },
];

/** Where a person gets each agent. Both checked against the providers' own sites. */
const HOME: Record<Exclude<AgentId, 'other'>, { href: string; label: string }> = {
  instinct: { href: 'https://instinct.com', label: 'instinct.com' },
  muse: { href: 'https://muse.ai', label: 'muse.ai' },
};

type Notice = { tone: 'ok' | 'problem'; text: string } | null;

const subscribeNever = () => () => {};

/** The system share sheet, where the browser has one (mostly phones). */
function useCanShare(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => typeof navigator.share === 'function',
    () => false,
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false" className={styles.icon}>
      <path d="M6 14 14 6M7.5 6H14v6.5" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false" className={styles.icon}>
      <rect x="7" y="7" width="9.5" height="9.5" rx="2.25" />
      <path d="M13 7V5.75A2.25 2.25 0 0 0 10.75 3.5h-5A2.25 2.25 0 0 0 3.5 5.75v5A2.25 2.25 0 0 0 5.75 13H7" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false" className={styles.icon}>
      <path d="M10 12.5V3.25M6.5 6.5 10 3l3.5 3.5M4 10.5v4.25A1.75 1.75 0 0 0 5.75 16.5h8.5A1.75 1.75 0 0 0 16 14.75V10.5" />
    </svg>
  );
}

export function Composer({
  origin,
  numbers,
}: {
  origin: string;
  /** Optional public WhatsApp numbers; without one, WhatsApp asks the person to pick the chat. */
  numbers: Record<Exclude<AgentId, 'other'>, string | null>;
}) {
  const initial = defaultMessage(origin);
  const guide = guideUrl(origin);
  const address = mcpUrl(origin);

  const [agent, setAgent] = useState<AgentId>('instinct');
  const [message, setMessage] = useState(initial);
  const [notice, setNotice] = useState<Notice>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canShare = useCanShare();
  const id = useId();

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const current = AGENTS.find((entry) => entry.id === agent)!;
  const empty = message.trim().length === 0;
  const edited = message !== initial;
  const linkMissing = !empty && !message.includes(guide);
  const number = agent === 'other' ? null : numbers[agent];

  /** Confirmations fade by themselves; a problem stays until the next action. */
  const say = (next: Notice) => {
    if (timer.current) clearTimeout(timer.current);
    setNotice(next);
    if (next?.tone === 'ok') timer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  };

  const copy = async (text: string, done: string, selectOnFailure: boolean) => {
    try {
      await navigator.clipboard.writeText(text);
      say({ tone: 'ok', text: done });
    } catch {
      if (selectOnFailure) {
        field.current?.focus();
        field.current?.select();
      }
      say({
        tone: 'problem',
        text: selectOnFailure
          ? 'Your browser blocked copying. The message is selected, so copy it from there.'
          : 'Your browser blocked copying. Select the address and copy it yourself.',
      });
    }
  };

  const copyMessage = () =>
    copy(message, `Message copied. Paste it into a chat with ${current.name}.`, true);

  const share = async () => {
    try {
      await navigator.share({ text: message });
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      say({ tone: 'problem', text: 'Sharing did not open here. Copy the message instead.' });
    }
  };

  // What the main action does, in the status line until an action has something to report.
  const promise =
    agent === 'other'
      ? 'Nothing is sent from this page. You paste or share the message yourself.'
      : number
        ? `Opens your chat with ${current.name}. Nothing is sent until you press send.`
        : 'WhatsApp asks which chat to use. Nothing is sent until you press send.';

  return (
    <section className={styles.composer} aria-label="Connect your agent">
      <fieldset className={styles.choice}>
        <legend className={styles.legend}>Connect to</legend>
        <div className={styles.segments}>
          {AGENTS.map((entry) => (
            <label key={entry.id} className={styles.segment}>
              <input
                type="radio"
                name={`${id}-agent`}
                value={entry.id}
                checked={agent === entry.id}
                onChange={() => {
                  setAgent(entry.id);
                  say(null);
                }}
              />
              <span>{entry.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className={styles.draft}>
        <div className={styles.draftHead}>
          <label htmlFor={`${id}-message`} className={styles.label}>
            Your message
          </label>
          {edited && (
            <button
              type="button"
              className={styles.quiet}
              onClick={() => {
                setMessage(initial);
                say(null);
              }}
            >
              Reset
            </button>
          )}
        </div>
        <textarea
          ref={field}
          id={`${id}-message`}
          className={styles.message}
          rows={7}
          maxLength={MESSAGE_LIMIT}
          spellCheck
          value={message}
          aria-describedby={`${id}-hint`}
          aria-invalid={empty || undefined}
          onChange={(event) => setMessage(event.target.value)}
        />
        <div className={styles.draftFoot}>
          <p id={`${id}-hint`} className={styles.hint}>
            {empty
              ? 'The message is empty. Write your own or reset it.'
              : 'Yours to edit. Add who you hope to meet, or ask your agent to check with you before it accepts an invitation.'}
          </p>
          {message.length >= COUNT_FROM && (
            <p className={styles.count}>
              {message.length}/{MESSAGE_LIMIT}
            </p>
          )}
        </div>
        {linkMissing && (
          <p className={styles.warning}>
            Your agent needs the DEGE link to find its instructions.{' '}
            <button
              type="button"
              className={styles.inlineAction}
              onClick={() =>
                setMessage((text) => `${text.trimEnd()}\n\n${guide}`.slice(0, MESSAGE_LIMIT))
              }
            >
              Add it back
            </button>
          </p>
        )}
      </div>

      <div className={styles.actions}>
        {agent === 'other' ? (
          <button
            type="button"
            className={styles.primary}
            disabled={empty}
            onClick={() => void copyMessage()}
          >
            <CopyIcon />
            Copy message
          </button>
        ) : (
          <a
            className={styles.primary}
            href={empty ? undefined : whatsappUrl(message, number)}
            target="_blank"
            rel="noopener noreferrer"
            role={empty ? 'link' : undefined}
            aria-disabled={empty || undefined}
          >
            Open draft in WhatsApp
            <ArrowIcon />
          </a>
        )}
        <div className={styles.secondaryRow}>
          {agent !== 'other' && (
            <button
              type="button"
              className={styles.secondary}
              disabled={empty}
              onClick={() => void copyMessage()}
            >
              <CopyIcon />
              Copy message
            </button>
          )}
          {canShare && (
            <button
              type="button"
              className={styles.secondary}
              disabled={empty}
              onClick={() => void share()}
            >
              <ShareIcon />
              Share to another app
            </button>
          )}
        </div>
        <p
          role="status"
          aria-live="polite"
          className={notice?.tone === 'problem' ? styles.noticeProblem : styles.notice}
        >
          {notice?.text ?? promise}
        </p>
      </div>

      <div className={styles.notes}>
        {agent === 'other' ? (
          <p>
            Paste the message into a chat with your agent. It is written for any agent that can read
            a web page or connect to an MCP server.
          </p>
        ) : (
          <p>
            Do you talk to {current.name} somewhere else? Copy the message and paste it there. New
            to {current.name}? Start at{' '}
            <a href={HOME[agent].href} target="_blank" rel="noopener noreferrer">
              {HOME[agent].label}
            </a>
            .
          </p>
        )}
        <details className={styles.byHand}>
          <summary>Set it up by hand</summary>
          <p>
            Some agents need the server added in their settings first. Add this MCP server
            (Streamable HTTP, no sign-in), then send the message.
          </p>
          <div className={styles.address}>
            <label htmlFor={`${id}-address`} className={styles.label}>
              Server address
            </label>
            <div className={styles.addressRow}>
              <input
                id={`${id}-address`}
                readOnly
                value={address}
                onFocus={(event) => event.currentTarget.select()}
              />
              <button
                type="button"
                className={styles.secondary}
                onClick={() => void copy(address, 'Server address copied.', false)}
              >
                <CopyIcon />
                Copy
              </button>
            </div>
          </div>
        </details>
      </div>
    </section>
  );
}
