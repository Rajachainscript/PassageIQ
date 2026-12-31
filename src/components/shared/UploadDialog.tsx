import React, { useRef, useState } from 'react';
import { UploadCloud, FileText, X, Loader2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog } from '@/src/components/ui/Dialog';
import { Button } from '@/src/components/ui/Button';
import { Input, Label, Select } from '@/src/components/ui/Input';
import { documindApi, type UploadProgressUpdate } from '@/src/services/api/documindApi';
import { formatBytes } from '@/src/utils/format';
import type { Collection } from '@/src/types/api';
import { cn } from '@/src/utils/cn';

const ACCEPTED_EXT = ['.pdf', '.docx', '.txt', '.md'];
const MAX_SIZE_BYTES = 50 * 1024 * 1024;

export function UploadDialog({
  open,
  onClose,
  collections,
}: {
  open: boolean;
  onClose: () => void;
  collections: Collection[];
}) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [folder, setFolder] = useState('General');
  const [collectionId, setCollectionId] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [progress, setProgress] = useState<UploadProgressUpdate | null>(null);

  const uploadMutation = useMutation({
    mutationFn: () =>
      documindApi.uploadDocuments(files, folder, collectionId || undefined, (update) => {
        setProgress(update);
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['collections'] });
      toast.success(
        `${created.length} file${created.length === 1 ? '' : 's'} extracted, embedded, and indexed.`
      );
      setFiles([]);
      setValidationError(null);
      setProgress(null);
      onClose();
    },
    onError: (err: Error) => {
      setProgress(null);
      toast.error(err?.message || 'Upload and indexing failed.');
    },
  });

  const addFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    setValidationError(null);
    const valid: File[] = [];
    for (const file of Array.from(incoming)) {
      const lower = file.name.toLowerCase();
      if (!ACCEPTED_EXT.some((ext) => lower.endsWith(ext))) {
        setValidationError(`Unsupported file type: ${file.name}. Upload PDF, DOCX, TXT, or MD files.`);
        continue;
      }
      if (file.size > MAX_SIZE_BYTES) {
        setValidationError(`${file.name} exceeds the 50 MB upload limit.`);
        continue;
      }
      valid.push(file);
    }
    setFiles((prev) => [...prev, ...valid]);
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!uploadMutation.isPending) onClose();
      }}
      title="Upload documents"
      description="Upload PDF, DOCX, or TXT files for live text extraction, semantic chunking, embedding generation, and Firestore indexing."
      maxWidth="lg"
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          addFiles(e.dataTransfer.files);
        }}
        onClick={() => !uploadMutation.isPending && inputRef.current?.click()}
        className={cn(
          'border border-dashed rounded-lg px-6 py-8 text-center cursor-pointer transition-colors',
          dragActive
            ? 'border-indigo-500 bg-indigo-50/50'
            : 'border-slate-300 bg-slate-50/70 hover:border-slate-400',
          uploadMutation.isPending && 'opacity-60 pointer-events-none'
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
          multiple
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <UploadCloud className="h-7 w-7 text-indigo-600 mx-auto mb-2.5" />
        <p className="text-sm font-medium text-slate-900">
          Drop PDF, DOCX, or TXT files here, or click to browse
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Up to 50 MB per file · Real-time extraction & vector indexing
        </p>
      </div>

      {validationError && (
        <p className="text-xs text-rose-700 mt-2.5">{validationError}</p>
      )}

      {progress && (
        <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50/70 p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-indigo-900">
            <span className="flex items-center gap-2 truncate">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600 shrink-0" />
              <span className="truncate">{progress.message}</span>
            </span>
            <span className="tabular-nums shrink-0">{progress.progressPct}%</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-indigo-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(5, progress.progressPct))}%` }}
            />
          </div>
        </div>
      )}

      {files.length > 0 && (
        <div className="mt-4 border border-slate-200 rounded-md divide-y divide-slate-100 max-h-40 overflow-y-auto">
          {files.map((file, idx) => (
            <div key={`${file.name}-${idx}`} className="flex items-center justify-between gap-3 px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 text-slate-400 shrink-0" />
                <span className="text-xs font-medium text-slate-800 truncate">{file.name}</span>
                <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                  {formatBytes(file.size)}
                </span>
              </div>
              {!uploadMutation.isPending && (
                <button
                  type="button"
                  onClick={() => removeFile(idx)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={`Remove ${file.name}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
        <div>
          <Label htmlFor="upload-folder">Folder</Label>
          <Input
            id="upload-folder"
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            placeholder="e.g. Finance, Legal, HR"
            disabled={uploadMutation.isPending}
          />
        </div>
        <div>
          <Label htmlFor="upload-collection">Assign collection (optional)</Label>
          <Select
            id="upload-collection"
            value={collectionId}
            onChange={(e) => setCollectionId(e.target.value)}
            className="w-full"
            disabled={uploadMutation.isPending}
          >
            <option value="">No collection</option>
            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 mt-6 pt-4 border-t border-slate-100">
        <Button variant="outline" size="sm" onClick={onClose} disabled={uploadMutation.isPending}>
          Cancel
        </Button>
        <Button
          size="sm"
          disabled={files.length === 0 || uploadMutation.isPending}
          loading={uploadMutation.isPending}
          onClick={() => uploadMutation.mutate()}
        >
          {files.length > 0 ? `Upload & index ${files.length} file${files.length === 1 ? '' : 's'}` : 'Upload'}
        </Button>
      </div>
    </Dialog>
  );
}
