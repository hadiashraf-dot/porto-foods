export type PortalMode = 'customer' | 'owner';

export type RequestStatus = 'Open' | 'In Progress' | 'Waiting' | 'Resolved';

export type RequestPriority = 'Standard' | 'Priority' | 'Urgent';

export type ServiceCategory =
  | 'Account & Access'
  | 'Billing & Invoices'
  | 'Technical Support'
  | 'Onboarding & Setup';

export interface RequestReply {
  id: string;
  authorRole: 'owner' | 'customer';
  authorName: string;
  message: string;
  createdAt: string;
}

export interface ServiceRequest {
  id: string;
  customerName: string;
  customerEmail: string;
  organization: string;
  serviceCategory: ServiceCategory;
  priority: RequestPriority;
  status: RequestStatus;
  subject: string;
  description: string;
  assignedTo: string;
  createdAt: string;
  updatedAt: string;
  replies: RequestReply[];
}

export interface CustomerSummary {
  email: string;
  name: string;
  organization: string;
  totalRequests: number;
  openRequests: number;
  lastUpdated: string;
}

export interface DomainConfig {
  customerDomain: string;
  ownerDomain: string;
  previewSwitchEnabled: boolean;
}

export interface PortalContext {
  portal: PortalMode;
  detectedPortal: PortalMode;
  activeHost: string;
  isPreviewHost: boolean;
  canSwitchPreview: boolean;
  customerDomain: string;
  ownerDomain: string;
  domainSeparated: boolean;
  ownerApiLockedOnHost: boolean;
}

export interface OwnerAuthStatus {
  needsSetup: boolean;
  envPasscodeConfigured: boolean;
  authenticated: boolean;
  ownerEmail: string;
}

export interface OwnerOverviewStats {
  openCount: number;
  inProgressCount: number;
  waitingCount: number;
  resolvedCount: number;
  totalCustomers: number;
  urgentOpenCount: number;
}
