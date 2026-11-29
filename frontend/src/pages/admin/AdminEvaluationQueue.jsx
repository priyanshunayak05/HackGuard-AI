import React from 'react';
import { Navigate } from 'react-router-dom';

export default function AdminEvaluationQueue() {
  return <Navigate to="/admin/submissions" replace />;
}
