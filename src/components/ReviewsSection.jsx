import React, { useEffect, useState } from 'react';
import { apiUrl } from '@/lib/api';

// Approved customer reviews. The server returns none until there are enough
// to show, and this renders nothing in that case (or if the request fails).
const ReviewsSection = () => {
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    let active = true;
    fetch(apiUrl('/api/reviews/public'))
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => { if (active && Array.isArray(data)) setReviews(data); })
      .catch((err) => console.error('Reviews load error:', err));
    return () => { active = false; };
  }, []);

  if (reviews.length === 0) return null;

  return (
    <section id="reviews" className="py-24 bg-gray-50 scroll-mt-24">
      <div className="max-w-7xl mx-auto px-4">
        <h2 className="text-3xl md:text-4xl font-bold text-center text-[#1a2947] mb-12">
          What Our Travelers Say
        </h2>
        <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {reviews.map((r) => (
            <li key={r.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6">
              <p className="text-xl text-amber-500" role="img" aria-label={`${r.rating} out of 5 stars`}>
                {'★'.repeat(r.rating)}<span className="text-slate-300">{'★'.repeat(5 - r.rating)}</span>
              </p>
              {r.comment && (
                <p className="mt-3 text-slate-600 leading-relaxed whitespace-pre-wrap break-words">{r.comment}</p>
              )}
              <p className="mt-auto pt-5 font-semibold text-[#1a2947]">
                {r.firstName}
                {r.destination && <span className="font-normal text-slate-500"> · {r.destination}</span>}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default ReviewsSection;
