import {useState, type FormEvent} from 'react';
import {ArrowRight, Building2, CheckCircle2, ChevronDown, Search, Send} from 'lucide-react';
import {apiRequest} from '../lib/api';
import {formatDateTime, priorityTextClass, statusTextClass} from '../lib/format';
import type {
  PortalContext,
  RequestPriority,
  ServiceCategory,
  ServiceRequest,
} from '../types/portal';

interface CustomerPortalProps {
  context: PortalContext;
  onSwitchToOwner?: () => void;
}

interface ServiceItem {
  number: string;
  category: ServiceCategory;
  title: string;
  description: string;
  responseTarget: string;
  channel: string;
}

interface GuideItem {
  id: string;
  topic: 'Access' | 'Billing' | 'Domains' | 'Technical';
  question: string;
  answer: string;
}

const HERO_IMAGE = '/src/assets/images/hero_porto_services_1797938462987.jpg';

const SERVICE_CATALOG: ServiceItem[] = [
  {
    number: '01.',
    category: 'Account & Access',
    title: 'Account & Access Requests',
    description:
      'Add new team members, update role permissions, or request quarterly access summaries for compliance reviews.',
    responseTarget: '4 business hours',
    channel: 'Verified email',
  },
  {
    number: '02.',
    category: 'Billing & Invoices',
    title: 'Billing & Invoice Adjustments',
    description:
      'Update tax registration numbers, reissue monthly invoices, confirm bank wire settlements, or adjust billing contacts.',
    responseTarget: '1 business day',
    channel: 'Finance desk',
  },
  {
    number: '03.',
    category: 'Technical Support',
    title: 'Technical & Integration Support',
    description:
      'Troubleshoot webhook delivery, API callbacks, TLS certificate renewals, and custom hostname routing issues.',
    responseTarget: '2 business hours',
    channel: 'Operations desk',
  },
  {
    number: '04.',
    category: 'Onboarding & Setup',
    title: 'Onboarding & Domain Separation',
    description:
      'Guided setup for mapping your public customer service hostname separately from your internal owner dashboard.',
    responseTarget: '1 business day',
    channel: 'Dedicated specialist',
  },
];

const KNOWLEDGE_GUIDES: GuideItem[] = [
  {
    id: 'guide-1',
    topic: 'Domains',
    question: 'Why are Customer Services and the Owner Dashboard on separate domains?',
    answer:
      'Running customer requests on the public domain and administrative tools on a dedicated owner subdomain isolates sessions, API endpoints, and access rules. Customers never load internal dashboard routes or management interfaces.',
  },
  {
    id: 'guide-2',
    topic: 'Access',
    question: 'How do I check the status of an open service request?',
    answer:
      'Open the Track Request section on this page and enter both your reference code (for example, P1-1044) and the email address used when submitting. Requiring both fields protects your request details from unauthorized lookup.',
  },
  {
    id: 'guide-3',
    topic: 'Billing',
    question: 'What details should I include when requesting a reissued invoice?',
    answer:
      'Include the invoice number, the updated legal entity name, billing address, and tax registration certificate reference so the finance team can reissue it without follow-up delay.',
  },
  {
    id: 'guide-4',
    topic: 'Technical',
    question: 'How fast does the team respond to urgent routing or webhook issues?',
    answer:
      'Urgent technical requests are routed directly to the operations queue on the owner dashboard with a 2-business-hour initial response target during operating days.',
  },
  {
    id: 'guide-5',
    topic: 'Domains',
    question: 'Will my existing customer links keep working after domain separation?',
    answer:
      'Yes. Customer-facing submission and tracking routes stay on your primary customer domain while internal owner workflows move to the dedicated owner subdomain.',
  },
];

const GUIDE_TOPICS: Array<'All' | GuideItem['topic']> = [
  'All',
  'Access',
  'Billing',
  'Domains',
  'Technical',
];

