import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { GitCompareArrows, Check } from 'lucide-react';
import { documindApi } from '@/src/services/api/documindApi';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/Card';
import { Button } from '@/src/components/ui/Button';
import { CitationCard } from '@/src/components/shared/CitationCard';
import { EmptyState } from '@/src/components/ui/Feedback';
import type { ComparisonResult, ComparisonSectionItem } from '@/src/types/api';
import { cn } from '@/src/utils/cn';
import { formatDateTime } from '@/src/utils/format';

function ComparisonSection({
  title,
  items,
}: {
  title: string;
  items: ComparisonSectionItem[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {items.length === 0 ? (
          <p className="text-xs text-slate-500">None identified.</p>
        ) : (
          items.map((item, idx) => (
            <div key={idx} className={idx > 0 ? 'pt-4 border-t border-slate-100' : ''}>
              <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.detail}</p>
              {item.citations.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-3">
                  {item.citations.map((cite, cIdx) => (
                    <CitationCard key={`${cite.chunk_id}-${cIdx}`} citation={cite} compact />
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

export function ComparisonPage() {
  const [selectedIds, setSelectedIds] = useState<string[]>([
    'doc_handbook_us',
    'doc_handbook_uk',
  ]);
  const [result, setResult] = useState<ComparisonResult | null>(null);

  const { data: docsData } = useQuery({
    queryKey: ['documents', 'indexed'],
    queryFn: () => documindApi.getDocuments({ status: 'indexed' }),
  });

  const indexedDocs = docsData?.items ?? [];

  const compareMutation = useMutation({
    mutationFn: () => documindApi.compareDocuments(selectedIds),
    onSuccess: (res) => {
      setResult(res);
      toast.success('Document comparison complete.');
    },
    onError: (err: { message?: string }) => {
      toast.error(err?.message || 'Comparison failed.');
    },
  });

  const toggleDoc = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Document comparison
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Compare two or more indexed documents side by side for similarities, differences, and conflicts
          </p>
        </div>
        <Button
          size="sm"
          disabled={selectedIds.length < 2}
          loading={compareMutation.isPending}
          onClick={() => compareMutation.mutate()}
        >
          <GitCompareArrows className="h-3.5 w-3.5" />
          Compare selected ({selectedIds.length})
        </Button>
      </div>

      {/* Document selector */}
      <Card>
        <CardHeader>
          <CardTitle>Select indexed documents</CardTitle>
          <CardDescription>Choose at least 2 documents to generate a grounded side-by-side analysis</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {indexedDocs.map((doc) => {
              const selected = selectedIds.includes(doc.id);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => toggleDoc(doc.id)}
                  className={cn(
                    'flex items-start gap-2.5 text-left rounded-md border px-3 py-2.5 transition-colors cursor-pointer',
                    selected
                      ? 'border-indigo-500 bg-indigo-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  )}
                >
                  <div
                    className={cn(
                      'mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0',
                      selected
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'border-slate-300 bg-white'
                    )}
                  >
                    {selected && <Check className="h-3 w-3" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 truncate">{doc.name}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {doc.folder} · {doc.total_pages} pages
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {!result ? (
        <Card>
          <EmptyState
            icon={<GitCompareArrows className="h-5 w-5" />}
            title="Ready to compare documents"
            description="Select two or more indexed documents above and run comparison to surface differences, conflicts, and supporting page citations."
            action={
              <Button
                size="sm"
                disabled={selectedIds.length < 2}
                loading={compareMutation.isPending}
                onClick={() => compareMutation.mutate()}
              >
                Run comparison
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Executive summary</CardTitle>
              <CardDescription>
                {result.document_names.join(' vs ')} · Generated {formatDateTime(result.generated_at)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-slate-700 leading-relaxed">{result.executive_summary}</p>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ComparisonSection title="Similarities" items={result.similarities} />
            <ComparisonSection title="Differences" items={result.differences} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ComparisonSection title="Conflicting statements" items={result.conflicts} />
            <ComparisonSection title="Missing information" items={result.missing_information} />
          </div>

          <ComparisonSection title="Important changes" items={result.important_changes} />
        </div>
      )}
    </div>
  );
}
