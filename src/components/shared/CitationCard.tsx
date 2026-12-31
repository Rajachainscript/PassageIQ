import React from 'react';
import { FileText, ArrowUpRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Citation } from '@/src/types/api';

export function CitationCard({
  citation,
  index,
  compact = false,
}: {
  citation: Citation;
  index?: number;
  compact?: boolean;
}) {
  const navigate = useNavigate();

  const openViewer = () => {
    const query = new URLSearchParams({
      page: String(citation.page_number),
      highlight: citation.quoted_text.slice(0, 80),
    });
    navigate(`/documents/${citation.document_id}/viewer?${query.toString()}`);
  };

  return (
    <div
      onClick={openViewer}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openViewer();
        }
      }}
      className="group rounded-xl border border-slate-200/90 bg-white p-3.5 transition-all hover:border-indigo-300 hover:shadow-xs cursor-pointer text-left"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs text-slate-900">
            {index !== undefined && (
              <span className="font-mono text-[11px] font-semibold text-indigo-700 shrink-0">
                [{index}]
              </span>
            )}
            <FileText className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
            <span className="text-slate-500 shrink-0">Source:</span>
            <span className="font-medium truncate">{citation.document_name}</span>
          </div>
          <p className="text-[11px] text-slate-500 tabular-nums pl-0.5">
            Page: <span className="font-medium text-slate-700">{citation.page_number}</span>
            <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
            <span className="font-mono text-slate-400">{citation.chunk_id}</span>
          </p>
        </div>

        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 group-hover:text-indigo-800 whitespace-nowrap shrink-0">
          View
          <ArrowUpRight className="h-3 w-3" />
        </span>
      </div>

      {!compact && citation.quoted_text && (
        <div className="mt-2.5 text-xs text-slate-600 leading-relaxed bg-slate-50/80 rounded-lg px-3 py-2 border border-slate-100">
          <span className="font-medium text-slate-500">Relevant passage: </span>
          <span>“{citation.quoted_text}”</span>
        </div>
      )}
    </div>
  );
}
