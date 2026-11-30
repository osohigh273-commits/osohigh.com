import { useState } from 'react';
import { Check, CreditCard, ExternalLink, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { openStripePortal, startStripeCheckout } from '../lib/api';
import type { NavSection } from '../types/content';

interface MembershipViewProps {
  onNavigate: (section: NavSection) => void;
}

export function MembershipView({ onNavigate }: MembershipViewProps) {
  const {
    user,
    membership,
    membershipLoading,
    isAdmin,
    authError,
    signInWithGoogle,
    signOutUser,
  } = useAuth();
  const [busyAction, setBusyAction] = useState<'checkout' | 'portal' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const params = new URLSearchParams(window.location.search);
  const checkoutParam = params.get('checkout');

  const handleCheckout = async () => {
    setActionError(null);
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setBusyAction('checkout');
    try {
      const { url } = await startStripeCheckout();
      if (url) {
        window.location.assign(url);
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to start Stripe checkout.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePortal = async () => {
    setActionError(null);
    setBusyAction('portal');
    try {
      const { url } = await openStripePortal();
      if (url) {
        window.location.assign(url);
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to open Stripe Customer Portal.');
    } finally {
      setBusyAction(null);
    }
  };

  const benefits = [
    "Stream this month's osohigh releases directly on osohigh.com",
    "Private, expiring signed downloads for this month's master tracks",
    'Gated music videos and studio sessions via Cloudflare Stream signed tokens',
    'Members-only Owncast live broadcasts and listening rooms',
    'Cancel or manage billing anytime through Stripe Customer Portal',
  ];

  return (
    <div className="space-y-12 pt-2">
      <div className="space-y-2 pb-8 border-b border-[#2A223B]">
        <p className="text-xs font-mono text-[#FF38B8]">Direct Membership · Stripe Billing</p>
        <h1 className="font-display text-4xl md:text-5xl font-semibold tracking-tight text-[#F7F4FB]">
          One Tier. Direct Support.
        </h1>
        <p className="text-sm text-[#B8AECB] max-w-[58ch]">
          No Bandcamp fees, no Patreon middlemen, no third-party storefronts. Your $5.99/month goes straight to osohigh.
        </p>
      </div>

      {checkoutParam === 'success' && (
        <div className="px-5 py-4 rounded-xl border border-[#B6F238]/40 bg-[#B6F238]/10 text-sm text-[#F7F4FB]">
          Thank you for joining osohigh. Your direct membership access is active across This Month&apos;s Releases, Video, and Live.
        </div>
      )}

      {checkoutParam === 'canceled' && (
        <div className="px-5 py-4 rounded-xl border border-[#2A223B] bg-[#110E19] text-sm text-[#B8AECB]">
          Checkout was canceled — no charge was made. You can join whenever you are ready.
        </div>
      )}

      {(authError || actionError) && (
        <div className="px-5 py-4 rounded-xl border border-red-500/30 bg-red-950/20 text-sm text-red-200">
          {actionError || authError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Primary Plan Card */}
        <section className="lg:col-span-7 rounded-2xl border border-[#2A223B] bg-[#110E19] p-8 md:p-10 space-y-8">
          <div className="flex flex-wrap items-baseline justify-between gap-4 pb-6 border-b border-[#2A223B]">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#F7F4FB]">
                osohigh Vault Access
              </h2>
              <p className="text-sm text-[#B8AECB] mt-1">
                This month&apos;s releases, videos, and live rooms on osohigh.com.
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="font-mono text-4xl font-semibold text-[#FF38B8] tabular-nums">$5.99</p>
              <p className="text-xs text-[#807596] font-mono">USD / month</p>
            </div>
          </div>

          <ul className="space-y-3.5">
            {benefits.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm text-[#DFD8EE] leading-relaxed">
                <Check className="w-4 h-4 text-[#B6F238] mt-1 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            {membership.isMember ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('music')}
                  className="px-6 py-3.5 min-h-[48px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors"
                >
                  Open This Month&apos;s Releases
                </button>
                {membership.hasBillingPortal && (
                  <button
                    type="button"
                    onClick={handlePortal}
                    disabled={busyAction === 'portal'}
                    className="inline-flex items-center gap-2 px-5 py-3.5 min-h-[48px] rounded-xl border border-[#2A223B] text-sm font-medium text-[#F7F4FB] hover:border-[#A855F7] hover:bg-[#181324] transition-colors"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>{busyAction === 'portal' ? 'Opening Portal…' : 'Manage Billing'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={handleCheckout}
                disabled={busyAction === 'checkout' || membershipLoading}
                className="w-full sm:w-auto px-7 py-3.5 min-h-[48px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors disabled:opacity-60"
              >
                {!user
                  ? 'Sign In & Join · $5.99/mo'
                  : busyAction === 'checkout'
                  ? 'Redirecting to Stripe…'
                  : 'Subscribe via Stripe · $5.99/mo'}
              </button>
            )}
          </div>
        </section>

        {/* Account Status Panel */}
        <aside className="lg:col-span-5 rounded-2xl border border-[#2A223B] bg-[#110E19] p-8 space-y-6">
          <h3 className="font-display text-lg font-semibold text-[#F7F4FB]">
            Account & Access
          </h3>

          {!user ? (
            <div className="space-y-4">
              <p className="text-sm text-[#B8AECB] leading-relaxed">
                Sign in with Google to activate your membership, access private downloads, or manage your artist studio.
              </p>
              <button
                type="button"
                onClick={signInWithGoogle}
                className="w-full py-3.5 px-5 min-h-[48px] rounded-xl border border-[#2A223B] bg-[#181324] text-sm font-medium text-[#F7F4FB] hover:border-[#FF38B8] transition-colors"
              >
                Continue with Google
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-1 pb-4 border-b border-[#2A223B]">
                <p className="text-sm font-medium text-[#F7F4FB]">
                  {user.displayName || 'Member Account'}
                </p>
                <p className="text-xs font-mono text-[#B8AECB] break-all">{user.email}</p>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[#807596]">Access Level</span>
                  <span className="font-medium text-[#F7F4FB]">
                    {isAdmin
                      ? 'Artist Admin (Full Access)'
                      : membership.isMember
                      ? 'Active Member'
                      : 'Free Visitor'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#807596]">Billing Status</span>
                  <span className="font-mono text-xs text-[#DFD8EE]">
                    {isAdmin ? 'owner' : membership.status}
                  </span>
                </div>
                {membership.currentPeriodEnd && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#807596]">Renews</span>
                    <span className="font-mono text-xs text-[#DFD8EE] tabular-nums">
                      {new Date(membership.currentPeriodEnd).toLocaleDateString()}
                    </span>
                  </div>
                )}
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 min-h-[44px] rounded-xl bg-[#A855F7]/15 border border-[#A855F7]/40 text-sm font-medium text-[#E9D5FF] hover:bg-[#A855F7]/25 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Open Admin Studio</span>
                </button>
              )}

              <button
                type="button"
                onClick={signOutUser}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 min-h-[44px] rounded-xl border border-[#2A223B] text-sm font-medium text-[#B8AECB] hover:text-[#F7F4FB] hover:bg-[#181324] transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
