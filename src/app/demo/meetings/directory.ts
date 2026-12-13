import { shakers } from '@/modules/demo/shakers';
import bookingVenues from '../../../../data/venues.json';

// Browse-only suggestions. The demo hosts and per-person budgets are illustrative.
function madrid(
  name: string,
  address: string,
  hostName: string,
  pricePerPerson: number,
  slug: string,
) {
  return {
    city: 'Madrid',
    name,
    address,
    hostName,
    pricePerPerson,
    mapUrl:
      'https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent(name + ', ' + address),
    source: 'https://www.esmadrid.com/informacion-turistica/' + slug,
    notes: 'Demo meeting point only. Budget excludes ticketed exhibitions and events.',
  };
}

const venues = [
  ...bookingVenues,
  shakers,
  madrid('Matadero Madrid', 'Plaza de Legazpi, 8, Madrid', 'Clara', 0, 'matadero-madrid'),
  madrid('La Casa Encendida', 'Ronda de Valencia, 2, Madrid', 'Andrés', 0, 'la-casa-encendida'),
  madrid('Conde Duque', 'Calle del Conde Duque, 11, Madrid', 'Alba', 0, 'conde-duque'),
  madrid('CaixaForum Madrid', 'Paseo del Prado, 36, Madrid', 'Mario', 10, 'caixaforum-madrid'),
] satisfies typeof bookingVenues;

export default venues;
