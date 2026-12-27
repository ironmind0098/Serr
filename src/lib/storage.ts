import {
  createVaultVerifier,
  decryptJson,
  deriveAesKey,
  encryptJson,
  generateRandomSalt,
  verifyVaultKey,
} from "@/lib/crypto";
import { MOCK_CLIENTS, MOCK_SESSIONS_SEED } from "@/lib/mock-data";
import { normalizeDigits } from "@/lib/persian";
import { getSupabaseClient } from "@/lib/supabase";
import type {
  AuditLogEntry,
  ClientIdentity,
  ClinicalSession,
  DecryptedNotePayload,
  EncryptedClinicalNote,
  SessionWithNote,
} from "@/types/clinical";

const LS_VAULT_META = "serr_vault_meta_v1";
const LS_CLIENTS = "serr_clients_identity_v1";
const LS_SESSIONS = "serr_sessions_v1";
const LS_NOTES = "serr_clinical_notes_v1";
const LS_AUDIT = "serr_audit_logs_v1";

export interface VaultMeta {
  salt: string;
  verifier: { ciphertext: string; iv: string };
  autoLockMinutes: number;
  mode: "demo" | "supabase";
  email: string;
}

export function loadVaultMeta(): VaultMeta | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(LS_VAULT_META);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as VaultMeta;
  } catch {
    return null;
  }
}

export function saveVaultMeta(meta: VaultMeta): void {
  localStorage.setItem(LS_VAULT_META, JSON.stringify(meta));
}

export function clearLocalVault(): void {
  localStorage.removeItem(LS_VAULT_META);
  localStorage.removeItem(LS_CLIENTS);
  localStorage.removeItem(LS_SESSIONS);
  localStorage.removeItem(LS_NOTES);
  localStorage.removeItem(LS_AUDIT);
}

export async function initializeVaultAndSeed(
  passphrase: string,
  email: string,
  mode: "demo" | "supabase",
  autoLockMinutes = 5,
  forceResetIfDemoMismatch = false
): Promise<{ key: CryptoKey; meta: VaultMeta }> {
  const cleanPass = normalizeDigits(passphrase.trim());
  const existing = loadVaultMeta();
  if (existing && existing.email === email && existing.mode === mode) {
    const key = await deriveAesKey(cleanPass, existing.salt);
    const valid = await verifyVaultKey(existing.verifier, key);
    if (valid) {
      return { key, meta: existing };
    }
    if (!forceResetIfDemoMismatch || mode !== "demo") {
      throw new Error("پین‌کد یا کلید رمزنگاری نادرست است.");
    }
    // User clicked quick demo login after changing PIN; reset local demo cleanly
    clearLocalVault();
  } else if (existing && mode === "demo") {
    // Switching demo email: clear old encrypted notes so they don't fail decryption
    clearLocalVault();
  }

  const salt = generateRandomSalt();
  const key = await deriveAesKey(cleanPass, salt);
  const verifier = await createVaultVerifier(key);
  const meta: VaultMeta = {
    salt,
    verifier,
    autoLockMinutes,
    mode,
    email,
  };
  saveVaultMeta(meta);

  if (mode === "demo") {
    const existingClients = localStorage.getItem(LS_CLIENTS);
    if (!existingClients) {
      await seedDemoData(key);
    }
  }

  return { key, meta };
}

export async function unlockVaultWithPin(
  passphrase: string
): Promise<{ key: CryptoKey; meta: VaultMeta }> {
  const cleanPass = normalizeDigits(passphrase.trim());
  const meta = loadVaultMeta();
  if (!meta) {
    throw new Error("اطلاعات نشست یافت نشد. لطفاً مجدداً وارد شوید.");
  }
  const key = await deriveAesKey(cleanPass, meta.salt);
  const valid = await verifyVaultKey(meta.verifier, key);
  if (!valid) {
    throw new Error("پین‌کد یا رمز عبور نادرست است.");
  }
  return { key, meta };
}

