import { describe, expect, it } from 'vitest';
import { escapeHtml, invitationEmail } from '@/modules/notifications/email-template';

const content = {
  dateTime: '2026-12-18T18:30:00.000Z',
  venueName: 'Biblioteca Café',
  address: 'Calle de Atocha 10',
  hostName: 'Lucía',
};
const to = { email: 'rafael@example.com', name: 'Rafael' };

describe('invitation email (AC6.2.1: the same content as S6)', () => {
  it('has time (Madrid), place and host in Spanish and English, and a link to S6', () => {
    const mail = invitationEmail({
      to,
      invitationId: 'inv 1',
      content,
      appOrigin: 'https://connect.example.app/',
    });
    expect(mail.to).toEqual(to);
    expect(mail.subject).toBe("¡Estás invitado/a! / You're invited!");
    // 18:30 UTC is 19:30 in Madrid in December.
    expect(mail.text).toContain('19:30');
    expect(mail.text).toContain('viernes');
    expect(mail.text).toContain('Friday');
    expect(mail.text).toContain('Dónde: Biblioteca Café, Calle de Atocha 10');
    expect(mail.text).toContain('Where: Biblioteca Café, Calle de Atocha 10');
    expect(mail.text).toContain('Anfitrión: Lucía');
    expect(mail.text).toContain('Host: Lucía');
    expect(mail.text).toContain('https://connect.example.app/invitation/inv%201');
    expect(mail.html).toContain('href="https://connect.example.app/invitation/inv%201"');
    expect(mail.html).toContain('<div lang="es">');
    expect(mail.html).toContain('<div lang="en">');
  });

  it('leaves the link out when the app address is not configured', () => {
    const mail = invitationEmail({ to, invitationId: 'i1', content, appOrigin: null });
    expect(mail.text).not.toContain('http');
    expect(mail.html).not.toContain('<a ');
  });

  it('escapes every value in the HTML, so a venue cannot inject markup', () => {
    const mail = invitationEmail({
      to,
      invitationId: 'i1',
      content: { ...content, venueName: '<script>alert(1)</script>', hostName: 'Ana & "Leo"' },
      appOrigin: null,
    });
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&lt;script&gt;');
    expect(mail.html).toContain('Ana &amp; &quot;Leo&quot;');
  });

  it('never names the other members (AC6.1.1)', () => {
    const mail = invitationEmail({ to, invitationId: 'i1', content, appOrigin: null });
    expect(`${mail.text}${mail.html}`).not.toMatch(/members|miembros|people|personas/i);
  });

  it('escapes the five HTML characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});
