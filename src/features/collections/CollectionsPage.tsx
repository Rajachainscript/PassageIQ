import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Plus,
  Search,
  MessageSquareText,
  Pencil,
  Trash2,
  FolderKanban,
  Check,
} from 'lucide-react';
import { documindApi } from '@/src/services/api/documindApi';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/Card';
import { Button } from '@/src/components/ui/Button';
import { Input, Label, Textarea } from '@/src/components/ui/Input';
import { ConfirmDialog, Dialog } from '@/src/components/ui/Dialog';
import { EmptyState } from '@/src/components/ui/Feedback';
import type { Collection } from '@/src/types/api';
import { formatDate } from '@/src/utils/format';

export function CollectionsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Collection | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [manageTarget, setManageTarget] = useState<Collection | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Collection | null>(null);

  const { data: collections = [] } = useQuery({
    queryKey: ['collections'],
    queryFn: () => documindApi.getCollections(),
  });

  const { data: docsData } = useQuery({
    queryKey: ['documents'],
    queryFn: () => documindApi.getDocuments(),
  });

  const allDocs = docsData?.items ?? [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return collections;
    return collections.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.owner_name.toLowerCase().includes(q)
    );
  }, [collections, search]);

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? documindApi.renameCollection(editing.id, name.trim(), description.trim())
        : documindApi.createCollection(name.trim(), description.trim()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collections'] });
      toast.success(editing ? 'Collection updated.' : 'Collection created.');
      closeForm();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => documindApi.deleteCollection(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collections'] });
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      toast.success('Collection deleted.');
      setDeleteTarget(null);
    },
  });

  const toggleDocMutation = useMutation({
    mutationFn: ({ colId, docId, action }: { colId: string; docId: string; action: 'add' | 'remove' }) =>
      documindApi.updateCollectionDocuments(colId, docId, action),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['collections'] });
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setManageTarget((prev) => {
        if (!prev || prev.id !== vars.colId) return prev;
        const nextIds =
          vars.action === 'add'
            ? Array.from(new Set([...prev.document_ids, vars.docId]))
            : prev.document_ids.filter((id) => id !== vars.docId);
        return { ...prev, document_ids: nextIds };
      });
    },
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setFormOpen(true);
  };

  const openEdit = (col: Collection) => {
    setEditing(col);
    setName(col.name);
    setDescription(col.description);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    setName('');
    setDescription('');
  };

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Collections</h1>
          <p className="text-xs text-slate-500 mt-1">
            Group related documents into scoped knowledge sets for targeted AI Q&A and access control
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-3.5 w-3.5" />
          New collection
        </Button>
      </div>

      <div className="relative max-w-sm">
        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search collections..."
          className="pl-8"
        />
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderKanban className="h-5 w-5" />}
            title="No collections found"
            description="Create a collection to organize documents by department, matter, or project."
            action={<Button size="sm" onClick={openCreate}>New collection</Button>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((col) => (
            <Card key={col.id} className="flex flex-col">
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="truncate">{col.name}</CardTitle>
                  <CardDescription className="line-clamp-2 mt-1">{col.description}</CardDescription>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(col)}
                    aria-label={`Rename ${col.name}`}
                    className="p-1.5 rounded text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(col)}
                    aria-label={`Delete ${col.name}`}
                    className="p-1.5 rounded text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col justify-between gap-4 pt-4">
                <div className="text-xs text-slate-500 tabular-nums">
                  {col.document_ids.length} document{col.document_ids.length === 1 ? '' : 's'} · Owner: {col.owner_name} · Updated {formatDate(col.updated_at)}
                </div>
                <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setManageTarget(col)}
                  >
                    Manage documents
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => navigate(`/?collection=${encodeURIComponent(col.id)}`)}
                  >
                    <MessageSquareText className="h-3.5 w-3.5" />
                    Ask collection
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create/Rename Dialog */}
      <Dialog
        open={formOpen}
        onClose={closeForm}
        title={editing ? 'Rename collection' : 'Create collection'}
        maxWidth="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="col-name">Collection name</Label>
            <Input
              id="col-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. M&A Due Diligence"
              required
            />
          </div>
          <div>
            <Label htmlFor="col-desc">Description</Label>
            <Textarea
              id="col-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what documents belong in this collection"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={closeForm}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={saveMutation.isPending}>
              {editing ? 'Save changes' : 'Create'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Manage Documents Dialog */}
      <Dialog
        open={Boolean(manageTarget)}
        onClose={() => setManageTarget(null)}
        title={`Documents in ${manageTarget?.name ?? ''}`}
        description="Toggle which documents are included in this collection"
        maxWidth="md"
      >
        <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
          {allDocs.map((doc) => {
            const included = manageTarget?.document_ids.includes(doc.id) ?? false;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() =>
                  manageTarget &&
                  toggleDocMutation.mutate({
                    colId: manageTarget.id,
                    docId: doc.id,
                    action: included ? 'remove' : 'add',
                  })
                }
                className="w-full flex items-center justify-between gap-3 py-2.5 px-1 text-left hover:bg-slate-50 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 truncate">{doc.name}</p>
                  <p className="text-[11px] text-slate-500">{doc.folder} · {doc.status}</p>
                </div>
                <div
                  className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                    included ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 bg-white'
                  }`}
                >
                  {included && <Check className="h-3 w-3" />}
                </div>
              </button>
            );
          })}
        </div>
        <div className="flex justify-end mt-4 pt-3 border-t border-slate-100">
          <Button size="sm" onClick={() => setManageTarget(null)}>
            Done
          </Button>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        title="Delete collection"
        description={`Delete "${deleteTarget?.name ?? ''}"? Documents inside will remain in your library unassigned.`}
        confirmLabel="Delete collection"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