export async function seedDemoData(key: CryptoKey): Promise<void> {
  const sessions: ClinicalSession[] = [];
  const notes: EncryptedClinicalNote[] = [];

  for (const item of MOCK_SESSIONS_SEED) {
    sessions.push(item.session);
    const { ciphertext, iv } = await encryptJson(item.payload, key);
    notes.push({
      id: `note-${item.session.id}`,
      session_id: item.session.id,
      client_code: item.session.client_code,
      note_format: item.payload.format,
      ciphertext,
      iv,
      encryption_version: "AES-GCM-256-v1",
      created_at: item.session.created_at,
    });
  }

  const initialLogs: AuditLogEntry[] = [
    {
      id: `audit-${Date.now()}`,
      action: "VAULT_INITIALIZED",
      entity_type: "system",
      entity_ref: "DEMO_SEED_3_CLIENTS",
      created_at: new Date().toISOString(),
    },
  ];

  localStorage.setItem(LS_CLIENTS, JSON.stringify(MOCK_CLIENTS));
  localStorage.setItem(LS_SESSIONS, JSON.stringify(sessions));
  localStorage.setItem(LS_NOTES, JSON.stringify(notes));
  localStorage.setItem(LS_AUDIT, JSON.stringify(initialLogs));
}

export async function fetchAllData(
  mode: "demo" | "supabase",
  key: CryptoKey
): Promise<{
  clients: ClientIdentity[];
  sessionsWithNotes: SessionWithNote[];
  auditLogs: AuditLogEntry[];
}> {
  let clients: ClientIdentity[] = [];
  let sessions: ClinicalSession[] = [];
  let notes: EncryptedClinicalNote[] = [];
  let auditLogs: AuditLogEntry[] = [];

  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new Error("پیکربندی Supabase یافت نشد.");
    }
    const [cRes, sRes, nRes, aRes] = await Promise.all([
      supabase
        .from("clients_identity")
        .select("*")
        .order("created_at", { ascending: true }),
      supabase
        .from("sessions")
        .select("*")
        .order("session_date", { ascending: false }),
      supabase.from("clinical_notes").select("*"),
      supabase
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    if (cRes.error) throw cRes.error;
    if (sRes.error) throw sRes.error;
    if (nRes.error) throw nRes.error;

    clients = (cRes.data ?? []) as ClientIdentity[];
    sessions = (sRes.data ?? []) as ClinicalSession[];
    notes = (nRes.data ?? []) as EncryptedClinicalNote[];
    auditLogs = (aRes.data ?? []) as AuditLogEntry[];
  } else {
    clients = JSON.parse(localStorage.getItem(LS_CLIENTS) || "[]");
    sessions = JSON.parse(localStorage.getItem(LS_SESSIONS) || "[]");
    notes = JSON.parse(localStorage.getItem(LS_NOTES) || "[]");
    auditLogs = JSON.parse(localStorage.getItem(LS_AUDIT) || "[]");
  }

  const noteMap = new Map(notes.map((n) => [n.session_id, n]));
  const sessionsWithNotes: SessionWithNote[] = await Promise.all(
    sessions
      .sort(
        (a, b) =>
          new Date(b.session_date).getTime() -
          new Date(a.session_date).getTime()
      )
      .map(async (session) => {
        const encryptedNote = noteMap.get(session.id) ?? {
          id: `missing-${session.id}`,
          session_id: session.id,
          client_code: session.client_code,
          note_format: "free" as const,
          ciphertext: "",
          iv: "",
          encryption_version: "AES-GCM-256-v1",
          created_at: session.created_at,
        };

        if (!encryptedNote.ciphertext) {
          return { session, encryptedNote, decryptionError: true };
        }

        try {
          const decrypted = await decryptJson<DecryptedNotePayload>(
            encryptedNote.ciphertext,
            encryptedNote.iv,
            key
          );
          return { session, encryptedNote, decrypted };
        } catch {
          return { session, encryptedNote, decryptionError: true };
        }
      })
  );

  return { clients, sessionsWithNotes, auditLogs };
}

export async function addClientRecord(
  mode: "demo" | "supabase",
  client: Omit<ClientIdentity, "id" | "created_at">
): Promise<ClientIdentity> {
  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase در دسترس نیست.");
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("کاربر وارد نشده است.");

    const { data, error } = await supabase
      .from("clients_identity")
      .insert({ ...client, user_id: user.id })
      .select()
      .single();
    if (error) throw error;

    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: "CLIENT_CREATED",
      entity_type: "clients_identity",
      entity_ref: client.client_code,
    });
    return data as ClientIdentity;
  }

  const created: ClientIdentity = {
    ...client,
    id: `client-${crypto.randomUUID()}`,
    created_at: new Date().toISOString(),
  };
  const existing: ClientIdentity[] = JSON.parse(
    localStorage.getItem(LS_CLIENTS) || "[]"
  );
  localStorage.setItem(LS_CLIENTS, JSON.stringify([...existing, created]));
  appendLocalAudit("CLIENT_CREATED", "clients_identity", created.client_code);
  return created;
}

