import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Folder,
  LayoutGrid,
  Loader2,
  TrendingUp,
} from 'lucide-react';
import { documindApi, type UploadProgressUpdate } from '@/src/services/api/documindApi';
import { useAuth } from '@/src/services/auth/AuthContext';
import type { ChatLayoutContext } from '@/src/components/layout/ChatLayout';
import { ChatInput } from './components/ChatInput';
import { ChatMessage } from './components/ChatMessage';
import { SuggestedPrompts } from './components/SuggestedPrompts';
import { PassageIQMark } from '@/src/components/shared/PassageIQLogo';
import {
  ProcessingStepper,
  buildSevenStagesFromDocument,
} from '@/src/components/processing/ProcessingStepper';
import { ProcessingSummary } from '@/src/components/processing/ProcessingSummary';
import type { ChatMessage as ChatMessageType, DocumentRecord } from '@/src/types/api';

const HOME_NAV_LINKS = [
  { to: '/overview', label: 'Overview', icon: LayoutGrid },
  { to: '/documents', label: 'Documents', icon: FileText },
  { to: '/collections', label: 'Collections', icon: Folder },
  { to: '/analytics', label: 'Analytics', icon: TrendingUp },
];

function FlowingWavesBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Gentle blurred ambient glow pools */}
      <div className="absolute -top-24 left-1/2 -translate-x-1/2 h-[420px] w-[720px] rounded-full bg-[radial-gradient(circle,rgba(140,98,255,0.16)_0%,rgba(241,237,255,0.06)_50%,transparent_75%)] blur-2xl" />
      <div className="absolute bottom-[-8%] left-[-6%] h-[420px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(147,197,253,0.28)_0%,rgba(196,181,253,0.14)_45%,transparent_75%)] blur-3xl" />
      <div className="absolute bottom-[-4%] right-[-6%] h-[460px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(167,139,250,0.32)_0%,rgba(199,210,254,0.16)_45%,transparent_75%)] blur-3xl" />

      {/* Left flowing ribbon waves */}
      <svg
        viewBox="0 0 600 720"
        fill="none"
        preserveAspectRatio="none"
        className="absolute left-0 top-0 h-full w-[42vw] min-w-[260px] max-w-[600px] opacity-90"
      >
        <defs>
          <linearGradient id="piq-wave-l1" x1="0" y1="80" x2="460" y2="660" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9BB9FF" stopOpacity="0.48" />
            <stop offset="48%" stopColor="#C4B5FD" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#FAF9FF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="piq-wave-l2" x1="0" y1="220" x2="360" y2="700" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#B8C4FF" stopOpacity="0.42" />
            <stop offset="55%" stopColor="#DDD6FE" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M-40 120C90 140 185 265 245 415C305 565 390 650 560 720H-40V120Z"
          fill="url(#piq-wave-l1)"
        />
        <path
          d="M-40 240C75 265 140 370 190 485C240 600 320 675 460 720H-40V240Z"
          fill="url(#piq-wave-l2)"
        />
        <path
          d="M-30 175C95 205 170 330 225 465C280 600 360 665 495 720"
          stroke="#FFFFFF"
          strokeOpacity="0.55"
          strokeWidth="2"
        />
      </svg>

      {/* Right flowing ribbon waves */}
      <svg
        viewBox="0 0 600 720"
        fill="none"
        preserveAspectRatio="none"
        className="absolute right-0 top-0 h-full w-[44vw] min-w-[260px] max-w-[620px] opacity-95"
      >
        <defs>
          <linearGradient id="piq-wave-r1" x1="600" y1="60" x2="120" y2="660" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.46" />
            <stop offset="45%" stopColor="#93C5FD" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#FAF9FF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="piq-wave-r2" x1="600" y1="210" x2="210" y2="700" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#BFDBFE" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M640 70C495 100 405 245 340 405C275 565 185 655 15 720H640V70Z"
          fill="url(#piq-wave-r1)"
        />
        <path
          d="M640 205C510 230 435 345 380 475C325 605 245 675 115 720H640V205Z"
          fill="url(#piq-wave-r2)"
        />
        <path
          d="M630 140C495 180 415 320 355 460C295 600 215 668 80 720"
          stroke="#FFFFFF"
          strokeOpacity="0.58"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}

