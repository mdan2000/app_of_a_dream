import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { DEMO_COOKIE, demoKeyMatches, rehearsal } from '@/modules/demo/config';
import { Live } from './live';
export const metadata = { title: 'DEGE · Live' };
export default async function Page() {
  if (!rehearsal() || !demoKeyMatches((await cookies()).get(DEMO_COOKIE)?.value)) notFound();
  return <Live />;
}
