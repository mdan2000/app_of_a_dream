/// <reference types="next/image-types/global" />
import Image from 'next/image';
import alex from '../../../../demo-film/assets/Alex.jpg';
import laura from '../../../../demo-film/assets/Laura.jpg';
import diego from '../../../../demo-film/assets/Diego.jpg';
import james from '../../../../demo-film/assets/James.jpg';
import sofia from '../../../../demo-film/assets/Sofía.jpg';
import marta from '../../../../live-demo/Marta.jpg';
import type { Meeting } from './proposals';

export type Guest = Meeting['guests'][number];

export const portraits: Record<string, typeof alex> = {
  Alex: alex,
  Laura: laura,
  Diego: diego,
  James: james,
  Sofía: sofia,
  Marta: marta,
};

export function Avatar({ guest: g }: { guest: Pick<Guest, 'name' | 'profileId'> }) {
  const source = g.profileId ? '/dege/people/' + g.profileId + '.jpg' : portraits[g.name];
  return source ? <Image src={source} alt="" width={88} height={88} unoptimized /> : null;
}

export const withdrew = (g: Guest) => g.status === 'Declined' || g.status === 'Out';
export const settled = (g: Guest) => g.status === 'Confirmed' || g.status === 'Accepted';

/** Invitation number at which this guest said no, when the run recorded it. */
export function leftAt(meeting: Meeting, name: string) {
  const round = meeting.decisions?.findIndex((answers) => answers[name] === 'Declined') ?? -1;
  return round < 0 ? 0 : round + 1;
}