export function AssistantPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeWorkspace } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const outletCtx = useOutletContext<ChatLayoutContext | undefined>();
  const endRef = useRef<HTMLDivElement>(null);

  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>(
    searchParams.get('collection') ?? ''
  );
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [activeUploads, setActiveUploads] = useState<DocumentRecord[]>([]);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressUpdate | null>(null);
  const [showPipelinePanel, setShowPipelinePanel] = useState(true);
  const [isPageDragOver, setIsPageDragOver] = useState(false);

  const { data: collections = [] } = useQuery({
    queryKey: ['collections', activeWorkspace?.id],
    queryFn: () => documindApi.getCollections(),
    enabled: Boolean(activeWorkspace?.id),
  });

  const { data: conversations = [] } = useQuery({
    queryKey: ['conversations', activeWorkspace?.id],
    queryFn: () => documindApi.getConversations(),
    enabled: Boolean(activeWorkspace?.id),
  });

  // Reset conversation when user clicks "New chat" in header or drawer
  const newChatSignal = outletCtx?.newChatSignal ?? 0;
  useEffect(() => {
    if (newChatSignal > 0) {
      setActiveConversationId(null);
      setMessages([]);
      setActiveUploads([]);
      setAttachments([]);
      setUploadProgress(null);
    }
  }, [newChatSignal]);

  // Open a conversation selected from the NavigationDrawer
  useEffect(() => {
    const convParam = searchParams.get('conversation');
    if (convParam && conversations.length > 0) {
      const found = conversations.find((c) => c.id === convParam);
      if (found) {
        setActiveConversationId(found.id);
        setSelectedCollectionId(found.collection_id ?? '');
        setMessages(found.messages);
      }
      searchParams.delete('conversation');
      setSearchParams(searchParams, { replace: true });
    }
    const colParam = searchParams.get('collection');
    if (colParam) setSelectedCollectionId(colParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, conversations]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, uploadProgress, activeUploads.length]);

  const chatMutation = useMutation({
    mutationFn: (prompt: string) =>
      documindApi.sendChatMessage({
        conversation_id: activeConversationId,
        message: prompt,
        collection_id: selectedCollectionId || null,
      }),
    onSuccess: (payload) => {
      setActiveConversationId(payload.conversation_id);
      setMessages((prev) => [
        ...prev,
        {
          id: `msg_a_${Date.now()}`,
          role: 'assistant',
          content: payload.answer,
          created_at: new Date().toISOString(),
          citations: payload.citations,
          insufficient_evidence: payload.insufficient_evidence,
          feedback: null,
        },
      ]);
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || 'Unable to generate response.');
    },
  });

  const uploadMutation = useMutation({
    mutationFn: (files: File[]) =>
      documindApi.uploadDocuments(
        files,
        'Chat Uploads',
        selectedCollectionId || undefined,
        (update) => setUploadProgress(update)
      ),
    onSuccess: (created) => {
      setUploadProgress(null);
      setActiveUploads((prev) => [...created, ...prev]);
      setShowPipelinePanel(true);
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      toast.success(
        `${created.length} file${created.length === 1 ? '' : 's'} extracted, embedded, and indexed.`
      );
    },
    onError: (err: Error) => {
      setUploadProgress(null);
      toast.error(err?.message || 'Document processing failed.');
    },
  });

  const handleSubmit = async (explicitPrompt?: string) => {
    const prompt = (explicitPrompt ?? draft).trim();
    const filesToUpload = [...attachments];

    if (filesToUpload.length > 0) {
      setAttachments([]);
      await uploadMutation.mutateAsync(filesToUpload).catch(() => undefined);
    }

    if (!prompt) {
      if (filesToUpload.length > 0) {
        setDraft('');
      }
      return;
    }

    if (chatMutation.isPending) return;
    setDraft('');
    setMessages((prev) => [
      ...prev,
      {
        id: `msg_u_${Date.now()}`,
        role: 'user',
        content: prompt,
        created_at: new Date().toISOString(),
        citations: [],
      },
    ]);
    chatMutation.mutate(prompt);
  };

  const handleRegenerate = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUser || chatMutation.isPending) return;
    setMessages((prev) => {
      const next = [...prev];
      if (next.length > 0 && next[next.length - 1].role === 'assistant') {
        next.pop();
      }
      return next;
    });
    chatMutation.mutate(lastUser.content);
  };

  const handleCopy = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      toast.success('Answer copied to clipboard.');
    } catch {
      toast.error('Clipboard access unavailable.');
    }
  };

  const handleFeedback = async (msgId: string, value: 'up' | 'down') => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, feedback: m.feedback === value ? null : value } : m
      )
    );
    if (activeConversationId && !msgId.startsWith('msg_a_')) {
      await documindApi.setMessageFeedback(activeConversationId, msgId, value).catch(() => undefined);
    }
    toast.success('Feedback saved.');
  };

  const isEmptyState =
    messages.length === 0 && activeUploads.length === 0 && !uploadProgress && !chatMutation.isPending;

  const renderProcessingCards = () => {
    if (activeUploads.length === 0 && !uploadProgress) return null;
    return (
      <div className="space-y-3">
        {uploadProgress && (
          <div className="rounded-2xl border border-[#D8CEF8] bg-white/95 p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#171735]">
              <span className="flex items-center gap-2 truncate">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6538E8] shrink-0" />
                <span className="truncate">{uploadProgress.message}</span>
              </span>
              <span className="tabular-nums shrink-0 text-[#6538E8]">{uploadProgress.progressPct}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-[#F1EDFF] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#6538E8] to-[#4938C8] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(6, uploadProgress.progressPct))}%` }}
              />
            </div>
          </div>
        )}

        {activeUploads.length > 0 && (
          <>
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#4A4A68] flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-[#6538E8]" />
                Indexed documents ({activeUploads.length})
              </p>
              <button
                type="button"
                onClick={() => setShowPipelinePanel((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#74748C] hover:text-[#171735] cursor-pointer"
              >
                {showPipelinePanel ? 'Collapse' : 'Expand'}
                {showPipelinePanel ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>

            {showPipelinePanel &&
              activeUploads.map((doc) => {
                if (doc.status === 'indexed') {
                  const totalSec = doc.stages.reduce((acc, s) => acc + (s.duration_seconds || 0), 0);
                  return (
                    <ProcessingSummary
                      key={doc.id}
                      documentName={doc.name}
                      totalPages={doc.total_pages}
                      totalChunks={doc.chunk_count}
                      embeddingsGenerated={doc.chunk_count}
                      vectorIndexingStatus={doc.indexing_status}
                      durationSeconds={Number(totalSec.toFixed(1))}
                      onAskQuestions={() =>
                        setDraft(`Summarize ${doc.name} and highlight key findings.`)
                      }
                      onViewDocument={() => navigate(`/documents/${doc.id}/viewer`)}
                      onUploadAnother={() => outletCtx?.openUploadDialog()}
                    />
                  );
                }
                const stages = buildSevenStagesFromDocument(doc);
                return (
                  <ProcessingStepper
                    key={doc.id}
                    title={`${doc.name} — ingestion pipeline`}
                    stages={stages}
                  />
                );
              })}
          </>
        )}
      </div>
    );
  };

  return (
    <div
      className={`flex-1 flex flex-col min-h-screen pt-16 relative ${
        isEmptyState ? 'passageiq-hero-canvas' : 'passageiq-chat-canvas'
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsPageDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsPageDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsPageDragOver(false);
        const dropped = Array.from(e.dataTransfer.files).filter((f) => {
          const lower = f.name.toLowerCase();
          return lower.endsWith('.pdf') || lower.endsWith('.docx') || lower.endsWith('.txt') || lower.endsWith('.md');
        });
        if (dropped.length > 0) {
          setAttachments((prev) => [...prev, ...dropped]);
        } else if (e.dataTransfer.files.length > 0) {
          toast.error('Upload PDF, DOCX, TXT, or MD files.');
        }
      }}
    >
      {isEmptyState && <FlowingWavesBackground />}

      {isPageDragOver && (
        <div className="fixed inset-0 z-40 bg-[#6538E8]/10 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
          <div className="rounded-3xl border-2 border-dashed border-[#6538E8] bg-white px-8 py-6 text-center shadow-lg">
            <p className="text-sm font-semibold text-[#171735]">Drop PDF, DOCX, or TXT files here</p>
            <p className="text-xs text-[#74748C] mt-1">They will be extracted, embedded, and indexed live</p>
          </div>
        </div>
      )}

      {isEmptyState ? (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-between px-4 sm:px-6 pt-4 pb-7">
          <div className="w-full max-w-[820px] my-auto flex flex-col items-center">
            <div className="mb-2 sm:mb-3">
              <PassageIQMark orbital size={148} />
            </div>

            <div className="text-center space-y-3 mb-7 sm:mb-8">
              <h1 className="font-display text-3xl sm:text-[46px] font-extrabold text-[#171735] tracking-[-0.03em] leading-[1.12]">
                Hello, how can I{' '}
                <span className="bg-gradient-to-r from-[#6538E8] to-[#4938C8] bg-clip-text text-transparent">
                  help today?
                </span>
              </h1>
              <p className="text-sm sm:text-[17px] text-[#4A4A68] max-w-xl mx-auto leading-relaxed">
                Upload PDFs, DOCX, or ask questions about your documents with page-level citations.
              </p>
            </div>

            <div className="w-full max-w-[780px]">
              <ChatInput
                value={draft}
                onChange={setDraft}
                onSubmit={() => handleSubmit()}
                attachments={attachments}
                onAddAttachments={(files) => setAttachments((prev) => [...prev, ...files])}
                onRemoveAttachment={(idx) =>
                  setAttachments((prev) => prev.filter((_, i) => i !== idx))
                }
                collections={collections}
                selectedCollectionId={selectedCollectionId}
                onSelectCollection={setSelectedCollectionId}
                onOpenUploadDialog={() => outletCtx?.openUploadDialog()}
                disabled={chatMutation.isPending || uploadMutation.isPending}
                size="hero"
              />
            </div>

            <div className="mt-6 w-full">
              <SuggestedPrompts onSelect={(prompt) => handleSubmit(prompt)} />
            </div>
          </div>

          {/* Bottom rounded frosted navigation dock */}
          <nav
            aria-label="Quick workspace navigation"
            className="mt-8 inline-flex flex-wrap items-center justify-center rounded-full bg-white/75 backdrop-blur-md border border-[#E4DDF8] shadow-[0_8px_28px_rgba(101,56,232,0.06)] px-2 py-1.5"
          >
            {HOME_NAV_LINKS.map(({ to, label, icon: Icon }, idx) => (
              <React.Fragment key={to}>
                {idx > 0 && (
                  <span
                    className="hidden sm:block h-4 w-px bg-[#E4DDF8] mx-1"
                    aria-hidden="true"
                  />
                )}
                <button
                  type="button"
                  onClick={() => navigate(to)}
                  className="inline-flex items-center gap-2 px-3.5 sm:px-5 py-2 rounded-full text-[13px] font-medium text-[#171735] hover:text-[#6538E8] hover:bg-[#F1EDFF]/70 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Icon className="h-4 w-4 text-[#6538E8] shrink-0" />
                  <span>{label}</span>
                </button>
              </React.Fragment>
            ))}
          </nav>
        </div>
      ) : (
        <div className="relative z-10 flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
            <div className="max-w-[820px] mx-auto space-y-7 pb-6">
              {renderProcessingCards()}

              {messages.map((msg, idx) => (
                <ChatMessage
                  key={msg.id}
                  message={msg}
                  isLatestAssistant={idx === messages.length - 1 && msg.role === 'assistant'}
                  onCopy={handleCopy}
                  onFeedback={handleFeedback}
                  onRegenerate={handleRegenerate}
                />
              ))}

              {chatMutation.isPending && (
                <div className="flex items-start gap-3.5">
                  <div className="h-7 w-7 rounded-lg bg-[#F1EDFF] border border-[#DFD7FA] flex items-center justify-center shrink-0 mt-0.5">
                    <PassageIQMark size={18} />
                  </div>
                  <div className="flex-1 min-w-0 text-sm text-[#4A4A68] leading-7 flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-[#6538E8]" />
                    <span>Searching indexed chunks and verifying page-level citations...</span>
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>
          </div>

          <div className="sticky bottom-0 bg-gradient-to-t from-[#F7F5FF] via-[#F7F5FF]/95 to-transparent px-4 sm:px-6 pb-4 pt-3">
            <div className="max-w-[820px] mx-auto space-y-1.5">
              <ChatInput
                value={draft}
                onChange={setDraft}
                onSubmit={() => handleSubmit()}
                attachments={attachments}
                onAddAttachments={(files) => setAttachments((prev) => [...prev, ...files])}
                onRemoveAttachment={(idx) =>
                  setAttachments((prev) => prev.filter((_, i) => i !== idx))
                }
                collections={collections}
                selectedCollectionId={selectedCollectionId}
                onSelectCollection={setSelectedCollectionId}
                onOpenUploadDialog={() => outletCtx?.openUploadDialog()}
                disabled={chatMutation.isPending || uploadMutation.isPending}
                size="docked"
              />
              <p className="text-[11px] text-[#74748C] text-center">
                Answers cite retrieved document passages · Always verify critical page references
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
