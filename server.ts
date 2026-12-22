import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import dotenv from 'dotenv';
import express, {type NextFunction, type Request, type Response} from 'express';
import type {
  CustomerSummary,
  DomainConfig,
  OwnerOverviewStats,
  PortalContext,
  PortalMode,
  RequestPriority,
  RequestReply,
  RequestStatus,
  ServiceCategory,
  ServiceRequest,
} from './src/types/portal.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 3000);

const VALID_STATUSES: ReadonlySet<RequestStatus> = new Set([
  'Open',
  'In Progress',
  'Waiting',
  'Resolved',
]);
const VALID_PRIORITIES: ReadonlySet<RequestPriority> = new Set([
  'Standard',
  'Priority',
  'Urgent',
]);
const VALID_CATEGORIES: ReadonlySet<ServiceCategory> = new Set([
  'Account & Access',
  'Billing & Invoices',
  'Technical Support',
  'Onboarding & Setup',
]);

const DEFAULT_OWNER_NAME = 'Operations Lead';
const DEFAULT_OWNER_EMAIL = 'owner@porto-1.ai.studio';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 10;

// In-memory domain configuration initialized from environment variables
const domainConfig: DomainConfig = {
  customerDomain: normalizeDomain(process.env.CUSTOMER_DOMAIN || 'porto-1.ai.studio'),
  ownerDomain: normalizeDomain(process.env.OWNER_DOMAIN || 'owner.porto-1.ai.studio'),
  previewSwitchEnabled: process.env.PORTAL_ALLOW_PREVIEW_SWITCH !== 'false',
};

// In-memory credential hash for first-run setup when OWNER_PASSCODE is unset
let claimedPasswordHash: string | null = null;
const envPasscode = (process.env.OWNER_PASSCODE || '').trim();
const envPasscodeHash = envPasscode ? hashSecret(envPasscode) : null;

interface OwnerSession {
  tokenHash: string;
  createdAt: number;
  expiresAt: number;
  email: string;
}

const activeSessions = new Map<string, OwnerSession>();
const failedLoginAttempts = new Map<string, {count: number; resetAt: number}>();

