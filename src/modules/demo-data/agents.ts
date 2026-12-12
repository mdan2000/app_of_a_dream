import type { City, PreferredGroupSize, Slot } from '../../contracts/identity';
import { buildDataset, type Dataset } from './dataset';

const topicPatterns = {
  career:
    /\b(cambiar de (trabajo|sector)|cambio (de|profesional)|transicion|salto|mercado laboral|recicla\w*|reinven\w*|mudar\w*)\b/,
  interviews: /\b(entrevist\w*|simulacro|procesos de seleccion)\b/,
  portfolio: /\b(cv|curriculum|portfolio|visibilidad|marca personal)\b/,
  mentoring: /\b(mentor\w*|aprender|orienta\w*|asesora\w*)\b/,
  clients: /\b(client\w*|vent(a|as)|comercial\w*|encargos|pilotos)\b/,
  partnerships:
    /\b(proveedor\w*|partners?|colabora\w*|socios?|cofundador\w*|contrata\w*|talento)\b/,
  fundraising: /\b(inversion|inversor(?:es)?|invertir|rondas?|financiacion|aceleradora\w*)\b/,
  product: /\b(producto|prototip\w*|retencion|validacion|experiment\w*)\b/,
  automation: /\b(automatiza\w*|ia|inteligencia artificial)\b/,
  community: /\b(conocer gente|presentar a gente|contactos|comunidad\w*|conexiones|mi red)\b/,
};
export type Topic = keyof typeof topicPatterns;
export const TOPICS = Object.keys(topicPatterns) as Topic[];

export const FORMATS = ['roundtable', 'workshop', 'networking', 'pitch'] as const;
export type Format = (typeof FORMATS)[number];

type Row = Parameters<typeof buildDataset>[1][number];
type Memory = {
  source: 'survey' | 'fiction';
  role: string | null;
  career: string | null;
  situation: string | null;
  social: string | null;
  recent: string | null;
  aspirations: string | null;
  concern: string | null;
  networkFriction: string | null;
  pastAttempts: string | null;
  idealIntroduction: string | null;
  responsePreference: string | null;
  request: string | null;
  contribution: string | null;
  mentoringTopic: string | null;
};

type Preferences = {
  source: 'survey-heuristic' | 'fiction';
  seeks: readonly Topic[];
  offers: readonly Topic[];
  formats: readonly Format[];
  groupSize: PreferredGroupSize;
};

export type DemoAgent = {
  participantId: string;
  memory: Memory;
  limits: {
    city: City;
    slots: readonly Slot[];
    maxPrice: number;
    excludedFormats: readonly Format[];
  };
  preferences: Preferences;
};

const answer = (value: unknown) => (typeof value === 'string' && value.trim()) || null;

