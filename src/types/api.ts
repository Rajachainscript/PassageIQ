export type DocumentFileType = 'pdf' | 'docx' | 'txt';

export type DocumentStatus = 'uploaded' | 'queued' | 'processing' | 'indexed' | 'failed';

export type UserRole = 'owner' | 'admin' | 'analyst' | 'viewer';

export type ProcessingStageKey =
  | 'file_validation'
  | 'text_extraction'
  | 'page_identification'
  | 'text_normalization'
  | 'chunk_generation'
  | 'embedding_generation'
  | 'vector_indexing'
  | 'processing_completion';

export interface ProcessingStage {
  key: ProcessingStageKey;
  label: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  duration_seconds: number | null;
  detail: string;
}

export interface DocumentPageContent {
  page_number: number;
  heading: string;
  text: string;
  tables?: Array<{
    caption: string;
    headers: string[];
    rows: string[][];
  }>;
}

export interface DocumentRecord {
  id: string;
  name: string;
  file_type: DocumentFileType;
  size_bytes: number;
  total_pages: number;
  status: DocumentStatus;
  folder: string;
  collection_ids: string[];
  uploaded_at: string;
  last_accessed_at: string;
  uploaded_by: string;
  chunk_count: number;
  embedding_status: 'pending' | 'in_progress' | 'completed' | 'failed';
  indexing_status: 'pending' | 'in_progress' | 'completed' | 'failed';
  processing_progress: number;
  error_message: string | null;
  archived: boolean;
  pages?: DocumentPageContent[];
  stages: ProcessingStage[];
  extracted_preview: string;
}

export interface ProcessingJob {
  id: string;
  document_id: string;
  document_name: string;
  stage: ProcessingStageKey;
  stage_label: string;
  queue_status: 'queued' | 'running' | 'completed' | 'failed';
  started_at: string;
  completed_at: string | null;
  duration_seconds: number | null;
  error_message: string | null;
  attempts: number;
}

export interface Citation {
  document_id: string;
  document_name: string;
  page_number: number;
  chunk_id: string;
  quoted_text: string;
}

export interface ChatResponsePayload {
  conversation_id: string;
  answer: string;
  citations: Citation[];
  insufficient_evidence: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
  citations: Citation[];
  insufficient_evidence?: boolean;
  feedback?: 'up' | 'down' | null;
}

export interface Conversation {
  id: string;
  title: string;
  collection_id: string | null;
  collection_name: string | null;
  document_ids: string[];
  updated_at: string;
  messages: ChatMessage[];
}

export interface Collection {
  id: string;
  name: string;
  description: string;
  document_ids: string[];
  created_at: string;
  updated_at: string;
  owner_name: string;
}

export interface ComparisonSectionItem {
  title: string;
  detail: string;
  citations: Citation[];
}

export interface ComparisonResult {
  id: string;
  document_ids: string[];
  document_names: string[];
  executive_summary: string;
  similarities: ComparisonSectionItem[];
  differences: ComparisonSectionItem[];
  conflicts: ComparisonSectionItem[];
  missing_information: ComparisonSectionItem[];
  important_changes: ComparisonSectionItem[];
  generated_at: string;
}

export type SummaryType =
  | 'short'
  | 'detailed'
  | 'executive'
  | 'technical'
  | 'key_findings'
  | 'important_dates'
  | 'action_items'
  | 'risk_identification';

export interface SummaryResult {
  id: string;
  document_id: string;
  document_name: string;
  summary_type: SummaryType;
  content: string;
  bullet_points: string[];
  citations: Citation[];
  generated_at: string;
}

export interface AnalyticsOverview {
  total_documents: number;
  indexed_documents: number;
  processing_documents: number;
  failed_documents: number;
  total_indexed_pages: number;
  total_ai_questions: number;
  storage_used_bytes: number;
  storage_quota_bytes: number;
  processing_success_rate: number;
  avg_processing_duration_seconds: number;
  avg_retrieval_latency_ms: number;
  total_tokens_used: number;
  estimated_api_cost_usd: number;
  daily_activity: Array<{
    date: string;
    uploads: number;
    indexed: number;
    queries: number;
    tokens_k: number;
    cost_usd: number;
  }>;
  top_documents: Array<{
    document_id: string;
    name: string;
    queries: number;
    views: number;
    pages: number;
  }>;
  retrieval_metrics: Array<{
    stage: string;
    latency_ms: number;
  }>;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  title: string;
  role: UserRole;
  avatar_url: string;
  workspace_id: string;
  email_verified: boolean;
  mfa_enabled: boolean;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  plan: 'Enterprise' | 'Growth' | 'Starter';
  region: string;
  document_limit: number;
  storage_quota_bytes: number;
  member_count: number;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  title: string;
  role: UserRole;
  avatar_url?: string;
  status: 'Active' | 'Invited';
  last_active_at: string;
}

export interface AuditLogEntry {
  id: string;
  actor_name: string;
  action: string;
  target: string;
  timestamp: string;
  ip_address: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface ApiError {
  status: number;
  code: string;
  message: string;
}
