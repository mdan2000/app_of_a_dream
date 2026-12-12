import type { City } from '../../contracts/identity';

export const founders = [
  [
    'Laura',
    'Madrileña, fundadora de SaaS B2B. Busco ideas para automatizar ventas.',
    'Levanté 1 M€ y puedo revisar presentaciones para inversores.',
  ],
  [
    'James',
    'Inversor ángel de Londres en Madrid. Quiero conocer fundadores en fase semilla.',
    'Explico cómo evalúo una primera ronda y las métricas de SaaS.',
  ],
  [
    'Marta',
    'Madrileña, exdirectora de aceleradora. Busco mentores de producto.',
    'Presento a fundadores a inversores de Madrid.',
  ],
  [
    'Diego',
    'Fundador de SaaS B2B de Buenos Aires en Madrid. Preparo mi primera ronda y busco otros fundadores.',
    'Comparto experiencias de venta a empresas y validación de producto.',
  ],
  [
    'Sofía',
    'Abogada madrileña de startups. Quiero automatizar procesos con IA.',
    'Ayudo a entender pactos de socios y acuerdos de inversión.',
  ],
  [
    'Lucas',
    'Especialista en crecimiento de São Paulo en Madrid. Busco colaborar con fundadores de SaaS.',
    'Ayudo a medir adquisición y retención antes de levantar capital.',
  ],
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
