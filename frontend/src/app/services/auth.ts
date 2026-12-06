// auth.service.ts
import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { type Observable, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import type {
  AuthResponse,
  AuthUser,
  LoginCredentials,
  RegisterPayload,
  StoredSession,
} from '../models/auth.model';


@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly apiUrl = `${environment.apiUrl}/api/auth`;
  private readonly storageKey = 'ionic-task-app.session';

  private readonly _user = signal<AuthUser | null>(null);
  private readonly _token = signal<string | null>(null);
  private readonly _expiresAt = signal<number>(0);

  readonly currentUser = this._user.asReadonly();
  readonly isAuthenticated = computed(
    () => this._token() !== null && this._expiresAt() > Date.now()
  );

  constructor() {
    this.restoreSession();
  }

  login(credentials: LoginCredentials): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.apiUrl}/login`, credentials)
      .pipe(tap((response) => this.persistSession(response)));
  }

  register(payload: RegisterPayload): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.apiUrl}/register`, payload)
      .pipe(tap((response) => this.persistSession(response)));
  }

  getToken(): string | null {
    const token = this._token();
    const expiresAt = this._expiresAt();

    if (!token || expiresAt <= Date.now()) {
      if (token) {
        this.clearSession();
      }
      return null;
    }

    return token;
  }

  logout(): void {
    const token = this.getToken();
    if (token) {
      // Best-effort server-side token revocation; local state is cleared immediately.
      this.http.post<void>(`${this.apiUrl}/logout`, {}).subscribe({
        error: () => undefined,
      });
    }

    this.clearSession();
    void this.router.navigateByUrl('/login', { replaceUrl: true });
  }

  clearSession(): void {
    this._token.set(null);
    this._user.set(null);
    this._expiresAt.set(0);

    try {
      sessionStorage.removeItem(this.storageKey);
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }

  private persistSession(response: AuthResponse): void {
    const session: StoredSession = {
      token: response.token,
      expiresAt: response.expiresAt,
      user: response.user,
    };

    this._token.set(session.token);
    this._user.set(session.user);
    this._expiresAt.set(session.expiresAt);

    try {
      sessionStorage.setItem(this.storageKey, JSON.stringify(session));
    } catch {
      // In-memory signals remain active even if Web Storage is unavailable
    }
  }

  private restoreSession(): void {
    try {
      const raw = sessionStorage.getItem(this.storageKey);
      if (!raw) {
        return;
      }

      const parsed = JSON.parse(raw) as Partial<StoredSession>;
      if (
        typeof parsed.token === 'string' &&
        typeof parsed.expiresAt === 'number' &&
        parsed.expiresAt > Date.now() &&
        parsed.user &&
        typeof parsed.user.id === 'string' &&
        typeof parsed.user.email === 'string' &&
        typeof parsed.user.name === 'string'
      ) {
        this._token.set(parsed.token);
        this._expiresAt.set(parsed.expiresAt);
        this._user.set(parsed.user);
      } else {
        sessionStorage.removeItem(this.storageKey);
      }
    } catch {
      this.clearSession();
    }
  }
}
