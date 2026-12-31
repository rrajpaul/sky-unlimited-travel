import React, { useEffect, useState } from 'react';
import { reviewsApi } from '@/api/crmApi';

const ReviewsTab = () => {
  const [reviews, setReviews] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    reviewsApi.list().then(setReviews).catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="p-6 text-sm text-red-600">{error}</p>;
  if (!reviews) return <p className="p-6 text-sm text-gray-500">Loading reviews...</p>;
  if (reviews.length === 0) return <p className="p-6 text-sm text-gray-500">No reviews yet</p>;

  return (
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
            {r.can_publish ? 'OK to share publicly' : 'Private: do not share publicly'}
          </p>
        </li>
      ))}
    </ul>
  );
};

export default ReviewsTab;
