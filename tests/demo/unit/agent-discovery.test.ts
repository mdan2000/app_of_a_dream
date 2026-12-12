import { afterEach, describe, expect, it } from 'vitest';
import { GET as llms } from '@/app/llms.txt/route';
import { POST as joinPost } from '@/app/api/agent/join/route';
import { GET as joinLink } from '@/app/join/route';
import { agentGuide, looksLikeAgent } from '@/modules/demo/join';
import { publicOrigin } from '@/modules/demo/origin';

const SITE = 'https://demo.example';

describe('agent discovery (demo mode)', () => {
  afterEach(() => {
    delete process.env.DEMO_MODE;
  });

  it('the guide names all three ways in and what to do with DEGE emails', () => {
    const text = agentGuide(SITE);
    expect(text).toContain(`${SITE}/api/mcp`);
    expect(text).toContain("linkCode = your person's email address");
    expect(text).toContain(`POST ${SITE}/api/agent/join`);
    expect(text).toContain(`${SITE}/join?email=EMAIL`);
    expect(text).toContain("Yes, I'll be there");
    expect(text).toContain('interests and goals');
  });

  it('serves /llms.txt only in demo mode', async () => {
    expect((await llms(new Request(`${SITE}/llms.txt`))).status).toBe(404);
    process.env.DEMO_MODE = 'true';
    const response = await llms(new Request(`${SITE}/llms.txt`));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
    expect(await response.text()).toContain('instructions for AI agents');
  });

  it('refuses joins outside demo mode and explains a malformed one', async () => {
    const post = (body: unknown) =>
      joinPost(
        new Request(`${SITE}/api/agent/join`, { method: 'POST', body: JSON.stringify(body) }),
      );
    expect((await post({ email: 'a@b.co', description: 'x' })).status).toBe(404);
    expect((await joinLink(new Request(`${SITE}/join?email=a@b.co&about=x`))).status).toBe(404);
    process.env.DEMO_MODE = 'true';
    const bad = await post({ email: 'not-an-email', description: 'x' });
    expect(bad.status).toBe(400);
    expect((await bad.json()).message).toContain('"email"');
    const noJson = await joinPost(
      new Request(`${SITE}/api/agent/join`, { method: 'POST', body: 'x' }),
    );
    expect(noJson.status).toBe(400);
    const link = await joinLink(new Request(`${SITE}/join?email=a@b.co`));
    expect(link.status).toBe(400);
    expect(await link.text()).toContain('/llms.txt');
  });

  it('uses APP_ORIGIN for links, else the request origin', () => {
    const saved = process.env.APP_ORIGIN;
    process.env.APP_ORIGIN = 'https://site.example/';
    expect(publicOrigin(new Request('http://internal:3000/x'))).toBe('https://site.example');
    delete process.env.APP_ORIGIN;
    expect(publicOrigin(new Request('http://internal:3000/x'))).toBe('http://internal:3000');
    process.env.APP_ORIGIN = saved;
  });
});

describe('agent or browser', () => {
  it('treats Mozilla user agents as browsers and the rest as agents', () => {
    expect(looksLikeAgent('Mozilla/5.0 (Macintosh)')).toBe(false);
    expect(looksLikeAgent('python-httpx/0.27')).toBe(true);
    expect(looksLikeAgent(null)).toBe(true);
  });
});
