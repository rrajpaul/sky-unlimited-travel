import React from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ReviewPage from '@/pages/ReviewPage';

const reply = (status, body) => Promise.resolve({ ok: status < 400, status, json: async () => body });
const open = () => render(
  <MemoryRouter initialEntries={['/review/abc']}>
    <Routes><Route path="/review/:token" element={<ReviewPage />} /></Routes>
  </MemoryRouter>
);

beforeEach(() => { globalThis.fetch = vi.fn(); });

describe('ReviewPage', () => {
  it('requires a rating, then submits and thanks the customer', async () => {
    fetch.mockReturnValueOnce(reply(200, { firstName: 'Jane', submitted: false }))
      .mockReturnValueOnce(reply(201, { ok: true }));
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Submit review' }));
    expect(screen.getByRole('alert').textContent).toMatch(/star rating/);
    await userEvent.click(screen.getByRole('radio', { name: /^4 stars/ }));
    await userEvent.type(screen.getByLabelText(/Your review/), 'Lovely');
    await userEvent.click(screen.getByRole('button', { name: 'Submit review' }));
    await screen.findByText('Thank you, Jane!');
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ rating: 4, comment: 'Lovely', canPublish: false });
  });

  it('explains an invalid link', async () => {
    fetch.mockReturnValueOnce(reply(404, {}));
    open();
    await screen.findByText("This review link isn't valid");
  });

  it('does not offer the form again after a review was submitted', async () => {
    fetch.mockReturnValueOnce(reply(200, { firstName: 'Jane', submitted: true }));
    open();
    await screen.findByText('Thank you, Jane!');
    expect(screen.queryByRole('button', { name: 'Submit review' })).toBeNull();
  });
});
