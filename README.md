# 20-Day Ionic Development Intern Training Plan

## Day-1
initial setup is done, versions of dependencies used:
- Node.js v26.12.1
- npm 12.2.1
- TypeScript ~6.0.0
- Angular 22.2.3
- Ionic ^9.0.0

> have to finalize versions of Node.js LTS, Ionic CLI, Angular, Capacitor, Android Studio/SDK, Java/JDK and Gradle

### Running setup for development
1. git clone the repository and move into project directory
```bash
$ git clone https://github.com/NegativeZ3r0/ionic-task-app.git
$ cd ionic-task-app/
```

2. install project dependecies
```bash
$ npm ci
```

3. start development server
```bash
$ npx run dev
```

## Day-2
Created a home screen with a list of packages and version chips.

## Day-3
Created ToDo list
- mock tasks data provided by an anguler service from `services/tasks`
- added list filter component using `ion-segment`
- type model defined in task-item component in `components/task-item`

## Day-4
Created list, detail, and settings pages with navigation.
- added task details page (`pages/task-details`)
- added settings page with dark mode toggle (`pages/settings`)

## Day-5
added features to add, edit and delete tasks
- added component `compoenents/task-form`
- added edit button on task details page
- added button to create and delete tasks on home page

## Day-6
- code refactor, changed project name and project structure (monorepo)
- added backend (`backend/src/index.ts`)
- deploying on vercel and render

## Day-7
Implemented authentication, bearer-token authorization, and guarded navigation across the backend and Ionic Angular frontend.

### What Was Added
- **Backend (`backend/src/index.ts`, `backend/.env.example`)**
  - Added `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, and `/api/auth/logout` endpoints.
  - Hashed passwords with Node's `crypto.scryptSync` + per-user random salt and verified with `crypto.timingSafeEqual`.
  - Signed stateless HMAC-SHA256 bearer tokens using `AUTH_TOKEN_SECRET` from environment variables (or an ephemeral random secret in local development — **no secrets are stored in source**).
  - Protected all `/api/tasks` and `/api/tasks/:id` routes with `requireAuth` middleware and server-side token revocation on logout.
  - Added `backend/.env.example` for optional `AUTH_TOKEN_SECRET` and `DEV_USER_*` local dev configuration (`.env` remains gitignored).
- **Frontend (`frontend/src/app/`)**
  - Added `models/auth.model.ts` and `services/auth.ts` (`AuthService`) using Angular Signals and `sessionStorage` with client-side expiry checks.
  - Added functional HTTP interceptor (`interceptors/auth.interceptor.ts`) registered in `main.ts` to attach `Authorization: Bearer <token>` and clear expired sessions on `401` responses.
  - Added functional route guards (`guards/auth.guard.ts`: `authGuard` and `guestGuard`) and guarded `/home`, `/task-details/:id`, and `/settings` in `app.routes.ts`.
  - Created `pages/login` (`LoginPage`) with Sign In / Register modes, reactive form validation, password visibility toggle, loading state, and accessible error/session-expired banners.
  - Added Sign Out confirmation UX in both `HomePage` and `SettingsPage`, plus automatic task state cleanup on logout.
  - Added unit tests for `AuthService`, `authGuard`/`guestGuard`, `authInterceptor`, and `LoginPage`.

### Auth Flow Diagram
```mermaid
sequenceDiagram
    actor User
    participant Guard as authGuard / guestGuard
    participant Login as LoginPage
    participant Auth as AuthService (sessionStorage)
    participant Inter as authInterceptor
    participant API as Express Backend (/api)

    User->>Guard: Navigate to /home (unauthenticated)
    Guard-->>User: Redirect to /login?returnUrl=/home

    User->>Login: Submit Sign In or Register form
    Login->>Auth: login() / register()
    Auth->>API: POST /api/auth/login (or /register)
    API-->>Auth: 200/201 { token, expiresAt, user }
    Auth->>Auth: Store session in Signals + sessionStorage
    Login-->>User: Navigate to returnUrl (/home)

    User->>Inter: Load or mutate tasks
    Inter->>API: Request + Authorization: Bearer <token>
    alt Valid token
        API-->>Inter: 200/201/204 Task data
    else Missing, expired, or revoked token
        API-->>Inter: 401 Unauthorized
        Inter->>Auth: clearSession()
        Inter-->>User: Redirect to /login?reason=session-expired
    end

    User->>Auth: Click Sign Out (confirmed)
    Auth->>API: POST /api/auth/logout (revokes token jti)
    Auth->>Auth: Clear Signals, sessionStorage & cached tasks
    Auth-->>User: Redirect to /login
```

### Protected-Screen Behavior
| Route | Guard | Unauthenticated Behavior | Authenticated Behavior |
| :--- | :--- | :--- | :--- |
| `/login` | `guestGuard` | Renders Sign In / Register screen | Redirects to `/home` |
| `/home` | `authGuard` | Redirects to `/login?returnUrl=/home` | Loads and displays tasks from protected `/api/tasks` |
| `/task-details/:id` | `authGuard` | Redirects to `/login?returnUrl=/task-details/:id` | Displays task details and allows edit/delete |
| `/settings` | `authGuard` | Redirects to `/login?returnUrl=/settings` | Displays Dark Mode toggle, signed-in user info, and Sign Out |
| `/**` | Redirect | Redirects to `/home` → `/login` | Redirects to `/home` |

### Token Storage Trade-offs (OWASP MASVS)
| Storage Mechanism | Persistence | XSS Exposure | Best Use Case |
| :--- | :--- | :--- | :--- |
| **In-memory only (Signals)** | Cleared on page reload | Lowest (no Web Storage) | Highest security when paired with HttpOnly refresh cookies |
| **`sessionStorage` (used for Day 7 web dev)** | Survives in-tab refresh; cleared when tab closes | Exposed to same-origin XSS | Balanced dev UX with narrower lifetime than `localStorage` |
| **`localStorage`** | Persists across browser restarts indefinitely | Exposed to same-origin XSS | Non-sensitive preferences only (e.g., Dark Mode) |
| **Native Keychain / Keystore (Capacitor secure plugin)** | Persists securely across app launches | Hardware-backed OS isolation | Recommended production approach for iOS/Android native builds |
