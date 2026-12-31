import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { FileSpreadsheet, Download, Copy } from 'lucide-react';
import { documindApi } from '@/src/services/api/documindApi';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/Card';
import { Button } from '@/src/components/ui/Button';
import { Label, Select } from '@/src/components/ui/Input';
import { CitationCard } from '@/src/components/shared/CitationCard';
import { EmptyState } from '@/src/components/ui/Feedback';
import type { SummaryResult, SummaryType } from '@/src/types/api';
import { cn } from '@/src/utils/cn';
import { formatDateTime } from '@/src/utils/format';

const SUMMARY_OPTIONS: Array<{ value: SummaryType; label: string; description: string }> = [
  { value: 'executive', label: 'Executive summary', description: 'Leadership-ready brief' },
  { value: 'short', label: 'Short summary', description: 'Concise overview paragraph' },
  { value: 'detailed', label: 'Detailed summary', description: 'Page-by-page breakdown' },
  { value: 'technical', label: 'Technical summary', description: 'Indexing & structure metadata' },
  { value: 'key_findings', label: 'Key findings', description: 'Core factual takeaways' },
  { value: 'important_dates', label: 'Important dates', description: 'Deadlines & effective dates' },
  { value: 'action_items', label: 'Action items', description: 'Recommended follow-ups' },
  { value: 'risk_identification', label: 'Risk identification', description: 'Compliance & contract risks' },
];

export function SummariesPage() {
  const [documentId, setDocumentId] = useState('doc_vendor_msa');
  const [summaryType, setSummaryType] = useState<SummaryType>('executive');
  const [result, setResult] = useState<SummaryResult | null>(null);

  const { data: docsData } = useQuery({
    queryKey: ['documents', 'indexed'],
    queryFn: () => documindApi.getDocuments({ status: 'indexed' }),
  });

  const indexedDocs = docsData?.items ?? [];

  const summarizeMutation = useMutation({
    mutationFn: () => documindApi.summarizeDocument(documentId, summaryType),
    onSuccess: (res) => {
      setResult(res);
      toast.success('Summary generated.');
    },
    onError: (err: { message?: string }) => toast.error(err?.message || 'Failed to generate summary.'),
  });

  const exportMarkdown = () => {
    if (!result) return;
    const label = SUMMARY_OPTIONS.find((o) => o.value === result.summary_type)?.label ?? result.summary_type;
    const md = [
      `# ${result.document_name} — ${label}`,
      `Generated: ${result.generated_at}`,
      '',
      result.content,
      '',
      '## Key Points',
      ...result.bullet_points.map((b) => `- ${b}`),
      '',
      '## Citations',
      ...result.citations.map((c) => `- ${c.document_name} (p. ${c.page_number}, ${c.chunk_id}): "${c.quoted_text}"`),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${result.document_name.replace(/\W+/g, '_')}_${result.summary_type}.md`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Exported summary as Markdown.');
  };

  const copySummary = async () => {
    if (!result) return;
    const text = [result.content, '', ...result.bullet_points.map((b) => `• ${b}`)].join('\n');
    await navigator.clipboard.writeText(text);
    toast.success('Summary copied to clipboard.');
  };

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">AI summaries</h1>
        <p className="text-xs text-slate-500 mt-1">
          Generate structured summaries, extracted dates, action items, and risk reviews from indexed documents
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-4 h-fit">
          <CardHeader>
            <CardTitle>Summary configuration</CardTitle>
            <CardDescription>Choose a source document and output format</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="summary-doc">Source document</Label>
              <Select
                id="summary-doc"
                value={documentId}
                onChange={(e) => setDocumentId(e.target.value)}
                className="w-full"
              >
                {indexedDocs.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label>Summary format</Label>
              <div className="space-y-1.5">
                {SUMMARY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSummaryType(opt.value)}
                    className={cn(
                      'w-full text-left rounded-md border px-3 py-2 transition-colors cursor-pointer',
                      summaryType === opt.value
                        ? 'border-indigo-500 bg-indigo-50/50'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    )}
                  >
                    <p className="text-xs font-medium text-slate-900">{opt.label}</p>
                    <p className="text-[11px] text-slate-500">{opt.description}</p>
                  </button>
                ))}
              </div>
            </div>

            <Button
              className="w-full"
              disabled={!documentId}
              loading={summarizeMutation.isPending}
              onClick={() => summarizeMutation.mutate()}
            >
              Generate summary
            </Button>
          </CardContent>
        </Card>

        <div className="lg:col-span-8">
          {!result ? (
            <Card className="h-full min-h-[380px] flex items-center justify-center">
              <EmptyState
                icon={<FileSpreadsheet className="h-5 w-5" />}
                title="No summary generated yet"
                description="Select an indexed document and summary format on the left to produce an exportable brief with citations."
                action={
                  <Button
                    size="sm"
                    loading={summarizeMutation.isPending}
                    onClick={() => summarizeMutation.mutate()}
                  >
                    Generate executive summary
                  </Button>
                }
              />
            </Card>
          ) : (
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <CardTitle>{result.document_name}</CardTitle>
                  <CardDescription className="capitalize">
                    {result.summary_type.replace('_', ' ')} · Generated {formatDateTime(result.generated_at)}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button variant="outline" size="sm" onClick={copySummary}>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </Button>
                  <Button variant="outline" size="sm" onClick={exportMarkdown}>
                    <Download className="h-3.5 w-3.5" />
                    Export .md
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {result.content}
                </p>

                {result.bullet_points.length > 0 && (
                  <div className="pt-4 border-t border-slate-100">
                    <h4 className="text-xs font-semibold text-slate-900 mb-2.5">Structured highlights</h4>
                    <ul className="space-y-2 text-xs text-slate-700 leading-relaxed list-disc pl-5">
                      {result.bullet_points.map((b, idx) => (
                        <li key={idx}>{b}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {result.citations.length > 0 && (
                  <div className="pt-4 border-t border-slate-100">
                    <h4 className="text-xs font-semibold text-slate-900 mb-2.5">Supporting citations</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {result.citations.map((cite, idx) => (
                        <CitationCard key={`${cite.chunk_id}-${idx}`} citation={cite} index={idx + 1} />
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
