// auth.model.ts
export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  expiresAt: number;
  user: AuthUser;
}

export interface StoredSession {
  token: string;
  expiresAt: number;
  user: AuthUser;
}
