import { useState } from 'react';
import { Download, Lock, Play, Plus } from 'lucide-react';
import { requestSignedMediaUrl } from '../lib/api';
import { isSafeHttpUrl, type NavSection, type TrackItem } from '../types/content';

interface MusicVaultViewProps {
  tracks: TrackItem[];
  isMember: boolean;
  isAdmin: boolean;
  activeTrackId: string | null;
  onPlayTrack: (track: TrackItem, signedUrl: string) => void;
  onNavigate: (section: NavSection) => void;
}

export function MusicVaultView({
  tracks,
  isMember,
  isAdmin,
  activeTrackId,
  onPlayTrack,
  onNavigate,
}: MusicVaultViewProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'error' | 'info'; text: string } | null>(null);

  const visibleTracks = isAdmin ? tracks : tracks.filter((t) => t.published);

  const handleStream = async (track: TrackItem) => {
    setNotice(null);
    if (!isMember && track.accessLevel !== 'preview') {
      onNavigate('membership');
      return;
    }
    setBusyId(`play-${track.id}`);
    try {
      const signed = await requestSignedMediaUrl({
        storageKey: track.storageKey,
        kind: 'audio',
        disposition: 'stream',
        downloadName: track.title,
      });
      onPlayTrack(track, signed.url);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to start playback.';
      setNotice({ type: 'error', text: msg });
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (track: TrackItem) => {
    setNotice(null);
    if (!isMember) {
      onNavigate('membership');
      return;
    }
    setBusyId(`dl-${track.id}`);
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
      setNotice({
        type: 'info',
        text: `Private expiring download generated for "${track.title}" (valid for 5 minutes).`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to generate download link.';
      setNotice({ type: 'error', text: msg });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-10 pt-2">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#2A223B]">
        <div className="space-y-2">
          <p className="text-xs font-mono text-[#FF38B8]">Private Audio Storage</p>
          <h1 className="font-display text-4xl md:text-5xl font-semibold tracking-tight text-[#F7F4FB]">
            This Month&apos;s Releases
          </h1>
          <p className="text-sm text-[#B8AECB] max-w-[56ch]">
            Every release is stored privately and delivered exclusively through expiring signed links. No public MP3 URLs.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {!isMember && (
            <button
              type="button"
              onClick={() => onNavigate('membership')}
              className="px-5 py-3 min-h-[44px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors whitespace-nowrap"
            >
              Unlock This Month&apos;s Releases · $5.99/mo
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-1.5 px-4 py-3 min-h-[44px] rounded-xl border border-[#2A223B] bg-[#110E19] text-sm font-medium text-[#F7F4FB] hover:border-[#A855F7] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Upload Track</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`px-5 py-4 rounded-xl border text-sm ${
            notice.type === 'error'
              ? 'border-red-500/30 bg-red-950/20 text-red-200'
              : 'border-[#B6F238]/35 bg-[#B6F238]/10 text-[#F7F4FB]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {visibleTracks.length === 0 ? (
        <div className="rounded-2xl border border-[#2A223B] bg-[#110E19] p-10 md:p-16 flex flex-col items-start gap-5">
          <p className="font-mono text-xs text-[#FF38B8]">00 Releases Live This Month</p>
          <h2 className="font-display text-2xl font-semibold text-[#F7F4FB]">
            Ready for This Month&apos;s First Drop
          </h2>
          <p className="text-sm text-[#B8AECB] max-w-[54ch] leading-relaxed">
            No placeholder songs here. Upload your original MP3, WAV, or FLAC masters and 1:1 cover art in Admin Studio to publish this month&apos;s releases.
          </p>
          {isAdmin ? (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-5 py-3 min-h-[44px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors"
            >
              Open Admin Track Uploader
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('membership')}
              className="px-5 py-3 min-h-[44px] rounded-xl border border-[#2A223B] text-sm font-medium text-[#F7F4FB] hover:border-[#FF38B8] transition-colors"
            >
              Join Membership for Release Access
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-[#2A223B] border-b border-[#2A223B]">
          {visibleTracks.map((track, idx) => {
            const canStream = isMember || track.accessLevel === 'preview';
            const isActive = activeTrackId === track.id;
            const num = String(track.trackNumber || idx + 1).padStart(2, '0');

            return (
              <div
                key={track.id}
                className={`py-4 md:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  isActive ? 'bg-[#181324] -mx-3 px-3 rounded-xl' : ''
                }`}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="font-mono text-xs text-[#807596] tabular-nums w-6 shrink-0">
                    {num}
                  </span>

                  <div className="w-14 h-14 rounded-xl bg-[#110E19] border border-[#2A223B] overflow-hidden shrink-0 flex items-center justify-center font-mono text-xs text-[#807596]">
                    {track.coverUrl && isSafeHttpUrl(track.coverUrl) ? (
                      <img
                        src={track.coverUrl}
                        alt={`${track.title} cover art`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      num
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <p className="font-medium text-base text-[#F7F4FB] truncate">
                      {track.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#B8AECB]">
                      {track.releaseTitle && <span>{track.releaseTitle}</span>}
                      {track.releaseTitle && track.releaseYear && <span aria-hidden="true">·</span>}
                      {track.releaseYear && <span className="font-mono tabular-nums">{track.releaseYear}</span>}
                      {track.duration && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{track.duration}</span>
                        </>
                      )}
                      {track.formatLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{track.formatLabel}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className={track.accessLevel === 'preview' ? 'text-[#B6F238]' : 'text-[#807596]'}>
                        {track.accessLevel === 'preview' ? 'Free Preview' : 'Members Only'}
                      </span>
                      {isAdmin && !track.published && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#FF38B8]">Draft</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:shrink-0 pl-10 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => handleStream(track)}
                    disabled={busyId === `play-${track.id}`}
                    className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                      canStream
                        ? 'bg-[#FF38B8] text-[#07060B] hover:bg-[#FF57C4]'
                        : 'border border-[#2A223B] text-[#B8AECB] hover:text-[#F7F4FB] hover:border-[#A855F7]'
                    }`}
                  >
                    {canStream ? <Play className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    <span>
                      {busyId === `play-${track.id}`
                        ? 'Signing…'
                        : isActive
                        ? 'Playing'
                        : canStream
                        ? 'Play'
                        : 'Members Only'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownload(track)}
                    disabled={busyId === `dl-${track.id}`}
                    aria-label={`Download ${track.title}`}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#2A223B] bg-[#110E19] text-xs font-medium text-[#F7F4FB] hover:border-[#A855F7] transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{busyId === `dl-${track.id}` ? 'Signing…' : 'Download'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
