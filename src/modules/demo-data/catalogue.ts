import type { City } from '../../contracts/identity';

export const founders = [
  {
    name: 'Laura',
    comfortLevel: 4,
    preferredGroupSize: 'medium',
    interestsGoals:
      'Soy de Madrid. Pasé de vender software industrial a fundar un SaaS B2B. Tras cerrar la ronda sigo haciendo cada demo yo misma. Busco a alguien que haya automatizado el seguimiento sin perder el trato personal. Me gusta comparar procesos con ejemplos reales.',
    helpWith:
      'Levanté 1 M€ después de rehacer mi presentación. Puedo revisar las primeras diapositivas de una ronda y ensayar las preguntas que más me costaron.',
  },
  {
    name: 'James',
    comfortLevel: 3,
    preferredGroupSize: 'small',
    interestsGoals:
      'Vendí mi empresa de software en Londres y ahora invierto en fase semilla desde Madrid. Quiero entender cómo venden las startups españolas a grandes empresas. Prefiero escuchar un caso de cliente antes que un pitch.',
    helpWith:
      'Puedo explicar qué busco en las cifras de retención y cómo preparo una segunda reunión con un fundador.',
  },
  {
    name: 'Marta',
    comfortLevel: 5,
    preferredGroupSize: 'medium',
    interestsGoals:
      'Soy madrileña. Dejé la dirección de una aceleradora y estoy probando un programa para equipos que aún no tienen clientes. Busco gente de producto dispuesta a contar un experimento que salió mal. Disfruto conectando a personas en grupos diversos.',
    helpWith:
      'Ayudo a elegir aceleradora y, si hay encaje y permiso de ambas partes, puedo presentar a inversores de Madrid.',
  },
  {
    name: 'Diego',
    comfortLevel: 2,
    preferredGroupSize: 'small',
    interestsGoals:
      'Me mudé de Buenos Aires a Madrid con dos clientes de mi SaaS B2B y casi sin contactos aquí. Dudo entre levantar mi primera ronda o vivir de las ventas. Busco otro fundador para comparar números en confianza, sin tener que venderle nada.',
    helpWith:
      'Puedo compartir el guion de entrevistas con el que conseguí mis primeros pilotos en empresas y practicar una llamada comercial.',
  },
  {
    name: 'Sofía',
    comfortLevel: 2,
    preferredGroupSize: 'small',
    interestsGoals:
      'Soy de Madrid. Después de ocho años como abogada de startups en un despacho, quiero pasar a producto en una empresa de tecnología legal. He montado un prototipo para revisar contratos con IA. Busco a alguien que haya cambiado de profesión y pueda darme feedback concreto en un grupo pequeño.',
    helpWith:
      'He negociado pactos de socios en primeras rondas. Puedo ayudar a un fundador a preparar preguntas para sus inversores y explicar cómo trabaja un equipo jurídico.',
  },
  {
    name: 'Lucas',
    comfortLevel: 3,
    preferredGroupSize: 'small',
    interestsGoals:
      'En São Paulo trabajaba en atención al cliente. Pasé a crecimiento en un SaaS tras analizar por qué se iban los usuarios. Ahora en Madrid quiero probar una herramienta de IA con equipos jurídicos. Prefiero sentarme con alguien y probar un prototipo juntos.',
    helpWith:
      'Puedo enseñar cómo convertí mi experiencia de soporte en un portfolio de producto y revisar la retención de un SaaS antes de una ronda.',
  },
] as const;

const locations: Record<City, string[]> = {
  Madrid: ['Retiro', 'Chamberí', 'Malasaña', 'Letras'],
  Barcelona: ['Ciutadella', 'Gràcia', 'Born', 'Eixample'],
  Valencia: ['Turia', 'Ruzafa', 'Carmen', 'Cabanyal'],
  Sevilla: ['María Luisa', 'Triana', 'Alameda', 'Arenal'],
};

export function cityVenues(city: City) {
  return [0, 5, 10, 20].map((pricePerPerson, i) => {
    const area = locations[city][i];
    return {
      venueId: `demo-${city}-${i}`,
      city,
      pricePerPerson,
      name: `${['Paseo', 'Café', 'Club', 'Mesa'][i]} ${area}`,
      address: `Plaza de Encuentros, ${i + 1}, ${area}, ${city}`,
      hostName: ['Ana', 'Jordi', 'Lucía', 'Manuel'][i]!,
    };
  });
}
