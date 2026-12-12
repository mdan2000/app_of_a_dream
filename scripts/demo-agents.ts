import { readFileSync } from 'node:fs';
import { SLOTS, type City } from '../src/contracts/identity';
import { buildAgents } from '../src/modules/demo-data/agents';
import { simulateNegotiation, type EventProposal } from '../src/modules/demo-data/evaluation';

type Agenda = Pick<EventProposal, 'topic' | 'attendees'>;
const agendas: Record<City, [Agenda, Agenda]> = {
  Madrid: [
    {
      topic: 'clients',
      attendees: [
        { contributions: ['clients', 'fundraising'], interests: ['product'] },
        { contributions: ['automation'], interests: ['clients', 'fundraising'] },
      ],
    },
    {
      topic: 'fundraising',
      attendees: [
        // Alex's stated offer and request in the recorded rehearsal.
        { contributions: ['product', 'automation'], interests: ['fundraising'] },
        { contributions: ['fundraising', 'clients'], interests: ['product', 'clients'] },
      ],
    },
  ],
  Barcelona: [
    {
      topic: 'product',
      attendees: [
        { contributions: ['product', 'mentoring'], interests: ['automation'] },
        { contributions: ['automation'], interests: ['product', 'portfolio'] },
      ],
    },
    {
      topic: 'career',
      attendees: [
        { contributions: ['career', 'interviews'], interests: ['mentoring', 'portfolio'] },
        { contributions: ['portfolio', 'mentoring'], interests: ['career', 'interviews'] },
      ],
    },
  ],
  Valencia: [
    {
      topic: 'mentoring',
      attendees: [
        { contributions: ['mentoring'], interests: ['community', 'interviews'] },
        { contributions: ['career', 'portfolio'], interests: ['mentoring', 'product'] },
      ],
    },
    {
      topic: 'portfolio',
      attendees: [
        { contributions: ['portfolio', 'interviews'], interests: ['portfolio', 'mentoring'] },
        { contributions: ['career', 'mentoring'], interests: ['automation', 'interviews'] },
      ],
    },
  ],
  Sevilla: [
    {
      topic: 'community',
      attendees: [
        { contributions: ['community', 'clients'], interests: ['mentoring', 'partnerships'] },
        { contributions: ['mentoring'], interests: ['community', 'portfolio'] },
      ],
    },
    {
      topic: 'partnerships',
      attendees: [
        { contributions: ['clients', 'partnerships'], interests: ['mentoring', 'community'] },
        { contributions: ['mentoring', 'community'], interests: ['clients', 'partnerships'] },
      ],
    },
  ],
};

function describeProposal(event: ReturnType<typeof simulateNegotiation>['proposal']) {
  if (!event) return 'inválida';
  const people = event.attendees
    .map(
      ({ interests, contributions }) =>
        `busca ${interests.join('/')}, aporta ${contributions.join('/')}`,
    )
    .join(' | ');
  return `${event.city}, ${event.slot}, ${event.pricePerPerson} €, ${event.groupSize} personas, ${event.format}, tema ${event.topic} [${people}]`;
}

function describeEvaluation(evaluation: ReturnType<typeof simulateNegotiation>['evaluation']) {
  return `${evaluation.decision} (${evaluation.reasons.map((reason) => reason.message).join(' ')})`;
}

function main() {
  const [dataset, participantId, ...extra] = process.argv.slice(2);
  if ((dataset !== 'recorded' && dataset !== 'live') || extra.length)
    throw new Error('Uso: npm run demo:agents recorded|live [participantId ficticio]');

  const rows = JSON.parse(
    readFileSync(
      new URL('../kit_hackathon_networking/json/respuestas.json', import.meta.url),
      'utf8',
    ),
  );
  const agents = buildAgents(dataset, rows);
  const inspect = participantId
    ? agents.find(
        (agent) => agent.participantId === participantId && agent.memory.source === 'fiction',
      )
    : undefined;
  if (participantId && !inspect)
    throw new Error('El ID debe corresponder a uno de los seis perfiles ficticios de recorded.');

  const traces = agents.map((agent, index) => {
    const { city, slots } = agent.limits;
    const [initial, alternate] = agendas[city];
    return simulateNegotiation(
      agent,
      {
        ...initial,
        city,
        slot: index % 2 === 0 ? slots[0]! : SLOTS[index % SLOTS.length]!,
        pricePerPerson: [0, 5, 10, 20][index % 4]!,
        format: 'roundtable',
      },
      { ...alternate, city, slot: slots[0]!, pricePerPerson: 0, format: 'workshop' },
    );
  });

  console.log(`SIMULACIÓN LOCAL U5 (${dataset}) · aprobación humana pendiente`);
  console.log({
    evaluados: traces.length,
    candidatos: traces.filter((trace) => trace.outcome === 'candidate').length,
    rechazos: traces.filter((trace) => trace.outcome === 'reject').length,
    contrapropuestas: traces.filter((trace) => trace.outcome === 'counterproposal').length,
  });
  for (const trace of traces) {
    if (inspect && trace.agent.participantId !== inspect.participantId) continue;
    console.log(`\n${trace.agent.participantId} · Propuesta: ${describeProposal(trace.proposal)}`);
    console.log(`  Evaluación: ${describeEvaluation(trace.evaluation)}`);
    const adjustment = trace.adjustment;
    if (adjustment) {
      console.log(`  Ajuste: ${describeProposal(adjustment.proposal)}`);
      console.log(`  Revalidación: ${describeEvaluation(adjustment.evaluation)}`);
    }
    console.log(`  Resultado de simulación: ${trace.outcome}`);
  }
  if (inspect) {
    console.log(`\nMEMORIA FICTICIA PRIVADA · ${inspect.participantId}`);
    console.log(JSON.stringify(inspect.memory, null, 2));
  }
}

main();
