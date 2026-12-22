import {useState, type FormEvent} from 'react';
import {Check, Copy} from 'lucide-react';
import {apiRequest} from '../lib/api';
import type {DomainConfig, PortalContext} from '../types/portal';

interface DomainSetupPanelProps {
  context: PortalContext;
  token: string;
  config: DomainConfig;
  onConfigUpdated: (nextConfig: DomainConfig, nextContext: PortalContext) => void;
}

export function DomainSetupPanel({
  context,
  token,
  config,
  onConfigUpdated,
}: DomainSetupPanelProps) {
  const [customerDomain, setCustomerDomain] = useState(config.customerDomain);
  const [ownerDomain, setOwnerDomain] = useState(config.ownerDomain);
  const [previewSwitchEnabled, setPreviewSwitchEnabled] = useState(config.previewSwitchEnabled);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSavedMessage('');
    setSaving(true);
    try {
      const data = await apiRequest<{config: DomainConfig; context: PortalContext}>(
        '/api/owner/domain-config',
        {
          method: 'PATCH',
          token,
          previewPortal: context.canSwitchPreview ? 'owner' : null,
          body: {
            customerDomain,
            ownerDomain,
            previewSwitchEnabled,
          },
        },
      );
      setCustomerDomain(data.config.customerDomain);
      setOwnerDomain(data.config.ownerDomain);
      setPreviewSwitchEnabled(data.config.previewSwitchEnabled);
      onConfigUpdated(data.config, data.context);
      setSavedMessage('Domain routing configuration updated on the running server.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update domain configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const activeCustomer = customerDomain.trim() || config.customerDomain;
  const activeOwner = ownerDomain.trim() || config.ownerDomain;
  const ownerSubLabel = activeOwner.endsWith(`.${activeCustomer}`)
    ? activeOwner.slice(0, -(activeCustomer.length + 1))
    : activeOwner;

  const envSnippet = `CUSTOMER_DOMAIN="${activeCustomer}"
OWNER_DOMAIN="${activeOwner}"
OWNER_PASSCODE="your-strong-passcode"
PORTAL_ALLOW_PREVIEW_SWITCH="false"`;

  const nginxSnippet = `server {
  listen 443 ssl;
  server_name ${activeCustomer};
  location /api/owner/ { return 403; }
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
  }
}

server {
  listen 443 ssl;
  server_name ${activeOwner};
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
  }
}`;

  const cloudRunSnippet = `gcloud beta run domain-mappings create \\
  --service=porto-1 --domain=${activeCustomer} --region=asia-northeast1

gcloud beta run domain-mappings create \\
  --service=porto-1 --domain=${activeOwner} --region=asia-northeast1`;

  return (
    <div className="space-y-8">
      {/* Live Host Separation Status */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#E2E8F0] bg-white rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]">
        <div className="p-5">
          <p className="text-xs text-[#64748B] mb-1">Active Host</p>
          <p className="font-mono text-sm font-medium text-[#0F172A] truncate">
            {context.activeHost}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#64748B] mb-1">Customer Services Host</p>
          <p className="font-mono text-sm font-medium text-[#0F172A] truncate">
            {config.customerDomain}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#64748B] mb-1">Owner Dashboard Host</p>
          <p className="font-mono text-sm font-medium text-[#1D4ED8] truncate">
            {config.ownerDomain}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#64748B] mb-1">Routing Mode</p>
          <p className="text-sm font-semibold text-[#0F172A]">
            {context.domainSeparated ? 'Strict host split' : 'Preview host (switchable)'}
          </p>
        </div>
      </div>

      {/* Domain Configuration Form */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-6">
        <h2 className="font-display text-lg font-semibold text-[#0F172A] mb-1">
          Configure Separated Hostnames
        </h2>
        <p className="text-sm text-[#475569] mb-6 max-w-2xl">
          The server checks the incoming <span className="font-mono text-xs">Host</span> /{' '}
          <span className="font-mono text-xs">X-Forwarded-Host</span> header on every request. When
          live on separate DNS domains, the customer hostname blocks{' '}
          <span className="font-mono text-xs">/api/owner/*</span> requests with HTTP 403.
        </p>

        <form onSubmit={handleSave} className="space-y-5 max-w-3xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label
                htmlFor="cfg-customer-domain"
                className="block text-sm font-medium text-[#0F172A] mb-1.5"
              >
                Customer Services domain
              </label>
              <input
                id="cfg-customer-domain"
                type="text"
                required
                value={customerDomain}
                onChange={(e) => setCustomerDomain(e.target.value)}
                placeholder="porto-1.ai.studio"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label
                htmlFor="cfg-owner-domain"
                className="block text-sm font-medium text-[#0F172A] mb-1.5"
              >
                Owner Dashboard domain
              </label>
              <input
                id="cfg-owner-domain"
                type="text"
                required
                value={ownerDomain}
                onChange={(e) => setOwnerDomain(e.target.value)}
                placeholder="owner.porto-1.ai.studio"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={previewSwitchEnabled}
              onChange={(e) => setPreviewSwitchEnabled(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-[#CBD5E1] text-[#1D4ED8] focus:ring-[#1D4ED8]"
            />
            <span className="text-sm text-[#334155]">
              Allow portal preview switching on local and <span className="font-mono text-xs">*.run.app</span>{' '}
              preview hosts (always ignored on custom production domains).
            </span>
          </label>

          {error && (
            <p role="alert" className="text-sm text-[#DC2626]">
              {error}
            </p>
          )}
          {savedMessage && <p className="text-sm text-[#16A34A]">{savedMessage}</p>}

          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Domain Routing'}
          </button>
        </form>
      </section>

      {/* DNS Records Table */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="p-6 border-b border-[#E2E8F0]">
          <h2 className="font-display text-lg font-semibold text-[#0F172A] mb-1">
            DNS Records to Create
          </h2>
          <p className="text-sm text-[#475569]">
            External DNS records cannot be edited from inside the app. Add these records in your
            domain registrar or hosting panel so each domain points to this deployment with TLS.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <th className="py-3 px-6">Portal</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Host / Name</th>
                <th className="py-3 px-4">Value</th>
                <th className="py-3 px-6 text-right">TTL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              <tr className="hover:bg-[#F8FAFC]">
                <td className="py-3 px-6 font-medium text-[#0F172A] whitespace-nowrap">
                  Customer Services
                </td>
                <td className="py-3 px-4 font-mono text-xs text-[#334155]">CNAME</td>
                <td className="py-3 px-4 font-mono text-xs text-[#0F172A]">@</td>
                <td className="py-3 px-4 font-mono text-xs text-[#475569]">
                  ghs.googlehosted.com.
                </td>
                <td className="py-3 px-6 font-mono text-xs text-[#64748B] text-right tabular-nums">
                  300
                </td>
              </tr>
              <tr className="hover:bg-[#F8FAFC]">
                <td className="py-3 px-6 font-medium text-[#0F172A] whitespace-nowrap">
                  Owner Dashboard
                </td>
                <td className="py-3 px-4 font-mono text-xs text-[#334155]">CNAME</td>
                <td className="py-3 px-4 font-mono text-xs text-[#1D4ED8]">{ownerSubLabel}</td>
                <td className="py-3 px-4 font-mono text-xs text-[#475569]">
                  ghs.googlehosted.com.
                </td>
                <td className="py-3 px-6 font-mono text-xs text-[#64748B] text-right tabular-nums">
                  300
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Deployment Snippets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              Production Environment Variables
            </h3>
            <button
              type="button"
              onClick={() => handleCopy('env', envSnippet)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedKey === 'env' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>
          <pre className="p-5 text-xs font-mono text-[#0F172A] bg-[#F8FAFC] overflow-x-auto leading-relaxed flex-1">
            {envSnippet}
          </pre>
        </section>

        <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              Cloud Run Domain Mapping
            </h3>
            <button
              type="button"
              onClick={() => handleCopy('cloudrun', cloudRunSnippet)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedKey === 'cloudrun' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>
          <pre className="p-5 text-xs font-mono text-[#0F172A] bg-[#F8FAFC] overflow-x-auto leading-relaxed flex-1">
            {cloudRunSnippet}
          </pre>
        </section>
      </div>

      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
          <h3 className="font-display text-sm font-semibold text-[#0F172A]">
            Optional Nginx Reverse Proxy Rules
          </h3>
          <button
            type="button"
            onClick={() => handleCopy('nginx', nginxSnippet)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedKey === 'nginx' ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                Copy
              </>
            )}
          </button>
        </div>
        <pre className="p-5 text-xs font-mono text-[#0F172A] bg-[#F8FAFC] overflow-x-auto leading-relaxed">
          {nginxSnippet}
        </pre>
      </section>
    </div>
  );
}
