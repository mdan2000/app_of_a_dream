'use client';
import { useRef, useState } from 'react';
import { DEMO_PROMPT } from '@/modules/demo/prompt';

export function Launch({ authorized }: { authorized: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(DEMO_PROMPT);
      setStatus('Copied. Paste the message into Muse.');
    } catch {
      setStatus('Select and copy the message above, then paste it into Muse.');
    }
  }
  return (
    <>
      <button
        className="launch"
        aria-haspopup="dialog"
        onClick={() => {
          setStatus('');
          dialog.current?.showModal();
        }}
      >
        Launch demo
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path d="M3 17 17 3M5 3h12v12" fill="none" stroke="currentColor" strokeWidth="2.3" />
        </svg>
      </button>
      <dialog ref={dialog} aria-label="Launch demo">
        <form method="dialog">
          <button aria-label="Close">
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 5l14 14M5 19 19 5" stroke="currentColor" strokeWidth="2" />
            </svg>
          </button>
        </form>
        <h2>Start with Muse</h2>
        <p>
          {authorized
            ? 'Start the demo in the control room. Then send this message to Muse with your email address.'
            : 'Once the presenter starts the demo, send this message to your connected Muse agent with your email address.'}
        </p>
        <blockquote>{DEMO_PROMPT}</blockquote>
        <button className="launch" onClick={copy}>
          Copy message
        </button>
        {authorized && (
          <a href="/demo" target="_blank" rel="noopener noreferrer">
            Open control room
          </a>
        )}
        <p role="status">{status}</p>
      </dialog>
    </>
  );
}
