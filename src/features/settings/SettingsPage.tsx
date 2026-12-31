import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, Shield } from 'lucide-react';
import { useAuth } from '@/src/services/auth/AuthContext';
import { documindApi } from '@/src/services/api/documindApi';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/Card';
import { Button } from '@/src/components/ui/Button';
import { Input, Label } from '@/src/components/ui/Input';
import { formatBytes, formatDateTime, formatNumber } from '@/src/utils/format';
import { cn } from '@/src/utils/cn';

type SettingsTab = 'profile' | 'workspace' | 'roles' | 'security' | 'audit';

const TABS: Array<{ id: SettingsTab; label: string }> = [
  { id: 'profile', label: 'Profile' },
  { id: 'workspace', label: 'Workspace' },
  { id: 'roles', label: 'Access policy' },
  { id: 'security', label: 'Security & limits' },
  { id: 'audit', label: 'Audit logs' },
];

export function SettingsPage() {
  const { user, activeWorkspace, createWorkspace, refreshUser } = useAuth();
  const [tab, setTab] = useState<SettingsTab>('profile');

  const [name, setName] = useState(user?.name ?? '');
  const [newWsName, setNewWsName] = useState('');
  const [newWsDesc, setNewWsDesc] = useState('');

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['audit-logs', activeWorkspace?.id],
    queryFn: () => documindApi.getAuditLogs(),
    enabled: Boolean(activeWorkspace?.id),
  });

  const profileMutation = useMutation({
    mutationFn: () => documindApi.updateCurrentUser({ name }),
    onSuccess: async () => {
      await refreshUser();
      toast.success('Profile updated.');
    },
    onError: (err: Error) => toast.error(err.message || 'Unable to update profile.'),
  });

  const wsMutation = useMutation({
    mutationFn: () => createWorkspace(newWsName, newWsDesc),
    onSuccess: () => {
      setNewWsName('');
      setNewWsDesc('');
      toast.success('Workspace created.');
    },
    onError: (err: Error) => toast.error(err.message || 'Unable to create workspace.'),
  });

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Settings</h1>
        <p className="text-xs text-slate-500 mt-1">
          Manage your profile, Cloud Firestore workspaces, security policies, and live activity logs
        </p>
      </div>

      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto pb-px">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer',
              tab === t.id
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>User profile</CardTitle>
            <CardDescription>Synced with your verified Google account and Cloud Firestore</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                profileMutation.mutate();
              }}
              className="space-y-4"
            >
              <div>
                <Label htmlFor="prof-name">Display name</Label>
                <Input id="prof-name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="prof-email">Verified email</Label>
                <Input id="prof-email" value={user?.email ?? ''} disabled />
              </div>
              <div className="flex justify-end pt-2">
                <Button type="submit" size="sm" loading={profileMutation.isPending}>
                  Save changes
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {tab === 'workspace' && (
        <div className="space-y-6 max-w-2xl">
          {activeWorkspace && (
            <Card>
              <CardHeader>
                <CardTitle>Active workspace</CardTitle>
                <CardDescription>Tenant-isolated document & embedding store</CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-slate-100 text-xs">
                  <div className="py-3 flex justify-between gap-4">
                    <dt className="text-slate-500">Workspace name</dt>
                    <dd className="font-medium text-slate-900">{activeWorkspace.name}</dd>
                  </div>
                  <div className="py-3 flex justify-between gap-4">
                    <dt className="text-slate-500">Database</dt>
                    <dd className="font-mono text-slate-700">{activeWorkspace.region}</dd>
                  </div>
                  <div className="py-3 flex justify-between gap-4">
                    <dt className="text-slate-500">Document limit</dt>
                    <dd className="tabular-nums text-slate-900">{formatNumber(activeWorkspace.document_limit)}</dd>
                  </div>
                  <div className="py-3 flex justify-between gap-4">
                    <dt className="text-slate-500">Storage quota</dt>
                    <dd className="tabular-nums text-slate-900">{formatBytes(activeWorkspace.storage_quota_bytes)}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Create new workspace</CardTitle>
              <CardDescription>Organize separate teams or projects in isolated Firestore collections</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newWsName.trim()) return;
                  wsMutation.mutate();
                }}
                className="space-y-4"
              >
                <div>
                  <Label htmlFor="ws-name">Workspace name</Label>
                  <Input
                    id="ws-name"
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                    placeholder="e.g. Legal Reviews"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="ws-desc">Description (optional)</Label>
                  <Input
                    id="ws-desc"
                    value={newWsDesc}
                    onChange={(e) => setNewWsDesc(e.target.value)}
                    placeholder="Purpose of this workspace"
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" size="sm" loading={wsMutation.isPending}>
                    Create workspace
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'roles' && (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Data isolation & access policy</CardTitle>
            <CardDescription>Enforced by Cloud Firestore Security Rules and server-side ID token verification</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-slate-700">
            {[
              'Every workspace, document, chunk, embedding, and conversation is strictly scoped to its verified owner.',
              'Every API request requires a valid, verified Firebase ID token sent over HTTPS Bearer authentication.',
              'Unauthenticated reads and cross-account queries are rejected by Firestore Security Rules.',
              'Audit logs and analytics events are append-only to preserve history.',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'security' && (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Security & system limits</CardTitle>
            <CardDescription>Active production safeguards for PassageIQ</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-3 py-2 border-b border-slate-100">
              <Shield className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-600 leading-relaxed">
                AI credentials are kept exclusively on the server environment and are never exposed to or editable in the browser.
              </div>
            </div>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Authentication</dt>
                <dd className="text-slate-800 font-medium">Firebase Google Sign-In</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Upload size limit</dt>
                <dd className="text-slate-800 tabular-nums">50 MB per file (PDF, DOCX, TXT, MD)</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Vector dimensions</dt>
                <dd className="text-slate-800 tabular-nums">256 normalized dimensions</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Retrieval strategy</dt>
                <dd className="text-slate-800 font-medium">Hybrid Cosine + BM25 + RRF</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      )}

      {tab === 'audit' && (
        <Card>
          <CardHeader>
            <CardTitle>Audit logs</CardTitle>
            <CardDescription>Append-only activity history recorded in Cloud Firestore</CardDescription>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
                  <th className="py-2.5 px-5">Actor</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Target</th>
                  <th className="py-2.5 px-5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      No activity recorded yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-3 px-5 font-medium text-slate-900">{log.actor_name}</td>
                      <td className="py-3 px-3 font-mono text-[11px] text-indigo-700">{log.action}</td>
                      <td className="py-3 px-3 text-slate-600 max-w-[300px] truncate">{log.target}</td>
                      <td className="py-3 px-5 text-right text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateTime(log.timestamp)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
