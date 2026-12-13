import { history } from './history';
import { graph } from './graph';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { DEMO_COOKIE, demoKeyMatches, rehearsal } from '@/modules/demo/config';
import { proposals } from './proposals';
import { Explorer } from './explorer';
export const metadata = { title: 'Meetings · DEGE', icons: { icon: '/dege/mark.svg' } };
export default async function Page() {
  if (!rehearsal() || !demoKeyMatches((await cookies()).get(DEMO_COOKIE)?.value)) notFound();
  // Keep the test recipient out of the serialized client props.
  return <Explorer host="" archive={history()} graph={graph()} proposals={proposals()} />;
}
