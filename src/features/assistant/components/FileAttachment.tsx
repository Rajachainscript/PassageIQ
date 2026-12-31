import React from 'react';
import { FileText, X } from 'lucide-react';
import { formatBytes } from '@/src/utils/format';

export function FileAttachment({
  file,
  onRemove,
  statusLabel,
}: {
  file: File;
  onRemove: () => void;
  statusLabel?: string;
}) {
  const isDocx = file.name.toLowerCase().endsWith('.docx');

  return (
    <div className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 pl-2.5 pr-2 py-1.5 max-w-[260px]">
      <div className="h-7 w-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
        <FileText className="h-3.5 w-3.5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-slate-900 truncate">{file.name}</p>
        <p className="text-[10px] text-slate-500 tabular-nums truncate">
          {isDocx ? 'DOCX' : 'PDF'} · {formatBytes(file.size)}
          {statusLabel ? ` · ${statusLabel}` : ''}
        </p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${file.name}`}
        className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
