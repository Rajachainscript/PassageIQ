import React, { useMemo, useState } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Search,
  Upload,
  FileText,
  Eye,
  Cpu,
  Trash2,
  ArrowUpDown,
} from 'lucide-react';
import { documindApi } from '@/src/services/api/documindApi';
import { Card } from '@/src/components/ui/Card';
import { Button } from '@/src/components/ui/Button';
import { Input, Select } from '@/src/components/ui/Input';
import { ConfirmDialog } from '@/src/components/ui/Dialog';
import { EmptyState, ErrorBanner, Skeleton } from '@/src/components/ui/Feedback';
import { DocumentStatusLabel } from '@/src/components/shared/StatusLabel';
import { formatBytes, formatDate } from '@/src/utils/format';
import type { DocumentRecord } from '@/src/types/api';

export function DocumentsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const { openUploadDialog } = useOutletContext<{ openUploadDialog: () => void }>();

  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [fileType, setFileType] = useState('all');
  const [status, setStatus] = useState('all');
  const [folder, setFolder] = useState('all');
  const [sortBy, setSortBy] = useState<'uploaded_at' | 'name' | 'size_bytes'>('uploaded_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [deleteTarget, setDeleteTarget] = useState<DocumentRecord | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['documents', { search, fileType, status, sortBy, sortDir }],
    queryFn: () =>
      documindApi.getDocuments({
        search: search.trim() || undefined,
        file_type: fileType,
        status,
        sort_by: sortBy,
        sort_dir: sortDir,
      }),
  });

  const { data: collections = [] } = useQuery({
    queryKey: ['collections'],
    queryFn: () => documindApi.getCollections(),
  });

  const folders = useMemo(() => {
    const set = new Set<string>();
    (data?.items ?? []).forEach((d) => set.add(d.folder));
    return Array.from(set).sort();
  }, [data]);

  const rows = useMemo(() => {
    const items = data?.items ?? [];
    if (folder === 'all') return items;
    return items.filter((d) => d.folder === folder);
  }, [data, folder]);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => documindApi.deleteDocument(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['collections'] });
      toast.success('Document deleted.');
      setDeleteTarget(null);
    },
    onError: () => toast.error('Failed to delete document.'),
  });

  const toggleSort = (field: 'uploaded_at' | 'name' | 'size_bytes') => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'name' ? 'asc' : 'desc');
    }
  };

  const getCollectionNames = (ids: string[]) => {
    if (ids.length === 0) return 'Unassigned';
    return ids
      .map((id) => collections.find((c) => c.id === id)?.name)
      .filter(Boolean)
      .join(', ');
  };

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Documents</h1>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {rows.length} document{rows.length === 1 ? '' : 's'} shown · PDF, DOCX, and TXT supported
          </p>
        </div>
        <Button size="sm" onClick={openUploadDialog}>
          <Upload className="h-3.5 w-3.5" />
          Upload documents
        </Button>
      </div>

      {error && (
        <ErrorBanner message="Failed to load document library." onRetry={() => refetch()} />
      )}

      {/* Filter toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name, folder, or owner"
            className="pl-8"
          />
        </div>

        <Select value={fileType} onChange={(e) => setFileType(e.target.value)} aria-label="Filter by file type">
          <option value="all">All file types</option>
          <option value="pdf">PDF</option>
          <option value="docx">DOCX</option>
          <option value="txt">TXT / MD</option>
        </Select>

        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="all">All statuses</option>
          <option value="indexed">Indexed</option>
          <option value="processing">Processing</option>
          <option value="queued">Queued</option>
          <option value="uploaded">Uploaded</option>
          <option value="failed">Failed</option>
        </Select>

        <Select value={folder} onChange={(e) => setFolder(e.target.value)} aria-label="Filter by folder">
          <option value="all">All folders</option>
          {folders.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </Select>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-5">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Document name <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('size_bytes')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Size <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">Pages</th>
                <th className="py-2.5 px-3 text-right">Chunks</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Collection</th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('uploaded_at')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Upload date <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={9} className="py-3.5 px-5">
                      <Skeleton className="h-4 w-full" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <EmptyState
                      icon={<FileText className="h-5 w-5" />}
                      title="No matching documents"
                      description="Adjust your active filters or upload PDF and DOCX files to begin indexing."
                      action={
                        <Button size="sm" onClick={openUploadDialog}>
                          Upload documents
                        </Button>
                      }
                    />
                  </td>
                </tr>
              ) : (
                rows.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-5">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            doc.status === 'indexed'
                              ? `/documents/${doc.id}/viewer`
                              : `/documents/${doc.id}/processing`
                          )
                        }
                        className="text-left group cursor-pointer"
                      >
                        <p className="font-medium text-slate-900 group-hover:text-indigo-700 truncate max-w-[260px]">
                          {doc.name}
                          {doc.archived && <span className="text-slate-400 font-normal ml-1.5">(Archived)</span>}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {doc.folder} · {doc.uploaded_by}
                        </p>
                      </button>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600 uppercase">
                      {doc.file_type}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-600 tabular-nums whitespace-nowrap">
                      {formatBytes(doc.size_bytes)}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-600 tabular-nums">
                      {doc.total_pages || '—'}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-600 tabular-nums">
                      {doc.chunk_count || '—'}
                    </td>
                    <td className="py-3 px-3">
                      <DocumentStatusLabel status={doc.status} />
                    </td>
                    <td className="py-3 px-3 text-slate-600 max-w-[180px] truncate">
                      {getCollectionNames(doc.collection_ids)}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDate(doc.uploaded_at)}
                    </td>
                    <td className="py-3 px-5">
                      <div className="flex items-center justify-end gap-1">
                        {doc.status === 'indexed' && (
                          <button
                            type="button"
                            onClick={() => navigate(`/documents/${doc.id}/viewer`)}
                            title="Open document viewer"
                            aria-label={`View ${doc.name}`}
                            className="p-1.5 rounded text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate(`/documents/${doc.id}/processing`)}
                          title="Processing pipeline details"
                          aria-label={`Pipeline details for ${doc.name}`}
                          className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        >
                          <Cpu className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(doc)}
                          title="Delete document"
                          aria-label={`Delete ${doc.name}`}
                          className="p-1.5 rounded text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        title="Delete document"
        description={`Remove "${deleteTarget?.name ?? ''}" and its indexed vectors from the workspace? This action cannot be undone.`}
        confirmLabel="Delete document"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
