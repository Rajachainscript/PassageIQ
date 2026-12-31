import React from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Upload, MessageSquareText, ArrowRight, FileText } from 'lucide-react';
import { documindApi } from '@/src/services/api/documindApi';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/Card';
import { Button } from '@/src/components/ui/Button';
import { Skeleton, ErrorBanner } from '@/src/components/ui/Feedback';
import { DocumentStatusLabel } from '@/src/components/shared/StatusLabel';
import { formatBytes, formatNumber, formatRelativeTime } from '@/src/utils/format';

export function DashboardPage() {
  const navigate = useNavigate();
  const { openUploadDialog } = useOutletContext<{ openUploadDialog: () => void }>();

  const {
    data: analytics,
    isLoading: analyticsLoading,
    error: analyticsError,
    refetch: refetchAnalytics,
  } = useQuery({
    queryKey: ['analytics'],
    queryFn: () => documindApi.getAnalyticsOverview(),
  });

  const { data: docsData, isLoading: docsLoading } = useQuery({
    queryKey: ['documents', 'recent'],
    queryFn: () => documindApi.getDocuments({ sort_by: 'uploaded_at', sort_dir: 'desc' }),
  });

  const recentUploads = (docsData?.items ?? []).slice(0, 5);
  const recentlyAccessed = [...(docsData?.items ?? [])]
    .sort((a, b) => new Date(b.last_accessed_at).getTime() - new Date(a.last_accessed_at).getTime())
    .slice(0, 4);

  const storagePct = analytics
    ? Math.min(100, Math.round((analytics.storage_used_bytes / analytics.storage_quota_bytes) * 1000) / 10)
    : 0;

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Overview</h1>
          <p className="text-xs text-slate-500 mt-1">
            Live workspace ingestion health, indexed volume, and knowledge assistant activity
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={openUploadDialog}>
            <Upload className="h-3.5 w-3.5" />
            Upload documents
          </Button>
          <Button size="sm" onClick={() => navigate('/')}>
            <MessageSquareText className="h-3.5 w-3.5" />
            Start conversation
          </Button>
        </div>
      </div>

      {analyticsError && (
        <ErrorBanner
          message="Unable to load live workspace analytics. Check your connection and try again."
          onRetry={() => refetchAnalytics()}
        />
      )}

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {analyticsLoading || !analytics ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4 space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-7 w-16" />
                <Skeleton className="h-3 w-32" />
              </CardContent>
            </Card>
          ))
        ) : (
          <>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Total documents</p>
                <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums tracking-tight">
                  {formatNumber(analytics.total_documents)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {analytics.indexed_documents} indexed · {analytics.processing_documents} active · {analytics.failed_documents} failed
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Indexed pages</p>
                <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums tracking-tight">
                  {formatNumber(analytics.total_indexed_pages)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {analytics.processing_success_rate}% pipeline success rate
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">AI questions asked</p>
                <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums tracking-tight">
                  {formatNumber(analytics.total_ai_questions)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  Avg retrieval {analytics.avg_retrieval_latency_ms} ms
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Storage used</p>
                <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums tracking-tight">
                  {formatBytes(analytics.storage_used_bytes)}
                </p>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-600"
                    style={{ width: `${Math.max(4, storagePct)}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  of {formatBytes(analytics.storage_quota_bytes)} quota
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>Assistant query volume</CardTitle>
              <CardDescription>Daily grounded questions answered across collections</CardDescription>
            </div>
            <Link
              to="/analytics"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-800 whitespace-nowrap shrink-0 inline-flex items-center gap-1"
            >
              View analytics <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              {analytics ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.daily_activity} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="queryFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.18} />
                        <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E6EE" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E6EE',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="queries"
                      name="AI Questions"
                      stroke="#4F46E5"
                      strokeWidth={2}
                      fill="url(#queryFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <Skeleton className="h-full w-full" />
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Document processing activity</CardTitle>
            <CardDescription>Uploaded vs. successfully indexed files</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              {analytics ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.daily_activity} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E6EE" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E6EE',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="uploads" name="Uploaded" fill="#CBD5E1" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="indexed" name="Indexed" fill="#4F46E5" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <Skeleton className="h-full w-full" />
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>Recent uploads</CardTitle>
              <CardDescription>Latest files entering the ingestion pipeline</CardDescription>
            </div>
            <Link
              to="/documents"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-800 whitespace-nowrap shrink-0"
            >
              Manage all
            </Link>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
                  <th className="py-2.5 px-5">Document</th>
                  <th className="py-2.5 px-3">Folder</th>
                  <th className="py-2.5 px-3 text-right">Pages</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-5 text-right">Uploaded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {docsLoading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i}>
                      <td className="py-3 px-5" colSpan={5}>
                        <Skeleton className="h-4 w-full" />
                      </td>
                    </tr>
                  ))
                ) : (
                  recentUploads.map((doc) => (
                    <tr
                      key={doc.id}
                      onClick={() =>
                        navigate(
                          doc.status === 'indexed'
                            ? `/documents/${doc.id}/viewer`
                            : `/documents/${doc.id}/processing`
                        )
                      }
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="font-medium text-slate-900 truncate max-w-[260px]">
                            {doc.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-500">{doc.folder}</td>
                      <td className="py-3 px-3 text-right text-slate-600 tabular-nums">
                        {doc.total_pages || '—'}
                      </td>
                      <td className="py-3 px-3">
                        <DocumentStatusLabel status={doc.status} />
                      </td>
                      <td className="py-3 px-5 text-right text-slate-500 tabular-nums whitespace-nowrap">
                        {formatRelativeTime(doc.uploaded_at)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Recently accessed</CardTitle>
            <CardDescription>Jump back into active source files</CardDescription>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-slate-100">
            {recentlyAccessed.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() =>
                  navigate(
                    doc.status === 'indexed'
                      ? `/documents/${doc.id}/viewer`
                      : `/documents/${doc.id}/processing`
                  )
                }
                className="w-full text-left px-5 py-3 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <p className="text-xs font-medium text-slate-900 truncate">{doc.name}</p>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {doc.file_type.toUpperCase()} · {doc.total_pages} pages · {formatRelativeTime(doc.last_accessed_at)}
                </p>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