export async function updateClientStatus(
  mode: "demo" | "supabase",
  clientId: string,
  clientCode: string,
  status: ClientIdentity["status"]
): Promise<void> {
  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase در دسترس نیست.");
    const { error } = await supabase
      .from("clients_identity")
      .update({ status })
      .eq("id", clientId);
    if (error) throw error;
    return;
  }

  const existing: ClientIdentity[] = JSON.parse(
    localStorage.getItem(LS_CLIENTS) || "[]"
  );
  const updated = existing.map((c) =>
    c.id === clientId ? { ...c, status } : c
  );
  localStorage.setItem(LS_CLIENTS, JSON.stringify(updated));
  appendLocalAudit("CLIENT_STATUS_UPDATED", "clients_identity", clientCode);
}

export async function updateClientRecord(
  mode: "demo" | "supabase",
  clientId: string,
  clientCode: string,
  updates: Partial<
    Pick<
      ClientIdentity,
      "full_name" | "phone" | "birth_date" | "status" | "treatment_goals"
    >
  >
): Promise<void> {
  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase در دسترس نیست.");
    const { error } = await supabase
      .from("clients_identity")
      .update(updates)
      .eq("id", clientId);
    if (error) throw error;
    return;
  }

  const existing: ClientIdentity[] = JSON.parse(
    localStorage.getItem(LS_CLIENTS) || "[]"
  );
  const updated = existing.map((c) =>
    c.id === clientId ? { ...c, ...updates } : c
  );
  localStorage.setItem(LS_CLIENTS, JSON.stringify(updated));
  appendLocalAudit("CLIENT_UPDATED", "clients_identity", clientCode);
}

export async function deleteClientRecord(
  mode: "demo" | "supabase",
  clientId: string,
  clientCode: string
): Promise<void> {
  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase در دسترس نیست.");
    const { error } = await supabase
      .from("clients_identity")
      .delete()
      .eq("id", clientId);
    if (error) throw error;
    return;
  }

  const existingClients: ClientIdentity[] = JSON.parse(
    localStorage.getItem(LS_CLIENTS) || "[]"
  );
  const existingSessions: ClinicalSession[] = JSON.parse(
    localStorage.getItem(LS_SESSIONS) || "[]"
  );
  const existingNotes: EncryptedClinicalNote[] = JSON.parse(
    localStorage.getItem(LS_NOTES) || "[]"
  );

  localStorage.setItem(
    LS_CLIENTS,
    JSON.stringify(existingClients.filter((c) => c.id !== clientId))
  );
  localStorage.setItem(
    LS_SESSIONS,
    JSON.stringify(
      existingSessions.filter((s) => s.client_code !== clientCode)
    )
  );
  localStorage.setItem(
    LS_NOTES,
    JSON.stringify(existingNotes.filter((n) => n.client_code !== clientCode))
  );
  appendLocalAudit("CLIENT_DELETED", "clients_identity", clientCode);
}

export async function saveSessionWithEncryptedNote(
  mode: "demo" | "supabase",
  key: CryptoKey,
  sessionInput: Omit<ClinicalSession, "id" | "created_at">,
  notePayload: DecryptedNotePayload
): Promise<SessionWithNote> {
  // Encrypt clinical note client-side BEFORE it ever leaves the browser
  const { ciphertext, iv } = await encryptJson(notePayload, key);

  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase در دسترس نیست.");
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("کاربر وارد نشده است.");

    const { data: sData, error: sErr } = await supabase
      .from("sessions")
      .insert({ ...sessionInput, user_id: user.id })
      .select()
      .single();
    if (sErr) throw sErr;

    const session = sData as ClinicalSession;

    const { data: nData, error: nErr } = await supabase
      .from("clinical_notes")
      .insert({
        user_id: user.id,
        session_id: session.id,
        client_code: session.client_code,
        note_format: notePayload.format,
        ciphertext,
        iv,
        encryption_version: "AES-GCM-256-v1",
      })
      .select()
      .single();
    if (nErr) throw nErr;

    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: "CLINICAL_NOTE_ENCRYPTED_SAVED",
      entity_type: "clinical_notes",
      entity_ref: session.client_code,
    });

    return {
      session,
      encryptedNote: nData as EncryptedClinicalNote,
      decrypted: notePayload,
    };
  }

  const nowIso = new Date().toISOString();
  const session: ClinicalSession = {
    ...sessionInput,
    id: `sess-${crypto.randomUUID()}`,
    created_at: nowIso,
  };
  const encryptedNote: EncryptedClinicalNote = {
    id: `note-${crypto.randomUUID()}`,
    session_id: session.id,
    client_code: session.client_code,
    note_format: notePayload.format,
    ciphertext,
    iv,
    encryption_version: "AES-GCM-256-v1",
    created_at: nowIso,
  };

  const existingSessions: ClinicalSession[] = JSON.parse(
    localStorage.getItem(LS_SESSIONS) || "[]"
  );
  const existingNotes: EncryptedClinicalNote[] = JSON.parse(
    localStorage.getItem(LS_NOTES) || "[]"
  );

  localStorage.setItem(
    LS_SESSIONS,
    JSON.stringify([session, ...existingSessions])
  );
  localStorage.setItem(
    LS_NOTES,
    JSON.stringify([encryptedNote, ...existingNotes])
  );
  appendLocalAudit(
    "CLINICAL_NOTE_ENCRYPTED_SAVED",
    "clinical_notes",
    session.client_code
  );

  return { session, encryptedNote, decrypted: notePayload };
}