// Initial operational dataset so both portals work immediately end-to-end
const serviceRequests: ServiceRequest[] = [
  {
    id: 'P1-1042',
    customerName: 'Daniel Mercer',
    customerEmail: 'd.mercer@northbridge-ops.example',
    organization: 'Northbridge Logistics',
    serviceCategory: 'Account & Access',
    priority: 'Priority',
    status: 'Open',
    subject: 'Provision two regional manager accounts',
    description:
      'We opened a second dispatch office this month and need read/write access enabled for two regional managers on our customer service account.',
    assignedTo: 'Claire Bennett',
    createdAt: '2026-12-21T09:15:00.000Z',
    updatedAt: '2026-12-21T14:40:00.000Z',
    replies: [
      {
        id: 'rep-1042-1',
        authorRole: 'owner',
        authorName: 'Claire Bennett',
        message:
          'Received your request. Please confirm the two email addresses and we will finish provisioning today.',
        createdAt: '2026-12-21T14:40:00.000Z',
      },
    ],
  },
  {
    id: 'P1-1043',
    customerName: 'Priya Nair',
    customerEmail: 'priya@solis-studio.example',
    organization: 'Solis Design Studio',
    serviceCategory: 'Billing & Invoices',
    priority: 'Standard',
    status: 'Waiting',
    subject: 'Update VAT number on December invoice',
    description:
      'Our accounting entity changed on December 1. Could you reissue invoice #INV-2026-884 with the updated tax registration number?',
    assignedTo: 'David Morales',
    createdAt: '2026-12-20T16:10:00.000Z',
    updatedAt: '2026-12-21T11:05:00.000Z',
    replies: [
      {
        id: 'rep-1043-1',
        authorRole: 'owner',
        authorName: 'David Morales',
        message:
          'Waiting for the updated PDF billing certificate before issuing the replacement invoice.',
        createdAt: '2026-12-21T11:05:00.000Z',
      },
    ],
  },
  {
    id: 'P1-1044',
    customerName: 'Tomasz Kowalski',
    customerEmail: 'tomasz@kestrel-marine.example',
    organization: 'Kestrel Marine Supply',
    serviceCategory: 'Technical Support',
    priority: 'Urgent',
    status: 'In Progress',
    subject: 'Webhook retries stalling after custom domain change',
    description:
      'After pointing our portal DNS to our new subdomain, outbound status notifications stopped delivering on the customer-facing endpoint.',
    assignedTo: 'Claire Bennett',
    createdAt: '2026-12-22T01:20:00.000Z',
    updatedAt: '2026-12-22T02:55:00.000Z',
    replies: [
      {
        id: 'rep-1044-1',
        authorRole: 'owner',
        authorName: 'Claire Bennett',
        message:
          'Verified the new CNAME record is live. Updating the callback allowlist now and replaying pending deliveries.',
        createdAt: '2026-12-22T02:55:00.000Z',
      },
    ],
  },
  {
    id: 'P1-1045',
    customerName: 'Hannah Sato',
    customerEmail: 'hsato@harborfreight-co.example',
    organization: 'Harbor Co.',
    serviceCategory: 'Onboarding & Setup',
    priority: 'Standard',
    status: 'Resolved',
    subject: 'Configure custom subdomain routing checklist',
    description:
      'Need confirmation on which DNS records separate our customer help center from our internal owner dashboard.',
    assignedTo: 'David Morales',
    createdAt: '2026-12-18T08:00:00.000Z',
    updatedAt: '2026-12-19T13:30:00.000Z',
    replies: [
      {
        id: 'rep-1045-1',
        authorRole: 'owner',
        authorName: 'David Morales',
        message:
          'Both hostnames are mapped and TLS certificates are active. Customer requests remain isolated from owner routes.',
        createdAt: '2026-12-19T13:30:00.000Z',
      },
    ],
  },
  {
    id: 'P1-1046',
    customerName: 'Lucas Ferreira',
    customerEmail: 'lucas@verdea-foods.example',
    organization: 'Verdea Foods',
    serviceCategory: 'Account & Access',
    priority: 'Standard',
    status: 'Open',
    subject: 'Enable audit log export for quarterly review',
    description:
      'Our compliance team asked for a CSV summary of closed service requests from the past 90 days.',
    assignedTo: 'Unassigned',
    createdAt: '2026-12-21T19:45:00.000Z',
    updatedAt: '2026-12-21T19:45:00.000Z',
    replies: [],
  },
];

let nextRequestNumber = 1047;

function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0]
    .replace(/[^a-z0-9.-]/g, '');
}

function isValidDomainName(value: string): boolean {
  if (!value || value.length > 253) return false;
  return /^(localhost|([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,})$/i.test(value);
}

function getRequestHost(req: Request): string {
  const forwarded = req.headers['x-forwarded-host'];
  const rawHost =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]) ||
    req.headers.host ||
    '';
  return normalizeDomain(rawHost);
}

function isPreviewHostname(host: string): boolean {
  if (!host) return true;
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.run.app') ||
    host.endsWith('.local')
  );
}

function detectPortalFromHost(host: string): PortalMode {
  if (!host) return 'customer';
  if (
    host === domainConfig.ownerDomain ||
    host.startsWith('owner.') ||
    host.startsWith('admin.') ||
    host.startsWith('dashboard.')
  ) {
    return 'owner';
  }
  return 'customer';
}

