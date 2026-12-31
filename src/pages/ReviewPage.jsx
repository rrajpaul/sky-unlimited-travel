import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { Star } from 'lucide-react';
import { apiUrl } from '@/lib/api';

const LABELS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

// Reached only through the private link emailed after a consultation is paid.
const ReviewPage = () => {
  const { token } = useParams();
  const [status, setStatus] = useState('loading'); // loading | ready | done | invalid | failed
  const [firstName, setFirstName] = useState('');
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState('');
  const [canPublish, setCanPublish] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const endpoint = apiUrl(`/api/reviews/${encodeURIComponent(token)}`);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(endpoint);
        if (!active) return;
        if (res.status === 404) return setStatus('invalid');
        if (!res.ok) throw new Error('Failed to load review link');
        const data = await res.json();
        if (!active) return;
        setFirstName(data.firstName);
        setStatus(data.submitted ? 'done' : 'ready');
      } catch (err) {
        console.error('Review link load error:', err);
        if (active) setStatus('failed');
      }
    };
    load();
    return () => { active = false; };
  }, [endpoint]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!rating) return setError('Please choose a star rating.');
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, comment, canPublish }),
      });
      if (res.ok || res.status === 409) return setStatus('done');
      const data = await res.json().catch(() => ({}));
      setError(data.error || 'Something went wrong. Please try again.');
    } catch (err) {
      console.error('Review submit error:', err);
      setError('We couldn\'t send your review. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const shown = hovered || rating;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex flex-col">
      <Helmet>
        <title>Leave a Review | Sky Unlimited Travel</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Helmet>

      <header className="bg-[#1a2947] py-6 text-center">
        <a href="/" className="text-xl font-bold text-white">Sky Unlimited Travel</a>
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-4 py-10 sm:py-16">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-10">
          {status === 'loading' && <p className="text-center text-slate-500">Loading…</p>}

          {status === 'invalid' && (
            <div className="text-center">
              <h1 className="text-2xl font-bold text-[#1a2947]">This review link isn't valid</h1>
              <p className="mt-3 text-slate-600">
                Please open the link directly from your email, or contact us at{' '}
                <a className="underline" href="mailto:info@skyunlimitedtravel.com">info@skyunlimitedtravel.com</a>.
              </p>
            </div>
          )}

          {status === 'failed' && (
            <div className="text-center">
              <h1 className="text-2xl font-bold text-[#1a2947]">We couldn't load this page</h1>
              <p className="mt-3 text-slate-600">Please refresh to try again.</p>
            </div>
          )}

          {status === 'done' && (
            <div className="text-center">
              <h1 className="text-2xl font-bold text-[#1a2947]">Thank you, {firstName}!</h1>
              <p className="mt-3 text-slate-600">We've received your review and appreciate you taking the time.</p>
              <a href="/" className="inline-block mt-6 font-semibold text-[#1a2947] underline">Back to our website</a>
            </div>
          )}

          {status === 'ready' && (
            <form onSubmit={handleSubmit}>
              <h1 className="text-2xl font-bold text-[#1a2947]">Hi {firstName}, how was your consultation?</h1>

              <fieldset className="mt-8">
                <legend className="text-sm font-medium text-slate-700">Your rating</legend>
                <div className="mt-2 flex items-center gap-1" onMouseLeave={() => setHovered(0)}>
                  {LABELS.map((label, i) => {
                    const value = i + 1;
                    return (
                      <label
                        key={value}
                        onMouseEnter={() => setHovered(value)}
                        className="cursor-pointer rounded-md p-1 focus-within:ring-2 focus-within:ring-[#1a2947]"
                      >
                        <input
                          type="radio"
                          name="rating"
                          value={value}
                          checked={rating === value}
                          onChange={() => setRating(value)}
                          className="sr-only"
                          aria-label={`${value} ${value === 1 ? 'star' : 'stars'}, ${label}`}
                        />
                        <Star
                          aria-hidden="true"
                          className={`h-9 w-9 ${value <= shown ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
                        />
                      </label>
                    );
                  })}
                </div>
                <p className="mt-1 h-5 text-sm text-slate-500">{shown ? LABELS[shown - 1] : ''}</p>
              </fieldset>

              <label htmlFor="comment" className="block mt-6 text-sm font-medium text-slate-700">
                Your review (optional)
              </label>
              <textarea
                id="comment"
                rows={5}
                maxLength={2000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1a2947]"
              />

              <label className="mt-5 flex items-start gap-3 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={canPublish}
                  onChange={(e) => setCanPublish(e.target.checked)}
                  className="mt-0.5 h-4 w-4"
                />
                Sky Unlimited Travel may share my review, first name and destination publicly.
              </label>

              {error && <p role="alert" className="mt-5 text-sm text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="mt-6 w-full rounded-lg bg-[#1a2947] px-6 py-3 font-semibold text-white hover:bg-[#263a63] disabled:opacity-50 transition-colors"
              >
                {submitting ? 'Sending…' : 'Submit review'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};

export default ReviewPage;
