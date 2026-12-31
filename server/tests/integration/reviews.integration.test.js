// Location: server/tests/integration/reviews.integration.test.js
//
// Paid consultation -> emailed link -> submitted review, against the real
// app, the real initDb() schema and real Stripe signature checking.
//
// REQUIRES a real, disposable Postgres via process.env.DATABASE_URL.
import { createRequire } from 'node:module';
import request from 'supertest';
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';

const require = createRequire(import.meta.url);
process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_dummy';

const { pool, initDb } = require('../../db.js');
const mailer = require('../../utils/mailer.js');
const sendMail = vi.fn();
mailer.sendMail = sendMail;
const { createApp } = require('../../app.js');
const jwt = require('jsonwebtoken');
const stripe = require('stripe')('sk_test_dummy');

const app = createApp();
const auth = { Authorization: `Bearer ${jwt.sign({ username: 'a' }, process.env.JWT_SECRET)}` };

const addInquiry = async (email = 'jane@example.com') => (await pool.query(
  `INSERT INTO inquiries (name, email) VALUES ('Jane Doe', $1) RETURNING id`, [email]
)).rows[0].id;
const setPaid = (id, payment_status = 'paid') =>
  request(app).patch(`/api/inquiry/${id}/payment-status`).set(auth).send({ payment_status });
const emailedToken = () => sendMail.mock.calls.at(-1)[0].html.match(/\/review\/([0-9a-f-]{36})"/)[1];
const webhook = (session, secret = 'whsec_dummy') => {
  const payload = JSON.stringify({ type: 'checkout.session.completed', data: { object: session } });
  return request(app).post('/api/inquiry/webhook')
    .set('Content-Type', 'application/json')
    .set('stripe-signature', stripe.webhooks.generateTestHeaderString({ payload, secret }))
    .send(payload);
};

beforeAll(initDb);
beforeEach(async () => {
  await pool.query('TRUNCATE inquiries, reviews RESTART IDENTITY CASCADE');
  sendMail.mockReset().mockResolvedValue();
});
afterAll(async () => {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  await pool.end();
});

describe('sending the review link', () => {
  it('emails it once when an admin marks the consultation paid', async () => {
    const id = await addInquiry();
    expect((await setPaid(id)).body).toEqual({ ok: true, reviewLinkSent: true });
    expect(sendMail.mock.calls[0][0].to).toBe('jane@example.com');
    await setPaid(id, 'unpaid');
    await setPaid(id);
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('emails it once for a Stripe payment, marking only the referenced inquiry', async () => {
    const first = await addInquiry();
    await addInquiry();
    const session = { client_reference_id: String(first), customer_details: { email: 'other@example.com' } };
    expect((await webhook(session)).status).toBe(200);
    await webhook(session);
    expect(sendMail).toHaveBeenCalledTimes(1);
    const { rows } = await pool.query('SELECT payment_status FROM inquiries ORDER BY id');
    expect(rows.map((r) => r.payment_status)).toEqual(['paid', 'unpaid']);
  });

  it('falls back to the email address for older payment links', async () => {
    await addInquiry();
    await webhook({ client_reference_id: null, customer_details: { email: 'JANE@example.com' } });
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('ignores a webhook with a bad signature', async () => {
    const id = await addInquiry();
    expect((await webhook({ client_reference_id: String(id) }, 'whsec_wrong')).status).toBe(400);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('keeps the payment and allows a retry when the email fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const id = await addInquiry();
    sendMail.mockRejectedValueOnce(new Error('mail down'));
    expect((await setPaid(id)).body).toEqual({ ok: true, reviewLinkSent: false });
    errorSpy.mockRestore();
    const { rows } = await pool.query('SELECT payment_status, review_link_sent FROM inquiries');
    expect(rows[0]).toEqual({ payment_status: 'paid', review_link_sent: false });
  });

  it('only lets an admin resend, and only once paid', async () => {
    const id = await addInquiry();
    const url = `/api/inquiry/${id}/send-review-link`;
    expect((await request(app).post(url)).status).toBe(401);
    expect((await request(app).post(url).set(auth)).status).toBe(400);
    await setPaid(id);
    const token = emailedToken();
    expect((await request(app).post(url).set(auth)).status).toBe(200);
    expect(emailedToken()).toBe(token);
  });
});

describe('submitting a review', () => {
  it('accepts one review and shows it to admins only', async () => {
    await setPaid(await addInquiry());
    const url = `/api/reviews/${emailedToken()}`;
    expect((await request(app).get(url)).body).toEqual({ firstName: 'Jane', submitted: false });
    expect((await request(app).post(url).send({ rating: 5, comment: ' Great ', canPublish: true })).status).toBe(201);
    expect((await request(app).post(url).send({ rating: 1 })).status).toBe(409);
    expect((await request(app).get(url)).body.submitted).toBe(true);
    expect((await request(app).get('/api/reviews')).status).toBe(401);
    const { body } = await request(app).get('/api/reviews').set(auth);
    expect(body).toHaveLength(1);
    expect(body[0]).toMatchObject({ rating: 5, comment: 'Great', can_publish: true, name: 'Jane Doe' });
  });

  it('rejects bad ratings, unknown links and unpaid consultations', async () => {
    const id = await addInquiry();
    await setPaid(id);
    const url = `/api/reviews/${emailedToken()}`;
    for (const rating of [0, 6, 2.5, '5', undefined]) {
      expect((await request(app).post(url).send({ rating })).status).toBe(400);
    }
    expect((await request(app).get('/api/reviews/nope')).status).toBe(404);
    expect((await request(app).get('/api/reviews/00000000-0000-4000-8000-000000000000')).status).toBe(404);
    await setPaid(id, 'unpaid');
    expect((await request(app).post(url).send({ rating: 5 })).status).toBe(404);
  });
});

describe('publishing reviews', () => {
  const addReview = async (can_publish = true) => {
    const id = await addInquiry();
    await pool.query("UPDATE inquiries SET destination = 'Antigua' WHERE id = $1", [id]);
    return (await pool.query(
      'INSERT INTO reviews (inquiry_id, rating, comment, can_publish) VALUES ($1, 4, $2, $3) RETURNING id',
      [id, 'Lovely', can_publish]
    )).rows[0].id;
  };
  const approve = (id, approved = true) => request(app).patch(`/api/reviews/${id}`).set(auth).send({ approved });
  const published = async () => (await request(app).get('/api/reviews/public')).body;

  it('shows approved reviews once there are three, without last names or emails', async () => {
    const ids = [await addReview(), await addReview(), await addReview(), await addReview()];
    await approve(ids[0]);
    await approve(ids[1]);
    expect(await published()).toEqual([]);
    await approve(ids[2]);
    const body = await published();
    expect(body).toHaveLength(3);
    expect(body.find((r) => r.id === ids[0])).toEqual({
      id: ids[0], rating: 4, comment: 'Lovely', destination: 'Antigua', firstName: 'Jane',
    });
    await approve(ids[2], false);
    expect(await published()).toEqual([]);
  });

  it('refuses to approve a review the customer did not agree to share', async () => {
    expect((await approve(await addReview(false))).status).toBe(404);
  });

  it('only lets admins approve or delete', async () => {
    const id = await addReview();
    expect((await request(app).patch(`/api/reviews/${id}`).send({ approved: true })).status).toBe(401);
    expect((await request(app).delete(`/api/reviews/${id}`)).status).toBe(401);
    expect((await request(app).delete(`/api/reviews/${id}`).set(auth)).status).toBe(200);
    expect((await request(app).get('/api/reviews').set(auth)).body).toEqual([]);
  });
});