export async function updateSessionWithEncryptedNote(
  mode: "demo" | "supabase",
  key: CryptoKey,
  sessionId: string,
  sessionUpdates: Partial<
    Pick<
      ClinicalSession,
      | "client_code"
      | "session_number"
      | "session_date"
      | "session_time"
      | "timezone_label"
      | "session_status"
      | "session_type"
      | "summary_tags"
    >
  >,
  notePayload: DecryptedNotePayload
): Promise<void> {
  const { ciphertext, iv } = await encryptJson(notePayload, key);

  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase در دسترس نیست.");

    const { error: sErr } = await supabase
      .from("sessions")
      .update(sessionUpdates)
      .eq("id", sessionId);
    if (sErr) throw sErr;

    const { error: nErr } = await supabase
      .from("clinical_notes")
      .update({
        note_format: notePayload.format,
        ciphertext,
        iv,
      })
      .eq("session_id", sessionId);
    if (nErr) throw nErr;
    return;
  }

  const existingSessions: ClinicalSession[] = JSON.parse(
    localStorage.getItem(LS_SESSIONS) || "[]"
  );
  const existingNotes: EncryptedClinicalNote[] = JSON.parse(
    localStorage.getItem(LS_NOTES) || "[]"
  );

  localStorage.setItem(
    LS_SESSIONS,
    JSON.stringify(
      existingSessions.map((s) =>
        s.id === sessionId ? { ...s, ...sessionUpdates } : s
      )
    )
  );
  localStorage.setItem(
    LS_NOTES,
    JSON.stringify(
      existingNotes.map((n) =>
        n.session_id === sessionId
          ? { ...n, note_format: notePayload.format, ciphertext, iv }
          : n
      )
    )
  );
  appendLocalAudit(
    "CLINICAL_NOTE_UPDATED",
    "clinical_notes",
    sessionUpdates.client_code
  );
}

export async function deleteSessionAndNote(
  mode: "demo" | "supabase",
  sessionId: string,
  clientCode: string
): Promise<void> {
  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase در دسترس نیست.");
    const { error } = await supabase
      .from("sessions")
      .delete()
      .eq("id", sessionId);
    if (error) throw error;
    return;
  }

  const existingSessions: ClinicalSession[] = JSON.parse(
    localStorage.getItem(LS_SESSIONS) || "[]"
  );
  const existingNotes: EncryptedClinicalNote[] = JSON.parse(
    localStorage.getItem(LS_NOTES) || "[]"
  );

  localStorage.setItem(
    LS_SESSIONS,
    JSON.stringify(existingSessions.filter((s) => s.id !== sessionId))
  );
  localStorage.setItem(
    LS_NOTES,
    JSON.stringify(existingNotes.filter((n) => n.session_id !== sessionId))
  );
  appendLocalAudit("CLINICAL_NOTE_DELETED", "clinical_notes", clientCode);
}

