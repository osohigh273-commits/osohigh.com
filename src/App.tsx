import { useCallback, useEffect, useState } from 'react';
import { Disc3, Film, Home, Radio, ShieldCheck, User } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useCatalogData } from './hooks/useCatalogData';
import { HomeView } from './components/HomeView';
import { MusicVaultView } from './components/MusicVaultView';
import { VideoRoomView } from './components/VideoRoomView';
import { LiveRoomView } from './components/LiveRoomView';
import { MembershipView } from './components/MembershipView';
import { AdminStudioView } from './components/AdminStudioView';
import { AudioPlayerDock } from './components/AudioPlayerDock';
import { requestSignedMediaUrl } from './lib/api';
import type { NavSection, TrackItem } from './types/content';

function getInitialSection(): NavSection {
  const tab = new URLSearchParams(window.location.search).get('tab');
  if (tab === 'music' || tab === 'video' || tab === 'live' || tab === 'membership' || tab === 'admin') {
    return tab;
  }
  return 'home';
}

function AppShell() {
  const { user, authReady, membership, isAdmin } = useAuth();
  const { profile, tracks, videos, liveEvents } = useCatalogData(isAdmin, authReady);

  const [section, setSection] = useState<NavSection>(getInitialSection);
  const [playingTrack, setPlayingTrack] = useState<{ track: TrackItem; url: string } | null>(null);
  const [downloadingDock, setDownloadingDock] = useState(false);

  const navigate = useCallback((next: NavSection) => {
    setSection(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (section === 'admin' && authReady && !isAdmin) {
      setSection('home');
    }
  }, [section, authReady, isAdmin]);

  const playableTracks = tracks.filter((t) => (isAdmin ? true : t.published));

  const playAdjacentTrack = async (delta: number) => {
    if (!playingTrack || playableTracks.length < 2) return;
    const idx = playableTracks.findIndex((t) => t.id === playingTrack.track.id);
    if (idx === -1) return;
    const nextTrack = playableTracks[(idx + delta + playableTracks.length) % playableTracks.length];
    if (!membership.isMember && nextTrack.accessLevel !== 'preview') return;
    try {
      const signed = await requestSignedMediaUrl({
        storageKey: nextTrack.storageKey,
        kind: 'audio',
        disposition: 'stream',
        downloadName: nextTrack.title,
      });
      setPlayingTrack({ track: nextTrack, url: signed.url });
    } catch {
      // Keep current track if signing fails
    }
  };

  const handleDockDownload = async (track: TrackItem) => {
    if (!membership.isMember) {
      navigate('membership');
      return;
    }
    setDownloadingDock(true);
    try {
      const signed = await requestSignedMediaUrl({
        storageKey: track.storageKey,
        kind: 'audio',
        disposition: 'download',
        downloadName: `${track.title} - osohigh`,
      });
      const link = document.createElement('a');
      link.href = signed.url;
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // Handled gracefully
    } finally {
      setDownloadingDock(false);
    }
  };

  const desktopNav: { id: NavSection; label: string }[] = [
    { id: 'music', label: 'Releases' },
    { id: 'video', label: 'Video' },
    { id: 'live', label: 'Live' },
    { id: 'membership', label: 'Membership' },
    ...(isAdmin ? [{ id: 'admin' as NavSection, label: 'Admin' }] : []),
  ];

  const mobileTabs: { id: NavSection; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'music', label: 'Releases', icon: Disc3 },
    { id: 'video', label: 'Video', icon: Film },
    { id: 'live', label: 'Live', icon: Radio },
    isAdmin
      ? { id: 'admin', label: 'Admin', icon: ShieldCheck }
      : { id: 'membership', label: user ? 'Account' : 'Join', icon: User },
  ];

  return (
    <div className="min-h-screen text-[#F7F4FB] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-14 md:h-16 border-b border-[#2A223B] bg-[#07060B]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 md:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-display text-xl font-semibold tracking-tight text-[#F7F4FB] whitespace-nowrap shrink-0 hover:text-[#FF38B8] transition-colors"
          >
            {profile.artistName || 'osohigh'}
          </button>

          {/* Zone 2: 4-5 Concise Single-Line Nav Links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
            {desktopNav.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors py-1 border-b ${
                    active
                      ? 'text-[#F7F4FB] border-[#FF38B8]'
                      : 'text-[#B8AECB] border-transparent hover:text-[#F7F4FB]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigate(isAdmin && section !== 'admin' ? 'admin' : 'membership')}
              className="px-4 py-2 min-h-[40px] rounded-lg bg-[#FF38B8] text-[#07060B] text-xs font-semibold hover:bg-[#FF57C4] transition-colors whitespace-nowrap shrink-0"
            >
              {isAdmin
                ? 'Admin Studio'
                : membership.isMember
                ? 'Member Account'
                : user
                ? 'Upgrade · $5.99'
                : 'Join · $5.99/mo'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12 ${
          playingTrack ? 'pb-40 md:pb-28' : 'pb-24 md:pb-16'
        }`}
      >
        {section === 'home' && (
          <HomeView
            profile={profile}
            tracks={tracks}
            videos={videos}
            liveEvents={liveEvents}
            isMember={membership.isMember}
            isAdmin={isAdmin}
            onNavigate={navigate}
          />
        )}

        {section === 'music' && (
          <MusicVaultView
            tracks={tracks}
            isMember={membership.isMember}
            isAdmin={isAdmin}
            activeTrackId={playingTrack?.track.id || null}
            onPlayTrack={(track, url) => setPlayingTrack({ track, url })}
            onNavigate={navigate}
          />
        )}

        {section === 'video' && (
          <VideoRoomView
            videos={videos}
            isMember={membership.isMember}
            isAdmin={isAdmin}
            onNavigate={navigate}
          />
        )}

        {section === 'live' && (
          <LiveRoomView
            profile={profile}
            liveEvents={liveEvents}
            isMember={membership.isMember}
            isAdmin={isAdmin}
            isSignedIn={Boolean(user)}
            onNavigate={navigate}
          />
        )}

        {section === 'membership' && <MembershipView onNavigate={navigate} />}

        {section === 'admin' && (
          <AdminStudioView
            profile={profile}
            tracks={tracks}
            videos={videos}
            liveEvents={liveEvents}
            isAdmin={isAdmin}
          />
        )}
      </main>

      {/* Active Signed Audio Player Dock */}
      {playingTrack && (
        <AudioPlayerDock
          track={playingTrack.track}
          signedStreamUrl={playingTrack.url}
          onClose={() => setPlayingTrack(null)}
          onNext={playableTracks.length > 1 ? () => playAdjacentTrack(1) : undefined}
          onPrev={playableTracks.length > 1 ? () => playAdjacentTrack(-1) : undefined}
          onDownload={handleDockDownload}
          downloading={downloadingDock}
        />
      )}

      {/* Mobile Bottom Thumb Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#2A223B] bg-[#07060B]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {mobileTabs.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                  active ? 'text-[#FF38B8]' : 'text-[#B8AECB]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
