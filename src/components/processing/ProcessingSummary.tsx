import React from 'react';
import { CheckCircle2, MessageSquareText, Eye, Upload } from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { formatDuration } from '@/src/utils/format';

export function ProcessingSummary({
  documentName,
  totalPages,
  totalChunks,
  embeddingsGenerated,
  vectorIndexingStatus,
  durationSeconds,
  onAskQuestions,
  onViewDocument,
  onUploadAnother,
}: {
  documentName: string;
  totalPages: number;
  totalChunks: number;
  embeddingsGenerated: number;
  vectorIndexingStatus: string;
  durationSeconds: number | null;
  onAskQuestions: () => void;
  onViewDocument: () => void;
  onUploadAnother?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="h-9 w-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-slate-900">Your document is ready!</h3>
          <p className="text-xs text-slate-600 mt-0.5 truncate">
            {documentName}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-white rounded-xl border border-emerald-100 p-3.5 text-xs">
        <div>
          <dt className="text-slate-500">Total pages</dt>
          <dd className="font-semibold text-slate-900 mt-0.5 tabular-nums">{totalPages}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Total chunks</dt>
          <dd className="font-semibold text-slate-900 mt-0.5 tabular-nums">{totalChunks}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Embeddings</dt>
          <dd className="font-semibold text-slate-900 mt-0.5 tabular-nums">{embeddingsGenerated}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Vector index</dt>
          <dd className="font-semibold text-emerald-700 mt-0.5 capitalize">{vectorIndexingStatus}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Duration</dt>
          <dd className="font-semibold text-slate-900 mt-0.5 tabular-nums">
            {durationSeconds !== null ? formatDuration(durationSeconds) : '—'}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onAskQuestions}>
          <MessageSquareText className="h-3.5 w-3.5" />
          Start asking questions
        </Button>
        <Button variant="outline" size="sm" onClick={onViewDocument}>
          <Eye className="h-3.5 w-3.5" />
          View document
        </Button>
        {onUploadAnother && (
          <Button variant="ghost" size="sm" onClick={onUploadAnother}>
            <Upload className="h-3.5 w-3.5" />
            Upload another document
          </Button>
        )}
      </div>
    </div>
  );
}
