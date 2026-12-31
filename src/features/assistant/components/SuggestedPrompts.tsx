import React from 'react';
import {
  FileText,
  Scale,
  Search,
  Lightbulb,
  BarChart2,
} from 'lucide-react';

const ROW_ONE = [
  { text: 'Summarize documents', icon: FileText },
  { text: 'Compare two documents', icon: Scale },
  { text: 'Find important information', icon: Search },
];

const ROW_TWO = [
  { text: 'Explain the key findings', icon: Lightbulb },
  { text: 'Find specific information', icon: BarChart2 },
];

function PromptPill({
  text,
  icon: Icon,
  onSelect,
}: {
  text: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: (prompt: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(text)}
      className="inline-flex items-center gap-2.5 rounded-full bg-white/85 hover:bg-white backdrop-blur-md border border-[#E4DDF8] hover:border-[#C9B9FA] px-4 sm:px-5 py-2.5 text-[13px] sm:text-sm font-medium text-[#171735] shadow-[0_6px_22px_rgba(101,56,232,0.06)] hover:shadow-[0_10px_28px_rgba(101,56,232,0.12)] hover:-translate-y-0.5 transition-all cursor-pointer whitespace-nowrap"
    >
      <Icon className="h-4 w-4 text-[#6538E8] shrink-0" />
      <span>{text}</span>
    </button>
  );
}

export function SuggestedPrompts({ onSelect }: { onSelect: (prompt: string) => void }) {
  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-3xl mx-auto">
      <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
        {ROW_ONE.map((prompt) => (
          <PromptPill
            key={prompt.text}
            text={prompt.text}
            icon={prompt.icon}
            onSelect={onSelect}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
        {ROW_TWO.map((prompt) => (
          <PromptPill
            key={prompt.text}
            text={prompt.text}
            icon={prompt.icon}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}