function topics(...fields: (string | null)[]): Topic[] {
  const text = fields.join(' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return TOPICS.filter((topic) => topicPatterns[topic].test(text));
}

function surveyMemory(row: Row): Memory {
  return {
    source: 'survey',
    role: [row.rol_actual, row.sector].map(answer).filter(Boolean).join(' · ') || null,
    career: answer(row.trayectoria),
    situation: answer(row.p02_situacion_detalle),
    social: answer(row.p04_con_quien_te_has_conectado),
    recent: answer(row.cambios_recientes),
    aspirations: answer(row.p10_objetivos),
    concern: answer(row.p09_reto_profesional),
    networkFriction: answer(row.p12_mayor_frustracion),
    pastAttempts: answer(row.p13_que_has_probado),
    idealIntroduction: answer(row.p17_herramienta_ideal),
    responsePreference: answer(row.p25_que_te_hace_contestar),
    request: answer(row.p11_conexiones_que_buscas),
    contribution: answer(row.p22_puede_ayudar),
    mentoringTopic: answer(row.p22_tema_mentoria),
  };
}

function surveyPreferences(memory: Memory) {
  const introduction = [memory.idealIntroduction, memory.responsePreference]
    .join(' ')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
  const formats: Format[] = [];
  if (/\b(simulacro|practicar|revisar|feedback)\b/.test(introduction)) formats.push('workshop');
  if (
    /\b(pocas personas|grupos? pequenos?|de una en una|charla|caso concreto)\b/.test(introduction)
  )
    formats.push('roundtable');

  return {
    source: 'survey-heuristic' as const,
    seeks: topics(memory.request, memory.aspirations, memory.concern),
    offers: topics(memory.contribution, memory.mentoringTopic),
    formats,
  };
}

type Fiction = {
  memory: Omit<Memory, 'source' | 'mentoringTopic' | 'networkFriction'>;
  seeks: readonly Topic[];
  offers: readonly Topic[];
  formats: readonly Format[];
  excludedFormats?: readonly Format[];
};

const fiction: Record<string, Fiction> = {
  'founder-laura': {
    memory: {
      role: 'Fundadora de un SaaS B2B en Madrid',
      career: 'Vendió software industrial antes de montar su empresa.',
      situation: 'Sigue haciendo todas las demos. Solo quiere probar un cambio pequeño cada vez.',
      social: 'Conoce a otras fundadoras en Madrid y suele quedar para comparar procesos.',
      recent: 'Cerró una ronda de 1 M€ tras rehacer su presentación.',
      aspirations: 'Automatizar el seguimiento comercial sin perder el trato personal.',
      concern: 'Que una secuencia automática haga sentir ignorado a un cliente.',
      pastAttempts:
        'Probó una plantilla tras las demos. Las respuestas útiles seguían llegando cuando escribía ella.',
      idealIntroduction: 'Una sesión de trabajo sobre un flujo real de seguimiento.',
      responsePreference: 'Responde cuando puede comparar dos ejemplos concretos.',
      request: 'Revisar con alguien como Alex cómo automatizar un seguimiento sin perder contexto.',
      contribution:
        'Revisar las primeras diapositivas de una ronda y ensayar las preguntas difíciles.',
    },
    seeks: ['automation', 'clients'],
    offers: ['fundraising'],
    formats: ['workshop'],
  },
  'founder-james': {
    memory: {
      role: 'Inversor semilla en Madrid',
      career: 'Fundó y vendió una empresa de software en Londres.',
      situation: 'Está aprendiendo cómo se compra software empresarial en España.',
      social:
        'Su red anterior sigue en Londres. En Madrid busca conversaciones en grupos pequeños.',
      recent: 'Empezó a invertir desde Madrid tras la venta.',
      aspirations: 'Entender cómo llega un SaaS español a su primer cliente grande.',
      concern: 'Una presentación comercial puede omitir cómo se ganó y retuvo el cliente.',
      pastAttempts:
        'Ha escuchado presentaciones breves. En los casos de cliente encuentra más detalle.',
      idealIntroduction: 'Una mesa pequeña sobre un caso de cliente. Descarta sesiones de pitches.',
      responsePreference:
        'Un ejemplo sobre una venta difícil le interesa más que compartir un deck.',
      request:
        'Escuchar un caso de venta a una empresa grande, desde el primer contacto al piloto.',
      contribution: 'Explicar qué señales de retención mira y cómo prepara una segunda reunión.',
    },
    seeks: ['clients'],
    offers: ['fundraising', 'product'],
    formats: ['roundtable'],
    excludedFormats: ['pitch'],
  },
  'founder-marta': {
    memory: {
      role: 'Diseña un programa para startups en Madrid',
      career: 'Dirigió una aceleradora.',
      situation: 'Está probando un programa para equipos que aún no tienen clientes.',
      social: 'Disfruta reuniendo a gente de distintos sectores en Madrid.',
      recent: 'Dejó la dirección de la aceleradora para probar el nuevo programa.',
      aspirations: 'Ayudar a equipos a aprender antes de crecer.',
      concern: 'Que los primeros equipos confundan interés educado con demanda.',
      pastAttempts: 'En la aceleradora usó mentorías y sesiones de experimentos entre equipos.',
      idealIntroduction:
        'Una sesión en la que alguien de producto pueda contar un experimento fallido.',
      responsePreference: 'Le atrae un caso que reconozca qué salió mal y qué cambió después.',
      request: 'Desmontar un experimento de producto y revisar con el grupo qué se aprendió.',
      contribution:
        'Comparar aceleradoras y orientar sobre inversores locales. Cualquier presentación requeriría permiso de ambas partes.',
    },
    seeks: ['product', 'mentoring'],
    offers: ['fundraising', 'mentoring'],
    formats: ['workshop', 'roundtable'],
  },
  'founder-diego': {
    memory: {
      role: 'Fundador de un SaaS B2B en Madrid',
      career: 'Consiguió sus dos primeros clientes en Buenos Aires.',
      situation: 'Duda entre una primera ronda y financiarse con ventas.',
      social: 'Se mudó con pocos contactos en Madrid y prefiere grupos pequeños.',
      recent: 'Se instaló en Madrid mientras sigue atendiendo a sus primeros clientes.',
      aspirations: 'Decidir cómo financiar el negocio y ganar clientes locales.',
      concern:
        'Que una conversación para pedir consejo se convierta en tener que vender su empresa.',
      pastAttempts: 'Usó entrevistas con empresas para conseguir sus pilotos.',
      idealIntroduction:
        'Comparar en confianza números aproximados con otro fundador, en una sesión sin pitches.',
      responsePreference: 'Acepta una pregunta concreta que ambas personas puedan contestar.',
      request: 'Comparar el coste de crecer con ventas con el de levantar una primera ronda.',
      contribution: 'Compartir su guion de entrevistas de cliente y ensayar una llamada de ventas.',
    },
    seeks: ['fundraising', 'clients'],
    offers: ['clients', 'product'],
    formats: ['roundtable'],
    excludedFormats: ['pitch'],
  },
  'founder-sofia': {
    memory: {
      role: 'Abogada de startups en Madrid',
      career: 'Ocho años en un despacho. Está buscando pasar a producto en tecnología legal.',
      situation: 'Construyó un prototipo para revisar contratos con IA.',
      social:
        'Conoce el ecosistema legal de Madrid y quiere conocer a gente de producto en grupos pequeños.',
      recent: 'Tiene una primera versión del prototipo lista para enseñar.',
      aspirations: 'Conseguir un rol de producto y afinar el prototipo.',
      concern: 'No sabe si sus ejemplos jurídicos cuentan como experiencia de producto.',
      pastAttempts: 'Montó un flujo de revisión de contratos para enseñar lo que sabe hacer.',
      idealIntroduction: 'Probar el flujo con alguien que haya cambiado de profesión.',
      responsePreference: 'Prefiere recibir una observación concreta sobre el prototipo.',
      request: 'Revisar el prototipo y preguntar cómo explicar su cambio profesional.',
      contribution: 'Preparar preguntas sobre pactos de socios para una primera ronda.',
    },
    seeks: ['career', 'product', 'automation'],
    offers: ['fundraising'],
    formats: ['workshop'],
  },
  'founder-lucas': {
    memory: {
      role: 'Trabaja en crecimiento de un SaaS en Madrid',
      career:
        'Pasó de atención al cliente a crecimiento en São Paulo tras estudiar por qué se iban los usuarios.',
      situation: 'Busca equipos jurídicos con los que probar una herramienta de IA.',
      social: 'Está construyendo una red local a partir de sesiones prácticas.',
      recent: 'Empezó a buscar en Madrid personas que puedan probar su prototipo.',
      aspirations: 'Encontrar un flujo jurídico repetitivo que la herramienta pueda resolver.',
      concern: 'Que una demo atractiva esconda un problema que el equipo no tiene.',
      pastAttempts: 'Creó un portfolio con sus análisis de soporte y abandono.',
      idealIntroduction: 'Sentarse con alguien que pruebe un flujo y explique dónde se atasca.',
      responsePreference: 'Le interesa una invitación a traer un prototipo y probarlo juntos.',
      request: 'Probar una tarea jurídica con el prototipo y observar dónde falla.',
      contribution:
        'Revisar métricas de retención y explicar cómo construyó su portfolio de producto.',
    },
    seeks: ['product', 'automation'],
    offers: ['portfolio', 'career', 'fundraising', 'product'],
    formats: ['workshop'],
  },
};

export function buildAgents(dataset: Dataset, rows: Row[]): DemoAgent[] {
  const { people } = buildDataset(dataset, rows);
  const byId = new Map(
    rows.map((row) => [`${answer(row.ciudad)}/kit-${answer(row.id)?.toLowerCase()}`, row]),
  );
  return people.map((profile) => {
    const { participantId, city, freeSlots, budgetMax, preferredGroupSize } = profile;
    const authored = fiction[participantId];
    const memory: Memory = authored
      ? { source: 'fiction', ...authored.memory, mentoringTopic: null, networkFriction: null }
      : surveyMemory(byId.get(`${city}/${participantId}`)!);
    const preferences = authored
      ? {
          source: 'fiction' as const,
          seeks: authored.seeks,
          offers: authored.offers,
          formats: authored.formats,
        }
      : surveyPreferences(memory);
    return {
      participantId,
      memory,
      limits: {
        city,
        slots: freeSlots,
        maxPrice: budgetMax ?? 0,
        excludedFormats: [...(authored?.excludedFormats ?? [])],
      },
      preferences: {
        source: preferences.source,
        seeks: [...preferences.seeks],
        offers: [...preferences.offers],
        formats: [...preferences.formats],
        groupSize: preferredGroupSize ?? 'medium',
      },
    };
  });
}

// Share only simulated identity and city. Private answers and inferred preferences stay local.
export function shareAgent(agent: DemoAgent) {
  return { participantId: agent.participantId, city: agent.limits.city };
}
