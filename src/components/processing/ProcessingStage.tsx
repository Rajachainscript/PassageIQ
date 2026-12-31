import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Circle,
  Loader2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { cn } from '@/src/utils/cn';
import { formatDateTime } from '@/src/utils/format';

export type StepperStageStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

export interface ProcessingStageModel {
  id: string;
  stageNumber: number;
  title: string;
  description: string;
  status: StepperStageStatus;
  progressPercent?: number | null;
  timestamp?: string | null;
  highlights?: string[];
  technicalDetails?: Record<string, string | number | null | undefined>;
}

export function ProcessingStage({
  stage,
  isLast,
}: {
  stage: ProcessingStageModel;
  isLast: boolean;
}) {
  const [expanded, setExpanded] = useState(stage.status === 'failed');

  const statusMeta = {
    pending: {
      label: 'Pending',
      text: 'text-slate-400',
      ring: 'bg-slate-50 border-slate-200 text-slate-400',
      line: 'bg-slate-200',
      icon: <Circle className="h-3.5 w-3.5" />,
    },
    in_progress: {
      label: 'In Progress',
      text: 'text-violet-700',
      ring: 'bg-violet-50 border-violet-300 text-violet-600',
      line: 'bg-violet-200',
      icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
    },
    completed: {
      label: 'Completed',
      text: 'text-emerald-700',
      ring: 'bg-emerald-50 border-emerald-200 text-emerald-600',
      line: 'bg-emerald-200',
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    },
    failed: {
      label: 'Failed',
      text: 'text-rose-700',
      ring: 'bg-rose-50 border-rose-200 text-rose-600',
      line: 'bg-rose-200',
      icon: <AlertTriangle className="h-3.5 w-3.5" />,
    },
  }[stage.status];

  const detailEntries = stage.technicalDetails
    ? Object.entries(stage.technicalDetails).filter(([, v]) => v !== undefined && v !== null && v !== '')
    : [];

  return (
    <div className="flex gap-3.5">
      {/* Vertical rail */}
      <div className="flex flex-col items-center shrink-0">
        <div
          className={cn(
            'h-7 w-7 rounded-full border flex items-center justify-center transition-colors',
            statusMeta.ring
          )}
        >
          {statusMeta.icon}
        </div>
        {!isLast && <div className={cn('w-px flex-1 min-h-[20px] my-1', statusMeta.line)} />}
      </div>

      {/* Stage body */}
      <div className={cn('flex-1 min-w-0', !isLast && 'pb-4')}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {String(stage.stageNumber).padStart(2, '0')}
              </span>
              <h4 className="text-sm font-medium text-slate-900">{stage.title}</h4>
              <span className={cn('text-[11px] font-medium', statusMeta.text)}>
                · {statusMeta.label}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              {stage.description}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {typeof stage.progressPercent === 'number' && (
              <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                {Math.round(stage.progressPercent)}%
              </span>
            )}
            {stage.timestamp && (
              <span className="text-[11px] text-slate-400 tabular-nums hidden sm:inline">
                {formatDateTime(stage.timestamp)}
              </span>
            )}
            {detailEntries.length > 0 && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-expanded={expanded}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Details
                {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>
            )}
          </div>
        </div>

        {/* Real progress bar only when backend reports a numeric percentage */}
        {stage.status === 'in_progress' && typeof stage.progressPercent === 'number' && (
          <div className="mt-2 h-1.5 w-full rounded-full bg-violet-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-violet-600 transition-[width] duration-300"
              style={{ width: `${Math.min(100, Math.max(0, stage.progressPercent))}%` }}
            />
          </div>
        )}

        {stage.highlights && stage.highlights.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 tabular-nums">
            {stage.highlights.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
        )}

        {expanded && detailEntries.length > 0 && (
          <dl className="mt-2.5 rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
            {detailEntries.map(([key, value]) => (
              <div key={key} className="flex justify-between gap-2 min-w-0">
                <dt className="text-slate-500 truncate">{key}</dt>
                <dd className="font-mono text-slate-800 truncate">{String(value)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}
