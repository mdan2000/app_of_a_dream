import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import localFont from 'next/font/local';
import { DEMO_COOKIE, demoKeyMatches, rehearsal } from '@/modules/demo/config';
import { history } from '../meetings/history';
import { archivedStory, sample } from './story';
import { Focus } from './focus';

const serif = localFont({
  src: '../../../../studio/traced/assets/serif.woff2',
  weight: '200 800',
  variable: '--reader',
});
const sans = localFont({
  src: '../../../../studio/traced/assets/sans.woff2',
  weight: '200 800',
  variable: '--manrope',
});
export const metadata = { title: 'Focus · DEGE', icons: { icon: '/dege/mark.svg' } };

function replay() {
  try {
    for (const meeting of history()) {
      const story = archivedStory(meeting);
      if (story) return story;
    }
  } catch {
    // A partial local recording must not prevent following the feed.
  }
  return sample();
}

export default async function Page() {
  if (!rehearsal() || !demoKeyMatches((await cookies()).get(DEMO_COOKIE)?.value)) notFound();
  return <Focus fonts={serif.variable + ' ' + sans.variable} replay={replay()} />;
}
