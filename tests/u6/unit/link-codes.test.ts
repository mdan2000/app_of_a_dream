import { describe, expect, it } from 'vitest';
import {
  CODE_ALPHABET,
  INVALID_CODE_MESSAGE,
  InvalidLinkCode,
  UNUSED_CODE_MS,
  USED_CODE_MS,
  formatLinkCode,
  generateLinkCode,
  issueLink,
  normalizeLinkCode,
  requireUsableLink,
} from '@/modules/agent-gateway/link-codes';
import type { AgentLink } from '@/modules/agent-gateway/types';
import { MemoryAgentStore } from '../fakes/memory-agent-store';

const NOW = new Date('2026-12-12T10:00:00Z');
const later = (ms: number) => new Date(NOW.getTime() + ms);

function link(overrides: Partial<AgentLink> = {}): AgentLink {
  return {
    linkCode: 'ABCDEFGH',
    participantId: 'p1',
    agentType: 'muse',
    status: 'waiting',
    missingFields: [],
    defaultedFields: [],
    createdAt: NOW,
    expiresAt: later(UNUSED_CODE_MS),
    connectedAt: null,
    ...overrides,
  };
}

describe('link codes (FR3.5, AC2.2.4)', () => {
  it('generates 8 characters from an alphabet with no 0/O or 1/I', () => {
    expect(CODE_ALPHABET).not.toMatch(/[0O1I]/);
    for (let i = 0; i < 200; i += 1) {
      const code = generateLinkCode();
      expect(code).toMatch(/^[A-Z2-9]{8}$/);
      for (const ch of code) expect(CODE_ALPHABET).toContain(ch);
    }
  });

  it('uses the given random source, so codes differ', () => {
    const codes = new Set(Array.from({ length: 50 }, () => generateLinkCode()));
    expect(codes.size).toBeGreaterThan(45);
    expect(generateLinkCode(() => Buffer.alloc(8, 0))).toBe('AAAAAAAA');
  });

  it('formats as ABCD-EFGH and normalises what an agent sends back', () => {
    expect(formatLinkCode('ABCDEFGH')).toBe('ABCD-EFGH');
    expect(normalizeLinkCode(' abcd-efgh ')).toBe('ABCDEFGH');
    expect(normalizeLinkCode('abcd efgh')).toBe('ABCDEFGH');
  });

  it('accepts a waiting code inside its first 30 minutes', () => {
    const ok = link();
    expect(requireUsableLink(ok, later(UNUSED_CODE_MS - 1))).toBe(ok);
  });

  it('rejects an unused code 30 minutes after it was created', () => {
    expect(() => requireUsableLink(link(), later(UNUSED_CODE_MS))).toThrow(InvalidLinkCode);
  });

  it('keeps a used code valid for 24 hours after first use', () => {
    const used = link({
      status: 'connected',
      connectedAt: later(60_000),
      expiresAt: later(60_000 + USED_CODE_MS),
    });
    expect(requireUsableLink(used, later(USED_CODE_MS))).toBe(used);
    expect(() => requireUsableLink(used, later(60_000 + USED_CODE_MS))).toThrow(InvalidLinkCode);
  });

  it('rejects unknown and expired codes with one message', () => {
    for (const bad of [null, link({ status: 'expired' })]) {
      expect(() => requireUsableLink(bad, NOW)).toThrow(INVALID_CODE_MESSAGE);
    }
    expect(INVALID_CODE_MESSAGE).toBe('This code is invalid or expired.');
  });

  it('issues a code tied to one participant that expires in 30 minutes', async () => {
    const store = new MemoryAgentStore();
    const issued = await issueLink(store, { participantId: 'p1', agentType: 'dots', now: NOW });
    expect(issued).toMatchObject({
      participantId: 'p1',
      agentType: 'dots',
      status: 'waiting',
      expiresAt: later(UNUSED_CODE_MS),
    });
    expect(await store.findLink(issued.linkCode)).toMatchObject({ participantId: 'p1' });
  });

  it('a new code for the same person expires the old one, not other people’s', async () => {
    const store = new MemoryAgentStore();
    const first = await issueLink(store, { participantId: 'p1', agentType: 'muse', now: NOW });
    const other = await issueLink(store, { participantId: 'p2', agentType: 'muse', now: NOW });
    const second = await issueLink(store, { participantId: 'p1', agentType: 'muse', now: NOW });
    expect((await store.findLink(first.linkCode))?.status).toBe('expired');
    expect((await store.findLink(second.linkCode))?.status).toBe('waiting');
    expect((await store.findLink(other.linkCode))?.status).toBe('waiting');
  });

  it('retries when a generated code is already taken', async () => {
    const store = new MemoryAgentStore();
    const codes = ['AAAAAAAA', 'AAAAAAAA', 'BBBBBBBB'];
    const gen = () => codes.shift()!;
    const a = await issueLink(store, { participantId: 'p1', agentType: 'muse', now: NOW, gen });
    const b = await issueLink(store, { participantId: 'p2', agentType: 'muse', now: NOW, gen });
    expect([a.linkCode, b.linkCode]).toEqual(['AAAAAAAA', 'BBBBBBBB']);
  });
});
