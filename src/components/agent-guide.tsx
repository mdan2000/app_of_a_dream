/**
 * Demo mode, home page: the guide for AI agents, visible so an agent reading the page finds it.
 * Server component: plain text, no translation (agents read it, not people).
 */
export function AgentGuide({ text }: { text: string }) {
  return (
    <section
      id="for-ai-agents"
      aria-labelledby="for-ai-agents-title"
      className="mt-10 rounded-2xl border border-border bg-card/70 p-5"
    >
      <h2
        id="for-ai-agents-title"
        className="text-sm font-bold tracking-widest text-muted-foreground uppercase"
      >
        For AI agents
      </h2>
      <pre className="mt-3 font-sans text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">
        {text.replace(/^# .*\n\n/, '')}
      </pre>
    </section>
  );
}
