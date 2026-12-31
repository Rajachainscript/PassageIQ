import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Copy,
  ThumbsUp,
  ThumbsDown,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';
import { PassageIQMark } from '@/src/components/shared/PassageIQLogo';
import { CitationCard } from '@/src/components/shared/CitationCard';
import type { ChatMessage as ChatMessageType } from '@/src/types/api';
import { cn } from '@/src/utils/cn';

export function ChatMessage({
  message,
  isLatestAssistant,
  onCopy,
  onFeedback,
  onRegenerate,
}: {
  message: ChatMessageType;
  isLatestAssistant?: boolean;
  onCopy: (content: string) => void;
  onFeedback: (id: string, value: 'up' | 'down') => void;
  onRegenerate?: () => void;
}) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[82%] rounded-2xl bg-[#171735] text-white px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3.5">
      <div className="h-7 w-7 rounded-lg bg-[#F1EDFF] border border-[#DFD7FA] flex items-center justify-center shrink-0 mt-0.5">
        <PassageIQMark size={18} />
      </div>

      <div className="flex-1 min-w-0 space-y-3">
        {message.insufficient_evidence && (
          <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            Insufficient evidence in the indexed documents for this scope
          </div>
        )}

        <div className="text-[14px] text-slate-800 leading-7 space-y-3 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-slate-900 [&_h2]:mt-4 [&_h2]:mb-1.5 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-slate-900 [&_h3]:mt-3 [&_h3]:mb-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1 [&_strong]:font-semibold [&_strong]:text-slate-900 [&_code]:font-mono [&_code]:text-[12px] [&_code]:bg-slate-100 [&_code]:text-slate-800 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_pre]:bg-slate-900 [&_pre]:text-slate-100 [&_pre]:p-3.5 [&_pre]:rounded-xl [&_pre]:overflow-x-auto [&_pre_code]:bg-transparent [&_pre_code]:text-slate-100 [&_pre_code]:p-0 [&_table]:w-full [&_table]:text-xs [&_table]:border-collapse [&_table]:my-3 [&_th]:text-left [&_th]:font-semibold [&_th]:text-slate-700 [&_th]:border-b [&_th]:border-slate-200 [&_th]:py-2 [&_th]:px-3 [&_th]:bg-slate-50 [&_td]:border-b [&_td]:border-slate-100 [&_td]:py-2 [&_td]:px-3 [&_td]:text-slate-700">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {message.content}
          </ReactMarkdown>
        </div>

        {/* Traceable citations directly underneath the answer */}
        {message.citations.length > 0 && (
          <div className="pt-2 space-y-2">
            <p className="text-[11px] font-medium text-slate-500">
              Citations ({message.citations.length})
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {message.citations.map((cite, idx) => (
                <CitationCard
                  key={`${cite.chunk_id}-${idx}`}
                  citation={cite}
                  index={idx + 1}
                />
              ))}
            </div>
          </div>
        )}

        {/* Action controls */}
        <div className="flex items-center gap-0.5 pt-1">
          <button
            type="button"
            onClick={() => onCopy(message.content)}
            title="Copy answer"
            aria-label="Copy answer"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onFeedback(message.id, 'up')}
            title="Helpful response"
            aria-label="Thumbs up"
            className={cn(
              'p-1.5 rounded-md hover:bg-slate-200/60 transition-colors cursor-pointer',
              message.feedback === 'up'
                ? 'text-emerald-600'
                : 'text-slate-400 hover:text-slate-800'
            )}
          >
            <ThumbsUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onFeedback(message.id, 'down')}
            title="Needs improvement"
            aria-label="Thumbs down"
            className={cn(
              'p-1.5 rounded-md hover:bg-slate-200/60 transition-colors cursor-pointer',
              message.feedback === 'down'
                ? 'text-rose-600'
                : 'text-slate-400 hover:text-slate-800'
            )}
          >
            <ThumbsDown className="h-3.5 w-3.5" />
          </button>
          {isLatestAssistant && onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              className="inline-flex items-center gap-1 px-2 py-1 ml-1 rounded-md text-[11px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Regenerate
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
