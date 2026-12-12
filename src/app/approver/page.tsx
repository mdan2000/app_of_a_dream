import { PageTitle } from '@/components/page-title';
import { requireRole } from '@/lib/server-session';
import { CityRows } from '@/slots/approver/city-rows';
import { TicketList } from '@/slots/approver/ticket-list';
import { services } from '@/stubs/register';

export const dynamic = 'force-dynamic';

/** S7 Pending meetings (approver only, BR1.6). Slots (C10): cityRows (U3), ticketList (U4). */
export default async function ApproverPage() {
  const session = await requireRole('approver');
  const app = services();
  app.identity.requireApprover(session);
  const [pending, approved] = await Promise.all([
    app.tickets.listPending(),
    app.tickets.listApproved(),
  ]);
  return (
    <>
      <PageTitle k="approver.title" />
      <CityRows />
      <TicketList initialTickets={[...pending, ...approved]} />
    </>
  );
}