function resolvePortalContext(req: Request): PortalContext {
  const activeHost = getRequestHost(req);
  const detectedPortal = detectPortalFromHost(activeHost);
  const isPreviewHost = isPreviewHostname(activeHost);
  const canSwitchPreview = isPreviewHost && domainConfig.previewSwitchEnabled;

  // Allow explicit portal override ONLY on preview hosts when preview switching is enabled
  const headerOverride = req.headers['x-portal-preview'];
  const queryOverride = typeof req.query.portal === 'string' ? req.query.portal : '';
  const requestedOverride =
    (Array.isArray(headerOverride) ? headerOverride[0] : headerOverride) || queryOverride;

  let portal: PortalMode = detectedPortal;
  if (canSwitchPreview && (requestedOverride === 'owner' || requestedOverride === 'customer')) {
    portal = requestedOverride;
  }

  return {
    portal,
    detectedPortal,
    activeHost: activeHost || 'localhost',
    isPreviewHost,
    canSwitchPreview,
    customerDomain: domainConfig.customerDomain,
    ownerDomain: domainConfig.ownerDomain,
    domainSeparated: !isPreviewHost,
    ownerApiLockedOnHost: !canSwitchPreview && detectedPortal !== 'owner',
  };
}

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(secret, salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function getEffectiveOwnerHash(): string | null {
  return envPasscodeHash || claimedPasswordHash;
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function getClientIpKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0];
  return (raw || req.socket.remoteAddress || 'unknown').trim();
}

function isRateLimited(ipKey: string): boolean {
  const entry = failedLoginAttempts.get(ipKey);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    failedLoginAttempts.delete(ipKey);
    return false;
  }
  return entry.count >= MAX_LOGIN_ATTEMPTS;
}

function recordFailedLogin(ipKey: string): void {
  const now = Date.now();
  const entry = failedLoginAttempts.get(ipKey);
  if (!entry || now > entry.resetAt) {
    failedLoginAttempts.set(ipKey, {count: 1, resetAt: now + LOGIN_WINDOW_MS});
    return;
  }
  entry.count += 1;
}

function clearFailedLogins(ipKey: string): void {
  failedLoginAttempts.delete(ipKey);
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

function getAuthenticatedSession(req: Request): OwnerSession | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const key = hashToken(token);
  const session = activeSessions.get(key);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    activeSessions.delete(key);
    return null;
  }
  return session;
}

function createOwnerSession(): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const key = hashToken(rawToken);
  const now = Date.now();
  activeSessions.set(key, {
    tokenHash: key,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
    email: DEFAULT_OWNER_EMAIL,
  });
  return rawToken;
}

function requireOwnerDomainAccess(req: Request, res: Response, next: NextFunction): void {
  const ctx = resolvePortalContext(req);
  if (ctx.ownerApiLockedOnHost) {
    res.status(403).json({
      error: `Owner dashboard APIs are restricted to ${ctx.ownerDomain}.`,
      code: 'DOMAIN_ISOLATED',
      ownerDomain: ctx.ownerDomain,
    });
    return;
  }
  next();
}

function requireOwnerAuth(req: Request, res: Response, next: NextFunction): void {
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.status(401).json({error: 'Owner sign-in required.'});
    return;
  }
  next();
}

function buildOverviewStats(): OwnerOverviewStats {
  const emails = new Set<string>();
  let openCount = 0;
  let inProgressCount = 0;
  let waitingCount = 0;
  let resolvedCount = 0;
  let urgentOpenCount = 0;

  for (const item of serviceRequests) {
    emails.add(item.customerEmail.toLowerCase());
    if (item.status === 'Open') openCount += 1;
    else if (item.status === 'In Progress') inProgressCount += 1;
    else if (item.status === 'Waiting') waitingCount += 1;
    else if (item.status === 'Resolved') resolvedCount += 1;

    if (item.priority === 'Urgent' && item.status !== 'Resolved') {
      urgentOpenCount += 1;
    }
  }

  return {
    openCount,
    inProgressCount,
    waitingCount,
    resolvedCount,
    totalCustomers: emails.size,
    urgentOpenCount,
  };
}

