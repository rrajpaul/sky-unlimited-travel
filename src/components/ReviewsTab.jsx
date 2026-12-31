import React, { useEffect, useState } from 'react';
import { reviewsApi } from '@/api/crmApi';

const MIN_TO_SHOW = 3; // keep in sync with MIN_PUBLIC in server/routes/reviews.js

const ReviewsTab = () => {
  const [reviews, setReviews] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    reviewsApi.list().then(setReviews).catch((err) => setError(err.message));
  }, []);

  const run = async (id, action, apply) => {
    setBusyId(id);
    setError('');
    try {
      await action();
      setReviews(apply);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const setApproved = (r, approved) => run(
    r.id,
    () => reviewsApi.setApproved(r.id, approved),
    (list) => list.map((x) => (x.id === r.id ? { ...x, approved } : x))
  );

  const remove = (r) => {
    if (!window.confirm(`Delete the review from ${r.name}? This can't be undone.`)) return;
    run(r.id, () => reviewsApi.remove(r.id), (list) => list.filter((x) => x.id !== r.id));
  };

  if (!reviews) {
    return <p className={`p-6 text-sm ${error ? 'text-red-600' : 'text-gray-500'}`}>{error || 'Loading reviews...'}</p>;
  }

  const approvedCount = reviews.filter((r) => r.approved && r.can_publish).length;

  return (
    <div>
      <div className="px-6 py-4 border-b border-gray-200">
        <p className="text-sm text-gray-600">
          {approvedCount >= MIN_TO_SHOW
            ? `${approvedCount} approved. The newest 9 show on the home page.`
            : `${approvedCount} of ${MIN_TO_SHOW} approved. The home page section appears once ${MIN_TO_SHOW} are approved.`}
        </p>
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      </div>

      {reviews.length === 0 && <p className="p-6 text-sm text-gray-500">No reviews yet</p>}

      <ul className="divide-y divide-gray-200">
        {reviews.map((r) => (
          <li key={r.id} className="p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-semibold text-gray-900">
                {r.name} <span className="font-normal text-gray-500">{r.email}</span>
              </p>
              <p className="text-xs text-gray-500">{new Date(r.created_at).toLocaleDateString()}</p>
            </div>
            <p className="mt-1 text-amber-500" role="img" aria-label={`${r.rating} out of 5 stars`}>
              {'★'.repeat(r.rating)}<span className="text-gray-300">{'★'.repeat(5 - r.rating)}</span>
            </p>
            {r.comment && <p className="mt-2 text-sm text-gray-700 whitespace-pre-wrap break-words">{r.comment}</p>}
            <p className="mt-2 text-xs text-gray-500">
              {r.destination ? `${r.destination} · ` : ''}
              {r.can_publish ? 'OK to share publicly' : 'Private: customer did not agree to share'}
            </p>
            <div className="mt-3 flex items-center gap-2">
              {r.can_publish && (
                <button
                  onClick={() => setApproved(r, !r.approved)}
                  disabled={busyId === r.id}
                  className={`px-3 py-1 text-xs font-medium rounded-md disabled:opacity-40 transition-colors duration-200 ${
                    r.approved
                      ? 'text-gray-700 bg-gray-100 hover:bg-gray-200'
                      : 'text-white bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {r.approved ? 'Hide' : 'Approve'}
                </button>
              )}
              <button
                onClick={() => remove(r)}
                disabled={busyId === r.id}
                className="px-3 py-1 text-xs font-medium rounded-md text-red-600 bg-red-50 hover:bg-red-100 disabled:opacity-40 transition-colors duration-200"
              >
                Delete
              </button>
              {r.approved && <span className="text-xs font-medium text-green-700">Approved</span>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default ReviewsTab;
