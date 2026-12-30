import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

export function Pagination({ page, totalPages, total, limit, onPageChange }) {
  if (!totalPages || totalPages <= 1) return null;

  const startIdx = (page - 1) * limit + 1;
  const endIdx = Math.min(page * limit, total);

  return (
    <div className="d-flex justify-between align-center flex-wrap gap-2 mt-4 text-sm text-secondary">
      <div>
        Showing <span className="font-semibold text-primary">{startIdx}</span> to{' '}
        <span className="font-semibold text-primary">{endIdx}</span> of{' '}
        <span className="font-semibold text-primary">{total}</span> entries
      </div>
      <div className="d-flex gap-2 align-center">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          icon={ChevronLeft}
        >
          Previous
        </Button>
        <span className="px-2 font-mono text-xs">
          Page {page} of {totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight size={16} />
        </Button>
      </div>
    </div>
  );
}
