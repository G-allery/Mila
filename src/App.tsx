import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PublicExperience } from './pages/PublicExperience';
import { AdminApp } from './pages/admin/AdminApp';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<PublicExperience draftPreview={false} />} />
      <Route path="/admin" element={<AdminApp />} />
      <Route path="/admin/preview" element={<PublicExperience draftPreview={true} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
