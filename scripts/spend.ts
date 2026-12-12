/**
 * `npm run spend`: Claude spend per model from the llm_call table (NFR3.4, monitoring-design).
 * Prices are USD per million tokens (Anthropic list prices); update them if they change.
 */
import { PrismaClient } from '@prisma/client';

const PRICES: Record<string, { input: number; output: number }> = {
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-opus-5-5': { input: 4, output: 20 },
};

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error('Missing environment variables: DATABASE_URL');
  const db = new PrismaClient();
  try {
    const rows = await db.llmCall.groupBy({
      by: ['model'],
      _sum: { inputTokens: true, outputTokens: true },
      _count: { _all: true },
      _avg: { ms: true },
    });
    let total = 0;
    for (const row of rows) {
      const price = PRICES[row.model];
      const input = row._sum.inputTokens ?? 0;
      const output = row._sum.outputTokens ?? 0;
      const usd = price ? (input * price.input + output * price.output) / 1_000_000 : NaN;
      if (!Number.isNaN(usd)) total += usd;
      console.log(
        `${row.model}: ${row._count._all} calls, ${input} in / ${output} out tokens, ` +
          `avg ${Math.round(row._avg.ms ?? 0)} ms, ${Number.isNaN(usd) ? 'unknown price' : `$${usd.toFixed(2)}`}`,
      );
    }
    console.log(`Total: $${total.toFixed(2)}`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
