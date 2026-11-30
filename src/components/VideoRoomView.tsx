import { useEffect, useState } from 'react';
import { Lock, Play, Plus, X } from 'lucide-react';
import { requestSignedVideoPlayback } from '../lib/api';
import { isSafeHttpUrl, type NavSection, type VideoItem } from '../types/content';

interface VideoRoomViewProps {
  videos: VideoItem[];
  isMember: boolean;
  isAdmin: boolean;
  onNavigate: (section: NavSection) => void;
}

export function VideoRoomView({
  videos,
  isMember,
  isAdmin,
  onNavigate,
}: VideoRoomViewProps) {
  const [activeVideo, setActiveVideo] = useState<{
    item: VideoItem;
    sourceType: 'cloudflare' | 'upload';
    embedUrl?: string;
    streamUrl?: string;
  } | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const visibleVideos = isAdmin ? videos : videos.filter((v) => v.published);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveVideo(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openVideo = async (video: VideoItem) => {
    setErrorMsg(null);
    if (!isMember && video.accessLevel !== 'preview') {
      onNavigate('membership');
      return;
    }

    setLoadingId(video.id);
    try {
      const signed = await requestSignedVideoPlayback({
        sourceType: video.sourceType,
        cloudflareStreamUid: video.cloudflareStreamUid || undefined,
        storageKey: video.storageKey || undefined,
      });
      setActiveVideo({
        item: video,
        sourceType: signed.sourceType,
        embedUrl: signed.embedUrl,
        streamUrl: signed.streamUrl,
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to unlock video playback.');
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="space-y-10 pt-2">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#2A223B]">
        <div className="space-y-2">
          <p className="text-xs font-mono text-[#A855F7]">Cloudflare Stream · Signed Tokens</p>
          <h1 className="font-display text-4xl md:text-5xl font-semibold tracking-tight text-[#F7F4FB]">
            Video Room
          </h1>
          <p className="text-sm text-[#B8AECB] max-w-[56ch]">
            Official music videos, uncut studio sessions, and visual pieces protected by signed playback tokens.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {!isMember && (
            <button
              type="button"
              onClick={() => onNavigate('membership')}
              className="px-5 py-3 min-h-[44px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors whitespace-nowrap"
            >
              Unlock Videos · $5.99/mo
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-1.5 px-4 py-3 min-h-[44px] rounded-xl border border-[#2A223B] bg-[#110E19] text-sm font-medium text-[#F7F4FB] hover:border-[#A855F7] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Video</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="px-5 py-4 rounded-xl border border-red-500/30 bg-red-950/20 text-sm text-red-200">
          {errorMsg}
        </div>
      )}

      {visibleVideos.length === 0 ? (
        <div className="rounded-2xl border border-[#2A223B] bg-[#110E19] p-10 md:p-16 flex flex-col items-start gap-5">
          <p className="font-mono text-xs text-[#A855F7]">00 Videos Published</p>
          <h2 className="font-display text-2xl font-semibold text-[#F7F4FB]">
            No Visuals Uploaded Yet
          </h2>
          <p className="text-sm text-[#B8AECB] max-w-[54ch] leading-relaxed">
            Connect a Cloudflare Stream video UID or upload a private MP4/WebM visual directly inside Admin Studio.
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-5 py-3 min-h-[44px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors"
            >
              Open Admin Video Manager
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {visibleVideos.map((video, index) => {
            const canWatch = isMember || video.accessLevel === 'preview';
            return (
              <article
                key={video.id}
                className="rounded-2xl border border-[#2A223B] bg-[#110E19] overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => openVideo(video)}
                  disabled={loadingId === video.id}
                  className="relative aspect-video w-full bg-[#07060B] overflow-hidden group text-left"
                >
                  {video.thumbnailUrl && isSafeHttpUrl(video.thumbnailUrl) ? (
                    <img
                      src={video.thumbnailUrl}
                      alt={video.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-mono text-xs text-[#807596]">
                      {String(index + 1).padStart(2, '0')} · {video.sourceType === 'cloudflare' ? 'Cloudflare Stream' : 'Private Video'}
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-[#07060B]/85 via-black/25 to-transparent flex items-end justify-between p-4">
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-[#F7F4FB]">
                      {canWatch ? <Play className="w-4 h-4 fill-current text-[#FF38B8]" /> : <Lock className="w-4 h-4 text-[#A855F7]" />}
                      <span>
                        {loadingId === video.id
                          ? 'Generating signed token…'
                          : canWatch
                          ? 'Watch'
                          : 'Members Only'}
                      </span>
                    </span>
                    {video.duration && (
                      <span className="font-mono text-xs text-[#DFD8EE] tabular-nums">
                        {video.duration}
                      </span>
                    )}
                  </div>
                </button>

                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <h3 className="font-display text-lg font-semibold text-[#F7F4FB] leading-snug">
                      {video.title}
                    </h3>
                    {video.description && (
                      <p className="text-sm text-[#B8AECB] line-clamp-2 leading-relaxed">
                        {video.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#807596] pt-2 border-t border-[#211A30]">
                    <span>{video.sourceType === 'cloudflare' ? 'Cloudflare Stream' : 'Private Vault'}</span>
                    {video.releaseDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{video.releaseDate}</span>
                      </>
                    )}
                    {isAdmin && !video.published && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#FF38B8]">Draft</span>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Cinema Lightbox Modal */}
      {activeVideo && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveVideo(null)}
          className="fixed inset-0 z-50 bg-[#07060B]/92 backdrop-blur-md flex items-center justify-center p-4 md:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl rounded-2xl border border-[#2A223B] bg-[#0C0914] overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#2A223B]">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-[#F7F4FB] truncate">
                  {activeVideo.item.title}
                </h2>
                <p className="text-xs text-[#807596]">
                  {activeVideo.sourceType === 'cloudflare'
                    ? 'Cloudflare Stream · Gated Playback'
                    : 'Private Expiring Video Stream'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveVideo(null)}
                aria-label="Close video player"
                className="w-10 h-10 rounded-full bg-[#181324] text-[#F7F4FB] flex items-center justify-center hover:bg-[#2A223B] transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="aspect-video bg-black">
              {activeVideo.sourceType === 'cloudflare' && activeVideo.embedUrl ? (
                <iframe
                  src={activeVideo.embedUrl}
                  title={activeVideo.item.title}
                  allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : activeVideo.streamUrl ? (
                <video
                  src={activeVideo.streamUrl}
                  controls
                  autoPlay
                  controlsList="nodownload"
                  className="w-full h-full"
                />
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
