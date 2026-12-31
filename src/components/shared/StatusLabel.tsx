import React from 'react';
import { CheckCircle2, AlertCircle, Clock, Loader2, Upload } from 'lucide-react';
import type { DocumentStatus, ProcessingJob } from '@/src/types/api';
import { cn } from '@/src/utils/cn';

const docStatusConfig: Record<
  DocumentStatus,
  { label: string; color: string; icon: React.ReactNode }
> = {
  uploaded: {
    label: 'Uploaded',
    color: 'text-slate-600',
    icon: <Upload className="h-3.5 w-3.5 text-slate-400" />,
  },
  queued: {
    label: 'Queued',
    color: 'text-slate-600',
    icon: <Clock className="h-3.5 w-3.5 text-slate-400" />,
  },
  processing: {
    label: 'Processing',
    color: 'text-indigo-700',
    icon: <Loader2 className="h-3.5 w-3.5 text-indigo-600 animate-spin" />,
  },
  indexed: {
    label: 'Indexed',
    color: 'text-emerald-700',
    icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />,
  },
  failed: {
    label: 'Failed',
    color: 'text-rose-700',
    icon: <AlertCircle className="h-3.5 w-3.5 text-rose-600" />,
  },
};

export function DocumentStatusLabel({
  status,
  className,
}: {
  status: DocumentStatus;
  className?: string;
}) {
  const cfg = docStatusConfig[status];
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap', cfg.color, className)}>
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
}

export function JobStatusLabel({ status }: { status: ProcessingJob['queue_status'] }) {
  return <DocumentStatusLabel status={status === 'running' ? 'processing' : status === 'completed' ? 'indexed' : status} />;
}