function buildCustomerDirectory(): CustomerSummary[] {
  const map = new Map<string, CustomerSummary>();
  for (const item of serviceRequests) {
    const key = item.customerEmail.toLowerCase();
    const existing = map.get(key);
    const isOpen = item.status !== 'Resolved';
    if (!existing) {
      map.set(key, {
        email: item.customerEmail,
        name: item.customerName,
        organization: item.organization,
        totalRequests: 1,
        openRequests: isOpen ? 1 : 0,
        lastUpdated: item.updatedAt,
      });
    } else {
      existing.totalRequests += 1;
      if (isOpen) existing.openRequests += 1;
      if (item.updatedAt > existing.lastUpdated) {
        existing.lastUpdated = item.updatedAt;
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => b.lastUpdated.localeCompare(a.lastUpdated));
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  app.disable('x-powered-by');
  app.use(express.json({limit: '256kb'}));

  // Explicit CORS allowlist matching configured domains (never wildcard * on authenticated routes)
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === 'string') {
      try {
        const parsed = new URL(origin);
        const originHost = normalizeDomain(parsed.host);
        const activeHost = getRequestHost(req);
        const allowed =
          originHost === activeHost ||
          originHost === domainConfig.customerDomain ||
          originHost === domainConfig.ownerDomain ||
          (isPreviewHostname(activeHost) && isPreviewHostname(originHost));
        if (allowed) {
          res.setHeader('Access-Control-Allow-Origin', origin);
          res.setHeader('Vary', 'Origin');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Portal-Preview');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
        }
      } catch {
        // Ignore malformed Origin header
      }
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Public portal context endpoint telling the SPA which separated domain surface it is serving
  app.get('/api/portal/context', (req, res) => {
    res.json(resolvePortalContext(req));
  });

  // Customer Services API — strictly public/customer scoped
  app.post('/api/customer/requests', (req, res) => {
    const customerName = sanitizeText(req.body?.customerName, 120);
    const customerEmail = sanitizeText(req.body?.customerEmail, 160).toLowerCase();
    const organization = sanitizeText(req.body?.organization, 140) || 'Independent Customer';
    const subject = sanitizeText(req.body?.subject, 160);
    const description = sanitizeText(req.body?.description, 2000);
    const rawCategory = req.body?.serviceCategory as ServiceCategory;
    const rawPriority = req.body?.priority as RequestPriority;

    if (!customerName || customerName.length < 2) {
      res.status(400).json({error: 'Please enter your full name.'});
      return;
    }
    if (!isValidEmail(customerEmail)) {
      res.status(400).json({error: 'Please enter a valid email address.'});
      return;
    }
    if (!VALID_CATEGORIES.has(rawCategory)) {
      res.status(400).json({error: 'Please choose a valid service category.'});
      return;
    }
    if (!VALID_PRIORITIES.has(rawPriority)) {
      res.status(400).json({error: 'Please choose a valid priority level.'});
      return;
    }
    if (subject.length < 4) {
      res.status(400).json({error: 'Please provide a brief subject (at least 4 characters).'});
      return;
    }
    if (description.length < 10) {
      res.status(400).json({error: 'Please include at least 10 characters describing your request.'});
      return;
    }

    const now = new Date().toISOString();
    const id = `P1-${nextRequestNumber++}`;
    const created: ServiceRequest = {
      id,
      customerName,
      customerEmail,
      organization,
      serviceCategory: rawCategory,
      priority: rawPriority,
      status: 'Open',
      subject,
      description,
      assignedTo: 'Unassigned',
      createdAt: now,
      updatedAt: now,
      replies: [],
    };
    serviceRequests.unshift(created);
    res.status(201).json({request: created});
  });

  // Lookup requires both reference code AND matching email to prevent ticket enumeration
  app.post('/api/customer/requests/lookup', (req, res) => {
    const id = sanitizeText(req.body?.referenceId, 40).toUpperCase();
    const email = sanitizeText(req.body?.email, 160).toLowerCase();

    if (!id || !isValidEmail(email)) {
      res.status(400).json({error: 'Enter both your reference ID and email address.'});
      return;
    }

    const match = serviceRequests.find(
      (item) => item.id.toUpperCase() === id && item.customerEmail.toLowerCase() === email,
    );
    if (!match) {
      res.status(404).json({error: 'No request matched that reference ID and email address.'});
      return;
    }
    res.json({request: match});
  });

  // Allow customer to add a follow-up reply when matching ID + email
  app.post('/api/customer/requests/:id/replies', (req, res) => {
    const id = sanitizeText(req.params.id, 40).toUpperCase();
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const message = sanitizeText(req.body?.message, 1500);

    if (!isValidEmail(email) || message.length < 2) {
      res.status(400).json({error: 'Provide your verified email and a reply message.'});
      return;
    }

    const target = serviceRequests.find(
      (item) => item.id.toUpperCase() === id && item.customerEmail.toLowerCase() === email,
    );
    if (!target) {
      res.status(404).json({error: 'Request not found for that email address.'});
      return;
    }

    const now = new Date().toISOString();
    const reply: RequestReply = {
      id: `rep-${Date.now()}`,
      authorRole: 'customer',
      authorName: target.customerName,
      message,
      createdAt: now,
    };
    target.replies.push(reply);
    target.updatedAt = now;
    if (target.status === 'Waiting') {
      target.status = 'Open';
    }
    res.status(201).json({request: target});
  });

  // Owner Dashboard API — strictly domain-isolated and authenticated
  app.get('/api/owner/auth/status', requireOwnerDomainAccess, (req, res) => {
    const session = getAuthenticatedSession(req);
    res.json({
      needsSetup: !getEffectiveOwnerHash(),
      envPasscodeConfigured: Boolean(envPasscodeHash),
      authenticated: Boolean(session),
      ownerEmail: session?.email || DEFAULT_OWNER_EMAIL,
    });
  });

  // One-time first-run owner password claim when OWNER_PASSCODE env var is unset
  app.post('/api/owner/setup', requireOwnerDomainAccess, (req, res) => {
    if (getEffectiveOwnerHash()) {
      res.status(409).json({error: 'Owner access is already configured. Please sign in.'});
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8) {
      res.status(400).json({error: 'Choose a passcode with at least 8 characters.'});
      return;
    }
    if (password.length > 128) {
      res.status(400).json({error: 'Passcode must be 128 characters or fewer.'});
      return;
    }
    claimedPasswordHash = hashSecret(password);
    const token = createOwnerSession();
    res.status(201).json({
      token,
      ownerEmail: DEFAULT_OWNER_EMAIL,
    });
  });

  app.post('/api/owner/login', requireOwnerDomainAccess, (req, res) => {
    const ipKey = getClientIpKey(req);
    if (isRateLimited(ipKey)) {
      res.status(429).json({error: 'Too many failed attempts. Try again in 15 minutes.'});
      return;
    }
    const effectiveHash = getEffectiveOwnerHash();
    if (!effectiveHash) {
      res.status(409).json({error: 'Complete first-run owner setup before signing in.'});
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password || !verifySecret(password, effectiveHash)) {
      recordFailedLogin(ipKey);
      res.status(401).json({error: 'Incorrect owner passcode.'});
      return;
    }
    clearFailedLogins(ipKey);
    const token = createOwnerSession();
    res.json({
      token,
      ownerEmail: DEFAULT_OWNER_EMAIL,
    });
  });

  app.post('/api/owner/logout', requireOwnerDomainAccess, (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      activeSessions.delete(hashToken(token));
    }
    res.json({ok: true});
  });

  app.get('/api/owner/overview', requireOwnerDomainAccess, requireOwnerAuth, (_req, res) => {
    res.json({
      stats: buildOverviewStats(),
      recentRequests: serviceRequests.slice(0, 6),
    });
  });

  app.get('/api/owner/requests', requireOwnerDomainAccess, requireOwnerAuth, (req, res) => {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'All';
    const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const filtered = serviceRequests.filter((item) => {
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (search) {
        const haystack =
          `${item.id} ${item.customerName} ${item.customerEmail} ${item.organization} ${item.subject} ${item.serviceCategory}`.toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    res.json({
      requests: filtered,
      stats: buildOverviewStats(),
    });
  });

  app.patch('/api/owner/requests/:id', requireOwnerDomainAccess, requireOwnerAuth, (req, res) => {
    const id = sanitizeText(req.params.id, 40).toUpperCase();
    const target = serviceRequests.find((item) => item.id.toUpperCase() === id);
    if (!target) {
      res.status(404).json({error: 'Service request not found.'});
      return;
    }

    if (req.body?.status !== undefined) {
      const nextStatus = req.body.status as RequestStatus;
      if (!VALID_STATUSES.has(nextStatus)) {
        res.status(400).json({error: 'Invalid request status.'});
        return;
      }
      target.status = nextStatus;
    }

    if (req.body?.priority !== undefined) {
      const nextPriority = req.body.priority as RequestPriority;
      if (!VALID_PRIORITIES.has(nextPriority)) {
        res.status(400).json({error: 'Invalid request priority.'});
        return;
      }
      target.priority = nextPriority;
    }

    if (req.body?.assignedTo !== undefined) {
      const nextAssignee = sanitizeText(req.body.assignedTo, 80);
      target.assignedTo = nextAssignee || 'Unassigned';
    }

    target.updatedAt = new Date().toISOString();
    res.json({request: target, stats: buildOverviewStats()});
  });

  app.post(
    '/api/owner/requests/:id/replies',
    requireOwnerDomainAccess,
    requireOwnerAuth,
    (req, res) => {
      const id = sanitizeText(req.params.id, 40).toUpperCase();
      const target = serviceRequests.find((item) => item.id.toUpperCase() === id);
      if (!target) {
        res.status(404).json({error: 'Service request not found.'});
        return;
      }
      const message = sanitizeText(req.body?.message, 2000);
      if (message.length < 2) {
        res.status(400).json({error: 'Enter a reply message before sending.'});
        return;
      }

      const now = new Date().toISOString();
      const reply: RequestReply = {
        id: `rep-${Date.now()}`,
        authorRole: 'owner',
        authorName: target.assignedTo !== 'Unassigned' ? target.assignedTo : DEFAULT_OWNER_NAME,
        message,
        createdAt: now,
      };
      target.replies.push(reply);
      target.updatedAt = now;
      if (req.body?.nextStatus && VALID_STATUSES.has(req.body.nextStatus as RequestStatus)) {
        target.status = req.body.nextStatus as RequestStatus;
      }
      res.status(201).json({request: target, stats: buildOverviewStats()});
    },
  );

  app.get('/api/owner/customers', requireOwnerDomainAccess, requireOwnerAuth, (_req, res) => {
    res.json({customers: buildCustomerDirectory()});
  });

  app.get('/api/owner/domain-config', requireOwnerDomainAccess, requireOwnerAuth, (req, res) => {
    res.json({
      config: domainConfig,
      context: resolvePortalContext(req),
    });
  });

  app.patch('/api/owner/domain-config', requireOwnerDomainAccess, requireOwnerAuth, (req, res) => {
    const nextCustomer = normalizeDomain(String(req.body?.customerDomain || ''));
    const nextOwner = normalizeDomain(String(req.body?.ownerDomain || ''));

    if (!isValidDomainName(nextCustomer) || !isValidDomainName(nextOwner)) {
      res.status(400).json({error: 'Enter valid hostnames for both domains (no paths or protocols).'});
      return;
    }
    if (nextCustomer === nextOwner) {
      res.status(400).json({error: 'Customer Services and Owner Dashboard must use different hostnames.'});
      return;
    }

    domainConfig.customerDomain = nextCustomer;
    domainConfig.ownerDomain = nextOwner;
    if (typeof req.body?.previewSwitchEnabled === 'boolean') {
      domainConfig.previewSwitchEnabled = req.body.previewSwitchEnabled;
    }

    res.json({
      config: domainConfig,
      context: resolvePortalContext(req),
    });
  });

  // Return JSON 404 for unknown API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({error: 'Endpoint not found.'});
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir, {index: false}));

    app.get('*', (req, res) => {
      const ctx = resolvePortalContext(req);
      // Enforce clean title separation at the HTML edge when deployed on custom hostnames
      const rawHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
      const title =
        ctx.portal === 'owner'
          ? 'Porto-1 Owner Dashboard'
          : 'Porto-1 Customer Services';
      const updated = rawHtml.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(updated);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Porto-1 server running on http://0.0.0.0:${PORT} (customer: ${domainConfig.customerDomain}, owner: ${domainConfig.ownerDomain})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start Porto-1 server:', err);
  process.exit(1);
});
