/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useState} from 'react';
import {CustomerPortal} from './components/CustomerPortal';
import {OwnerAuthGate} from './components/OwnerAuthGate';
import {OwnerDashboard} from './components/OwnerDashboard';
import {apiRequest} from './lib/api';
import type {OwnerAuthStatus, PortalContext, PortalMode} from './types/portal';

function readInitialQueryPortal(): PortalMode | null {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('portal');
  if (raw === 'owner' || raw === 'customer') return raw;
  return null;
}

export default function App() {
  const [context, setContext] = useState<PortalContext | null>(null);
  const [loadError, setLoadError] = useState('');

  // Owner session token stays strictly in React memory (never localStorage/sessionStorage)
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [ownerEmail, setOwnerEmail] = useState('owner@porto-1.ai.studio');
  const [ownerAuthStatus, setOwnerAuthStatus] = useState<OwnerAuthStatus | null>(null);

  const loadPortalContext = useCallback(async (override: PortalMode | null) => {
    setLoadError('');
    try {
      const url = override ? `/api/portal/context?portal=${override}` : '/api/portal/context';
      const ctx = await apiRequest<PortalContext>(url, {
        previewPortal: override,
      });
      setContext(ctx);
      document.title =
        ctx.portal === 'owner' ? 'Porto-1 Owner Dashboard' : 'Porto-1 Customer Services';
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to determine portal context.');
    }
  }, []);

  useEffect(() => {
    loadPortalContext(readInitialQueryPortal());
  }, [loadPortalContext]);

  const refreshOwnerAuthStatus = useCallback(
    async (ctx: PortalContext, token: string | null) => {
      try {
        const status = await apiRequest<OwnerAuthStatus>('/api/owner/auth/status', {
          token,
          previewPortal: ctx.canSwitchPreview ? 'owner' : null,
        });
        setOwnerAuthStatus(status);
        setOwnerEmail(status.ownerEmail);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Unable to verify owner access.');
      }
    },
    [],
  );

  useEffect(() => {
    if (context && context.portal === 'owner') {
      refreshOwnerAuthStatus(context, ownerToken);
    }
  }, [context, ownerToken, refreshOwnerAuthStatus]);

  const handleSwitchPortal = async (nextPortal: PortalMode) => {
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('portal', nextPortal);
    window.history.replaceState({}, '', nextUrl.toString());
    await loadPortalContext(nextPortal);
  };

  const handleOwnerAuthenticated = (token: string, email: string) => {
    setOwnerToken(token);
    setOwnerEmail(email);
    setOwnerAuthStatus((prev) => ({
      needsSetup: false,
      envPasscodeConfigured: prev?.envPasscodeConfigured ?? false,
      authenticated: true,
      ownerEmail: email,
    }));
  };

  const handleOwnerLogout = useCallback(async () => {
    if (ownerToken && context) {
      try {
        await apiRequest('/api/owner/logout', {
          method: 'POST',
          token: ownerToken,
          previewPortal: context.canSwitchPreview ? 'owner' : null,
        });
      } catch {
        // Ignore network errors when clearing in-memory session
      }
    }
    setOwnerToken(null);
    setOwnerAuthStatus((prev) =>
      prev ? {...prev, authenticated: false} : null,
    );
  }, [ownerToken, context]);

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E5E7EB] rounded-xl p-6 text-center space-y-3">
          <h1 className="font-display text-lg font-semibold text-[#0F172A]">
            Unable to load portal
          </h1>
          <p className="text-sm text-[#475569]">{loadError}</p>
          <button
            type="button"
            onClick={() => loadPortalContext(readInitialQueryPortal())}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg cursor-pointer"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  if (!context) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center p-6">
        <p className="text-sm text-[#64748B]">Loading Porto-1...</p>
      </div>
    );
  }

  if (context.portal === 'owner') {
    if (!ownerAuthStatus) {
      return (
        <div className="min-h-screen bg-[#0F172A] flex items-center justify-center p-6">
          <p className="text-sm text-[#94A3B8]">Checking owner access...</p>
        </div>
      );
    }

    if (!ownerToken || !ownerAuthStatus.authenticated) {
      return (
        <OwnerAuthGate
          context={context}
          authStatus={ownerAuthStatus}
          onAuthenticated={handleOwnerAuthenticated}
          onSwitchToCustomer={
            context.canSwitchPreview ? () => handleSwitchPortal('customer') : undefined
          }
        />
      );
    }

    return (
      <OwnerDashboard
        context={context}
        token={ownerToken}
        ownerEmail={ownerEmail}
        onLogout={handleOwnerLogout}
        onSwitchToCustomer={
          context.canSwitchPreview ? () => handleSwitchPortal('customer') : undefined
        }
        onContextChange={setContext}
      />
    );
  }

  return (
    <CustomerPortal
      context={context}
      onSwitchToOwner={context.canSwitchPreview ? () => handleSwitchPortal('owner') : undefined}
    />
  );
}
