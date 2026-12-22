import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {
  ArrowLeftRight,
  Globe,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import {apiRequest} from '../lib/api';
import {
  formatDateShort,
  formatDateTime,
  priorityTextClass,
  statusTextClass,
} from '../lib/format';
import type {
  CustomerSummary,
  DomainConfig,
  OwnerOverviewStats,
  PortalContext,
  RequestPriority,
  RequestStatus,
  ServiceRequest,
} from '../types/portal';
import {DomainSetupPanel} from './DomainSetupPanel';

interface OwnerDashboardProps {
  context: PortalContext;
  token: string;
  ownerEmail: string;
  onLogout: () => void;
  onSwitchToCustomer?: () => void;
  onContextChange: (nextContext: PortalContext) => void;
}

type OwnerView = 'overview' | 'requests' | 'customers' | 'domains';

const OWNER_AVATAR = '/src/assets/images/avatar_porto_owner_1797938461556.jpg';
const STATUS_FILTERS: Array<'All' | RequestStatus> = [
  'All',
  'Open',
  'In Progress',
  'Waiting',
  'Resolved',
];
const SPECIALISTS = ['Unassigned', 'Claire Bennett', 'David Morales', 'Operations Lead'];

export function OwnerDashboard({
  context,
  token,
  ownerEmail,
  onLogout,
  onSwitchToCustomer,
  onContextChange,
}: OwnerDashboardProps) {
  const [activeView, setActiveView] = useState<OwnerView>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [stats, setStats] = useState<OwnerOverviewStats>({
    openCount: 0,
    inProgressCount: 0,
    waitingCount: 0,
    resolvedCount: 0,
    totalCustomers: 0,
    urgentOpenCount: 0,
  });
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [domainConfig, setDomainConfig] = useState<DomainConfig>({
    customerDomain: context.customerDomain,
    ownerDomain: context.ownerDomain,
    previewSwitchEnabled: context.canSwitchPreview,
  });

  const [statusFilter, setStatusFilter] = useState<'All' | RequestStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedRequest, setSelectedRequest] = useState<ServiceRequest | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [replyNextStatus, setReplyNextStatus] = useState<RequestStatus>('In Progress');
  const [updatingRequest, setUpdatingRequest] = useState(false);
  const [drawerError, setDrawerError] = useState('');

  const previewHeader = context.canSwitchPreview ? 'owner' : null;

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [reqData, custData, cfgData] = await Promise.all([
        apiRequest<{requests: ServiceRequest[]; stats: OwnerOverviewStats}>(
          `/api/owner/requests?status=${encodeURIComponent(statusFilter)}&q=${encodeURIComponent(searchQuery)}`,
          {token, previewPortal: previewHeader},
        ),
        apiRequest<{customers: CustomerSummary[]}>('/api/owner/customers', {
          token,
          previewPortal: previewHeader,
        }),
        apiRequest<{config: DomainConfig; context: PortalContext}>('/api/owner/domain-config', {
          token,
          previewPortal: previewHeader,
        }),
      ]);
      setRequests(reqData.requests);
      setStats(reqData.stats);
      setCustomers(custData.customers);
      setDomainConfig(cfgData.config);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load dashboard data.';
      setError(message);
      if (message.toLowerCase().includes('sign-in required')) {
        onLogout();
      }
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, searchQuery, previewHeader, onLogout]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openDetail = (reqItem: ServiceRequest) => {
    setSelectedRequest(reqItem);
    setReplyNextStatus(reqItem.status === 'Open' ? 'In Progress' : reqItem.status);
    setReplyDraft('');
    setDrawerError('');
  };

  const handlePatchRequest = async (patch: {
    status?: RequestStatus;
    priority?: RequestPriority;
    assignedTo?: string;
  }) => {
    if (!selectedRequest) return;
    setUpdatingRequest(true);
    setDrawerError('');
    try {
      const data = await apiRequest<{request: ServiceRequest; stats: OwnerOverviewStats}>(
        `/api/owner/requests/${encodeURIComponent(selectedRequest.id)}`,
        {
          method: 'PATCH',
          token,
          previewPortal: previewHeader,
          body: patch,
        },
      );
      setSelectedRequest(data.request);
      setStats(data.stats);
      setRequests((prev) =>
        prev.map((item) => (item.id === data.request.id ? data.request : item)),
      );
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setUpdatingRequest(false);
    }
  };

  const handleOwnerReply = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedRequest || replyDraft.trim().length < 2) return;
    setUpdatingRequest(true);
    setDrawerError('');
    try {
      const data = await apiRequest<{request: ServiceRequest; stats: OwnerOverviewStats}>(
        `/api/owner/requests/${encodeURIComponent(selectedRequest.id)}/replies`,
        {
          method: 'POST',
          token,
          previewPortal: previewHeader,
          body: {
            message: replyDraft.trim(),
            nextStatus: replyNextStatus,
          },
        },
      );
      setSelectedRequest(data.request);
      setStats(data.stats);
      setReplyDraft('');
      setRequests((prev) =>
        prev.map((item) => (item.id === data.request.id ? data.request : item)),
      );
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setUpdatingRequest(false);
    }
  };

  const viewTitle: Record<OwnerView, string> = {
    overview: 'Overview',
    requests: 'Service Requests',
    customers: 'Customers',
    domains: 'Domain & DNS Setup',
  };

  const navItems: Array<{id: OwnerView; label: string; icon: typeof LayoutDashboard}> = [
    {id: 'overview', label: 'Overview', icon: LayoutDashboard},
    {id: 'requests', label: 'Service Requests', icon: Inbox},
    {id: 'customers', label: 'Customers', icon: Users},
    {id: 'domains', label: 'Domain & DNS Setup', icon: Globe},
  ];

  const handleNavClick = (view: OwnerView) => {
    setActiveView(view);
    setMobileNavOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0F172A] text-[#E2E8F0]">
      <div className="px-6 h-16 flex items-center justify-between border-b border-[#1E293B]">
        <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          Porto-1 Owner
        </span>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-6 py-4 border-b border-[#1E293B]">
        <p className="text-[11px] text-[#64748B] mb-1">Owner Domain</p>
        <p className="font-mono text-xs text-[#93C5FD] truncate">{domainConfig.ownerDomain}</p>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#1E293B] text-white'
                  : 'text-[#94A3B8] hover:bg-[#1E293B]/60 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#1E293B] space-y-3">
        {context.canSwitchPreview && onSwitchToCustomer && (
          <button
            type="button"
            onClick={onSwitchToCustomer}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#CBD5E1] bg-[#1E293B] hover:bg-[#334155] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Switch to Customer Portal
          </button>
        )}

        <div className="flex items-center gap-3 px-2 pt-1">
          {!avatarFailed ? (
            <img
              src={OWNER_AVATAR}
              alt="Porto-1 owner profile"
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-9 h-9 rounded-full object-cover border border-[#334155] shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#1E293B] border border-[#334155] flex items-center justify-center text-xs font-semibold text-white shrink-0">
              P1
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white truncate">Operations Lead</p>
            <p className="text-xs text-[#94A3B8] truncate">{ownerEmail}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 text-[#94A3B8] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/60"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#E2E8F0] px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-[#475569] hover:text-[#0F172A] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748B] whitespace-nowrap shrink-0 hidden sm:inline">
                Owner Console
              </span>
              <span aria-hidden="true" className="text-[#CBD5E1] hidden sm:inline">
                /
              </span>
              <h1 className="font-display font-semibold text-[#0F172A] truncate">
                {viewTitle[activeView]}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F172A] border border-[#CBD5E1] hover:bg-[#F8FAFC] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {error && (
            <div
              role="alert"
              className="mb-6 px-4 py-3 text-sm text-[#DC2626] bg-white border border-[#FECACA] rounded-lg"
            >
              {error}
            </div>
          )}

          {activeView === 'overview' && (
            <div className="space-y-8">
              <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E2E8F0] bg-white rounded-xl divide-y sm:divide-y-0 lg:divide-x divide-[#E2E8F0]">
                <div className="p-6">
                  <p className="text-xs text-[#64748B] mb-2">Open Requests</p>
                  <p className="font-display text-3xl font-bold text-[#0F172A] tabular-nums">
                    {stats.openCount}
                  </p>
                  <p className="text-xs text-[#64748B] mt-1 tabular-nums">
                    {stats.urgentOpenCount} urgent active
                  </p>
                </div>
                <div className="p-6">
                  <p className="text-xs text-[#64748B] mb-2">In Progress</p>
                  <p className="font-display text-3xl font-bold text-[#1D4ED8] tabular-nums">
                    {stats.inProgressCount}
                  </p>
                  <p className="text-xs text-[#64748B] mt-1">Assigned to specialists</p>
                </div>
                <div className="p-6">
                  <p className="text-xs text-[#64748B] mb-2">Waiting on Customer</p>
                  <p className="font-display text-3xl font-bold text-[#D97706] tabular-nums">
                    {stats.waitingCount}
                  </p>
                  <p className="text-xs text-[#64748B] mt-1">Pending follow-up</p>
                </div>
                <div className="p-6">
                  <p className="text-xs text-[#64748B] mb-2">Resolved</p>
                  <p className="font-display text-3xl font-bold text-[#16A34A] tabular-nums">
                    {stats.resolvedCount}
                  </p>
                  <p className="text-xs text-[#64748B] mt-1 tabular-nums">
                    {stats.totalCustomers} customer accounts
                  </p>
                </div>
              </div>

              <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                <div className="px-6 py-5 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#0F172A]">
                      Recent Customer Requests
                    </h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Submitted from{' '}
                      <span className="font-mono text-[#334155]">
                        {domainConfig.customerDomain}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView('requests')}
                    className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    View all requests
                  </button>
                </div>

                <RequestsTable
                  requests={requests.slice(0, 6)}
                  loading={loading}
                  onSelect={openDetail}
                />
              </section>

              <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#0F172A]">
                    Domain Isolation Configuration
                  </h2>
                  <p className="text-sm text-[#475569] mt-1">
                    Customer portal:{' '}
                    <span className="font-mono text-xs text-[#0F172A]">
                      {domainConfig.customerDomain}
                    </span>
                    <span aria-hidden="true" className="mx-2 text-[#CBD5E1]">
                      ·
                    </span>
                    Owner portal:{' '}
                    <span className="font-mono text-xs text-[#1D4ED8]">
                      {domainConfig.ownerDomain}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView('domains')}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Domain &amp; DNS Setup
                </button>
              </section>
            </div>
          )}

          {activeView === 'requests' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div
                  className="flex flex-wrap items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg w-fit"
                  role="tablist"
                  aria-label="Filter requests by status"
                >
                  {STATUS_FILTERS.map((status) => (
                    <button
                      key={status}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === status}
                      onClick={() => setStatusFilter(status)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        statusFilter === status
                          ? 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-72">
                  <Search
                    className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search ID, subject, customer..."
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                <RequestsTable requests={requests} loading={loading} onSelect={openDetail} />
              </section>
            </div>
          )}

          {activeView === 'customers' && (
            <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="px-6 py-5 border-b border-[#E2E8F0]">
                <h2 className="font-display text-base font-semibold text-[#0F172A]">
                  Customer Directory
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                  {customers.length} organizations and verified email contacts
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                      <th className="py-3 px-6">Customer</th>
                      <th className="py-3 px-4">Organization</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-right">Open</th>
                      <th className="py-3 px-6 text-right">Last Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-sm">
                    {customers.map((customer) => (
                      <tr
                        key={customer.email}
                        onClick={() => {
                          setSearchQuery(customer.email);
                          setStatusFilter('All');
                          setActiveView('requests');
                        }}
                        className="hover:bg-[#F8FAFC] cursor-pointer"
                      >
                        <td className="py-3 px-6 font-medium text-[#0F172A] whitespace-nowrap">
                          {customer.name}
                        </td>
                        <td className="py-3 px-4 text-[#475569] whitespace-nowrap">
                          {customer.organization}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#475569]">
                          {customer.email}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[#0F172A] tabular-nums">
                          {customer.totalRequests}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[#1D4ED8] tabular-nums">
                          {customer.openRequests}
                        </td>
                        <td className="py-3 px-6 text-right text-xs text-[#64748B] whitespace-nowrap tabular-nums">
                          {formatDateShort(customer.lastUpdated)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeView === 'domains' && (
            <DomainSetupPanel
              context={context}
              token={token}
              config={domainConfig}
              onConfigUpdated={(nextCfg, nextCtx) => {
                setDomainConfig(nextCfg);
                onContextChange(nextCtx);
              }}
            />
          )}
        </main>
      </div>

      {/* Request Detail Drawer */}
      {selectedRequest && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={() => setSelectedRequest(null)}
            aria-hidden="true"
          />
          <div className="relative w-full max-w-xl bg-white h-full border-l border-[#E2E8F0] flex flex-col">
            <div className="px-6 h-16 border-b border-[#E2E8F0] flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="font-mono text-xs text-[#64748B] tabular-nums">
                  {selectedRequest.id}
                </p>
                <h2 className="font-display text-sm font-semibold text-[#0F172A] truncate">
                  {selectedRequest.subject}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRequest(null)}
                aria-label="Close request drawer"
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-6 border-b border-[#E2E8F0]">
                <div>
                  <label
                    htmlFor="drawer-status"
                    className="block text-xs font-medium text-[#64748B] mb-1"
                  >
                    Status
                  </label>
                  <select
                    id="drawer-status"
                    value={selectedRequest.status}
                    disabled={updatingRequest}
                    onChange={(e) =>
                      handlePatchRequest({status: e.target.value as RequestStatus})
                    }
                    className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A]"
                  >
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Waiting">Waiting</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="drawer-priority"
                    className="block text-xs font-medium text-[#64748B] mb-1"
                  >
                    Priority
                  </label>
                  <select
                    id="drawer-priority"
                    value={selectedRequest.priority}
                    disabled={updatingRequest}
                    onChange={(e) =>
                      handlePatchRequest({priority: e.target.value as RequestPriority})
                    }
                    className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A]"
                  >
                    <option value="Standard">Standard</option>
                    <option value="Priority">Priority</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="drawer-assignee"
                    className="block text-xs font-medium text-[#64748B] mb-1"
                  >
                    Specialist
                  </label>
                  <select
                    id="drawer-assignee"
                    value={selectedRequest.assignedTo}
                    disabled={updatingRequest}
                    onChange={(e) => handlePatchRequest({assignedTo: e.target.value})}
                    className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A]"
                  >
                    {SPECIALISTS.map((person) => (
                      <option key={person} value={person}>
                        {person}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs text-[#64748B]">
                  {selectedRequest.customerName}
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                  {selectedRequest.organization}
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                  <span className="font-mono">{selectedRequest.customerEmail}</span>
                </p>
                <p className="text-sm leading-relaxed text-[#334155]">
                  {selectedRequest.description}
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-[#E2E8F0]">
                <h3 className="font-display text-xs font-semibold text-[#64748B]">
                  Conversation Thread ({selectedRequest.replies.length})
                </h3>
                {selectedRequest.replies.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No replies posted yet.</p>
                ) : (
                  selectedRequest.replies.map((reply) => (
                    <div
                      key={reply.id}
                      className="p-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-sm"
                    >
                      <p className="text-xs text-[#64748B] mb-1">
                        <span className="font-medium text-[#0F172A]">{reply.authorName}</span>
                        <span aria-hidden="true" className="mx-1.5">
                          ·
                        </span>
                        {reply.authorRole === 'owner' ? 'Porto-1 Owner' : 'Customer'}
                        <span aria-hidden="true" className="mx-1.5">
                          ·
                        </span>
                        {formatDateTime(reply.createdAt)}
                      </p>
                      <p className="text-[#334155] leading-relaxed">{reply.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <form
              onSubmit={handleOwnerReply}
              className="p-6 border-t border-[#E2E8F0] bg-[#F8FAFC] space-y-3 shrink-0"
            >
              <label htmlFor="owner-reply-box" className="block text-xs font-medium text-[#475569]">
                Reply to customer (visible in Track Request on {domainConfig.customerDomain})
              </label>
              <textarea
                id="owner-reply-box"
                rows={3}
                value={replyDraft}
                onChange={(e) => setReplyDraft(e.target.value)}
                placeholder="Write a clear status update or resolution note..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8] resize-none"
              />
              {drawerError && (
                <p role="alert" className="text-xs text-[#DC2626]">
                  {drawerError}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  aria-label="Status after reply"
                  value={replyNextStatus}
                  onChange={(e) => setReplyNextStatus(e.target.value as RequestStatus)}
                  className="px-2.5 py-2 text-xs rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A]"
                >
                  <option value="Open">Keep Open</option>
                  <option value="In Progress">Mark In Progress</option>
                  <option value="Waiting">Mark Waiting</option>
                  <option value="Resolved">Mark Resolved</option>
                </select>
                <button
                  type="submit"
                  disabled={updatingRequest || replyDraft.trim().length < 2}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  Send Reply
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

interface RequestsTableProps {
  requests: ServiceRequest[];
  loading: boolean;
  onSelect: (item: ServiceRequest) => void;
}

function RequestsTable({requests, loading, onSelect}: RequestsTableProps) {
  if (loading && requests.length === 0) {
    return (
      <div className="p-6 space-y-3">
        {[1, 2, 3].map((row) => (
          <div key={row} className="h-10 rounded bg-[#F1F5F9] animate-pulse" />
        ))}
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <div className="p-12 text-center">
        <p className="font-display text-sm font-semibold text-[#0F172A]">
          No matching service requests
        </p>
        <p className="text-xs text-[#64748B] mt-1">
          Adjust your search or status filter, or submit a request from the customer portal.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
            <th className="py-3 px-6">ID</th>
            <th className="py-3 px-4">Subject</th>
            <th className="py-3 px-4">Customer</th>
            <th className="py-3 px-4">Category</th>
            <th className="py-3 px-4">Priority</th>
            <th className="py-3 px-4">Status</th>
            <th className="py-3 px-6 text-right">Updated</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E2E8F0] text-sm">
          {requests.map((item) => (
            <tr
              key={item.id}
              onClick={() => onSelect(item)}
              className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
            >
              <td className="py-3 px-6 font-mono text-xs text-[#475569] tabular-nums whitespace-nowrap">
                {item.id}
              </td>
              <td className="py-3 px-4 font-medium text-[#0F172A] max-w-xs truncate">
                {item.subject}
              </td>
              <td className="py-3 px-4 text-[#475569] whitespace-nowrap">{item.customerName}</td>
              <td className="py-3 px-4 text-xs text-[#64748B] whitespace-nowrap">
                {item.serviceCategory}
              </td>
              <td
                className={`py-3 px-4 text-xs font-medium whitespace-nowrap ${priorityTextClass(item.priority)}`}
              >
                {item.priority}
              </td>
              <td
                className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${statusTextClass(item.status)}`}
              >
                {item.status}
              </td>
              <td className="py-3 px-6 text-right text-xs text-[#64748B] whitespace-nowrap tabular-nums">
                {formatDateTime(item.updatedAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
