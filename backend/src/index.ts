// backend/src/index.ts
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import crypto from 'crypto';

const app = express();
const PORT = process.env.PORT || 3000;
const TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

const TOKEN_SECRET =
  process.env.AUTH_TOKEN_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

if (!process.env.AUTH_TOKEN_SECRET) {
  console.warn(
    '[auth] AUTH_TOKEN_SECRET is not set; using an ephemeral random secret for this process.'
  );
}

const allowedOrigins: (string | RegExp)[] = [
  'http://localhost:8100',
  'http://localhost:4200',
  /^https:\/\/frontend(-[a-z0-9-]+)?\.vercel\.app$/,
];

if (process.env.FRONTEND_URL) {
  // Remove any accidental trailing slash and add to the allowed list
  allowedOrigins.push(process.env.FRONTEND_URL.trim().replace(/\/$/, ''));
}

app.use(
  cors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json());

// Types matching your Angular models
type TaskStatus = 'pending' | 'in-progress' | 'completed';

interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
}

interface AuthUser {
  id: string;
  name: string;
  email: string;
}

interface StoredUser extends AuthUser {
  passwordSalt: string;
  passwordHash: string;
}

interface TokenPayload {
  sub: string;
  email: string;
  name: string;
  jti: string;
  iat: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  tokenPayload?: TokenPayload;
}


// Password hashing helpers (scrypt + per-user random salt)
function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}

// Lightweight HMAC-SHA256 bearer token helpers (JWT-like format)
function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function signToken(user: AuthUser): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + TOKEN_TTL_MS;
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    jti: crypto.randomUUID(),
    iat: now,
    exp: expiresAt,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(`${header}.${encodedPayload}`)
    .digest('base64url');

  return { token: `${header}.${encodedPayload}.${signature}`, expiresAt };
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [header, encodedPayload, signature] = parts;
  if (!header || !encodedPayload || !signature) {
    return null;
  }

  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(`${header}.${encodedPayload}`)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(encodedPayload)) as TokenPayload;
    if (!payload.sub || !payload.jti || typeof payload.exp !== 'number') {
      return null;
    }
    if (payload.exp <= Date.now()) {
      return null;
    }
    if (revokedTokenIds.has(payload.jti)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

// In-memory mock user store & revoked token set
const users: StoredUser[] = [];
const revokedTokenIds = new Set<string>();

// Optional dev user seeded strictly from environment variables (no hardcoded credentials)
if (process.env.DEV_USER_EMAIL && process.env.DEV_USER_PASSWORD) {
  const email = process.env.DEV_USER_EMAIL.trim().toLowerCase();
  const name = process.env.DEV_USER_NAME?.trim() || 'Dev User';
  const { salt, hash } = hashPassword(process.env.DEV_USER_PASSWORD);
  users.push({
    id: crypto.randomUUID(),
    name,
    email,
    passwordSalt: salt,
    passwordHash: hash,
  });
}

function toPublicUser(user: StoredUser): AuthUser {
  return { id: user.id, name: user.name, email: user.email };
}

// Authorization middleware for protected routes
function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Authentication required' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ message: 'Invalid or expired token' });
    return;
  }

  req.user = {
    id: payload.sub,
    email: payload.email,
    name: payload.name,
  };
  req.tokenPayload = payload;
  next();
}

// In-memory mock database
let tasks: Task[] = [
  { id: '101', title: 'Task1', description: 'task1', status: 'in-progress' },
  { id: '102', title: 'Task2', description: 'task2', status: 'completed' },
  { id: '103', title: 'Task3', description: 'task3', status: 'pending' },
];

// Health check
app.get('/api/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Auth endpoints
app.post('/api/auth/register', (req: Request, res: Response) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name || !email || !email.includes('@')) {
    return res.status(400).json({ message: 'Valid name and email are required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters' });
  }
  if (users.some((u) => u.email === email)) {
    return res.status(409).json({ message: 'An account with this email already exists' });
  }

  const { salt, hash } = hashPassword(password);
  const newUser: StoredUser = {
    id: crypto.randomUUID(),
    name,
    email,
    passwordSalt: salt,
    passwordHash: hash,
  };
  users.push(newUser);

  const publicUser = toPublicUser(newUser);
  const { token, expiresAt } = signToken(publicUser);
  return res.status(201).json({ token, expiresAt, user: publicUser });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  const found = users.find((u) => u.email === email);
  if (!found || !verifyPassword(password, found.passwordSalt, found.passwordHash)) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  const publicUser = toPublicUser(found);
  const { token, expiresAt } = signToken(publicUser);
  return res.json({ token, expiresAt, user: publicUser });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.tokenPayload?.jti) {
    revokedTokenIds.add(req.tokenPayload.jti);
  }
  res.status(204).send();
});

// Protected Task routes
// GET all tasks
app.get('/api/tasks', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json(tasks);
});

// GET single task by ID
app.get('/api/tasks/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const task = tasks.find((t) => t.id === req.params.id);
  if (!task) {
    return res.status(404).json({ message: 'Task not found' });
  }
  res.json(task);
});

// POST create a new task
app.post('/api/tasks', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const newTask: Task = {
    id: crypto.randomUUID(),
    title: req.body.title,
    description: req.body.description || '',
    status: req.body.status || 'pending',
  };
  tasks = [newTask, ...tasks];
  res.status(201).json(newTask);
});

// PATCH update a task (handles both full updates and status-only updates)
app.patch('/api/tasks/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const index = tasks.findIndex((t) => t.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ message: 'Task not found' });
  }
  const existing = tasks[index];
  if (!existing) {
    return res.status(404).json({ message: 'Task not found' });
  }
  tasks[index] = {
    ...existing,
    ...(req.body.title !== undefined ? { title: req.body.title } : {}),
    ...(req.body.description !== undefined ? { description: req.body.description } : {}),
    ...(req.body.status !== undefined ? { status: req.body.status } : {}),
  };
  res.json(tasks[index]);
});

// DELETE a task
app.delete('/api/tasks/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const initialLength = tasks.length;
  tasks = tasks.filter((t) => t.id !== req.params.id);
  if (tasks.length === initialLength) {
    return res.status(404).json({ message: 'Task not found' });
  }
  res.status(204).send();
});


app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
