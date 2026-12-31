import React from 'react';
import { ProcessingStage, type ProcessingStageModel } from './ProcessingStage';
import { formatBytes } from '@/src/utils/format';
import type { DocumentRecord } from '@/src/types/api';

/**
 * Maps a live Firestore DocumentRecord into the 7-stage ingestion pipeline.
 */
export function buildSevenStagesFromDocument(doc: DocumentRecord): ProcessingStageModel[] {
  const byKey = (key: string) => doc.stages.find((s) => s.key === key);

  const mapStatus = (
    raw?: 'pending' | 'running' | 'completed' | 'failed'
  ): ProcessingStageModel['status'] => {
    if (raw === 'completed') return 'completed';
    if (raw === 'running') return 'in_progress';
    if (raw === 'failed') return 'failed';
    return 'pending';
  };

  const extraction = byKey('text_extraction');
  const normalization = byKey('text_normalization');
  const chunking = byKey('chunk_generation');
  const embedding = byKey('embedding_generation');
  const indexing = byKey('vector_indexing');
  const complete = byKey('processing_completion');

  return [
    {
      id: 'stage_upload',
      stageNumber: 1,
      title: 'Document Upload',
      description: `${doc.name} received by upload handler.`,
      status: 'completed',
      timestamp: doc.uploaded_at,
      highlights: [doc.file_type.toUpperCase(), formatBytes(doc.size_bytes), 'Upload confirmed'],
      technicalDetails: {
        'File name': doc.name,
        'File type': doc.file_type.toUpperCase(),
        'File size': formatBytes(doc.size_bytes),
        'Target folder': doc.folder,
      },
    },
    {
      id: 'stage_extraction',
      stageNumber: 2,
      title: 'Document Extraction',
      description: extraction?.detail || 'Extracting PDF, DOCX, or TXT text and page boundaries.',
      status: mapStatus(extraction?.status),
      highlights: doc.total_pages > 0 ? [`${doc.total_pages} pages extracted`] : undefined,
      technicalDetails: {
        'Pages identified': doc.total_pages > 0 ? doc.total_pages : 'Pending',
        'Duration': extraction?.duration_seconds != null ? `${extraction.duration_seconds}s` : '—',
      },
    },
    {
      id: 'stage_cleaning',
      stageNumber: 3,
      title: 'Text Cleaning & Normalization',
      description: normalization?.detail || 'Normalizing whitespace while preserving page metadata.',
      status: mapStatus(normalization?.status),
      technicalDetails: {
        'Metadata preservation': 'pageNumber, heading, charCount',
      },
    },
    {
      id: 'stage_chunking',
      stageNumber: 4,
      title: 'Text Chunking',
      description: chunking?.detail || 'Splitting pages into overlapping retrieval chunks.',
      status: mapStatus(chunking?.status),
      highlights: doc.chunk_count > 0 ? [`${doc.chunk_count} chunks generated`] : undefined,
      technicalDetails: {
        'Total chunks': doc.chunk_count,
        'Chunk size': '900 chars',
        'Overlap': '150 chars',
      },
    },
    {
      id: 'stage_embedding',
      stageNumber: 5,
      title: 'Embedding Generation',
      description: embedding?.detail || 'Generating dense semantic vector embeddings.',
      status: mapStatus(embedding?.status),
      highlights:
        doc.embedding_status === 'completed' ? [`${doc.chunk_count} vectors ready`] : undefined,
      technicalDetails: {
        'Dimensions': '256 (L2-normalized)',
        'Status': doc.embedding_status,
      },
    },
    {
      id: 'stage_indexing',
      stageNumber: 6,
      title: 'Vector Database Indexing',
      description: indexing?.detail || 'Persisting pages and embedded chunks to Cloud Firestore.',
      status: mapStatus(indexing?.status),
      technicalDetails: {
        'Database': 'Cloud Firestore (workspace isolated)',
        'Status': doc.indexing_status,
      },
    },
    {
      id: 'stage_complete',
      stageNumber: 7,
      title: 'Processing Complete',
      description: complete?.detail || 'Document indexed and ready for hybrid RAG search.',
      status: mapStatus(complete?.status),
    },
  ];
}

export function ProcessingStepper({
  stages,
  title,
}: {
  stages: ProcessingStageModel[];
  title?: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-4">
      {title && (
        <div className="pb-3 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        </div>
      )}

      <div>
        {stages.map((stage, idx) => (
          <ProcessingStage
            key={stage.id}
            stage={stage}
            isLast={idx === stages.length - 1}
          />
        ))}
      </div>
    </div>
  );
}