export function CustomerPortal({context, onSwitchToOwner}: CustomerPortalProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Submit request form state
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [serviceCategory, setServiceCategory] = useState<ServiceCategory>('Account & Access');
  const [priority, setPriority] = useState<RequestPriority>('Standard');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedRequest, setSubmittedRequest] = useState<ServiceRequest | null>(null);

  // Track request state
  const [lookupId, setLookupId] = useState('');
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [trackedRequest, setTrackedRequest] = useState<ServiceRequest | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [replySending, setReplySending] = useState(false);
  const [replyError, setReplyError] = useState('');

  // Knowledge base state
  const [guideTopic, setGuideTopic] = useState<'All' | GuideItem['topic']>('All');
  const [openGuideId, setOpenGuideId] = useState<string>('guide-1');

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({behavior: 'smooth'});
  };

  const handleSelectService = (category: ServiceCategory) => {
    setServiceCategory(category);
    setSubmittedRequest(null);
    scrollToSection('submit-request');
  };

  const handleSubmitRequest = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError('');
    setSubmitting(true);
    try {
      const data = await apiRequest<{request: ServiceRequest}>('/api/customer/requests', {
        method: 'POST',
        previewPortal: context.canSwitchPreview ? 'customer' : null,
        body: {
          customerName,
          customerEmail,
          organization,
          serviceCategory,
          priority,
          subject,
          description,
        },
      });
      setSubmittedRequest(data.request);
      setSubject('');
      setDescription('');
      setPriority('Standard');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit your request.');
    } finally {
      setSubmitting(false);
    }
  };

  const runLookup = async (idValue: string, emailValue: string) => {
    setLookupError('');
    setReplyError('');
    setLookupLoading(true);
    try {
      const data = await apiRequest<{request: ServiceRequest}>('/api/customer/requests/lookup', {
        method: 'POST',
        previewPortal: context.canSwitchPreview ? 'customer' : null,
        body: {
          referenceId: idValue,
          email: emailValue,
        },
      });
      setTrackedRequest(data.request);
    } catch (err) {
      setTrackedRequest(null);
      setLookupError(err instanceof Error ? err.message : 'No matching request found.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleLookupSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await runLookup(lookupId, lookupEmail);
  };

  const handleTrackNewlySubmitted = async () => {
    if (!submittedRequest) return;
    setLookupId(submittedRequest.id);
    setLookupEmail(submittedRequest.customerEmail);
    scrollToSection('track-request');
    await runLookup(submittedRequest.id, submittedRequest.customerEmail);
  };

  const handleFillSampleLookup = async () => {
    const sampleId = 'P1-1044';
    const sampleEmail = 'tomasz@kestrel-marine.example';
    setLookupId(sampleId);
    setLookupEmail(sampleEmail);
    await runLookup(sampleId, sampleEmail);
  };

  const handleSendCustomerReply = async (event: FormEvent) => {
    event.preventDefault();
    if (!trackedRequest || !replyDraft.trim()) return;
    setReplyError('');
    setReplySending(true);
    try {
      const data = await apiRequest<{request: ServiceRequest}>(
        `/api/customer/requests/${encodeURIComponent(trackedRequest.id)}/replies`,
        {
          method: 'POST',
          previewPortal: context.canSwitchPreview ? 'customer' : null,
          body: {
            email: trackedRequest.customerEmail,
            message: replyDraft.trim(),
          },
        },
      );
      setTrackedRequest(data.request);
      setReplyDraft('');
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : 'Failed to post your reply.');
    } finally {
      setReplySending(false);
    }
  };

  const filteredGuides =
    guideTopic === 'All'
      ? KNOWLEDGE_GUIDES
      : KNOWLEDGE_GUIDES.filter((item) => item.topic === guideTopic);

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0F172A] flex flex-col">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E5E7EB]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({top: 0, behavior: 'smooth'});
            }}
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            Porto-1
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
            <button
              type="button"
              onClick={() => scrollToSection('services')}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Services
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('track-request')}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Track Request
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('knowledge-base')}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Knowledge Base
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('submit-request')}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Submit Request
            </button>
          </nav>

          <button
            type="button"
            onClick={() => scrollToSection('submit-request')}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            New Request
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm text-[#475569] mb-4">
                Customer Services
                <span aria-hidden="true" className="mx-2 text-[#CBD5E1]">
                  ·
                </span>
                <span className="font-mono text-xs text-[#334155]">{context.customerDomain}</span>
              </p>

              <h1
                className="font-display font-bold tracking-tight text-[#0F172A] leading-[1.08] mb-5"
                style={{fontSize: 'clamp(2.25rem, 3.8vw, 3.25rem)', textWrap: 'balance'}}
              >
                Dedicated customer support on its own domain.
              </h1>

              <p className="text-base leading-relaxed text-[#475569] max-w-xl mb-8">
                Submit new service requests, track resolution progress with your reference code,
                and browse operational guides. Administrative tools live separately on our owner
                subdomain.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => scrollToSection('submit-request')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                >
                  Submit a Service Request
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('track-request')}
                  className="px-2 py-2.5 text-sm font-medium text-[#0F172A] hover:text-[#1D4ED8] underline underline-offset-4 decoration-[#CBD5E1] hover:decoration-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Track an existing request
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-72 sm:h-80 lg:h-full min-h-[320px] rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#E2E8F0]">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE}
                    alt="Bright Porto-1 client services reception desk and lounge"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover object-left"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#F1F5F9] to-[#E2E8F0]">
                    <Building2 className="w-10 h-10 text-[#64748B] mb-3" aria-hidden="true" />
                    <p className="font-display font-semibold text-[#0F172A]">
                      Porto-1 Customer Services Desk
                    </p>
                    <p className="text-sm text-[#475569] mt-1">{context.customerDomain}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quiet summary strip below hero split */}
          <div className="mt-12 pt-8 border-t border-[#E5E7EB] grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="text-xs text-[#64748B] mb-1">Public Services Host</p>
              <p className="font-mono text-sm font-medium text-[#0F172A] truncate">
                {context.customerDomain}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B] mb-1">Standard Response</p>
              <p className="text-sm font-semibold text-[#0F172A] tabular-nums">4 business hours</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B] mb-1">Urgent Technical Queue</p>
              <p className="text-sm font-semibold text-[#0F172A] tabular-nums">2 business hours</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B] mb-1">Account Lookup</p>
              <p className="text-sm font-semibold text-[#0F172A]">ID + Email Verified</p>
            </div>
          </div>
        </section>

        {/* Service Catalog */}
        <section id="services" className="border-t border-[#E5E7EB] bg-white">
          <div className="max-w-6xl mx-auto px-6 py-16 lg:py-20">
            <div className="max-w-2xl mb-10">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] mb-3">
                Service Categories
              </h2>
              <p className="text-base text-[#475569]">
                Select a service desk below to prefill your request form and route directly to the
                appropriate specialist.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {SERVICE_CATALOG.map((service) => (
                <button
                  key={service.category}
                  type="button"
                  onClick={() => handleSelectService(service.category)}
                  className="group text-left p-6 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] hover:bg-white hover:border-[#94A3B8] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                >
                  <div className="flex items-center justify-between gap-4 mb-3">
                    <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                      {service.number} {service.title}
                    </h3>
                    <ArrowRight
                      className="w-4 h-4 text-[#64748B] group-hover:text-[#1D4ED8] group-hover:translate-x-0.5 transition-all shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-sm leading-relaxed text-[#475569] mb-4">
                    {service.description}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Target: {service.responseTarget}
                    <span aria-hidden="true" className="mx-2 text-[#CBD5E1]">
                      ·
                    </span>
                    {service.channel}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Submit & Track Two-Column Operational Band */}
        <section className="border-t border-[#E5E7EB] bg-[#FAFAFA]">
          <div className="max-w-6xl mx-auto px-6 py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12">
            {/* Submit Request Form */}
            <div id="submit-request" className="lg:col-span-7 scroll-mt-24">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] mb-2">
                Submit a Request
              </h2>
              <p className="text-sm text-[#475569] mb-6">
                Requests are created directly in the Porto-1 operations queue and receive a unique
                tracking code.
              </p>

              {submittedRequest ? (
                <div className="p-6 rounded-xl border border-[#CBD5E1] bg-white">
                  <div className="flex items-start gap-3 mb-4">
                    <CheckCircle2
                      className="w-5 h-5 text-[#16A34A] mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                        Request received
                      </h3>
                      <p className="text-sm text-[#475569] mt-1">
                        Save your reference code and email address to follow updates or reply.
                      </p>
                    </div>
                  </div>
                  <div className="py-4 border-y border-[#E5E7EB] grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
                    <div>
                      <p className="text-xs text-[#64748B]">Reference ID</p>
                      <p className="font-mono text-base font-semibold text-[#0F172A] tabular-nums mt-0.5">
                        {submittedRequest.id}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Verified Email</p>
                      <p className="text-sm font-medium text-[#0F172A] mt-0.5 truncate">
                        {submittedRequest.customerEmail}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleTrackNewlySubmitted}
                      className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Track this request
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubmittedRequest(null)}
                      className="px-4 py-2 text-sm font-medium text-[#0F172A] border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Submit another
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmitRequest}
                  className="p-6 sm:p-8 rounded-xl border border-[#E5E7EB] bg-white space-y-5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor="customer-name"
                        className="block text-sm font-medium text-[#0F172A] mb-1.5"
                      >
                        Full name
                      </label>
                      <input
                        id="customer-name"
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Jordan Alvarez"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="customer-email"
                        className="block text-sm font-medium text-[#0F172A] mb-1.5"
                      >
                        Work email
                      </label>
                      <input
                        id="customer-email"
                        type="email"
                        required
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    <div>
                      <label
                        htmlFor="customer-org"
                        className="block text-sm font-medium text-[#0F172A] mb-1.5"
                      >
                        Organization
                      </label>
                      <input
                        id="customer-org"
                        type="text"
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                        placeholder="Company name"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="service-category"
                        className="block text-sm font-medium text-[#0F172A] mb-1.5"
                      >
                        Service category
                      </label>
                      <select
                        id="service-category"
                        value={serviceCategory}
                        onChange={(e) => setServiceCategory(e.target.value as ServiceCategory)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                      >
                        <option value="Account & Access">Account &amp; Access</option>
                        <option value="Billing & Invoices">Billing &amp; Invoices</option>
                        <option value="Technical Support">Technical Support</option>
                        <option value="Onboarding & Setup">Onboarding &amp; Setup</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="request-priority"
                        className="block text-sm font-medium text-[#0F172A] mb-1.5"
                      >
                        Priority
                      </label>
                      <select
                        id="request-priority"
                        value={priority}
                        onChange={(e) => setPriority(e.target.value as RequestPriority)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                      >
                        <option value="Standard">Standard</option>
                        <option value="Priority">Priority</option>
                        <option value="Urgent">Urgent</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="request-subject"
                      className="block text-sm font-medium text-[#0F172A] mb-1.5"
                    >
                      Subject
                    </label>
                    <input
                      id="request-subject"
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Short summary of what you need"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="request-description"
                      className="block text-sm font-medium text-[#0F172A] mb-1.5"
                    >
                      Details
                    </label>
                    <textarea
                      id="request-description"
                      rows={4}
                      required
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Include relevant invoice numbers, hostnames, or account emails."
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8] resize-y"
                    />
                  </div>

                  {submitError && (
                    <p role="alert" className="text-sm text-[#DC2626]">
                      {submitError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                  >
                    {submitting ? 'Submitting...' : 'Submit Service Request'}
                  </button>
                </form>
              )}
            </div>

            {/* Track Request Lookup */}
            <div id="track-request" className="lg:col-span-5 scroll-mt-24">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] mb-2">
                Track Request
              </h2>
              <p className="text-sm text-[#475569] mb-6">
                Enter your reference ID and verified email to view status changes and owner replies.
              </p>

              <form
                onSubmit={handleLookupSubmit}
                className="p-6 rounded-xl border border-[#E5E7EB] bg-white space-y-4"
              >
                <div>
                  <label
                    htmlFor="lookup-id"
                    className="block text-sm font-medium text-[#0F172A] mb-1.5"
                  >
                    Reference ID
                  </label>
                  <input
                    id="lookup-id"
                    type="text"
                    required
                    value={lookupId}
                    onChange={(e) => setLookupId(e.target.value)}
                    placeholder="P1-1044"
                    className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lookup-email"
                    className="block text-sm font-medium text-[#0F172A] mb-1.5"
                  >
                    Email address
                  </label>
                  <input
                    id="lookup-email"
                    type="email"
                    required
                    value={lookupEmail}
                    onChange={(e) => setLookupEmail(e.target.value)}
                    placeholder="tomasz@kestrel-marine.example"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                {lookupError && (
                  <p role="alert" className="text-sm text-[#DC2626]">
                    {lookupError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Search className="w-4 h-4" aria-hidden="true" />
                    {lookupLoading ? 'Checking...' : 'Check Status'}
                  </button>

                  <button
                    type="button"
                    onClick={handleFillSampleLookup}
                    className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Try sample P1-1044
                  </button>
                </div>
              </form>

              {trackedRequest && (
                <div className="mt-6 p-6 rounded-xl border border-[#CBD5E1] bg-white space-y-5">
                  <div className="pb-4 border-b border-[#E5E7EB]">
                    <div className="flex items-center justify-between gap-3 mb-1">
                      <span className="font-mono text-xs font-medium text-[#64748B] tabular-nums">
                        {trackedRequest.id}
                      </span>
                      <span
                        className={`text-xs font-semibold ${statusTextClass(trackedRequest.status)}`}
                      >
                        {trackedRequest.status}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-[#0F172A]">
                      {trackedRequest.subject}
                    </h3>
                    <p className="text-xs text-[#64748B] mt-1">
                      {trackedRequest.serviceCategory}
                      <span aria-hidden="true" className="mx-1.5">
                        ·
                      </span>
                      <span className={priorityTextClass(trackedRequest.priority)}>
                        {trackedRequest.priority}
                      </span>
                      <span aria-hidden="true" className="mx-1.5">
                        ·
                      </span>
                      Specialist: {trackedRequest.assignedTo}
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div className="text-sm text-[#334155]">
                      <p className="text-xs text-[#64748B] mb-1">
                        Original request · {formatDateTime(trackedRequest.createdAt)}
                      </p>
                      <p className="leading-relaxed">{trackedRequest.description}</p>
                    </div>

                    {trackedRequest.replies.map((reply) => (
                      <div key={reply.id} className="pt-3 border-t border-[#F1F5F9] text-sm">
                        <p className="text-xs text-[#64748B] mb-1">
                          <span className="font-medium text-[#0F172A]">{reply.authorName}</span>
                          <span aria-hidden="true" className="mx-1.5">
                            ·
                          </span>
                          {reply.authorRole === 'owner' ? 'Porto-1 Team' : 'Customer'}
                          <span aria-hidden="true" className="mx-1.5">
                            ·
                          </span>
                          {formatDateTime(reply.createdAt)}
                        </p>
                        <p className="text-[#334155] leading-relaxed">{reply.message}</p>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleSendCustomerReply}
                    className="pt-4 border-t border-[#E5E7EB] space-y-3"
                  >
                    <label
                      htmlFor="customer-reply"
                      className="block text-xs font-medium text-[#475569]"
                    >
                      Add a follow-up message
                    </label>
                    <textarea
                      id="customer-reply"
                      rows={2}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="Write an update for the support team..."
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8] resize-none"
                    />
                    {replyError && (
                      <p role="alert" className="text-xs text-[#DC2626]">
                        {replyError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={replySending || replyDraft.trim().length < 2}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      {replySending ? 'Sending...' : 'Send Reply'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Knowledge Base */}
        <section id="knowledge-base" className="border-t border-[#E5E7EB] bg-white scroll-mt-20">
          <div className="max-w-6xl mx-auto px-6 py-16 lg:py-20">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] mb-2">
                  Knowledge Base
                </h2>
                <p className="text-sm text-[#475569]">
                  Common guidance on domain isolation, billing requests, and account tracking.
                </p>
              </div>

              <div
                className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg w-fit"
                role="tablist"
                aria-label="Filter knowledge base topics"
              >
                {GUIDE_TOPICS.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    role="tab"
                    aria-selected={guideTopic === topic}
                    onClick={() => setGuideTopic(topic)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      guideTopic === topic
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[#E5E7EB] border-y border-[#E5E7EB]">
              {filteredGuides.map((guide) => {
                const isOpen = openGuideId === guide.id;
                return (
                  <div key={guide.id} className="py-5">
                    <button
                      type="button"
                      onClick={() => setOpenGuideId(isOpen ? '' : guide.id)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between gap-6 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                    >
                      <div>
                        <p className="text-xs text-[#64748B] mb-1">{guide.topic}</p>
                        <h3 className="font-display text-base font-semibold text-[#0F172A]">
                          {guide.question}
                        </h3>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#64748B] shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-3 text-sm leading-relaxed text-[#475569] max-w-3xl">
                        {guide.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E5E7EB] bg-[#FAFAFA]">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="text-sm text-[#475569]">
            <span className="font-display font-semibold text-[#0F172A]">Porto-1</span>
            <span aria-hidden="true" className="mx-2 text-[#CBD5E1]">
              ·
            </span>
            <span>Customer Services</span>
            <span aria-hidden="true" className="mx-2 text-[#CBD5E1]">
              ·
            </span>
            <span className="font-mono text-xs">{context.customerDomain}</span>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-[#64748B]">
            <button
              type="button"
              onClick={() => scrollToSection('submit-request')}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Submit Request
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('track-request')}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Track Request
            </button>
            {context.canSwitchPreview && onSwitchToOwner && (
              <button
                type="button"
                onClick={onSwitchToOwner}
                className="font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Owner Dashboard Preview
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
