import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Search,
  FileText,
  Cpu,
} from 'lucide-react';
import { documindApi } from '@/src/services/api/documindApi';
import { Button } from '@/src/components/ui/Button';
import { ErrorBanner, Skeleton } from '@/src/components/ui/Feedback';
import { DocumentStatusLabel } from '@/src/components/shared/StatusLabel';
import { formatBytes, formatDateTime } from '@/src/utils/format';

export function DocumentViewerPage() {
  const { documentId = '' } = useParams();
  const [searchParams] = useSearchParams();

  const initialPage = Number(searchParams.get('page')) || 1;
  const initialHighlight = searchParams.get('highlight') ?? '';

  const [currentPage, setCurrentPage] = useState(initialPage);
  const [zoom, setZoom] = useState(100);
  const [searchTerm, setSearchTerm] = useState(initialHighlight);

  const { data: doc, isLoading, error, refetch } = useQuery({
    queryKey: ['document', documentId],
    queryFn: () => documindApi.getDocument(documentId),
    enabled: Boolean(documentId),
  });

  useEffect(() => {
    const p = Number(searchParams.get('page'));
    if (p > 0) setCurrentPage(p);
    const hl = searchParams.get('highlight');
    if (hl !== null) setSearchTerm(hl);
  }, [searchParams]);

  const availablePages = useMemo(() => {
    if (!doc) return [];
    if (doc.pages && doc.pages.length > 0) return doc.pages;
    return [
      {
        page_number: 1,
        heading: 'Extracted Preview',
        text: doc.extracted_preview || 'No extracted text available for this document yet.',
      },
    ];
  }, [doc]);

  const activePageData = useMemo(() => {
    return (
      availablePages.find((p) => p.page_number === currentPage) ??
      availablePages[0]
    );
  }, [availablePages, currentPage]);

  const activeIndex = availablePages.findIndex(
    (p) => p.page_number === activePageData?.page_number
  );

  const renderHighlighted = (text: string) => {
    const q = searchTerm.trim();
    if (!q || q.length < 3) return text;
    // Try matching full phrase or first 4 words for reliable citation highlights
    const phrases = [q, q.split(' ').slice(0, 5).join(' ')].filter((s) => s.length >= 3);
    for (const phrase of phrases) {
      const idx = text.toLowerCase().indexOf(phrase.toLowerCase());
      if (idx !== -1) {
        return (
          <>
            {text.slice(0, idx)}
            <mark className="bg-amber-200/80 text-slate-900 rounded px-0.5">
              {text.slice(idx, idx + phrase.length)}
            </mark>
            {text.slice(idx + phrase.length)}
          </>
        );
      }
    }
    return text;
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-[520px] max-w-3xl mx-auto" />
      </div>
    );
  }

  if (error || !doc) {
    return (
      <div className="p-6 max-w-3xl mx-auto space-y-4">
        <Link to="/documents" className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to documents
        </Link>
        <ErrorBanner message="Unable to load document viewer." onRetry={() => refetch()} />
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-56px)] flex flex-col bg-slate-100">
      {/* Toolbar */}
      <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/documents"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            aria-label="Back to documents"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-slate-900 truncate max-w-[280px]">
              {doc.name}
            </h1>
            <p className="text-[11px] text-slate-500 tabular-nums">
              Page {activePageData?.page_number ?? 1} of {doc.total_pages || availablePages.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Find or highlight text..."
              className="h-8 w-44 sm:w-56 rounded-md border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs focus:bg-white focus-visible:outline-2 focus-visible:outline-indigo-600"
            />
          </div>

          <div className="flex items-center border border-slate-200 rounded-md overflow-hidden bg-white">
            <button
              type="button"
              disabled={activeIndex <= 0}
              onClick={() => setCurrentPage(availablePages[activeIndex - 1].page_number)}
              className="h-8 w-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              aria-label="Previous cited page"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2.5 text-xs font-mono text-slate-700 border-x border-slate-200 tabular-nums">
              p.{activePageData?.page_number ?? 1}
            </span>
            <button
              type="button"
              disabled={activeIndex >= availablePages.length - 1}
              onClick={() => setCurrentPage(availablePages[activeIndex + 1].page_number)}
              className="h-8 w-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              aria-label="Next cited page"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="hidden sm:flex items-center border border-slate-200 rounded-md overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(80, z - 10))}
              className="h-8 w-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="px-2 text-[11px] font-mono text-slate-600 border-x border-slate-200 tabular-nums">
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(130, z + 10))}
              className="h-8 w-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex">
        {/* Document canvas */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-10">
          {activePageData && (
            <article
              className="mx-auto bg-white border border-slate-200 rounded-md shadow-xs p-8 sm:p-12 transition-transform origin-top"
              style={{
                maxWidth: `${Math.round(760 * (zoom / 100))}px`,
              }}
            >
              <div className="flex items-center justify-between pb-4 mb-6 border-b border-slate-200 text-[11px] text-slate-400">
                <span className="truncate max-w-[360px]">{doc.name}</span>
                <span className="font-mono tabular-nums">Page {activePageData.page_number}</span>
              </div>

              <h2 className="text-lg font-semibold text-slate-900 mb-4">
                {activePageData.heading}
              </h2>

              <p className="text-sm text-slate-700 leading-7 whitespace-pre-wrap">
                {renderHighlighted(activePageData.text)}
              </p>

              {activePageData.tables?.map((tbl, tIdx) => (
                <div key={tIdx} className="mt-8">
                  <p className="text-xs font-medium text-slate-600 mb-2">{tbl.caption}</p>
                  <div className="overflow-x-auto border border-slate-200 rounded-md">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          {tbl.headers.map((h) => (
                            <th key={h} className="py-2 px-3 font-medium text-slate-700">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {tbl.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className={`py-2 px-3 text-slate-700 ${cIdx > 0 ? 'tabular-nums font-mono' : 'font-medium'}`}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </article>
          )}
        </div>

        {/* Metadata & page index rail */}
        <aside className="hidden lg:flex w-[280px] shrink-0 bg-white border-l border-slate-200 flex-col">
          <div className="p-4 border-b border-slate-100">
            <h3 className="text-xs font-semibold text-slate-900 mb-3">Source metadata</h3>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Status</dt>
                <dd><DocumentStatusLabel status={doc.status} /></dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Format</dt>
                <dd className="font-mono text-slate-800 uppercase">{doc.file_type}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Size</dt>
                <dd className="tabular-nums text-slate-800">{formatBytes(doc.size_bytes)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Chunks</dt>
                <dd className="tabular-nums text-slate-800">{doc.chunk_count}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Folder</dt>
                <dd className="text-slate-800">{doc.folder}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Uploaded</dt>
                <dd className="tabular-nums text-slate-800">{formatDateTime(doc.uploaded_at)}</dd>
              </div>
            </dl>
            <Link to={`/documents/${doc.id}/processing`} className="block mt-4">
              <Button variant="outline" size="sm" className="w-full">
                <Cpu className="h-3.5 w-3.5" />
                View pipeline details
              </Button>
            </Link>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            <p className="px-2 py-1 text-[11px] font-medium text-slate-400">
              Indexed preview pages
            </p>
            <div className="space-y-1 mt-1">
              {availablePages.map((p) => (
                <button
                  key={p.page_number}
                  type="button"
                  onClick={() => setCurrentPage(p.page_number)}
                  className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors cursor-pointer ${
                    activePageData?.page_number === p.page_number
                      ? 'bg-indigo-50 text-indigo-800 font-medium'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-mono text-[11px] mr-1.5 text-slate-400">p.{p.page_number}</span>
                  <span className="truncate">{p.heading}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 px-2 py-2.5 rounded-md bg-slate-50 border border-slate-100 text-[11px] text-slate-500 leading-relaxed flex gap-2">
              <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span>
                Displaying extracted page text and metadata stored in Cloud Firestore.
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
