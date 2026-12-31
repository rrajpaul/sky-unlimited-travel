import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { Toaster } from '@/components/ui/toaster';
import HomePage from '@/pages/HomePage';
import AdminPage from '@/components/Admin';
import AdminGiveawayEntries from '@/components/AdminGiveawayEntries';
import GiveawayRules from '@/pages/GiveawayRules';
import ReviewPage from '@/pages/ReviewPage';

function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/giveaway" element={<AdminGiveawayEntries />} />
        <Route path="/giveaway-rules" element={<GiveawayRules />} />
        <Route path="/review/:token" element={<ReviewPage />} />
      </Routes>
      <Toaster />
    </>
  );
}

export default App;