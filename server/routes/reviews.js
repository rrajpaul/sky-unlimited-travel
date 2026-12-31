// Location: server/routes/reviews.js
//
// Customers reach these through the private link emailed after payment; the
// token in that link is the only credential, and it allows one review.
const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const requireAdmin = require('../auth/authMiddleware');

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_COMMENT = 2000;
const MIN_PUBLIC = 3; // show none on the site until there are this many
const MAX_PUBLIC = 9;

const firstName = (name) => name.trim().split(/\s+/)[0];

async function findInquiry(token) {
  if (!uuidRe.test(token)) return null;
  const { rows } = await pool.query(
    `SELECT i.id, i.name, r.id AS review_id
     FROM inquiries i
     LEFT JOIN reviews r ON r.inquiry_id = i.id
     WHERE i.review_token = $1 AND i.payment_status = 'paid'`,
    [token]
  );
  return rows[0] || null;
}

// GET all reviews (admin only)
router.get('/', requireAdmin, async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.id, r.rating, r.comment, r.can_publish, r.approved, r.created_at,
              i.name, i.email, i.destination
       FROM reviews r
       JOIN inquiries i ON i.id = r.inquiry_id
       ORDER BY r.created_at DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error('Fetch reviews error:', err);
    res.status(500).json({ error: 'Failed to fetch reviews' });
  }
});

// GET approved reviews for the home page (public). Only reviews the customer
// agreed to share, and never a last name or email.
router.get('/public', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.id, r.rating, r.comment, i.name, i.destination
       FROM reviews r
       JOIN inquiries i ON i.id = r.inquiry_id
       WHERE r.approved AND r.can_publish
       ORDER BY r.created_at DESC
       LIMIT $1`,
      [MAX_PUBLIC]
    );
    if (rows.length < MIN_PUBLIC) return res.json([]);
    res.json(rows.map(({ name, ...review }) => ({ ...review, firstName: firstName(name) })));
  } catch (err) {
    console.error('Fetch public reviews error:', err);
    res.status(500).json({ error: 'Failed to fetch reviews' });
  }
});

// PATCH approve or hide a review (admin only)
router.patch('/:id(\\d+)', requireAdmin, async (req, res) => {
  const { approved } = req.body || {};
  if (typeof approved !== 'boolean') {
    return res.status(400).json({ error: 'approved must be true or false.' });
  }
  try {
    const { rowCount } = await pool.query(
      'UPDATE reviews SET approved = $1 WHERE id = $2 AND (can_publish OR NOT $1)',
      [approved, req.params.id]
    );
    if (rowCount === 0) {
      return res.status(404).json({ error: 'Review not found, or the customer did not agree to share it.' });
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Update review error:', err);
    res.status(500).json({ error: 'Failed to update review' });
  }
});

// DELETE a review (admin only)
router.delete('/:id(\\d+)', requireAdmin, async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM reviews WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Review not found' });
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete review error:', err);
    res.status(500).json({ error: 'Failed to delete review' });
  }
});

// GET check a review link (public, token required)
router.get('/:token', async (req, res) => {
  try {
    const inquiry = await findInquiry(req.params.token);
    if (!inquiry) return res.status(404).json({ error: 'This review link is not valid.' });
    res.json({
      firstName: firstName(inquiry.name),
      submitted: inquiry.review_id !== null,
    });
  } catch (err) {
    console.error('Review link lookup error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// POST submit a review (public, token required)
router.post('/:token', async (req, res) => {
  const { rating, comment, canPublish } = req.body || {};
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Please choose a rating from 1 to 5 stars.' });
  }
  const text = typeof comment === 'string' ? comment.trim() : '';
  if (text.length > MAX_COMMENT) {
    return res.status(400).json({ error: `Please keep your review under ${MAX_COMMENT} characters.` });
  }
  try {
    const inquiry = await findInquiry(req.params.token);
    if (!inquiry) return res.status(404).json({ error: 'This review link is not valid.' });

    const result = await pool.query(
      `INSERT INTO reviews (inquiry_id, rating, comment, can_publish)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (inquiry_id) DO NOTHING`,
      [inquiry.id, rating, text || null, canPublish === true]
    );
    if (result.rowCount === 0) {
      return res.status(409).json({ error: 'You have already submitted a review. Thank you!' });
    }
    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('Review insert error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

module.exports = router;
