// Location: server/utils/reviewLink.js
//
// Emails a customer their personal review link once their consultation is
// paid. Used by the Stripe webhook, the admin paid/unpaid switch, and the
// admin "Resend" button.
const { pool } = require('../db');
const { sendMail } = require('./mailer');
const { escapeHtml } = require('./escapeHtml');

const SITE_URL = (process.env.SITE_URL || 'https://www.skyunlimitedtravel.com').replace(/\/+$/, '');

// Returns true if an email went out, false if there was nothing to send
// (not paid, or already sent and `resend` is false). Throws if mail fails.
//
// The UPDATE claims the send atomically, so a repeated Stripe event or a
// double click can't email the customer twice.
async function sendReviewLink(inquiryId, { resend = false } = {}) {
  const { rows } = await pool.query(
    `UPDATE inquiries
     SET review_token = COALESCE(review_token, gen_random_uuid()),
         review_link_sent = true,
         review_link_sent_at = NOW()
     WHERE id = $1
       AND payment_status = 'paid'
       AND (review_link_sent IS NOT TRUE OR $2::boolean)
     RETURNING name, email, review_token`,
    [inquiryId, resend]
  );
  const inquiry = rows[0];
  if (!inquiry) return false;

  const link = `${SITE_URL}/review/${inquiry.review_token}`;
  try {
    await sendMail({
      to: inquiry.email,
      subject: 'How was your consultation? – Sky Unlimited Travel',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <div style="background-color: #1a2947; padding: 24px; border-radius: 8px 8px 0 0; text-align: center;">
            <h1 style="color: white; margin: 0; font-size: 24px;">Sky Unlimited Travel</h1>
          </div>
          <div style="background-color: #ffffff; padding: 32px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 8px 8px;">
            <h2 style="color: #1a2947; margin-top: 0;">Hello ${escapeHtml(inquiry.name)},</h2>
            <p style="color: #6b7280;">Thank you, we've received your payment. We'd love to hear how your consultation went. It only takes a minute.</p>
            <div style="text-align: center; margin: 32px 0;">
              <a href="${link}" style="background-color: #1a2947; color: white; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 16px; display: inline-block;">
                Leave a Review
              </a>
            </div>
            <p style="color: #9ca3af; font-size: 13px;">This link is just for you and can be used once. If you have any questions, please reply to this email.</p>
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
            <p style="color: #9ca3af; font-size: 12px; text-align: center; margin: 0;">
              © ${new Date().getFullYear()} Sky Unlimited Travel. All rights reserved.
            </p>
          </div>
        </div>
      `,
    });
  } catch (err) {
    // Release the claim so the link isn't recorded as sent. A failed resend
    // keeps it: the customer did get the first one.
    if (!resend) {
      await pool.query(
        'UPDATE inquiries SET review_link_sent = false, review_link_sent_at = NULL WHERE id = $1',
        [inquiryId]
      );
    }
    throw err;
  }
  return true;
}

// For callers that have just recorded a payment: a mail problem must not make
// the payment update look like it failed.
async function trySendReviewLink(inquiryId) {
  try {
    return await sendReviewLink(inquiryId);
  } catch (err) {
    console.error('Review link email error:', err);
    return false;
  }
}

module.exports = { sendReviewLink, trySendReviewLink };
