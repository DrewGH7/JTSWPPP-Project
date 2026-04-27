// ─── Enums ────────────────────────────────────────────────────────────────────

export type SiteStatus = 'compliant' | 'non_compliant' | 'warning' | 'pending';
export type JobsiteLifecycleStatus = 'pending' | 'active' | 'archived';
export type CameraStatus = 'online' | 'offline' | 'maintenance';
export type ComplianceStatus = 'compliant' | 'non_compliant' | 'warning';
export type CameraProviderType = 'reolink' | 'generic';
export type CameraSnapshotMethod = 'cgi' | 'rtsp_frame' | 'manual';
export type CameraStreamProtocol = 'http' | 'https' | 'rtsp' | 'hls';
export type CameraSnapshotLifecycleStatus = 'idle' | 'captured' | 'failed' | 'pending';
export type AlertType = 'ppe_violation' | 'intrusion' | 'environmental' | 'safety' | 'other';
export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';
export type AlertStatus = 'active' | 'resolved' | 'dismissed';
export type ComplianceEventType = 'inspection' | 'violation' | 'correction' | 'audit' | 'report';
export type ComplianceEventStatus = 'info' | 'warning' | 'critical' | 'resolved';
export type ReportType = 'daily' | 'weekly' | 'monthly' | 'incident' | 'audit';
export type ReportFormat = 'pdf' | 'csv' | 'xlsx';
export type SnapshotCaptureSource = 'manual' | 'scheduled' | 'report_request' | 'incident';
export type SnapshotCaptureStatus = 'captured' | 'failed' | 'pending';
export type CameraSnapshotVisibilityState = 'transient' | 'gallery' | 'report_selected';
export type SnapshotReportUsageState = 'unbound' | 'draft_attached' | 'archived_evidence';
export type SnapshotStorageDeleteStatus = 'present' | 'pending_cleanup' | 'deleted';
export type SnapshotGalleryScope = 'curated' | 'all';
export type ReportAiRunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
export type ReportWorkflowStatus =
  | 'draft'
  | 'pending_review'
  | 'reviewed'
  | 'finalized'
  | 'cancelled';
export type InspectionStatus =
  | 'draft'
  | 'pending_review'
  | 'reviewed'
  | 'finalized'
  | 'cancelled';
export type UserAccountStatus = 'pending' | 'active' | 'disabled';

// ─── Entities ────────────────────────────────────────────────────────────────

