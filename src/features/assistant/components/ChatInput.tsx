import React, { useRef, useState } from 'react';
import {
  Paperclip,
  Send,
  UploadCloud,
  ChevronDown,
  FolderOpen,
  FilePlus2,
} from 'lucide-react';
import { toast } from 'sonner';
import { FileAttachment } from './FileAttachment';
import { cn } from '@/src/utils/cn';
import type { Collection } from '@/src/types/api';

const ACCEPTED_EXT = ['.pdf', '.docx', '.txt', '.md'];
const MAX_SIZE_BYTES = 50 * 1024 * 1024;

export function ChatInput({
  value,
  onChange,
  onSubmit,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  collections,
  selectedCollectionId,
  onSelectCollection,
  onOpenUploadDialog,
  disabled,
  size = 'hero',
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  attachments: File[];
  onAddAttachments: (files: File[]) => void;
  onRemoveAttachment: (index: number) => void;
  collections: Collection[];
  selectedCollectionId: string;
  onSelectCollection: (id: string) => void;
  onOpenUploadDialog?: () => void;
  disabled?: boolean;
  size?: 'hero' | 'docked';
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploadMenuOpen, setUploadMenuOpen] = useState(false);

  const validateAndForward = (list: FileList | null) => {
    if (!list) return;
    const valid: File[] = [];
    for (const file of Array.from(list)) {
      const lower = file.name.toLowerCase();
      if (!ACCEPTED_EXT.some((ext) => lower.endsWith(ext))) {
        toast.error(`Unsupported file: ${file.name}. Attach PDF, DOCX, TXT, or MD files.`);
        continue;
      }
      if (file.size > MAX_SIZE_BYTES) {
        toast.error(`${file.name} exceeds the 50 MB upload limit.`);
        continue;
      }
      valid.push(file);
    }
    if (valid.length > 0) {
      onAddAttachments(valid);
    }
  };

  const canSend = (value.trim().length > 0 || attachments.length > 0) && !disabled;

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) {
        onSubmit();
        if (textareaRef.current) {
          textareaRef.current.style.height = 'auto';
        }
      }
    }
  };

  const activeCollection = collections.find((c) => c.id === selectedCollectionId);

  return (
    <div className="w-full">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          validateAndForward(e.dataTransfer.files);
        }}
        className={cn(
          'relative w-full bg-white/95 backdrop-blur-md border rounded-[28px] transition-all duration-200',
          size === 'hero'
            ? 'shadow-[0_18px_52px_rgba(101,56,232,0.11)] hover:shadow-[0_22px_58px_rgba(101,56,232,0.14)]'
            : 'shadow-[0_10px_34px_rgba(101,56,232,0.09)]',
          dragOver
            ? 'border-[#6538E8] ring-4 ring-[#6538E8]/15'
            : 'border-[#D8CEF8] hover:border-[#C5B5F6] focus-within:border-[#6538E8] focus-within:ring-4 focus-within:ring-[#6538E8]/10'
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
          multiple
          className="hidden"
          onChange={(e) => {
            validateAndForward(e.target.files);
            e.target.value = '';
          }}
        />

        {attachments.length > 0 && (
          <div className="px-5 pt-4 pb-0.5 flex flex-wrap gap-2">
            {attachments.map((file, idx) => (
              <FileAttachment
                key={`${file.name}-${idx}`}
                file={file}
                onRemove={() => onRemoveAttachment(idx)}
              />
            ))}
          </div>
        )}

        {/* Top prompt row */}
        <div
          className={cn(
            'flex items-start gap-3',
            size === 'hero' ? 'px-5 sm:px-6 pt-4 pb-2' : 'px-4 sm:px-5 pt-3.5 pb-1.5'
          )}
        >
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Attach PDF, DOCX, TXT, or MD"
            aria-label="Attach document"
            className="mt-1.5 h-7 w-7 rounded-full inline-flex items-center justify-center text-[#171735]/80 hover:text-[#6538E8] hover:bg-[#F1EDFF] transition-colors cursor-pointer shrink-0"
          >
            <Paperclip className="h-[18px] w-[18px]" />
          </button>

          <span className="mt-2 h-5 w-px bg-[#E6E1F8] shrink-0" aria-hidden="true" />

          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={handleTextareaChange}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything about your documents..."
            className={cn(
              'flex-1 bg-transparent text-[#171735] placeholder:text-[#74748C] focus:outline-none resize-none leading-6 max-h-40',
              size === 'hero' ? 'text-[15px] sm:text-base py-1.5' : 'text-[15px] py-1'
            )}
          />
        </div>

        {/* Bottom action bar: Upload Document pill + Send button */}
        <div
          className={cn(
            'flex items-center justify-between gap-3',
            size === 'hero' ? 'px-5 sm:px-6 pb-4 pt-1' : 'px-4 sm:px-5 pb-3 pt-1'
          )}
        >
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  if (onOpenUploadDialog || collections.length > 0) {
                    setUploadMenuOpen((prev) => !prev);
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                className="inline-flex items-center gap-2 h-8 px-3.5 rounded-full bg-[#F4F0FF] hover:bg-[#EAE2FF] border border-[#E0D6FA] text-[#2F2177] text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <UploadCloud className="h-3.5 w-3.5 text-[#6538E8] shrink-0" />
                <span>Upload Document</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#6538E8]/80 shrink-0" />
              </button>

              {uploadMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setUploadMenuOpen(false)}
                  />
                  <div className="absolute left-0 bottom-full mb-2 w-60 rounded-2xl border border-[#E6E1F8] bg-white shadow-[0_14px_40px_rgba(23,23,53,0.14)] p-1.5 z-40">
                    <button
                      type="button"
                      onClick={() => {
                        setUploadMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#171735] rounded-xl hover:bg-[#F1EDFF] transition-colors cursor-pointer text-left"
                    >
                      <FilePlus2 className="h-4 w-4 text-[#6538E8] shrink-0" />
                      <span>Attach from computer</span>
                    </button>
                    {onOpenUploadDialog && (
                      <button
                        type="button"
                        onClick={() => {
                          setUploadMenuOpen(false);
                          onOpenUploadDialog();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#171735] rounded-xl hover:bg-[#F1EDFF] transition-colors cursor-pointer text-left"
                      >
                        <FolderOpen className="h-4 w-4 text-[#6538E8] shrink-0" />
                        <span>Open upload manager</span>
                      </button>
                    )}
                    {collections.length > 0 && (
                      <div className="mt-1 pt-1.5 border-t border-[#F1EDFF] px-2 pb-1">
                        <label
                          htmlFor="chat-collection-scope"
                          className="block text-[10px] font-semibold uppercase tracking-wide text-[#74748C] mb-1 px-1"
                        >
                          Search scope
                        </label>
                        <select
                          id="chat-collection-scope"
                          value={selectedCollectionId}
                          onChange={(e) => {
                            onSelectCollection(e.target.value);
                            setUploadMenuOpen(false);
                          }}
                          className="w-full h-8 rounded-lg border border-[#E6E1F8] bg-[#FAF9FF] px-2 text-xs text-[#171735] focus:outline-none focus:border-[#6538E8] cursor-pointer"
                        >
                          <option value="">All indexed documents</option>
                          {collections.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {activeCollection && (
              <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-[#F1EDFF] text-[#4938C8] text-[11px] font-medium max-w-[180px] truncate">
                Scope: {activeCollection.name}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!canSend}
            onClick={() => {
              if (canSend) {
                onSubmit();
                if (textareaRef.current) textareaRef.current.style.height = 'auto';
              }
            }}
            aria-label="Send message"
            className={cn(
              'h-11 w-11 rounded-full inline-flex items-center justify-center transition-all shrink-0',
              canSend
                ? 'bg-gradient-to-br from-[#6538E8] to-[#4938C8] text-white shadow-[0_8px_22px_rgba(101,56,232,0.34)] hover:brightness-110 hover:scale-[1.03] active:scale-[0.98] cursor-pointer'
                : 'bg-gradient-to-br from-[#6538E8]/85 to-[#4938C8]/85 text-white/90 shadow-[0_6px_16px_rgba(101,56,232,0.20)] opacity-85 cursor-not-allowed'
            )}
          >
            <Send className="h-[18px] w-[18px] -translate-x-px translate-y-px" />
          </button>
        </div>
      </div>
    </div>
  );
}
