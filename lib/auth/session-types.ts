// Database row shape returned from `auth_sessions` queries.
export interface AuthSessionRow {
  id: string;
  user_id: string;
  refresh_token_hash: string;
  token_family_id: string;
  replaced_by_session_id: string | null;
  user_agent: string | null;
  ip_address: string | null;
  remember_session: boolean;
  created_at: string;
  last_used_at: string;
  expires_at: string;
  revoked_at: string | null;
  revoked_reason: string | null;
}

// Input required to create the first persistent session row at login or signup time.
export interface CreateAuthSessionInput {
  sessionId: string;
  userId: string;
  refreshTokenHash: string;
  expiresAt: Date;
  rememberSession: boolean;
  tokenFamilyId?: string;
  userAgent?: string | null;
  ipAddress?: string | null;
}

// Input for refresh rotation when a new refresh secret replaces the current one in place.
export interface RotateAuthSessionInput {
  sessionId: string;
  refreshTokenHash: string;
  expiresAt: Date;
}

// Input for single-session revocation operations such as logout or subject-mismatch handling.
export interface RevokeAuthSessionInput {
  sessionId: string;
  reason: string;
}
