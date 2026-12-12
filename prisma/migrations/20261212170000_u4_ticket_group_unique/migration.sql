-- U4 Meetings (additive): at most one meeting ticket per match group.
-- Concurrent `group.formed` deliveries could each insert a ticket before; the unique index lets
-- the store insert with ON CONFLICT DO NOTHING instead.

-- Guard: never delete tickets (or the invitations and answers hanging off them) to make the
-- index fit. If duplicates exist, stop here and resolve them by hand first:
--   SELECT group_id, array_agg(ticket_id ORDER BY created_at) FROM meeting_ticket
--   GROUP BY group_id HAVING count(*) > 1;
DO $$
DECLARE
  duplicated integer;
BEGIN
  SELECT count(*) INTO duplicated FROM (
    SELECT group_id FROM "meeting_ticket" GROUP BY group_id HAVING count(*) > 1
  ) d;
  IF duplicated > 0 THEN
    RAISE EXCEPTION 'meeting_ticket has % group(s) with more than one ticket; resolve them before adding meeting_ticket_group_id_key', duplicated;
  END IF;
END $$;

-- CreateIndex
CREATE UNIQUE INDEX "meeting_ticket_group_id_key" ON "meeting_ticket"("group_id");
