import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { SLOTS } from '../src/contracts/identity';
import { buildDataset } from '../src/modules/demo-data/dataset';
import { resetDemo } from '../src/modules/demo-data/reset';

// Never take the reset target from the environment, .env files or CLI arguments.
const url = 'postgresql://demo:local-demo@127.0.0.1:5434/app_demo';
const env = { ...process.env, DATABASE_URL: url, DIRECT_URL: url };
function run(cmd: string, args: string[]) {
  execFileSync(cmd, args, { env, stdio: 'inherit' });
}

async function main() {
  const [command, dataset, ...extra] = process.argv.slice(2);
  if (command === 'dev' && !dataset) {
    Object.assign(env, {
      LLM_MODE: process.env.LLM_MODE === 'real' ? 'real' : 'fake',
      SESSION_SECRET: randomBytes(32).toString('hex'),
      INTERNAL_TOKEN: randomBytes(32).toString('hex'),
      APP_ORIGIN: 'http://127.0.0.1:3055',
    });
    run('next', ['dev', '--hostname', '127.0.0.1', '--port', '3055']);
    return;
  }
  if (
    (command !== 'reset' && command !== 'preview') ||
    !['live', 'recorded'].includes(dataset ?? '') ||
    extra.length > (command === 'preview' ? 1 : 0)
  ) {
    throw new Error(
      'Usage: npm run demo:reset live|recorded or npm run demo:preview live|recorded [profile-id]',
    );
  }
  const rows = JSON.parse(readFileSync('kit_hackathon_networking/json/respuestas.json', 'utf8'));
  const data = buildDataset(dataset === 'live' ? 'live' : 'recorded', rows);
  if (command === 'preview' && extra.length) {
    const id = extra[0]!.toLowerCase();
    const person = data.people.find(
      (p) => p.participantId === id || p.participantId === 'kit-' + id,
    );
    if (!person) throw new Error('Unknown profile in ' + dataset + ': ' + id);
    console.log(person.name, person.city, person.freeSlots.join(', '), person.budgetMax + ' €');
    console.log(person.interestsGoals);
    console.log(person.helpWith);
    return;
  }
  const { original, extra: added, excluded, defaults, coverage } = data.report;
  console.log(dataset, {
    original,
    added,
    participants: data.people.length,
    venues: data.venues.length,
    excluded: rows.length - original,
    defaults,
  });
  if (command === 'preview') console.log('Excluded by city', excluded);
  console.table(coverage);
  if (original !== 114 || coverage.some((row) => SLOTS.some((slot) => row[slot] < 2)))
    throw new Error('Unexpected kit size or insufficient availability');
  if (command === 'preview') return;
  if (process.env.DOCKER_HOST && !process.env.DOCKER_HOST.startsWith('unix://'))
    throw new Error('Use local Docker');
  const host = execFileSync(
    'docker',
    ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'],
    { encoding: 'utf8' },
  ).trim();
  if (!host.startsWith('unix://')) throw new Error('Use a local Docker context');
  run('docker', [
    'compose',
    '-p',
    'connection-demo',
    '-f',
    'docker-compose.demo.yml',
    'up',
    '-d',
    '--wait',
  ]);
  run('prisma', ['migrate', 'deploy']);
  const db = new PrismaClient({ datasourceUrl: url });
  try {
    console.log('Demo ready', await resetDemo(db, data));
    console.log('npm run demo:dev  |  approver@example.com / local-demo-only');
  } finally {
    await db.$disconnect();
  }
}
await main();
