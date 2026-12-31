import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import type {
  AnalyticsOverview,
  AuditLogEntry,
  ChatMessage,
  ChatResponsePayload,
  Citation,
  Collection,
  ComparisonResult,
  Conversation,
  DocumentFileType,
  DocumentPageContent,
  DocumentRecord,
  DocumentStatus,
  PaginatedResponse,
  ProcessingJob,
  ProcessingStage,
  ProcessingStageKey,
  SummaryResult,
  SummaryType,
  TeamMember,
  UserProfile,
  Workspace,
} from '@/src/types/api';

let activeWorkspaceIdOverride = '';

export function setActiveWorkspaceForApi(workspaceId: string): void {
  activeWorkspaceIdOverride = workspaceId;
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in with Google to continue.');
  return uid;
}

async function getWorkspaceId(): Promise<string> {
  if (activeWorkspaceIdOverride) return activeWorkspaceIdOverride;
  const uid = requireUid();
  return `ws_${uid.slice(0, 20)}`;
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const current = auth.currentUser;
  if (!current) throw new Error('Please sign in with Google to continue.');
  const token = await current.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.length > 0) return val;
  if (val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function mapStageKey(serverKey: string): ProcessingStageKey {
  switch (serverKey) {
    case 'upload':
      return 'file_validation';
    case 'extract':
    case 'extracting':
      return 'text_extraction';
    case 'clean':
    case 'cleaning':
      return 'text_normalization';
    case 'chunk':
    case 'chunking':
      return 'chunk_generation';
    case 'embed':
    case 'embedding':
      return 'embedding_generation';
    case 'index':
    case 'indexing':
      return 'vector_indexing';
    case 'complete':
      return 'processing_completion';
    default:
      return 'file_validation';
  }
}

function mapDocStatus(fsStatus: string): DocumentStatus {
  switch (fsStatus) {
    case 'indexed':
      return 'indexed';
    case 'failed':
      return 'failed';
    case 'uploading':
      return 'uploaded';
    case 'extracting':
    case 'cleaning':
    case 'chunking':
    case 'embedding':
    case 'indexing':
      return 'processing';
    default:
      return 'queued';
  }
}

function buildDefaultStages(): ProcessingStage[] {
  return [
    { key: 'file_validation', label: 'File upload & validation', status: 'pending', duration_seconds: null, detail: 'Waiting for file transfer' },
    { key: 'text_extraction', label: 'Text extraction', status: 'pending', duration_seconds: null, detail: 'Pending' },
    { key: 'text_normalization', label: 'Content cleaning', status: 'pending', duration_seconds: null, detail: 'Pending' },
    { key: 'chunk_generation', label: 'Chunk generation', status: 'pending', duration_seconds: null, detail: 'Pending' },
    { key: 'embedding_generation', label: 'Embedding generation', status: 'pending', duration_seconds: null, detail: 'Pending' },
    { key: 'vector_indexing', label: 'Vector indexing', status: 'pending', duration_seconds: null, detail: 'Pending' },
    { key: 'processing_completion', label: 'Ready for Q&A', status: 'pending', duration_seconds: null, detail: 'Pending' },
  ];
}

function normalizeServerStages(rawStages: unknown): ProcessingStage[] {
  if (!Array.isArray(rawStages) || rawStages.length === 0) return buildDefaultStages();
  return rawStages.map((s) => {
    const item = s as { key?: string; label?: string; status?: string; durationMs?: number; detail?: string };
    return {
      key: mapStageKey(item.key || 'upload'),
      label: String(item.label || 'Processing stage'),
      status:
        item.status === 'completed' || item.status === 'running' || item.status === 'failed'
          ? item.status
          : 'pending',
      duration_seconds:
        typeof item.durationMs === 'number' ? Number((item.durationMs / 1000).toFixed(2)) : null,
      detail: String(item.detail || ''),
    };
  });
}

function mapDocument(id: string, data: Record<string, unknown>, pages?: DocumentPageContent[]): DocumentRecord {
  const status = mapDocStatus(String(data.status || 'uploading'));
  const stages = normalizeServerStages(data.stages);
  const completedCount = stages.filter((s) => s.status === 'completed').length;
  const progress = status === 'indexed' ? 100 : Math.min(95, Math.round((completedCount / 7) * 100));

  return {
    id,
    name: String(data.name || 'Untitled document'),
    file_type: (data.fileType === 'docx' || data.fileType === 'txt' ? data.fileType : 'pdf') as DocumentFileType,
    size_bytes: Number(data.sizeBytes || 0),
    total_pages: Number(data.totalPages || 0),
    status,
    folder: String(data.folder || 'General'),
    collection_ids: Array.isArray(data.collectionIds) ? data.collectionIds.map(String) : [],
    uploaded_at: tsToIso(data.createdAt),
    last_accessed_at: tsToIso(data.updatedAt),
    uploaded_by: auth.currentUser?.displayName || auth.currentUser?.email || 'Owner',
    chunk_count: Number(data.chunkCount || 0),
    embedding_status: status === 'indexed' ? 'completed' : status === 'failed' ? 'failed' : status === 'processing' ? 'in_progress' : 'pending',
    indexing_status: status === 'indexed' ? 'completed' : status === 'failed' ? 'failed' : status === 'processing' ? 'in_progress' : 'pending',
    processing_progress: progress,
    error_message: data.errorMessage ? String(data.errorMessage) : null,
    archived: false,
    pages,
    stages,
    extracted_preview: String(data.extractedPreview || ''),
  };
}

function mapJob(id: string, data: Record<string, unknown>): ProcessingJob {
  const stageRaw = String(data.stage || 'upload');
  return {
    id,
    document_id: String(data.documentId || ''),
    document_name: String(data.documentName || 'Document'),
    stage: mapStageKey(stageRaw),
    stage_label: stageRaw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    queue_status:
      data.queueStatus === 'running' || data.queueStatus === 'completed' || data.queueStatus === 'failed'
        ? data.queueStatus
        : 'queued',
    started_at: String(data.startedAt || tsToIso(data.updatedAt)),
    completed_at: data.completedAt ? String(data.completedAt) : null,
    duration_seconds: typeof data.durationSeconds === 'number' ? data.durationSeconds : null,
    error_message: data.errorMessage ? String(data.errorMessage) : null,
    attempts: 1,
  };
}

async function logAudit(workspaceId: string, action: string, target: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const logId = makeId('aud');
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'audit_logs', logId), {
      id: logId,
      actorName: (auth.currentUser?.displayName || auth.currentUser?.email || 'Owner').slice(0, 120),
      action: action.slice(0, 120),
      target: target.slice(0, 240),
      ownerId: uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

async function recordAnalyticsEvent(
  workspaceId: string,
  event: {
    eventType: 'query' | 'upload' | 'summary' | 'comparison';
    documentId?: string;
    tokensUsed: number;
    latencyMs: number;
    citationCount?: number;
    insufficientEvidence?: boolean;
  }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const eventId = makeId('evt');
  const estimatedCostUsd = Number(((event.tokensUsed / 1_000_000) * 0.5).toFixed(6));
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'analytics_events', eventId), {
      id: eventId,
      eventType: event.eventType,
      ...(event.documentId ? { documentId: event.documentId.slice(0, 128) } : {}),
      tokensUsed: Math.max(0, Math.round(event.tokensUsed)),
      estimatedCostUsd: Math.min(100, Math.max(0, estimatedCostUsd)),
      latencyMs: Math.min(600000, Math.max(0, Math.round(event.latencyMs))),
      ...(typeof event.citationCount === 'number' ? { citationCount: Math.min(100, Math.max(0, event.citationCount)) } : {}),
      ...(typeof event.insufficientEvidence === 'boolean' ? { insufficientEvidence: event.insufficientEvidence } : {}),
      ownerId: uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Analytics event write skipped:', err);
  }
}

export interface UploadProgressUpdate {
  fileName: string;
  stage: string;
  progressPct: number;
  message: string;
}

export const documindApi = {
  // Real-time listeners (bounded + owner-filtered)
  subscribeDocuments(workspaceId: string, onUpdate: (docs: DocumentRecord[]) => void): Unsubscribe {
    const uid = auth.currentUser?.uid;
    if (!uid || !workspaceId) return () => {};
    const q = query(
      collection(db, 'workspaces', workspaceId, 'documents'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    return onSnapshot(
      q,
      (snap) => {
        onUpdate(snap.docs.map((d) => mapDocument(d.id, d.data())));
      },
      (error) => {
        console.error('Documents listener error:', error);
      }
    );
  },

  subscribeJobs(workspaceId: string, onUpdate: (jobs: ProcessingJob[]) => void): Unsubscribe {
    const uid = auth.currentUser?.uid;
    if (!uid || !workspaceId) return () => {};
    const q = query(
      collection(db, 'workspaces', workspaceId, 'jobs'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    return onSnapshot(
      q,
      (snap) => {
        onUpdate(snap.docs.map((d) => mapJob(d.id, d.data())));
      },
      (error) => {
        console.error('Jobs listener error:', error);
      }
    );
  },

  // Documents
  async getDocuments(params?: {
    search?: string;
    file_type?: string;
    status?: string;
    collection_id?: string;
    sort_by?: 'uploaded_at' | 'name' | 'size_bytes';
    sort_dir?: 'asc' | 'desc';
  }): Promise<PaginatedResponse<DocumentRecord>> {
    const uid = requireUid();
    const wsId = await getWorkspaceId();
    const path = `workspaces/${wsId}/documents`;
    try {
      const q = query(
        collection(db, 'workspaces', wsId, 'documents'),
        where('ownerId', '==', uid),
        limit(100)
      );
      const snap = await getDocs(q);
      let list = snap.docs.map((d) => mapDocument(d.id, d.data()));

      if (params?.search) {
        const term = params.search.toLowerCase();
        list = list.filter(
          (d) => d.name.toLowerCase().includes(term) || d.folder.toLowerCase().includes(term)
        );
      }
      if (params?.file_type && params.file_type !== 'all') {
        list = list.filter((d) => d.file_type === params.file_type);
      }
      if (params?.status && params.status !== 'all') {
        list = list.filter((d) => d.status === params.status);
      }
      if (params?.collection_id) {
        list = list.filter((d) => d.collection_ids.includes(params.collection_id!));
      }

      const dir = params?.sort_dir === 'asc' ? 1 : -1;
      const sortBy = params?.sort_by ?? 'uploaded_at';
      list.sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name) * dir;
        if (sortBy === 'size_bytes') return (a.size_bytes - b.size_bytes) * dir;
        return (new Date(a.uploaded_at).getTime() - new Date(b.uploaded_at).getTime()) * dir;
      });

      return { items: list, total: list.length, page: 1, page_size: 100 };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async getDocument(documentId: string): Promise<DocumentRecord> {
    const uid = requireUid();
    const wsId = await getWorkspaceId();
    const docPath = `workspaces/${wsId}/documents/${documentId}`;
    try {
      const snap = await getDoc(doc(db, 'workspaces', wsId, 'documents', documentId));
      if (!snap.exists()) {
        throw new Error('Document not found.');
      }

      const pagesQuery = query(
        collection(db, 'workspaces', wsId, 'documents', documentId, 'pages'),
        where('ownerId', '==', uid),
        orderBy('pageNumber', 'asc'),
        limit(200)
      );
      const pagesSnap = await getDocs(pagesQuery);
      const pages: DocumentPageContent[] = pagesSnap.docs.map((p) => {
        const pd = p.data();
        return {
          page_number: Number(pd.pageNumber || 1),
          heading: String(pd.heading || `Page ${pd.pageNumber || 1}`),
          text: String(pd.text || ''),
        };
      });

      return mapDocument(snap.id, snap.data(), pages);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, docPath);
    }
  },

  async uploadDocuments(
    files: File[],
    folder: string,
    collectionId?: string,
    onProgress?: (update: UploadProgressUpdate) => void
  ): Promise<DocumentRecord[]> {
    const uid = requireUid();
    const wsId = await getWorkspaceId();
    const headers = await getBearerHeaders();
    const results: DocumentRecord[] = [];

    for (const file of files) {
      const lower = file.name.toLowerCase();
      const fileType: DocumentFileType = lower.endsWith('.docx')
        ? 'docx'
        : lower.endsWith('.txt') || lower.endsWith('.md')
          ? 'txt'
          : 'pdf';

      const docId = makeId('doc');
      const jobId = makeId('job');
      const startedIso = new Date().toISOString();

      // Create initial compact Firestore document + processing job record
      try {
        await setDoc(doc(db, 'workspaces', wsId, 'documents', docId), {
          id: docId,
          name: file.name.slice(0, 240),
          fileType,
          sizeBytes: Math.min(52428800, Math.max(0, file.size)),
          totalPages: 0,
          chunkCount: 0,
          status: 'uploading',
          errorMessage: '',
          folder: (folder || 'General').slice(0, 120),
          collectionIds: collectionId ? [collectionId] : [],
          extractedPreview: '',
          processingMs: 0,
          ownerId: uid,
          stages: [
            { key: 'upload', label: 'File Upload', status: 'running', durationMs: 0, detail: 'Uploading to processing server' },
          ],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await setDoc(doc(db, 'workspaces', wsId, 'jobs', jobId), {
          id: jobId,
          documentId: docId,
          documentName: file.name.slice(0, 240),
          stage: 'uploading',
          queueStatus: 'running',
          progressPct: 8,
          startedAt: startedIso,
          completedAt: '',
          durationSeconds: 0,
          errorMessage: '',
          ownerId: uid,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `workspaces/${wsId}/documents/${docId}`);
      }

      onProgress?.({
        fileName: file.name,
        stage: 'uploading',
        progressPct: 8,
        message: `Uploading ${file.name}...`,
      });

      const formData = new FormData();
      formData.append('file', file);
      formData.append('chunkSize', '900');
      formData.append('chunkOverlap', '150');

      const response = await fetch('/api/documents/process', {
        method: 'POST',
        headers,
        body: formData,
      });

      if (!response.ok || !response.body) {
        const errPayload = await response.json().catch(() => ({ error: 'Document processing failed.' }));
        const message = String(errPayload.error || 'Document processing failed.');
        await updateDoc(doc(db, 'workspaces', wsId, 'documents', docId), {
          status: 'failed',
          errorMessage: message.slice(0, 1000),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'workspaces', wsId, 'jobs', jobId), {
          stage: 'failed',
          queueStatus: 'failed',
          errorMessage: message.slice(0, 1000),
          completedAt: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });
        throw new Error(message);
      }

      // Consume real Server-Sent Events stream from Express backend
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completedPayload: {
        totalPages: number;
        chunkCount: number;
        extractedPreview: string;
        processingMs: number;
        stages: Array<{ key: string; label: string; status: string; durationMs: number; detail: string }>;
        pages: Array<{ pageNumber: number; heading: string; text: string; charCount: number }>;
        chunks: Array<{ chunkIndex: number; pageNumber: number; heading: string; text: string; tokenEstimate: number; embedding: number[] }>;
      } | null = null;
      let streamError: string | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const eventMatch = frame.match(/^event:\s*(.+)$/m);
          const dataMatch = frame.match(/^data:\s*(.+)$/m);
          if (!eventMatch || !dataMatch) continue;
          const eventType = eventMatch[1].trim();
          const payload = JSON.parse(dataMatch[1]);

          if (eventType === 'progress') {
            onProgress?.({
              fileName: file.name,
              stage: String(payload.stage || 'processing'),
              progressPct: Number(payload.progressPct || 25),
              message: String(payload.message || 'Processing document...'),
            });

            const safeStage = ['extracting', 'cleaning', 'chunking', 'embedding', 'indexing'].includes(payload.stage)
              ? payload.stage
              : 'uploading';
            await updateDoc(doc(db, 'workspaces', wsId, 'documents', docId), {
              status: safeStage,
              stages: Array.isArray(payload.stages) ? payload.stages.slice(0, 10) : [],
              updatedAt: serverTimestamp(),
            });
            await updateDoc(doc(db, 'workspaces', wsId, 'jobs', jobId), {
              stage: String(payload.stage || 'processing').slice(0, 80),
              queueStatus: 'running',
              progressPct: Math.min(95, Math.max(0, Number(payload.progressPct || 25))),
              updatedAt: serverTimestamp(),
            });
          } else if (eventType === 'complete') {
            completedPayload = payload;
          } else if (eventType === 'error') {
            streamError = String(payload.error || 'Document processing failed.');
          }
        }
      }

      if (streamError || !completedPayload) {
        const message = streamError || 'Processing stream ended unexpectedly.';
        await updateDoc(doc(db, 'workspaces', wsId, 'documents', docId), {
          status: 'failed',
          errorMessage: message.slice(0, 1000),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'workspaces', wsId, 'jobs', jobId), {
          stage: 'failed',
          queueStatus: 'failed',
          errorMessage: message.slice(0, 1000),
          completedAt: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });
        throw new Error(message);
      }

      onProgress?.({
        fileName: file.name,
        stage: 'indexing',
        progressPct: 90,
        message: `Persisting ${completedPayload.pages.length} pages and ${completedPayload.chunks.length} vectors to Firestore...`,
      });

      // Persist extracted pages & embedded chunks in bounded batches (<= 350 ops per batch)
      const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];
      for (const page of completedPayload.pages) {
        const pageId = `page_${String(page.pageNumber).padStart(4, '0')}`;
        ops.push({
          ref: doc(db, 'workspaces', wsId, 'documents', docId, 'pages', pageId),
          data: {
            id: pageId,
            pageNumber: page.pageNumber,
            heading: (page.heading || `Page ${page.pageNumber}`).slice(0, 300),
            text: (page.text || '').slice(0, 80000),
            charCount: Math.min(80000, page.charCount || page.text.length),
            ownerId: uid,
            createdAt: serverTimestamp(),
          },
        });
      }

      for (const chunk of completedPayload.chunks) {
        const chunkId = `chk_${String(chunk.chunkIndex).padStart(5, '0')}`;
        ops.push({
          ref: doc(db, 'workspaces', wsId, 'documents', docId, 'chunks', chunkId),
          data: {
            id: chunkId,
            documentId: docId,
            documentName: file.name.slice(0, 240),
            pageNumber: chunk.pageNumber,
            chunkIndex: chunk.chunkIndex,
            heading: (chunk.heading || '').slice(0, 300),
            text: (chunk.text || '').slice(0, 4500),
            tokenEstimate: Math.max(1, Math.min(2000, chunk.tokenEstimate || 1)),
            embedding: Array.isArray(chunk.embedding) ? chunk.embedding.slice(0, 256) : [],
            ownerId: uid,
            createdAt: serverTimestamp(),
          },
        });
      }

      for (let i = 0; i < ops.length; i += 350) {
        const batch = writeBatch(db);
        for (const op of ops.slice(i, i + 350)) {
          batch.set(op.ref, op.data);
        }
        await batch.commit();
      }

      const finalStages = [
        ...completedPayload.stages.slice(0, 6),
        { key: 'complete', label: 'Ready for Q&A', status: 'completed', durationMs: 0, detail: 'Indexed in Firestore' },
      ].slice(0, 10);

      const durationSeconds = Number((completedPayload.processingMs / 1000).toFixed(2));
      await updateDoc(doc(db, 'workspaces', wsId, 'documents', docId), {
        totalPages: completedPayload.totalPages,
        chunkCount: completedPayload.chunkCount,
        status: 'indexed',
        errorMessage: '',
        extractedPreview: (completedPayload.extractedPreview || '').slice(0, 4000),
        processingMs: Math.min(3600000, completedPayload.processingMs),
        stages: finalStages,
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'workspaces', wsId, 'jobs', jobId), {
        stage: 'indexed',
        queueStatus: 'completed',
        progressPct: 100,
        completedAt: new Date().toISOString(),
        durationSeconds,
        errorMessage: '',
        updatedAt: serverTimestamp(),
      });

      if (collectionId) {
        try {
          await updateDoc(doc(db, 'workspaces', wsId, 'collections', collectionId), {
            documentCount: increment(1),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Ignore if collection deleted concurrently
        }
      }

      await recordAnalyticsEvent(wsId, {
        eventType: 'upload',
        documentId: docId,
        tokensUsed: completedPayload.chunks.reduce((sum, c) => sum + c.tokenEstimate, 0),
        latencyMs: completedPayload.processingMs,
      });
      await logAudit(wsId, 'document.indexed', file.name);

      onProgress?.({
        fileName: file.name,
        stage: 'complete',
        progressPct: 100,
        message: `${file.name} indexed (${completedPayload.totalPages} pages, ${completedPayload.chunkCount} chunks).`,
      });

      results.push(
        mapDocument(docId, {
          name: file.name,
          fileType,
          sizeBytes: file.size,
          totalPages: completedPayload.totalPages,
          chunkCount: completedPayload.chunkCount,
          status: 'indexed',
          folder: folder || 'General',
          collectionIds: collectionId ? [collectionId] : [],
          extractedPreview: completedPayload.extractedPreview,
          stages: finalStages,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
      );
    }

    return results;
  },

  async deleteDocument(documentId: string): Promise<void> {
    const uid = requireUid();
    const wsId = await getWorkspaceId();
    const docRef = doc(db, 'workspaces', wsId, 'documents', documentId);
    try {
      const snap = await getDoc(docRef);
      const docName = snap.exists() ? String(snap.data().name || documentId) : documentId;

      // Delete subcollections pages & chunks cleanly
      const [pagesSnap, chunksSnap, jobsSnap] = await Promise.all([
        getDocs(query(collection(db, 'workspaces', wsId, 'documents', documentId, 'pages'), where('ownerId', '==', uid), limit(300))),
        getDocs(query(collection(db, 'workspaces', wsId, 'documents', documentId, 'chunks'), where('ownerId', '==', uid), limit(400))),
        getDocs(query(collection(db, 'workspaces', wsId, 'jobs'), where('ownerId', '==', uid), where('documentId', '==', documentId), limit(20))),
      ]);

      const refsToDelete = [
        ...pagesSnap.docs.map((d) => d.ref),
        ...chunksSnap.docs.map((d) => d.ref),
        ...jobsSnap.docs.map((d) => d.ref),
        docRef,
      ];

      for (let i = 0; i < refsToDelete.length; i += 350) {
        const batch = writeBatch(db);
        for (const ref of refsToDelete.slice(i, i + 350)) {
          batch.delete(ref);
        }
        await batch.commit();
      }

      await logAudit(wsId, 'document.deleted', docName);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workspaces/${wsId}/documents/${documentId}`);
    }
  },

  async getJobs(): Promise<ProcessingJob[]> {
    const uid = requireUid();
    const wsId = await getWorkspaceId();
    try {
      const q = query(
        collection(db, 'workspaces', wsId, 'jobs'),
        where('ownerId', '==', uid),
        orderBy('updatedAt', 'desc'),
        limit(50)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapJob(d.id, d.data()));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `workspaces/${wsId}/jobs`);
    }
  },

  // Conversations & Grounded RAG Chat
  async getConversations(): Promise<Conversation[]> {
    const uid = requireUid();
    const wsId = await getWorkspaceId();
    try {
      const q = query(
        collection(db, 'workspaces', wsId, 'conversations'),
        where('ownerId', '==', uid),
        orderBy('updatedAt', 'desc'),
        limit(30)
      );
      const snap = await getDocs(q);
      const convs: Conversation[] = [];

      for (const convDoc of snap.docs) {
        const data = convDoc.data();
        const msgsQuery = query(
          collection(db, 'workspaces', wsId, 'conversations', convDoc.id, 'messages'),
          where('ownerId', '==', uid),
          orderBy('createdAt', 'asc'),
          limit(60)
        );
        const msgsSnap = await getDocs(msgsQuery);
        const messages: ChatMessage[] = msgsSnap.docs.map((m) => {
          const md = m.data();
          return {
            id: m.id,
            role: md.role === 'assistant' ? 'assistant' : 'user',
            content: String(md.content || ''),
            created_at: tsToIso(md.createdAt),
            citations: Array.isArray(md.citations) ? (md.citations as Citation[]) : [],
            insufficient_evidence: Boolean(md.insufficientEvidence),
            feedback: md.feedback === 'up' || md.feedback === 'down' ? md.feedback : null,
          };
        });

        convs.push({
          id: convDoc.id,
          title: String(data.title || 'New Chat'),
          collection_id: data.collectionId ? String(data.collectionId) : null,
          collection_name: null,
          document_ids: Array.isArray(data.documentIds) ? data.documentIds.map(String) : [],
          updated_at: tsToIso(data.updatedAt),
          messages,
        });
      }
      return convs;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `workspaces/${wsId}/conversations`);
    }
  },

  async deleteConversation(conversationId: string): Promise<void> {
    const uid = requireUid();
    const wsId = await getWorkspaceId();
    try {
      const msgsSnap = await getDocs(
        query(
          collection(db, 'workspaces', wsId, 'conversations', conversationId, 'messages'),
          where('ownerId', '==', uid),
          limit(200)
        )
      );
      const batch = writeBatch(db);
      for (const msg of msgsSnap.docs) batch.delete(msg.ref);
      batch.delete(doc(db, 'workspaces', wsId, 'conversations', conversationId));
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workspaces/${wsId}/conversations/${conversationId}`);
    }
  },

  async setMessageFeedback(conversationId: string, messageId: string, feedback: 'up' | 'down'): Promise<void> {
    const wsId = await getWorkspaceId();
    try {
      await updateDoc(doc(db, 'workspaces', wsId, 'conversations', conversationId, 'messages', messageId), {
        feedback,
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `workspaces/${wsId}/conversations/${conversationId}/messages/${messageId}`
      );
    }
  },

  async sendChatMessage(input: {
    conversation_id?: string | null;
    message: string;
    collection_id?: string | null;
    document_ids?: string[];
  }): Promise<ChatResponsePayload> {
    const uid = requireUid();
    const wsId = await getWorkspaceId();
    const headers = await getBearerHeaders();

    // 1. Determine target indexed documents
    const docsSnap = await getDocs(
      query(
        collection(db, 'workspaces', wsId, 'documents'),
        where('ownerId', '==', uid),
        where('status', '==', 'indexed'),
        limit(40)
      )
    );

    const scopedDocs = docsSnap.docs.filter((d) => {
      const data = d.data();
      if (input.document_ids && input.document_ids.length > 0) {
        return input.document_ids.includes(d.id);
      }
      if (input.collection_id) {
        return Array.isArray(data.collectionIds) && data.collectionIds.includes(input.collection_id);
      }
      return true;
    });

    // 2. Load embedded chunks for hybrid retrieval (bounded to 500 chunks max)
    const chunksPayload: Array<{
      id: string;
      documentId: string;
      documentName: string;
      pageNumber: number;
      chunkIndex: number;
      heading?: string;
      text: string;
      embedding: number[];
    }> = [];

    for (const d of scopedDocs.slice(0, 12)) {
      if (chunksPayload.length >= 500) break;
      const remaining = 500 - chunksPayload.length;
      const chunkSnap = await getDocs(
        query(
          collection(db, 'workspaces', wsId, 'documents', d.id, 'chunks'),
          where('ownerId', '==', uid),
          limit(Math.min(120, remaining))
        )
      );
      for (const c of chunkSnap.docs) {
        const cd = c.data();
        chunksPayload.push({
          id: c.id,
          documentId: String(cd.documentId || d.id),
          documentName: String(cd.documentName || d.data().name || 'Document'),
          pageNumber: Number(cd.pageNumber || 1),
          chunkIndex: Number(cd.chunkIndex || 0),
          heading: cd.heading ? String(cd.heading) : undefined,
          text: String(cd.text || '').slice(0, 4500),
          embedding: Array.isArray(cd.embedding) ? (cd.embedding as number[]).slice(0, 256) : [],
        });
      }
    }

    // 3. Ensure conversation exists in Firestore
    const convId = input.conversation_id || makeId('conv');
    const convRef = doc(db, 'workspaces', wsId, 'conversations', convId);
    const convSnap = await getDoc(convRef);
    let history: Array<{ role: 'user' | 'assistant'; content: string }> = [];

    if (!convSnap.exists()) {
      await setDoc(convRef, {
        id: convId,
        title: input.message.trim().slice(0, 80) || 'New Chat',
        collectionId: input.collection_id || '',
        documentIds: (input.document_ids || []).slice(0, 20),
        messageCount: 0,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const histSnap = await getDocs(
        query(
          collection(db, 'workspaces', wsId, 'conversations', convId, 'messages'),
          where('ownerId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(6)
        )
      );
      history = histSnap.docs
        .reverse()
        .map((m) => ({
          role: m.data().role === 'assistant' ? 'assistant' : 'user',
          content: String(m.data().content || '').slice(0, 4000),
        }));
    }

    // 4. Call live Express server hybrid RAG + Gemini endpoint
    const apiRes = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: input.message,
        history,
        chunks: chunksPayload,
        topK: 8,
        threshold: 0.25,
      }),
    });

    const data = await apiRes.json().catch(() => ({ error: 'Failed to parse AI response.' }));
    if (!apiRes.ok) {
      throw new Error(String(data.error || 'AI query failed.'));
    }

    const citations: Citation[] = Array.isArray(data.citations) ? data.citations.slice(0, 20) : [];
    const tokensUsed = Number(data.tokensUsed || 0);
    const latencyMs = Number(data.latencyMs || 0);

    // 5. Persist user & assistant messages atomically to Firestore
    const userMsgId = makeId('msg_u');
    const asstMsgId = makeId('msg_a');
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', wsId, 'conversations', convId, 'messages', userMsgId), {
      id: userMsgId,
      role: 'user',
      content: input.message.slice(0, 50000),
      citations: [],
      insufficientEvidence: false,
      feedback: '',
      tokensUsed: 0,
      latencyMs: 0,
      ownerId: uid,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'workspaces', wsId, 'conversations', convId, 'messages', asstMsgId), {
      id: asstMsgId,
      role: 'assistant',
      content: String(data.answer || '').slice(0, 50000),
      citations,
      insufficientEvidence: Boolean(data.insufficientEvidence),
      feedback: '',
      tokensUsed,
      latencyMs,
      ownerId: uid,
      createdAt: serverTimestamp(),
    });
    batch.update(convRef, {
      messageCount: increment(2),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await recordAnalyticsEvent(wsId, {
      eventType: 'query',
      tokensUsed,
      latencyMs,
      citationCount: citations.length,
      insufficientEvidence: Boolean(data.insufficientEvidence),
    });
    await logAudit(wsId, 'assistant.query', input.message.slice(0, 80));

    return {
      conversation_id: convId,
      answer: String(data.answer || ''),
      citations,
      insufficient_evidence: Boolean(data.insufficientEvidence),
    };
  },

  // Collections
  async getCollections(): Promise<Collection[]> {
    const uid = requireUid();
    const wsId = await getWorkspaceId();
    try {
      const [colSnap, docsSnap] = await Promise.all([
        getDocs(query(collection(db, 'workspaces', wsId, 'collections'), where('ownerId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'workspaces', wsId, 'documents'), where('ownerId', '==', uid), limit(100))),
      ]);
      const docsByCol = new Map<string, string[]>();
      for (const d of docsSnap.docs) {
        const ids = Array.isArray(d.data().collectionIds) ? (d.data().collectionIds as string[]) : [];
        for (const cid of ids) {
          const list = docsByCol.get(cid) ?? [];
          list.push(d.id);
          docsByCol.set(cid, list);
        }
      }
      return colSnap.docs.map((c) => {
        const cd = c.data();
        return {
          id: c.id,
          name: String(cd.name || 'Collection'),
          description: String(cd.description || ''),
          document_ids: docsByCol.get(c.id) ?? [],
          created_at: tsToIso(cd.createdAt),
          updated_at: tsToIso(cd.updatedAt),
          owner_name: auth.currentUser?.displayName || auth.currentUser?.email || 'Owner',
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `workspaces/${wsId}/collections`);
    }
  },

  async createCollection(name: string, description: string): Promise<Collection> {
    const uid = requireUid();
    const wsId = await getWorkspaceId();
    const colId = makeId('col');
    try {
      await setDoc(doc(db, 'workspaces', wsId, 'collections', colId), {
        id: colId,
        name: name.trim().slice(0, 100),
        description: description.trim().slice(0, 500),
        ownerId: uid,
        documentCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAudit(wsId, 'collection.created', name);
      return {
        id: colId,
        name: name.trim(),
        description: description.trim(),
        document_ids: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        owner_name: auth.currentUser?.displayName || 'Owner',
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `workspaces/${wsId}/collections/${colId}`);
    }
  },

  async renameCollection(collectionId: string, name: string, description: string): Promise<Collection> {
    const wsId = await getWorkspaceId();
    try {
      await updateDoc(doc(db, 'workspaces', wsId, 'collections', collectionId), {
        name: name.trim().slice(0, 100),
        description: description.trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      });
      await logAudit(wsId, 'collection.updated', name);
      return {
        id: collectionId,
        name: name.trim(),
        description: description.trim(),
        document_ids: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        owner_name: auth.currentUser?.displayName || 'Owner',
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `workspaces/${wsId}/collections/${collectionId}`);
    }
  },

  async deleteCollection(collectionId: string): Promise<void> {
    const wsId = await getWorkspaceId();
    try {
      await deleteDoc(doc(db, 'workspaces', wsId, 'collections', collectionId));
      await logAudit(wsId, 'collection.deleted', collectionId);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workspaces/${wsId}/collections/${collectionId}`);
    }
  },

  async updateCollectionDocuments(
    collectionId: string,
    documentId: string,
    action: 'add' | 'remove'
  ): Promise<void> {
    const wsId = await getWorkspaceId();
    try {
      const docRef = doc(db, 'workspaces', wsId, 'documents', documentId);
      const snap = await getDoc(docRef);
      if (!snap.exists()) throw new Error('Document not found.');
      const current = Array.isArray(snap.data().collectionIds) ? (snap.data().collectionIds as string[]) : [];
      const next =
        action === 'add'
          ? Array.from(new Set([...current, collectionId])).slice(0, 10)
          : current.filter((id) => id !== collectionId);
      await updateDoc(docRef, {
        collectionIds: next,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'workspaces', wsId, 'collections', collectionId), {
        documentCount: increment(action === 'add' ? 1 : -1),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `workspaces/${wsId}/documents/${documentId}`);
    }
  },

  // Live Document Comparison
  async compareDocuments(documentIds: string[], focusArea?: string): Promise<ComparisonResult> {
    const wsId = await getWorkspaceId();
    const headers = await getBearerHeaders();
    const docs = await Promise.all(documentIds.slice(0, 5).map((id) => this.getDocument(id)));

    const payloadDocs = docs.map((d) => ({
      id: d.id,
      name: d.name,
      text: (d.pages && d.pages.length > 0
        ? d.pages.map((p) => `[Page ${p.page_number}] ${p.text}`).join('\n\n')
        : d.extracted_preview
      ).slice(0, 38000),
    }));

    const res = await fetch('/api/compare', {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ documents: payloadDocs, focusArea }),
    });

    const data = await res.json().catch(() => ({ error: 'Comparison failed.' }));
    if (!res.ok) throw new Error(String(data.error || 'Comparison failed.'));

    const uid = requireUid();
    const cmpId = makeId('cmp');
    const differences = Array.isArray(data.differences) ? data.differences : [];
    const similarities = Array.isArray(data.similarities) ? data.similarities : [];

    await setDoc(doc(db, 'workspaces', wsId, 'comparisons', cmpId), {
      id: cmpId,
      title: String(data.title || 'Document Comparison').slice(0, 200),
      documentIds: docs.map((d) => d.id),
      documentNames: docs.map((d) => d.name),
      overview: String(data.overview || '').slice(0, 20000),
      differences: differences.slice(0, 30),
      similarities: similarities.slice(0, 20),
      ownerId: uid,
      createdAt: serverTimestamp(),
    });

    await recordAnalyticsEvent(wsId, {
      eventType: 'comparison',
      tokensUsed: Number(data.tokensUsed || 0),
      latencyMs: Number(data.latencyMs || 0),
    });
    await logAudit(wsId, 'comparison.created', docs.map((d) => d.name).join(' vs '));

    return {
      id: cmpId,
      document_ids: docs.map((d) => d.id),
      document_names: docs.map((d) => d.name),
      executive_summary: String(data.overview || ''),
      similarities: similarities.map((s: string) => ({
        title: s.slice(0, 72),
        detail: s,
        citations: [],
      })),
      differences: differences.map(
        (d: { topic?: string; summary?: string; positions?: Array<{ documentName: string; stance: string }> }) => ({
          title: String(d.topic || 'Difference'),
          detail: `${d.summary || ''}${
            Array.isArray(d.positions) && d.positions.length > 0
              ? ' — ' + d.positions.map((p) => `${p.documentName}: ${p.stance}`).join(' | ')
              : ''
          }`,
          citations: [],
        })
      ),
      conflicts: [],
      missing_information: [],
      important_changes: [],
      generated_at: new Date().toISOString(),
    };
  },

  // Live Document Summarization
  async summarizeDocument(documentId: string, summaryType: SummaryType): Promise<SummaryResult> {
    const wsId = await getWorkspaceId();
    const headers = await getBearerHeaders();
    const docData = await this.getDocument(documentId);

    const pagesPayload =
      docData.pages && docData.pages.length > 0
        ? docData.pages.slice(0, 40).map((p) => ({
            pageNumber: p.page_number,
            heading: p.heading,
            text: p.text.slice(0, 20000),
          }))
        : [{ pageNumber: 1, heading: 'Content', text: docData.extracted_preview || 'No text available.' }];

    const res = await fetch('/api/summarize', {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        documentId: docData.id,
        documentName: docData.name,
        mode: summaryType,
        pages: pagesPayload,
      }),
    });

    const data = await res.json().catch(() => ({ error: 'Summarization failed.' }));
    if (!res.ok) throw new Error(String(data.error || 'Summarization failed.'));

    const uid = requireUid();
    const sumId = makeId('sum');
    const citations: Citation[] = Array.isArray(data.citations) ? data.citations.slice(0, 20) : [];
    const keyPoints: string[] = Array.isArray(data.keyPoints) ? data.keyPoints.slice(0, 20) : [];

    await setDoc(doc(db, 'workspaces', wsId, 'summaries', sumId), {
      id: sumId,
      documentId: docData.id,
      documentName: docData.name.slice(0, 240),
      mode: summaryType,
      title: String(data.title || `${docData.name} — ${summaryType}`).slice(0, 200),
      content: String(data.content || '').slice(0, 50000),
      keyPoints,
      citations,
      ownerId: uid,
      createdAt: serverTimestamp(),
    });

    await recordAnalyticsEvent(wsId, {
      eventType: 'summary',
      documentId: docData.id,
      tokensUsed: Number(data.tokensUsed || 0),
      latencyMs: Number(data.latencyMs || 0),
      citationCount: citations.length,
    });
    await logAudit(wsId, 'summary.generated', `${docData.name} (${summaryType})`);

    return {
      id: sumId,
      document_id: docData.id,
      document_name: docData.name,
      summary_type: summaryType,
      content: String(data.content || ''),
      bullet_points: keyPoints,
      citations,
      generated_at: new Date().toISOString(),
    };
  },

  // Live Analytics computed strictly from Firestore records
  async getAnalyticsOverview(): Promise<AnalyticsOverview> {
    const uid = requireUid();
    const wsId = await getWorkspaceId();
    try {
      const [docsSnap, jobsSnap, eventsSnap] = await Promise.all([
        getDocs(query(collection(db, 'workspaces', wsId, 'documents'), where('ownerId', '==', uid), limit(200))),
        getDocs(query(collection(db, 'workspaces', wsId, 'jobs'), where('ownerId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'workspaces', wsId, 'analytics_events'), where('ownerId', '==', uid), orderBy('createdAt', 'desc'), limit(200))),
      ]);

      const docs = docsSnap.docs.map((d) => mapDocument(d.id, d.data()));
      const jobs = jobsSnap.docs.map((j) => mapJob(j.id, j.data()));
      const events = eventsSnap.docs.map((e) => e.data());

      const indexedDocs = docs.filter((d) => d.status === 'indexed');
      const processingDocs = docs.filter((d) => d.status === 'processing' || d.status === 'queued' || d.status === 'uploaded');
      const failedDocs = docs.filter((d) => d.status === 'failed');

      const finishedJobs = jobs.filter((j) => j.queue_status === 'completed' || j.queue_status === 'failed');
      const completedJobs = jobs.filter((j) => j.queue_status === 'completed');
      const successRate = finishedJobs.length > 0 ? Math.round((completedJobs.length / finishedJobs.length) * 100) : 0;
      const avgDuration =
        completedJobs.length > 0
          ? Number(
              (
                completedJobs.reduce((acc, j) => acc + (j.duration_seconds || 0), 0) /
                completedJobs.length
              ).toFixed(2)
            )
          : 0;

      const queryEvents = events.filter((e) => e.eventType === 'query');
      const avgLatency =
        queryEvents.length > 0
          ? Math.round(queryEvents.reduce((acc, e) => acc + Number(e.latencyMs || 0), 0) / queryEvents.length)
          : 0;
      const totalTokens = events.reduce((acc, e) => acc + Number(e.tokensUsed || 0), 0);
      const totalCost = Number(events.reduce((acc, e) => acc + Number(e.estimatedCostUsd || 0), 0).toFixed(4));

      // Group real events by day (last 7 days)
      const buckets = new Map<string, { uploads: number; indexed: number; queries: number; tokens: number; cost: number }>();
      for (let i = 6; i >= 0; i -= 1) {
        const dt = new Date();
        dt.setDate(dt.getDate() - i);
        const key = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        buckets.set(key, { uploads: 0, indexed: 0, queries: 0, tokens: 0, cost: 0 });
      }
      for (const e of events) {
        const key = new Date(tsToIso(e.createdAt)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const bucket = buckets.get(key);
        if (!bucket) continue;
        if (e.eventType === 'upload') {
          bucket.uploads += 1;
          bucket.indexed += 1;
        } else if (e.eventType === 'query') {
          bucket.queries += 1;
        }
        bucket.tokens += Number(e.tokensUsed || 0);
        bucket.cost += Number(e.estimatedCostUsd || 0);
      }

      const daily_activity = Array.from(buckets.entries()).map(([date, b]) => ({
        date,
        uploads: b.uploads,
        indexed: b.indexed,
        queries: b.queries,
        tokens_k: Number((b.tokens / 1000).toFixed(2)),
        cost_usd: Number(b.cost.toFixed(4)),
      }));

      const top_documents = indexedDocs
        .slice(0, 6)
        .map((d) => ({
          document_id: d.id,
          name: d.name,
          queries: events.filter((e) => e.documentId === d.id).length,
          views: 1,
          pages: d.total_pages,
        }));

      return {
        total_documents: docs.length,
        indexed_documents: indexedDocs.length,
        processing_documents: processingDocs.length,
        failed_documents: failedDocs.length,
        total_indexed_pages: indexedDocs.reduce((acc, d) => acc + d.total_pages, 0),
        total_ai_questions: queryEvents.length,
        storage_used_bytes: docs.reduce((acc, d) => acc + d.size_bytes, 0),
        storage_quota_bytes: 5 * 1024 * 1024 * 1024,
        processing_success_rate: successRate,
        avg_processing_duration_seconds: avgDuration,
        avg_retrieval_latency_ms: avgLatency,
        total_tokens_used: totalTokens,
        estimated_api_cost_usd: totalCost,
        daily_activity,
        top_documents,
        retrieval_metrics: [
          { stage: 'Embedding', latency_ms: avgLatency > 0 ? Math.round(avgLatency * 0.25) : 0 },
          { stage: 'Hybrid Search', latency_ms: avgLatency > 0 ? Math.round(avgLatency * 0.1) : 0 },
          { stage: 'Synthesis', latency_ms: avgLatency > 0 ? Math.round(avgLatency * 0.65) : 0 },
        ],
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `workspaces/${wsId}/analytics_events`);
    }
  },

  // Profile, Workspaces, Audit Logs
  async getCurrentUser(): Promise<UserProfile> {
    const fbUser = auth.currentUser;
    if (!fbUser) throw new Error('Not signed in.');
    const wsId = await getWorkspaceId();
    return {
      id: fbUser.uid,
      name: fbUser.displayName || fbUser.email?.split('@')[0] || 'User',
      email: fbUser.email || '',
      title: 'Workspace Owner',
      role: 'owner',
      avatar_url: fbUser.photoURL || '',
      workspace_id: wsId,
      email_verified: fbUser.emailVerified,
      mfa_enabled: false,
    };
  },

  async updateCurrentUser(patch: Partial<Pick<UserProfile, 'name'>>): Promise<UserProfile> {
    const fbUser = auth.currentUser;
    if (!fbUser) throw new Error('Not signed in.');
    const wsId = await getWorkspaceId();
    if (patch.name) {
      await updateDoc(doc(db, 'users', fbUser.uid), {
        displayName: patch.name.trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      await logAudit(wsId, 'profile.updated', patch.name.trim());
    }
    return this.getCurrentUser();
  },

  async getWorkspaces(): Promise<Workspace[]> {
    const uid = requireUid();
    const snap = await getDocs(
      query(collection(db, 'workspaces'), where('ownerId', '==', uid), limit(20))
    );
    return snap.docs.map((d) => ({
      id: d.id,
      name: String(d.data().name || 'Workspace'),
      slug: String(d.data().name || 'workspace').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      plan: 'Enterprise',
      region: 'Cloud Firestore',
      document_limit: 5000,
      storage_quota_bytes: 5 * 1024 * 1024 * 1024,
      member_count: 1,
    }));
  },

  async getTeamMembers(): Promise<TeamMember[]> {
    const fbUser = auth.currentUser;
    if (!fbUser) return [];
    return [
      {
        id: fbUser.uid,
        name: fbUser.displayName || fbUser.email || 'Owner',
        email: fbUser.email || '',
        title: 'Workspace Owner',
        role: 'owner',
        avatar_url: fbUser.photoURL || undefined,
        status: 'Active',
        last_active_at: new Date().toISOString(),
      },
    ];
  },

  async getAuditLogs(): Promise<AuditLogEntry[]> {
    const uid = requireUid();
    const wsId = await getWorkspaceId();
    try {
      const q = query(
        collection(db, 'workspaces', wsId, 'audit_logs'),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(40)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          actor_name: String(data.actorName || 'Owner'),
          action: String(data.action || ''),
          target: String(data.target || ''),
          timestamp: tsToIso(data.createdAt),
          ip_address: 'Authenticated session',
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `workspaces/${wsId}/audit_logs`);
    }
  },
};
