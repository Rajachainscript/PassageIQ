import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { documindApi } from '@/src/services/api/documindApi';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/Card';
import { ErrorBanner, Skeleton } from '@/src/components/ui/Feedback';
import { formatCurrency, formatDuration, formatNumber } from '@/src/utils/format';

export function AnalyticsPage() {
  const navigate = useNavigate();

  const { data: analytics, isLoading, error, refetch } = useQuery({
    queryKey: ['analytics'],
    queryFn: () => documindApi.getAnalyticsOverview(),
  });

  if (error) {
    return (
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <ErrorBanner message="Failed to load analytics data." onRetry={() => refetch()} />
      </div>
    );
  }

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Analytics</h1>
        <p className="text-xs text-slate-500 mt-1">
          Ingestion throughput, retrieval latency breakdown, token consumption, and estimated API costs
        </p>
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {isLoading || !analytics ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4 space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-7 w-20" />
              </CardContent>
            </Card>
          ))
        ) : (
          <>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Success rate</p>
                <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                  {analytics.processing_success_rate}%
                </p>
                <p className="text-[11px] text-slate-500 mt-1">Ingestion pipeline jobs</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Avg processing time</p>
                <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                  {formatDuration(analytics.avg_processing_duration_seconds)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">Parse, embed, and index</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Token usage</p>
                <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                  {formatNumber(Math.round(analytics.total_tokens_used / 1000))}k
                </p>
                <p className="text-[11px] text-slate-500 mt-1">Embeddings & completions</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Estimated API cost</p>
                <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                  {formatCurrency(analytics.estimated_api_cost_usd)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">Current rolling 14 days</p>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Token usage & API cost trend</CardTitle>
            <CardDescription>Daily thousands of tokens processed by backend workers</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              {analytics ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analytics.daily_activity} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E6EE" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#FFF', borderColor: '#E2E6EE', borderRadius: '6px', fontSize: '12px' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="tokens_k"
                      name="Tokens (k)"
                      stroke="#4F46E5"
                      strokeWidth={2}
                      dot={{ r: 3, fill: '#4F46E5' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <Skeleton className="h-full w-full" />
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Hybrid retrieval latency by stage</CardTitle>
            <CardDescription>Average milliseconds per RAG stage ({analytics?.avg_retrieval_latency_ms ?? 0} ms total)</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              {analytics ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={analytics.retrieval_metrics}
                    margin={{ top: 8, right: 16, left: 20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E6EE" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis
                      type="category"
                      dataKey="stage"
                      width={130}
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#FFF', borderColor: '#E2E6EE', borderRadius: '6px', fontSize: '12px' }}
                    />
                    <Bar dataKey="latency_ms" name="Latency (ms)" fill="#6D28D9" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <Skeleton className="h-full w-full" />
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Top accessed documents */}
      <Card>
        <CardHeader>
          <CardTitle>Most accessed documents</CardTitle>
          <CardDescription>Ranked by grounded assistant queries and viewer opens</CardDescription>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-5">Document</th>
                <th className="py-2.5 px-3 text-right">Pages</th>
                <th className="py-2.5 px-3 text-right">AI queries</th>
                <th className="py-2.5 px-5 text-right">Viewer opens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {(analytics?.top_documents ?? []).map((item) => (
                <tr
                  key={item.document_id}
                  onClick={() => navigate(`/documents/${item.document_id}/viewer`)}
                  className="hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <td className="py-3 px-5 font-medium text-slate-900">{item.name}</td>
                  <td className="py-3 px-3 text-right text-slate-600 tabular-nums">{item.pages}</td>
                  <td className="py-3 px-3 text-right text-slate-700 font-medium tabular-nums">
                    {formatNumber(item.queries)}
                  </td>
                  <td className="py-3 px-5 text-right text-slate-600 tabular-nums">
                    {formatNumber(item.views)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