export interface Company {
  id: string;
  name: string;
  review_status?: 'pending_review' | 'active' | 'archived';
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Site {
  id: string;
  company_id: string;
  name: string;
  location?: string | null;
  status: SiteStatus;
  lifecycle_status?: JobsiteLifecycleStatus;
  compliance_score: number;
  thumbnail?: string;
  noi_days_remaining?: number;
  noi_total_days?: number;
  project_manager?: string;
  phone?: string;
  start_date?: string;
  estimated_completion?: string;
  last_inspection?: string;
  camera_uuids?: string[];
  site_contact_name?: string | null;
  site_contact_phone?: string | null;
  site_contact_email?: string | null;
  public_slug?: string | null;
  approved_at?: string | null;
  approved_by_user_id?: string | null;
  created_by_user_id?: string | null;
  needs_review?: boolean;
  review_requested_at?: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Camera {
  id: string;
  site_id: string;
  name: string;
  location?: string;
  status: CameraStatus;
  thumbnail_url?: string;
  last_active?: string;
  compliance_status: ComplianceStatus;
  CameraLink?: string | null;
  provider_type?: CameraProviderType | null;
  network_host?: string | null;
  network_port?: number | null;
  logical_channel?: number | null;
  snapshot_method?: CameraSnapshotMethod | null;
  stream_protocol?: CameraStreamProtocol | null;
  live_relay_enabled?: boolean;
  supports_snapshot?: boolean;
  supports_ptz?: boolean;
  credential_secret_ref?: string | null;
  last_snapshot_at?: string | null;
  last_snapshot_status?: CameraSnapshotLifecycleStatus | null;
  created_at: string;
  updated_at: string;
}

export interface CameraCredentialMutationFields {
  credential_username?: string | null;
  credential_password?: string | null;
}

export interface CameraSnapshot {
  id: string;
  camera_id: string;
  site_id: string;
  report_id?: string | null;
  storage_key: string;
  storage_bucket: string;
  mime_type: string;
  captured_at: string;
  capture_source: SnapshotCaptureSource;
  capture_status: SnapshotCaptureStatus;
  visibility_state: CameraSnapshotVisibilityState;
  width?: number | null;
  height?: number | null;
  sha256?: string | null;
  created_by_user_id?: string | null;
  deleted_at?: string | null;
  deleted_by_user_id?: string | null;
  storage_delete_status: SnapshotStorageDeleteStatus;
  storage_deleted_at?: string | null;
  storage_delete_error?: string | null;
  metadata?: Record<string, unknown>;
}

export interface CameraSnapshotPreview extends CameraSnapshot {
  camera_name?: string | null;
  report_usage_state: SnapshotReportUsageState;
  draft_report_bindings: SnapshotReportBindingPreview[];
  archived_report_bindings: SnapshotReportBindingPreview[];
  preview_url: string;
}

export interface SnapshotReportBindingPreview {
  report_id: string;
  report_name?: string | null;
  workflow_status?: ReportWorkflowStatus | null;
  finalized_at?: string | null;
  published_at?: string | null;
}

export interface SiteSnapshotSummary {
  site_id: string;
  latest_by_camera: CameraSnapshotPreview[];
  recent_gallery: CameraSnapshotPreview[];
  review_queue: CameraSnapshotPreview[];
  archived_evidence: CameraSnapshotPreview[];
  total_captured: number;
  cameras_with_captured_snapshots: number;
}

export interface SiteLatestSnapshotPreview {
  site_id: string;
  snapshot_id: string;
  camera_id: string;
  camera_name?: string | null;
  captured_at: string;
  preview_url: string;
}

export interface ReportSnapshotSelection {
  id: string;
  report_id: string;
  snapshot_id: string;
  selected_by_user_id?: string | null;
  selected_at: string;
  selection_order: number;
}

export interface ReportAiRun {
  id: string;
  report_id: string;
  site_id: string;
  requested_by_user_id?: string | null;
  provider: string;
  model?: string | null;
  status: ReportAiRunStatus;
  started_at?: string | null;
  completed_at?: string | null;
  findings?: Record<string, unknown>;
  artifact_storage_key?: string | null;
  metadata?: Record<string, unknown>;
}

export interface Alert {
  id: string;
  site_id: string;
  camera_id?: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  description?: string;
  status: AlertStatus;
  image_url?: string;
  created_at: string;
  updated_at: string;
}

export interface ComplianceEvent {
  id: string;
  site_id: string;
  type: ComplianceEventType;
  title: string;
  description?: string;
  status: ComplianceEventStatus;
  event_time: string;
  created_at: string;
}

export interface Photo {
  id: string;
  site_id: string;
  camera_id?: string;
  url: string;
  caption?: string;
  taken_at: string;
  created_at: string;
}

export interface Report {
  id: string;
  site_id: string;
  initiated_by_user_id?: string | null;
  assigned_inspector_user_id?: string | null;
  name: string;
  type: ReportType;
  format: ReportFormat;
  file_size?: string;
  generated_at: string;
  created_at: string;
  report_path?: string;
  workflow_status?: ReportWorkflowStatus;
  submitted_at?: string | null;
  reviewed_at?: string | null;
  reviewed_by_user_id?: string | null;
  finalized_at?: string | null;
  published_at?: string | null;
  published_by_user_id?: string | null;
  metadata?: Record<string, unknown>;
}

export interface Inspection {
  id: string;
  site_id: string;
  initiated_by_user_id?: string | null;
  assigned_inspector_user_id?: string | null;
  reviewed_by_user_id?: string | null;
  report_id?: string | null;
  status: InspectionStatus;
  scheduled_for?: string | null;
  submitted_at?: string | null;
  reviewed_at?: string | null;
  finalized_at?: string | null;
  notes?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface User {
  uuid: string;
  first_name: string;
  last_name: string;
  privilege: string;
  created_at: string;
  company_id?: string | null;
  sites_assigned?: string[];
  email: string;
  account_status?: UserAccountStatus;
  disabled_at?: string | null;
  // pass is intentionally excluded from response type for security
}

// ─── Input / Create types ─────────────────────────────────────────────────────

export type CreateCompany = Pick<Company, 'name'>;
export type UpdateCompany = Partial<CreateCompany>;

export type CreateSite = Omit<Site, 'id' | 'created_at' | 'updated_at'>;
export type UpdateSite = Partial<Omit<CreateSite, 'company_id'>>;

export type CreateCamera = Omit<Camera, 'id' | 'created_at' | 'updated_at'> &
  CameraCredentialMutationFields;
export type UpdateCamera = Partial<CreateCamera>;

export type CreateAlert = Omit<Alert, 'id' | 'created_at' | 'updated_at'>;
export type UpdateAlert = Partial<Omit<CreateAlert, 'site_id'>>;

export type CreateComplianceEvent = Omit<ComplianceEvent, 'id' | 'created_at'>;
export type UpdateComplianceEvent = Partial<Omit<CreateComplianceEvent, 'site_id'>>;

export type CreatePhoto = Omit<Photo, 'id' | 'created_at'>;
export type UpdatePhoto = Partial<Pick<Photo, 'caption'>>;

export type CreateCameraSnapshot = Omit<CameraSnapshot, 'id'>;
export type UpdateCameraSnapshot = Partial<
  Pick<
    CameraSnapshot,
    | 'report_id'
    | 'capture_status'
    | 'width'
    | 'height'
    | 'sha256'
    | 'metadata'
  >
>;

export type CreateReport = Omit<Report, 'id' | 'generated_at' | 'created_at'>;
export type UpdateReport = Partial<
  Pick<
    Report,
    | 'name'
    | 'file_size'
    | 'report_path'
    | 'workflow_status'
    | 'submitted_at'
    | 'reviewed_at'
    | 'reviewed_by_user_id'
    | 'finalized_at'
    | 'assigned_inspector_user_id'
    | 'metadata'
  >
>;

export type CreateInspection = Omit<Inspection, 'id' | 'created_at' | 'updated_at'>;
export type UpdateInspection = Partial<
  Pick<
    Inspection,
    | 'assigned_inspector_user_id'
    | 'report_id'
    | 'status'
    | 'scheduled_for'
    | 'submitted_at'
    | 'reviewed_at'
    | 'finalized_at'
    | 'notes'
  >
>;

export type CreateReportSnapshotSelection = Omit<ReportSnapshotSelection, 'id' | 'selected_at'>;
export type CreateReportAiRun = Omit<ReportAiRun, 'id' | 'started_at' | 'completed_at'>;
export type UpdateReportAiRun = Partial<
  Pick<
    ReportAiRun,
    | 'status'
    | 'started_at'
    | 'completed_at'
    | 'findings'
    | 'artifact_storage_key'
    | 'metadata'
  >
>;

export type CreateUser = {
  first_name: string;
  last_name: string;
  privilege: string;
  email: string;
  pass: string;
  company_id?: string | null;
  sites_assigned?: string[];
  account_status?: UserAccountStatus;
};
export type UpdateUser = Partial<Omit<CreateUser, 'pass'>> & {
  pass?: string;
  current_password?: string;
  disabled?: boolean;
};

// ─── Re-exports ───────────────────────────────────────────────────────────────

export type { SessionPayload } from '@/lib/auth';
