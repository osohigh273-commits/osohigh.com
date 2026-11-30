import { useState } from 'react';
import { ArrowRight, ExternalLink, X } from 'lucide-react';
import { MediaSlotFrame } from './MediaSlotFrame';
import {
  isSafeHttpUrl,
  type LiveEventItem,
  type NavSection,
  type SiteProfile,
  type TrackItem,
  type VideoItem,
} from '../types/content';

interface HomeViewProps {
  profile: SiteProfile;
  tracks: TrackItem[];
  videos: VideoItem[];
  liveEvents: LiveEventItem[];
  isMember: boolean;
  isAdmin: boolean;
  onNavigate: (section: NavSection) => void;
}

export function HomeView({
  profile,
  tracks,
  videos,
  liveEvents,
  isMember,
  isAdmin,
  onNavigate,
}: HomeViewProps) {
  const [lightbox, setLightbox] = useState<{ url: string; alt: string } | null>(null);

  const publishedTracks = tracks.filter((t) => t.published);
  const publishedVideos = videos.filter((v) => v.published);
  const upcomingLive = liveEvents.filter((e) => e.published && e.status !== 'ended');

  const socials = [
    { label: 'Instagram', url: profile.instagramUrl },
    { label: 'YouTube', url: profile.youtubeUrl },
    { label: 'X', url: profile.xUrl },
    { label: 'TikTok', url: profile.tiktokUrl },
  ].filter((s) => s.url && isSafeHttpUrl(s.url));

  const displayName = profile.artistName || 'osohigh';

  return (
    <div className="space-y-20 md:space-y-28">
      {/* Split-Screen Editorial Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch pt-4 md:pt-8">
        <div className="lg:col-span-6 flex flex-col justify-between gap-10 py-2">
          <div className="space-y-6">
            <div className="flex items-center gap-2.5 text-xs text-[#B8AECB]">
              <span className="font-mono text-[#FF38B8]">{profile.domain || 'osohigh.com'}</span>
              <span aria-hidden="true">·</span>
              <span>Direct to Fan</span>
              {profile.isLiveNow && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('live')}
                    className="text-[#B6F238] font-medium hover:underline"
                  >
                    Live Broadcast On Air
                  </button>
                </>
              )}
            </div>

            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-semibold tracking-tight leading-[0.98] text-[#F7F4FB] text-balance">
              {displayName}
            </h1>

            <p className="text-lg md:text-xl text-[#DFD8EE] leading-relaxed max-w-[46ch]">
              {profile.tagline ||
                "This month's releases, private lossless downloads, gated video sessions, and members-only live broadcasts — direct from osohigh."}
            </p>

            {profile.bio ? (
              <p className="text-[15px] text-[#B8AECB] leading-[1.7] max-w-[58ch] whitespace-pre-line">
                {profile.bio}
              </p>
            ) : (
              <p className="text-sm text-[#807596] leading-relaxed max-w-[54ch]">
                {isAdmin
                  ? 'Your bio slot is ready. Open Admin Studio to add your artist bio, tagline, and social links.'
                  : "Official home of osohigh. No streaming middlemen, no third-party storefronts — this month's releases live right here."}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            {isMember ? (
              <button
                type="button"
                onClick={() => onNavigate('music')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors whitespace-nowrap"
              >
                <span>This Month&apos;s Releases</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('membership')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors whitespace-nowrap"
              >
                <span>Join Direct · $5.99/mo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('music')}
              className="inline-flex items-center justify-center px-5 py-3.5 min-h-[48px] rounded-xl border border-[#2A223B] bg-[#110E19] text-sm font-medium text-[#F7F4FB] hover:border-[#A855F7] hover:bg-[#181324] transition-colors whitespace-nowrap"
            >
              This Month&apos;s Releases
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex items-center justify-center px-4 py-3.5 min-h-[48px] text-sm font-medium text-[#B6F238] hover:underline whitespace-nowrap"
              >
                Edit Profile & Slots
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="relative h-full">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-1 rounded-[22px] bg-gradient-to-tr from-[#FF38B8]/25 via-[#A855F7]/20 to-[#5CE1FF]/20 blur-xl opacity-70"
            />
            <MediaSlotFrame
              src={profile.heroImageUrl}
              alt={`${displayName} — How Could I?`}
              slotIndex="00"
              slotLabel="Hero Portrait Slot"
              aspectHint="3:4 Portrait"
              className="relative w-full aspect-[3/4] lg:aspect-auto lg:h-full lg:min-h-[560px]"
              isAdmin={isAdmin}
              onManageSlot={() => onNavigate('admin')}
              onImageClick={(url, alt) => setLightbox({ url, alt })}
            />
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Direct-to-Fan Strip (Placed below hero split) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#2A223B]">
        <div className="py-6 pr-6 border-b lg:border-b-0 border-r border-[#2A223B]">
          <p className="font-mono text-2xl font-medium text-[#FF38B8] tabular-nums">$5.99</p>
          <p className="text-xs text-[#B8AECB] mt-1">Monthly direct membership</p>
        </div>
        <div className="py-6 pl-6 lg:px-6 border-b lg:border-b-0 lg:border-r border-[#2A223B]">
          <p className="font-mono text-2xl font-medium text-[#F7F4FB] tabular-nums">
            {String(publishedTracks.length).padStart(2, '0')}
          </p>
          <p className="text-xs text-[#B8AECB] mt-1">This month&apos;s releases</p>
        </div>
        <div className="py-6 pr-6 lg:px-6 border-r border-[#2A223B]">
          <p className="font-mono text-2xl font-medium text-[#F7F4FB] tabular-nums">
            {String(publishedVideos.length).padStart(2, '0')}
          </p>
          <p className="text-xs text-[#B8AECB] mt-1">Gated video reels</p>
        </div>
        <div className="py-6 pl-6">
          <p className="font-mono text-2xl font-medium text-[#B6F238] tabular-nums">
            {String(upcomingLive.length).padStart(2, '0')}
          </p>
          <p className="text-xs text-[#B8AECB] mt-1">Upcoming live sessions</p>
        </div>
      </section>

      {/* Editorial Artwork & Visual Archive (4-Frame Square Grid showcasing all uploaded visuals) */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#F7F4FB]">
              01. Visual Archive
            </h2>
            <p className="text-sm text-[#B8AECB]">
              Official cover visuals, neon artwork, and visuals from {displayName}. Click any frame to view full size.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="text-sm font-medium text-[#FF38B8] hover:underline whitespace-nowrap shrink-0"
            >
              Manage Photos
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <MediaSlotFrame
            src={profile.galleryImage1Url}
            alt="osohigh — ZBC zooted, booted, coluded"
            slotIndex="01"
            slotLabel="Gallery Frame One"
            aspectHint="1:1 Square"
            caption="ZBC · osohigh"
            className="aspect-square"
            isAdmin={isAdmin}
            onManageSlot={() => onNavigate('admin')}
            onImageClick={(url, alt) => setLightbox({ url, alt })}
          />
          <MediaSlotFrame
            src={profile.galleryImage2Url}
            alt="osohigh — Old Moves"
            slotIndex="02"
            slotLabel="Gallery Frame Two"
            aspectHint="1:1 Square"
            caption="Old Moves"
            className="aspect-square"
            isAdmin={isAdmin}
            onManageSlot={() => onNavigate('admin')}
            onImageClick={(url, alt) => setLightbox({ url, alt })}
          />
          <MediaSlotFrame
            src={profile.galleryImage3Url}
            alt="osohigh — I'm Allergic to the Fake featuring Raymos"
            slotIndex="03"
            slotLabel="Gallery Frame Three"
            aspectHint="1:1 Square"
            caption="I'm Allergic to the Fake"
            className="aspect-square"
            isAdmin={isAdmin}
            onManageSlot={() => onNavigate('admin')}
            onImageClick={(url, alt) => setLightbox({ url, alt })}
          />
          <MediaSlotFrame
            src={profile.galleryImage4Url}
            alt="OSODARULER official emblem"
            slotIndex="04"
            slotLabel="Gallery Frame Four"
            aspectHint="1:1 Square"
            caption="OSODARULER"
            className="aspect-square"
            isAdmin={isAdmin}
            onManageSlot={() => onNavigate('admin')}
            onImageClick={(url, alt) => setLightbox({ url, alt })}
          />
        </div>
      </section>

      {/* Three Pillars of the Direct Vault */}
      <section className="space-y-8">
        <div className="space-y-1">
          <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#F7F4FB]">
            02. Inside the Membership
          </h2>
          <p className="text-sm text-[#B8AECB]">
            Built without Bandcamp, Patreon, or third-party platforms taking a cut.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <button
            type="button"
            onClick={() => onNavigate('music')}
            className="text-left p-7 rounded-2xl bg-[#110E19] border border-[#2A223B] hover:border-[#FF38B8]/60 transition-colors flex flex-col justify-between gap-6 group"
          >
            <div className="space-y-3">
              <p className="font-mono text-xs text-[#FF38B8] tabular-nums">01 · Private Storage</p>
              <h3 className="font-display text-xl font-semibold text-[#F7F4FB]">
                This Month&apos;s Releases
              </h3>
              <p className="text-sm text-[#B8AECB] leading-relaxed">
                Stream this month&apos;s releases and download master files via private, time-limited signed links. Zero public MP3 URLs.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#F7F4FB] group-hover:text-[#FF38B8] transition-colors">
              <span>Open This Month&apos;s Releases</span>
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('video')}
            className="text-left p-7 rounded-2xl bg-[#110E19] border border-[#2A223B] hover:border-[#A855F7]/60 transition-colors flex flex-col justify-between gap-6 group"
          >
            <div className="space-y-3">
              <p className="font-mono text-xs text-[#A855F7] tabular-nums">02 · Cloudflare Stream</p>
              <h3 className="font-display text-xl font-semibold text-[#F7F4FB]">
                Gated Video Room
              </h3>
              <p className="text-sm text-[#B8AECB] leading-relaxed">
                Music videos, studio sessions, and visualizers delivered through signed playback tokens exclusively for members.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#F7F4FB] group-hover:text-[#A855F7] transition-colors">
              <span>Enter Video Room</span>
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('live')}
            className="text-left p-7 rounded-2xl bg-[#110E19] border border-[#2A223B] hover:border-[#B6F238]/60 transition-colors flex flex-col justify-between gap-6 group"
          >
            <div className="space-y-3">
              <p className="font-mono text-xs text-[#B6F238] tabular-nums">03 · Owncast Live</p>
              <h3 className="font-display text-xl font-semibold text-[#F7F4FB]">
                Members-Only Broadcasts
              </h3>
              <p className="text-sm text-[#B8AECB] leading-relaxed">
                Self-hosted live listening sessions and performances unlocked only when signed in with an active membership.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#F7F4FB] group-hover:text-[#B6F238] transition-colors">
              <span>Enter Live Room</span>
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="pt-10 pb-8 border-t border-[#2A223B] flex flex-col sm:flex-row sm:items-center justify-between gap-6 text-sm text-[#B8AECB]">
        <div className="flex flex-wrap items-center gap-3">
          {profile.galleryImage4Url && isSafeHttpUrl(profile.galleryImage4Url) && (
            <img
              src={profile.galleryImage4Url}
              alt="osohigh emblem"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-full object-cover border border-[#FF38B8]/50"
            />
          )}
          <span className="font-display font-semibold text-[#F7F4FB]">{displayName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-xs text-[#807596]">{profile.domain || 'osohigh.com'}</span>
          {profile.contactEmail && (
            <>
              <span aria-hidden="true">·</span>
              <a
                href={`mailto:${encodeURIComponent(profile.contactEmail)}`}
                className="hover:text-[#FF38B8] transition-colors"
              >
                {profile.contactEmail}
              </a>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-5">
          {socials.length > 0 ? (
            socials.map((s) => (
              <a
                key={s.label}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sm text-[#B8AECB] hover:text-[#FF38B8] transition-colors"
              >
                <span>{s.label}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ))
          ) : (
            <span className="text-xs text-[#807596]">
              {isAdmin ? 'Add your social links in Admin Studio' : 'Direct Artist Platform'}
            </span>
          )}
        </div>
      </footer>

      {/* Lightbox Modal */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-[#07060B]/92 backdrop-blur-md flex items-center justify-center p-4 md:p-10"
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            aria-label="Close image"
            className="absolute top-5 right-5 w-11 h-11 rounded-full bg-[#181324] border border-[#2A223B] text-[#F7F4FB] flex items-center justify-center hover:border-[#FF38B8] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightbox.url}
            alt={lightbox.alt}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] object-contain rounded-xl border border-[#2A223B]"
          />
        </div>
      )}
    </div>
  );
}
