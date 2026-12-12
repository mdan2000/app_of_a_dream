/** Chat copy (EN/ES) kept inside U2 so the shared i18n files stay untouched. Pure: safe for the client. */
export type ChatLang = 'en' | 'es';
export const PART_KEYS = ['interests', 'style', 'slots', 'budget', 'city'] as const;
export type PartKey = (typeof PART_KEYS)[number];

interface Phrases {
  greeting: string;
  welcomeBack: string;
  questions: Record<PartKey, string>;
  complete: string;
  outOfArea: string;
  error: string;
  retry: string;
  send: string;
  messageLabel: string;
  placeholder: string;
  progress: string;
  seeLearned: string;
  typing: string;
}

export const PHRASES: Record<ChatLang, Phrases> = {
  en: {
    greeting:
      "Hi! I'm here to get to know you so we can find people you'll click with. Who are you looking for, and what could you help them with?",
    welcomeBack: 'Welcome back! Your answers are saved, so we can pick up where we left off.',
    questions: {
      interests: 'What are you looking for, and what are you into?',
      style:
        'How comfortable are you meeting strangers (1 = not at all, 5 = very), and do you prefer small, medium or large groups?',
      slots: 'When are you usually free (weekday or weekend; morning, afternoon or evening)?',
      budget: 'What is the most you would spend per meeting, in whole euros? Free is fine too.',
      city: 'Which city are you in?',
    },
    complete: "That's everything I needed. Have a look at what I learned about you.",
    outOfArea:
      'The demo runs in Madrid, Barcelona, Valencia and Sevilla for now. Your profile is saved.',
    error: 'I lost the connection. Your answers are saved. Try again.',
    retry: 'Try again',
    send: 'Send',
    messageLabel: 'Your message',
    placeholder: 'Type your answer…',
    progress: 'Profile {done} of 5',
    seeLearned: 'See what I learned',
    typing: 'Typing…',
  },
  es: {
    greeting:
      '¡Hola! Estoy aquí para conocerte y encontrar gente con la que conectes. ¿A quién te gustaría conocer y en qué podrías ayudarle?',
    welcomeBack: '¡Bienvenido de nuevo! Tus respuestas están guardadas, seguimos donde lo dejamos.',
    questions: {
      interests: '¿Qué buscas y qué te interesa?',
      style:
        '¿Qué tan cómodo te sientes conociendo gente nueva (1 = nada, 5 = mucho) y prefieres grupos pequeños, medianos o grandes?',
      slots: '¿Cuándo sueles estar libre (entre semana o fin de semana; mañana, tarde o noche)?',
      budget:
        '¿Cuál es lo máximo que gastarías por encuentro, en euros enteros? Gratis también vale.',
      city: '¿En qué ciudad vives?',
    },
    complete: 'Eso es todo lo que necesitaba. Mira lo que he aprendido de ti.',
    outOfArea:
      'La demo solo funciona en Madrid, Barcelona, Valencia y Sevilla por ahora. Tu perfil está guardado.',
    error: 'Perdí la conexión. Tus respuestas están guardadas. Inténtalo de nuevo.',
    retry: 'Reintentar',
    send: 'Enviar',
    messageLabel: 'Tu mensaje',
    placeholder: 'Escribe tu respuesta…',
    progress: 'Perfil {done} de 5',
    seeLearned: 'Ver lo que he aprendido',
    typing: 'Escribiendo…',
  },
};
