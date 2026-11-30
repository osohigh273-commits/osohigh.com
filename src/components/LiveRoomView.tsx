import { useEffect, useState } from 'react';
import { Calendar, Lock, Radio, Settings } from 'lucide-react';
import { fetchLiveAccess } from '../lib/api';
import type { LiveEventItem, NavSection, SiteProfile } from '../types/content';

interface LiveRoomViewProps {
  profile: SiteProfile;
  liveEvents: LiveEventItem[];
  isMember: boolean;
  isAdmin: boolean;
  isSignedIn: boolean;
  onNavigate: (section: NavSection) => void;
}

export function LiveRoomView({
  profile,
  liveEvents,
  isMember,
  isAdmin,
  isSignedIn,
  onNavigate,
}: LiveRoomViewProps) {
  const [embedUrl, setEmbedUrl] = useState<string>('');
  const [configured, setConfigured] = useState<boolean>(false);
  const [loadingStream, setLoadingStream] = useState<boolean>(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const visibleEvents = isAdmin ? liveEvents : liveEvents.filter((e) => e.published);

  useEffect(() => {
    if (!isSignedIn || !isMember) {
      setEmbedUrl('');
      setConfigured(false);
      return;
    }
    let cancelled = false;
    setLoadingStream(true);
    setStreamError(null);
    fetchLiveAccess()
      .then((data) => {
        if (cancelled) return;
        setConfigured(Boolean(data.configured));
        setEmbedUrl(data.embedUrl || '');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setStreamError(err instanceof Error ? err.message : 'Unable to load live stream access.');
      })
      .finally(() => {
        if (!cancelled) setLoadingStream(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isSignedIn, isMember]);

  return (
    <div className="space-y-12 pt-2">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#2A223B]">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className="text-[#B6F238]">Owncast Direct Broadcast</span>
            <span aria-hidden="true" className="text-[#52525B]">·</span>
            <span className={profile.isLiveNow ? 'text-[#B6F238]' : 'text-[#807596]'}>
              {profile.isLiveNow ? 'Live Now' : 'Off Air'}
            </span>
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-semibold tracking-tight text-[#F7F4FB]">
            {profile.liveHeadline || 'Live Broadcast Room'}
          </h1>
          <p className="text-sm text-[#B8AECB] max-w-[56ch]">
            Self-hosted, members-only listening sessions and live sets streamed directly from osohigh.com.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="inline-flex items-center gap-1.5 px-4 py-3 min-h-[44px] rounded-xl border border-[#2A223B] bg-[#110E19] text-sm font-medium text-[#F7F4FB] hover:border-[#B6F238] transition-colors whitespace-nowrap shrink-0"
          >
            <Settings className="w-4 h-4" />
            <span>Configure Owncast</span>
          </button>
        )}
      </div>

      {/* Main Broadcast Stage */}
      <section className="rounded-2xl border border-[#2A223B] bg-[#110E19] overflow-hidden">
        {!isMember ? (
          <div className="p-10 md:p-16 flex flex-col items-start gap-5">
            <Lock className="w-6 h-6 text-[#FF38B8]" />
            <h2 className="font-display text-2xl md:text-3xl font-semibold text-[#F7F4FB] text-balance">
              Live Broadcasts Are Members-Only
            </h2>
            <p className="text-sm text-[#B8AECB] max-w-[54ch] leading-relaxed">
              The Owncast stream room is gated exclusively for active osohigh members. Join directly for $5.99/month to unlock live broadcasts, this month&apos;s release downloads, and the video room.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('membership')}
              className="px-6 py-3.5 min-h-[48px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors"
            >
              Join Membership · $5.99/mo
            </button>
          </div>
        ) : loadingStream ? (
          <div className="aspect-video flex items-center justify-center text-sm text-[#B8AECB]">
            Verifying member access…
          </div>
        ) : streamError ? (
          <div className="p-10 text-sm text-red-300">{streamError}</div>
        ) : configured && embedUrl ? (
          <div className="aspect-video bg-black">
            <iframe
              src={embedUrl}
              title="osohigh Members-Only Live Stream"
              allow="autoplay; fullscreen; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>
        ) : (
          <div className="p-10 md:p-16 flex flex-col items-start gap-4">
            <Radio className="w-6 h-6 text-[#B6F238]" />
            <h2 className="font-display text-2xl font-semibold text-[#F7F4FB]">
              {isAdmin ? 'Connect Your Owncast Server URL' : 'Broadcast Room Standby'}
            </h2>
            <p className="text-sm text-[#B8AECB] max-w-[54ch] leading-relaxed">
              {isAdmin
                ? 'Paste your private Owncast instance URL in Admin Studio (or set OWNCAST_URL in environment secrets) to activate the embedded player.'
                : 'You have full member access. When osohigh goes live, the private broadcast player will appear right here.'}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="px-5 py-3 min-h-[44px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors"
              >
                Set Owncast URL in Admin
              </button>
            )}
          </div>
        )}
      </section>

      {/* Scheduled Sessions */}
      <section className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F7F4FB]">
            Scheduled Broadcasts
          </h2>
          <span className="font-mono text-xs text-[#807596] tabular-nums">
            {visibleEvents.length} {visibleEvents.length === 1 ? 'Event' : 'Events'}
          </span>
        </div>

        {visibleEvents.length === 0 ? (
          <div className="rounded-2xl border border-[#2A223B] bg-[#110E19] p-8 text-sm text-[#B8AECB]">
            No upcoming live dates announced yet. Check back soon for the next members-only session.
          </div>
        ) : (
          <div className="divide-y divide-[#2A223B] border-y border-[#2A223B]">
            {visibleEvents.map((event) => (
              <div
                key={event.id}
                className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#B8AECB]">
                    <Calendar className="w-3.5 h-3.5 text-[#807596]" />
                    <span className="font-mono tabular-nums">{event.scheduledFor}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        event.status === 'live'
                          ? 'text-[#B6F238] font-medium'
                          : event.status === 'ended'
                          ? 'text-[#807596]'
                          : 'text-[#F7F4FB]'
                      }
                    >
                      {event.status === 'live'
                        ? 'Live Now'
                        : event.status === 'ended'
                        ? 'Completed'
                        : 'Scheduled'}
                    </span>
                    {isAdmin && !event.published && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#FF38B8]">Draft</span>
                      </>
                    )}
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#F7F4FB]">
                    {event.title}
                  </h3>
                  {event.description && (
                    <p className="text-sm text-[#B8AECB] max-w-[65ch]">{event.description}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
