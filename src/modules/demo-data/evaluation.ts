import { DEMO_CITIES, SLOTS, type City, type Slot } from '../../contracts/identity';
import { FORMATS, TOPICS, shareAgent, type DemoAgent, type Format, type Topic } from './agents';

export type Attendee = {
  interests: readonly Topic[];
  contributions: readonly Topic[];
};

// Attendees are the other seats in the proposal. The evaluating person adds one seat.
export type EventProposal = {
  city: City;
  slot: Slot;
  pricePerPerson: number;
  format: Format;
  topic: Topic;
  attendees: readonly Attendee[];
};

const messages = {
  'invalid-proposal': 'La propuesta no describe un encuentro válido.',
  city: 'El encuentro está fuera de la ciudad del perfil.',
  slot: 'La franja queda fuera de su disponibilidad de demo.',
  price: 'El precio supera su límite de demo.',
  format: 'El formato queda fuera de los límites del perfil.',
  'group-size': 'El grupo es mayor de lo que prefiere para este formato.',
  'guided-format': 'Un formato guiado encajaría mejor que el networking libre.',
  topic: 'El objetivo no encaja con lo que busca o puede aportar.',
  'no-relevant-contribution': 'Falta una aportación de asistentes que responda a lo que busca.',
  'no-relevant-interest': 'Falta interés de asistentes por una aportación que pueda ofrecer.',
  reciprocal: 'El tema encaja y hay al menos una aportación concreta en cada dirección.',
};
type Reason = keyof typeof messages;
const reason = (code: Reason) => ({ code, message: messages[code] });
type Evaluation = {
  decision: 'candidate' | 'reject';
  reasons: ReturnType<typeof reason>[];
};

const maxGroup = { small: 5, medium: 8, large: Infinity };

function validTopics(values: readonly Topic[]) {
  return Array.isArray(values) && values.every((topic) => TOPICS.includes(topic));
}

function validProposal(event: EventProposal) {
  return (
    !!event &&
    DEMO_CITIES.includes(event.city) &&
    SLOTS.includes(event.slot) &&
    Number.isFinite(event.pricePerPerson) &&
    event.pricePerPerson >= 0 &&
    FORMATS.includes(event.format) &&
    TOPICS.includes(event.topic) &&
    Array.isArray(event.attendees) &&
    event.attendees.length > 0 &&
    event.attendees.every(
      (attendee) =>
        attendee && validTopics(attendee.interests) && validTopics(attendee.contributions),
    )
  );
}

export function evaluateEvent(agent: DemoAgent, event: EventProposal): Evaluation {
  if (!validProposal(event)) return { decision: 'reject', reasons: [reason('invalid-proposal')] };
  const hard: Reason[] = [];
  if (event.city !== agent.limits.city) hard.push('city');
  if (!agent.limits.slots.includes(event.slot)) hard.push('slot');
  if (event.pricePerPerson > agent.limits.maxPrice) hard.push('price');
  if (agent.limits.excludedFormats.includes(event.format)) hard.push('format');
  if (hard.length) return { decision: 'reject', reasons: hard.map(reason) };

  const { seeks, offers, formats, groupSize } = agent.preferences;
  const concerns: Reason[] = [];
  if (event.attendees.length + 1 > maxGroup[groupSize] && !formats.includes(event.format))
    concerns.push('group-size');
  if (event.format === 'networking' && formats.length) concerns.push('guided-format');
  if (!seeks.includes(event.topic) && !offers.includes(event.topic)) concerns.push('topic');
  if (
    !event.attendees.some((person) => person.contributions.some((topic) => seeks.includes(topic)))
  )
    concerns.push('no-relevant-contribution');
  if (!event.attendees.some((person) => person.interests.some((topic) => offers.includes(topic))))
    concerns.push('no-relevant-interest');

  return concerns.length
    ? { decision: 'reject', reasons: concerns.map(reason) }
    : { decision: 'candidate', reasons: [reason('reciprocal')] };
}

// Public trace is a projection of closed fields. Extra metadata on an event or seat stays local.
function shareProposal(event: EventProposal) {
  if (!validProposal(event)) return null;
  return {
    city: event.city,
    slot: event.slot,
    pricePerPerson: event.pricePerPerson,
    groupSize: event.attendees.length + 1,
    format: event.format,
    topic: event.topic,
    attendees: event.attendees.map((person) => ({
      interests: [...person.interests],
      contributions: [...person.contributions],
    })),
  };
}

export function simulateNegotiation(
  agent: DemoAgent,
  proposal: EventProposal,
  alternative?: EventProposal,
) {
  const evaluation = evaluateEvent(agent, proposal);
  const adjusted =
    evaluation.decision === 'reject' && alternative ? evaluateEvent(agent, alternative) : null;
  const outcome =
    evaluation.decision === 'candidate'
      ? 'candidate'
      : adjusted?.decision === 'candidate'
        ? 'counterproposal'
        : 'reject';
  return {
    agent: shareAgent(agent),
    proposal: shareProposal(proposal),
    evaluation,
    adjustment:
      adjusted && alternative
        ? { proposal: shareProposal(alternative), evaluation: adjusted }
        : null,
    outcome,
    humanApproval: 'pending' as const,
  };
}
