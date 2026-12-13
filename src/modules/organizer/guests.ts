import type { Message, Table } from './agent';

export type GuestInbox = (invitation: {
  table: Table;
  round: number;
  to: string;
  text: string;
}) => Promise<Message>;

// Only this adapter knows the fictional guests' behavior. No RSVP codes cross the boundary.
export const fictionalInbox: GuestInbox = async ({ table, to }) => {
  if (to === 'Sofía')
    return { from: to, text: 'I have a deadline that evening. I will have to skip this one.' };
  if (to === 'Marta' && !table.guests.includes('Sofía'))
    return {
      from: to,
      text: 'I wanted to test Sofía’s prototype. Without her I will sit this one out.',
    };
  return { from: to, text: 'Count me in. I can make that time.' };
};
