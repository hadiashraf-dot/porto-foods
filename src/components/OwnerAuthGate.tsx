import {useState, type FormEvent} from 'react';
import {Lock} from 'lucide-react';
import {apiRequest} from '../lib/api';
import type {OwnerAuthStatus, PortalContext} from '../types/portal';

interface OwnerAuthGateProps {
  context: PortalContext;
  authStatus: OwnerAuthStatus;
  onAuthenticated: (token: string, email: string) => void;
  onSwitchToCustomer?: () => void;
}

export function OwnerAuthGate({
  context,
  authStatus,
  onAuthenticated,
  onSwitchToCustomer,
}: OwnerAuthGateProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isSetup = authStatus.needsSetup;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    if (isSetup) {
      if (password.length < 8) {
        setError('Choose a passcode with at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('The two passcodes do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = isSetup ? '/api/owner/setup' : '/api/owner/login';
      const data = await apiRequest<{token: string; ownerEmail: string}>(endpoint, {
        method: 'POST',
        previewPortal: context.canSwitchPreview ? 'owner' : null,
        body: {password},
      });
      setPassword('');
      setConfirmPassword('');
      onAuthenticated(data.token, data.ownerEmail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0F172A] text-[#F8FAFC] flex flex-col justify-between p-6">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-6 py-2">
        <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          Porto-1 Owner
        </span>
        {context.canSwitchPreview && onSwitchToCustomer && (
          <button
            type="button"
            onClick={onSwitchToCustomer}
            className="text-sm text-[#94A3B8] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Customer Services Preview
          </button>
        )}
      </header>

      <main className="w-full max-w-md mx-auto my-12">
        <div className="bg-[#1E293B] border border-[#334155] rounded-xl p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-lg bg-[#0F172A] border border-[#334155] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-[#93C5FD]" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-xl font-semibold text-white">
                {isSetup ? 'Set up owner access' : 'Owner sign-in'}
              </h1>
              <p className="font-mono text-xs text-[#94A3B8] mt-0.5">{context.ownerDomain}</p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[#CBD5E1] mb-6">
            {isSetup
              ? 'No OWNER_PASSCODE secret is set yet. Create the initial owner passcode now to protect this dashboard. You can override it anytime in environment settings.'
              : 'Enter your owner passcode to manage service requests, customers, and domain routing settings.'}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="owner-passcode"
                className="block text-sm font-medium text-[#E2E8F0] mb-1.5"
              >
                {isSetup ? 'Create owner passcode' : 'Owner passcode'}
              </label>
              <input
                id="owner-passcode"
                type="password"
                required
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSetup ? 'Minimum 8 characters' : 'Enter passcode'}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#475569] bg-[#0F172A] text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#60A5FA]"
              />
            </div>

            {isSetup && (
              <div>
                <label
                  htmlFor="owner-passcode-confirm"
                  className="block text-sm font-medium text-[#E2E8F0] mb-1.5"
                >
                  Confirm passcode
                </label>
                <input
                  id="owner-passcode-confirm"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter passcode"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#475569] bg-[#0F172A] text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#60A5FA]"
                />
              </div>
            )}

            {error && (
              <p role="alert" className="text-sm text-[#FCA5A5]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#2563EB] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {submitting
                ? isSetup
                  ? 'Saving...'
                  : 'Signing in...'
                : isSetup
                  ? 'Save Passcode & Open Dashboard'
                  : 'Sign In to Owner Dashboard'}
            </button>
          </form>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto py-2 text-xs text-[#64748B] flex flex-wrap items-center justify-between gap-4">
        <span>Restricted management domain</span>
        <span>
          Customer portal:{' '}
          <span className="font-mono text-[#94A3B8]">{context.customerDomain}</span>
        </span>
      </footer>
    </div>
  );
}
