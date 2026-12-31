import React from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, AlertCircle, Eye } from 'lucide-react';
import { documindApi } from '@/src/services/api/documindApi';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/Card';
import { Button } from '@/src/components/ui/Button';
import { ErrorBanner, Skeleton } from '@/src/components/ui/Feedback';
import { DocumentStatusLabel } from '@/src/components/shared/StatusLabel';
import {
  ProcessingStepper,
  buildSevenStagesFromDocument,
} from '@/src/components/processing/ProcessingStepper';
import { ProcessingSummary } from '@/src/components/processing/ProcessingSummary';
import { formatBytes, formatDateTime } from '@/src/utils/format';
import type { ChatLayoutContext } from '@/src/components/layout/ChatLayout';

export function ProcessingDetailsPage() {
  const { documentId = '' } = useParams();
  const navigate = useNavigate();
  const outletCtx = useOutletContext<ChatLayoutContext | undefined>();

  const { data: doc, isLoading, error, refetch } = useQuery({
    queryKey: ['document', documentId],
    queryFn: () => documindApi.getDocument(documentId),
    enabled: Boolean(documentId),
  });

  if (isLoading) {
    return (
      <div className="max-w-[1000px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !doc) {
    return (
      <div className="max-w-[1000px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
        <Link to="/documents" className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to documents
        </Link>
        <ErrorBanner message="Document processing details could not be loaded." onRetry={() => refetch()} />
      </div>
    );
  }

  const sevenStages = buildSevenStagesFromDocument(doc);
  const totalSec = doc.stages.reduce((acc, s) => acc + (s.duration_seconds || 0), 0);

  return (
    <div className="max-w-[1000px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <Link to="/documents" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 mb-2">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to documents
          </Link>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight break-all">{doc.name}</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1.5 tabular-nums">
            <DocumentStatusLabel status={doc.status} />
            <span aria-hidden="true">·</span>
            <span>{doc.file_type.toUpperCase()}</span>
            <span aria-hidden="true">·</span>
            <span>{formatBytes(doc.size_bytes)}</span>
            <span aria-hidden="true">·</span>
            <span>Uploaded {formatDateTime(doc.uploaded_at)}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {doc.status === 'indexed' && (
            <Button variant="outline" size="sm" onClick={() => navigate(`/documents/${doc.id}/viewer`)}>
              <Eye className="h-3.5 w-3.5" />
              Open viewer
            </Button>
          )}
        </div>
      </div>

      {doc.error_message && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Ingestion error</p>
            <p className="mt-0.5">{doc.error_message}</p>
          </div>
        </div>
      )}

      {doc.status === 'indexed' && (
        <ProcessingSummary
          documentName={doc.name}
          totalPages={doc.total_pages}
          totalChunks={doc.chunk_count}
          embeddingsGenerated={doc.chunk_count}
          vectorIndexingStatus={doc.indexing_status}
          durationSeconds={Number(totalSec.toFixed(1))}
          onAskQuestions={() => navigate('/')}
          onViewDocument={() => navigate(`/documents/${doc.id}/viewer`)}
          onUploadAnother={() => outletCtx?.openUploadDialog()}
        />
      )}

      <ProcessingStepper title="7-stage ingestion pipeline" stages={sevenStages} />

      <Card>
        <CardHeader>
          <CardTitle>Extracted text preview</CardTitle>
          <CardDescription>Normalized excerpt persisted in Cloud Firestore</CardDescription>
        </CardHeader>
        <CardContent>
          {doc.extracted_preview ? (
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
              {doc.extracted_preview}
            </p>
          ) : (
            <p className="text-xs text-slate-500">
              No extracted text available yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