export async function changeVaultPinAndReencrypt(
  mode: "demo" | "supabase",
  currentPin: string,
  newPin: string,
  sessionsWithNotes: SessionWithNote[]
): Promise<{ key: CryptoKey; meta: VaultMeta }> {
  const cleanCurrent = normalizeDigits(currentPin.trim());
  const cleanNew = normalizeDigits(newPin.trim());
  const currentMeta = loadVaultMeta();
  if (!currentMeta) {
    throw new Error("اطلاعات نشست یافت نشد.");
  }

  const oldKey = await deriveAesKey(cleanCurrent, currentMeta.salt);
  const valid = await verifyVaultKey(currentMeta.verifier, oldKey);
  if (!valid) {
    throw new Error("پین‌کد فعلی نادرست است.");
  }

  const newSalt = generateRandomSalt();
  const newKey = await deriveAesKey(cleanNew, newSalt);
  const newVerifier = await createVaultVerifier(newKey);

  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase در دسترس نیست.");

    for (const item of sessionsWithNotes) {
      if (!item.decrypted) continue;
      const { ciphertext, iv } = await encryptJson(item.decrypted, newKey);
      const { error } = await supabase
        .from("clinical_notes")
        .update({ ciphertext, iv })
        .eq("session_id", item.session.id);
      if (error) throw error;
    }
  } else {
    const updatedNotes: EncryptedClinicalNote[] = [];
    for (const item of sessionsWithNotes) {
      if (!item.decrypted) {
        updatedNotes.push(item.encryptedNote);
        continue;
      }
      const { ciphertext, iv } = await encryptJson(item.decrypted, newKey);
      updatedNotes.push({
        ...item.encryptedNote,
        ciphertext,
        iv,
      });
    }
    localStorage.setItem(LS_NOTES, JSON.stringify(updatedNotes));
    appendLocalAudit(
      "VAULT_PIN_CHANGED_REENCRYPTED",
      "system",
      `${updatedNotes.length}_NOTES`
    );
  }

  const newMeta: VaultMeta = {
    ...currentMeta,
    salt: newSalt,
    verifier: newVerifier,
  };
  saveVaultMeta(newMeta);
  return { key: newKey, meta: newMeta };
}

export async function restoreFromDecryptedBackup(
  mode: "demo" | "supabase",
  key: CryptoKey,
  backupData: {
    clients: ClientIdentity[];
    sessions: Array<{
      session: ClinicalSession;
      payload: DecryptedNotePayload;
    }>;
  }
): Promise<void> {
  if (mode === "demo") {
    const sessions: ClinicalSession[] = [];
    const notes: EncryptedClinicalNote[] = [];

    for (const item of backupData.sessions) {
      sessions.push(item.session);
      const { ciphertext, iv } = await encryptJson(item.payload, key);
      notes.push({
        id: `note-${item.session.id}`,
        session_id: item.session.id,
        client_code: item.session.client_code,
        note_format: item.payload.format,
        ciphertext,
        iv,
        encryption_version: "AES-GCM-256-v1",
        created_at: item.session.created_at,
      });
    }

    localStorage.setItem(LS_CLIENTS, JSON.stringify(backupData.clients));
    localStorage.setItem(LS_SESSIONS, JSON.stringify(sessions));
    localStorage.setItem(LS_NOTES, JSON.stringify(notes));
    appendLocalAudit(
      "BACKUP_RESTORED",
      "system",
      `${backupData.clients.length}_CLIENTS`
    );
    return;
  }

  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase در دسترس نیست.");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("کاربر وارد نشده است.");

  for (const client of backupData.clients) {
    await supabase.from("clients_identity").upsert(
      {
        user_id: user.id,
        client_code: client.client_code,
        full_name: client.full_name,
        phone: client.phone,
        birth_date: client.birth_date,
        status: client.status,
        treatment_goals: client.treatment_goals ?? null,
      },
      { onConflict: "user_id,client_code" }
    );
  }

  for (const item of backupData.sessions) {
    await saveSessionWithEncryptedNote(
      "supabase",
      key,
      {
        client_code: item.session.client_code,
        session_number: item.session.session_number,
        session_date: item.session.session_date,
        session_time: item.session.session_time,
        timezone_label: item.session.timezone_label,
        session_status: item.session.session_status,
        session_type: item.session.session_type,
        summary_tags: item.session.summary_tags,
      },
      item.payload
    );
  }
}

function appendLocalAudit(
  action: string,
  entity_type: string,
  entity_ref?: string
): void {
  const existing: AuditLogEntry[] = JSON.parse(
    localStorage.getItem(LS_AUDIT) || "[]"
  );
  const entry: AuditLogEntry = {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action,
    entity_type,
    entity_ref,
    created_at: new Date().toISOString(),
  };
  localStorage.setItem(
    LS_AUDIT,
    JSON.stringify([entry, ...existing].slice(0, 50))
  );
}
