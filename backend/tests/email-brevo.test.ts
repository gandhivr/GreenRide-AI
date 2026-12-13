import './helpers.js';
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  EmailService,
  createBrevoMailer,
  parseSender,
  appBaseUrl,
  BREVO_SEND_URL,
} from '../src/services/email.service.js';

/**
 * Render's free plan blocks outbound SMTP (ports 25/465/587), so live OTP emails never left the
 * server. With BREVO_API_KEY set, every email goes through Brevo's HTTPS API instead.
 */

type Call = { url: string; init: RequestInit };

function stubFetch(status: number, body: unknown = { messageId: '<id@relay>' }) {
  const calls: Call[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

const saved = {
  BREVO_API_KEY: process.env.BREVO_API_KEY,
  NODE_ENV: process.env.NODE_ENV,
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,
  CLIENT_URL: process.env.CLIENT_URL,
};

afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

test('parseSender splits "Name <email>" and accepts a bare address', () => {
  assert.deepEqual(parseSender('GreenRide AI <greenrideai@gmail.com>'), {
    name: 'GreenRide AI',
    email: 'greenrideai@gmail.com',
  });
  assert.deepEqual(parseSender('"GreenRide AI" <a@b.com>'), { name: 'GreenRide AI', email: 'a@b.com' });
  assert.deepEqual(parseSender('a@b.com'), { email: 'a@b.com' });
  assert.deepEqual(parseSender('<a@b.com>'), { email: 'a@b.com' });
});

test('Brevo mailer posts the documented payload with the api-key header', async () => {
  const f = stubFetch(201);
  try {
    await createBrevoMailer('test-key').sendMail({
      from: 'GreenRide AI <greenrideai@gmail.com>',
      to: 'student@mail.ljku.edu.in',
      subject: 'Code',
      html: '<p>123456</p>',
    });
  } finally {
    f.restore();
  }
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, BREVO_SEND_URL);
  assert.equal(f.calls[0].init.method, 'POST');
  const headers = f.calls[0].init.headers as Record<string, string>;
  assert.equal(headers['api-key'], 'test-key');
  assert.equal(headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(String(f.calls[0].init.body)), {
    sender: { name: 'GreenRide AI', email: 'greenrideai@gmail.com' },
    to: [{ email: 'student@mail.ljku.edu.in' }],
    subject: 'Code',
    htmlContent: '<p>123456</p>',
  });
});

test('Brevo mailer throws with the status when Brevo rejects the request', async () => {
  const f = stubFetch(401, { code: 'unauthorized', message: 'Key not found' });
  try {
    await assert.rejects(
      createBrevoMailer('bad-key').sendMail({ from: 'a@b.com', to: 'c@d.com', subject: 's', html: 'h' }),
      /401/
    );
  } finally {
    f.restore();
  }
});

test('in production, sendOtpEmail uses Brevo when BREVO_API_KEY is set (no SMTP needed)', async () => {
  process.env.NODE_ENV = 'production';
  process.env.BREVO_API_KEY = 'live-key';
  process.env.SMTP_USER = '';
  process.env.SMTP_PASS = '';
  const f = stubFetch(201);
  let sent: boolean;
  try {
    sent = await EmailService.sendOtpEmail('student@mail.ljku.edu.in', '654321');
  } finally {
    f.restore();
  }
  assert.equal(sent, true);
  assert.equal(f.calls.length, 1);
  const body = JSON.parse(String(f.calls[0].init.body));
  assert.deepEqual(body.to, [{ email: 'student@mail.ljku.edu.in' }]);
  assert.match(body.htmlContent, /654321/);
});

test('in production, sendOtpEmail reports failure when Brevo rejects (so registration shows an error)', async () => {
  process.env.NODE_ENV = 'production';
  process.env.BREVO_API_KEY = 'revoked-key';
  const f = stubFetch(401);
  try {
    assert.equal(await EmailService.sendOtpEmail('student@mail.ljku.edu.in', '111111'), false);
  } finally {
    f.restore();
  }
});

test('in production with no Brevo key and no SMTP login, sendOtpEmail fails instead of pretending', async () => {
  process.env.NODE_ENV = 'production';
  delete process.env.BREVO_API_KEY;
  process.env.SMTP_USER = '';
  process.env.SMTP_PASS = '';
  const f = stubFetch(201);
  try {
    assert.equal(await EmailService.sendOtpEmail('student@mail.ljku.edu.in', '222222'), false);
    assert.equal(f.calls.length, 0);
  } finally {
    f.restore();
  }
});

test('email links use CLIENT_URL, or the live app in production when it is unset', () => {
  process.env.CLIENT_URL = 'https://example.app/';
  assert.equal(appBaseUrl(), 'https://example.app');
  process.env.CLIENT_URL = '';
  process.env.NODE_ENV = 'production';
  assert.equal(appBaseUrl(), 'https://greenride-ai.vercel.app');
});

test('approval email links to the live app, not localhost', async () => {
  process.env.NODE_ENV = 'production';
  process.env.CLIENT_URL = '';
  process.env.BREVO_API_KEY = 'live-key';
  const f = stubFetch(201);
  try {
    assert.equal(await EmailService.sendApprovalEmail('student@mail.ljku.edu.in', 'Test Student'), true);
  } finally {
    f.restore();
  }
  const html: string = JSON.parse(String(f.calls[0].init.body)).htmlContent;
  assert.match(html, /https:\/\/greenride-ai\.vercel\.app\/student\/dashboard/);
  assert.doesNotMatch(html, /localhost/);
});

// U6: names, reasons and notification text come from users or admins; they must not become HTML.
test('ID decision and notification emails escape names, reasons and messages', async () => {
  process.env.NODE_ENV = 'production';
  process.env.BREVO_API_KEY = 'live-key';
  const name = 'Eve <img src=x onerror=alert(1)>';
  const reason = 'Blurry photo <script>steal()</script> & "retake"';
  const f = stubFetch(201);
  try {
    assert.equal(await EmailService.sendApprovalEmail('student@mail.ljku.edu.in', name, 'LJ <b>University</b>'), true);
    assert.equal(await EmailService.sendRejectionEmail('student@mail.ljku.edu.in', name, reason), true);
    assert.equal(await EmailService.sendNotificationEmail('student@mail.ljku.edu.in', 'Hi <i>all</i>', reason, '/student/dashboard'), true);
  } finally {
    f.restore();
  }
  assert.equal(f.calls.length, 3);
  for (const call of f.calls) {
    const html: string = JSON.parse(String(call.init.body)).htmlContent;
    assert.doesNotMatch(html, /<img|<script|<b>|<i>/, 'user text is not markup');
  }
  const rejection: string = JSON.parse(String(f.calls[1].init.body)).htmlContent;
  assert.match(rejection, /Eve &lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(rejection, /&lt;script&gt;steal\(\)&lt;\/script&gt; &amp; &quot;retake&quot;/);
});
