// Only registered for local rehearsals. Hosting and coffee are fictional.
export const shakers = {
  city: 'Madrid',
  name: 'Shakers',
  address: 'Calle de Zurbano, 71, Madrid',
  hostName: 'Shakers team',
  pricePerPerson: 0,
  mapUrl: 'https://www.google.com/maps/search/?api=1&query=Calle+de+Zurbano+71+Madrid',
  source:
    'https://www.shakersworks.com/ai-tour-madrid-ia-para-ctos-y-l%C3%ADderes-tecnol%C3%B3gicos',
  notes: 'Rehearsal only. Coffee and room use are illustrative.',
};
export const tableName = 'Founders’ Table at Shakers';
export function requestFor(count: number, when: string, revision: boolean) {
  return revision
    ? `Our group has changed. Would the same room and time still work for ${count} people instead of six?`
    : `Could you host ${count} people for coffee at the Shakers office on ${when}? The founders and investors will spend two hours discussing a first seed round.`;
}
