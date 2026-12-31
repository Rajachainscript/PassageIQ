import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, Cpu } from 'lucide-react';
import { documindApi } from '@/src/services/api/documindApi';
import { useAuth } from '@/src/services/auth/AuthContext';
import { Card } from '@/src/components/ui/Card';
import { Select } from '@/src/components/ui/Input';
import { EmptyState } from '@/src/components/ui/Feedback';
import { JobStatusLabel } from '@/src/components/shared/StatusLabel';
import { formatDateTime, formatDuration } from '@/src/utils/format';
import type { ProcessingJob } from '@/src/types/api';

export function JobsPage() {
  const navigate = useNavigate();
  const { activeWorkspace } = useAuth();
  const [statusFilter, setStatusFilter] = useState('all');
  const [jobs, setJobs] = useState<ProcessingJob[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    const unsub = documindApi.subscribeJobs(activeWorkspace.id, (nextJobs) => {
      setJobs(nextJobs);
      setLoading(false);
    });
    return () => unsub();
  }, [activeWorkspace?.id]);

  const rows = useMemo(() => {
    if (statusFilter === 'all') return jobs;
    return jobs.filter((j) => j.queue_status === statusFilter);
  }, [jobs, statusFilter]);

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Processing jobs</h1>
          <p className="text-xs text-slate-500 mt-1">
            Real-time document extraction, chunking, embedding, and Firestore indexing history
          </p>
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter jobs">
          <option value="all">All statuses</option>
          <option value="queued">Queued</option>
          <option value="running">Running</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
        </Select>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-5">Job ID</th>
                <th className="py-2.5 px-3">Document</th>
                <th className="py-2.5 px-3">Stage</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Started</th>
                <th className="py-2.5 px-3">Completed</th>
                <th className="py-2.5 px-3 text-right">Duration</th>
                <th className="py-2.5 px-5 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Syncing processing jobs...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      icon={<Cpu className="h-5 w-5" />}
                      title="No processing jobs yet"
                      description="Upload a PDF, DOCX, or TXT document to view live ingestion metrics here."
                    />
                  </td>
                </tr>
              ) : (
                rows.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-5 font-mono text-[11px] text-slate-600">{job.id}</td>
                    <td className="py-3 px-3">
                      <p className="font-medium text-slate-900 truncate max-w-[240px]">{job.document_name}</p>
                      {job.error_message && (
                        <p className="text-[11px] text-rose-600 mt-0.5 truncate max-w-[280px]">
                          {job.error_message}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-600 whitespace-nowrap">{job.stage_label}</td>
                    <td className="py-3 px-3"><JobStatusLabel status={job.queue_status} /></td>
                    <td className="py-3 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(job.started_at)}
                    </td>
                    <td className="py-3 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                      {job.completed_at ? formatDateTime(job.completed_at) : '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-[11px] text-slate-600 tabular-nums">
                      {job.duration_seconds !== null ? formatDuration(job.duration_seconds) : '—'}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/documents/${job.document_id}/processing`)}
                        title="Inspect pipeline"
                        aria-label={`Inspect ${job.document_name}`}
                        className="p-1.5 rounded text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
