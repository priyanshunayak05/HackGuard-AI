import React from 'react';
import { Clock } from 'lucide-react';

export default function AdminPlagiarismReview() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="w-16 h-16 rounded-2xl bg-surface-soft border border-border-subtle flex items-center justify-center mb-4">
        <Clock className="w-8 h-8 text-muted" />
      </div>
      <h2 className="text-base font-semibold text-graphite mb-1">Plagiarism Review — Coming in Phase 2</h2>
      <p className="text-sm text-muted max-w-sm">
        This feature is part of the AI-powered evaluation engine and will be available after Phase 1 is complete.
      </p>
    </div>
  );
}
