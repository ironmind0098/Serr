export type ClientStatus = "active" | "paused" | "archived";

export type SessionType = "in_person" | "online" | "phone" | "intake";

export type SessionStatus = "scheduled" | "completed" | "cancelled";

export type NoteFormat = "soap" | "free";

export interface ClientIdentity {
  id: string;
  client_code: string; // e.g. CL-001
  full_name: string;
  phone: string;
  birth_date: string; // Jalali or ISO string e.g. 1372/04/15
  status: ClientStatus;
  treatment_goals?: string;
  created_at: string;
}

export interface SoapContent {
  subjective: string; // S: گزارش مراجع
  objective: string; // O: مشاهدات بالینی
  assessment: string; // A: ارزیابی و تحلیل
  plan: string; // P: برنامه درمان
}

export interface DecryptedNotePayload {
  format: NoteFormat;
  summary: string;
  soap?: SoapContent;
  freeText?: string;
  homework: string;
}

export interface ClinicalSession {
  id: string;
  client_code: string;
  session_number: number;
  session_date: string; // ISO date string
  session_time?: string; // e.g. "16:30"
  timezone_label?: string; // e.g. "تهران (IRST)" or "اروپا مرکزی (CET)"
  session_status?: SessionStatus;
  session_type: SessionType;
  summary_tags: string[];
  created_at: string;
}

export interface EncryptedClinicalNote {
  id: string;
  session_id: string;
  client_code: string;
  note_format: NoteFormat;
  ciphertext: string; // Base64 AES-GCM ciphertext
  iv: string; // Base64 96-bit IV
  encryption_version: string;
  created_at: string;
}

export interface SessionWithNote {
  session: ClinicalSession;
  encryptedNote: EncryptedClinicalNote;
  decrypted?: DecryptedNotePayload;
  decryptionError?: boolean;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entity_type: string;
  entity_ref?: string;
  created_at: string;
}

export interface EncryptedBackupFile {
  app: "serr-clinical";
  version: 1;
  exported_at: string;
  kdf: "PBKDF2-SHA256-150000";
  cipher: "AES-GCM-256";
  salt: string;
  iv: string;
  ciphertext: string;
}

export interface AiTopicSuggestion {
  title: string;
  rationale: string;
  suggestedQuestion: string;
  priority: "high" | "medium" | "low";
}

export interface AiSuggestionResponse {
  mode: "live-openai" | "live-gemini" | "demo-heuristic";
  topics: AiTopicSuggestion[];
  homeworkFollowUp: string;
  privacyNote: string;
}
