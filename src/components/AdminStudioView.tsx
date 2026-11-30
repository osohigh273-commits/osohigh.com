import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Film,
  Image as ImageIcon,
  ListChecks,
  Music,
  Radio,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  deletePrivateMedia,
  fetchAdminIntegrations,
  fetchAdminLiveConfig,
  syncMediaAcl,
  updateAdminLiveConfig,
  uploadPrivateAudio,
  uploadPrivateVideo,
  uploadPublicImage,
} from '../lib/api';
import {
  BLUEPRINT_LIMITS,
  clipString,
  type IntegrationStatus,
  type LiveEventItem,
  type SiteProfile,
  type TrackItem,
  type VideoItem,
} from '../types/content';

interface AdminStudioViewProps {
  profile: SiteProfile;
  tracks: TrackItem[];
  videos: VideoItem[];
  liveEvents: LiveEventItem[];
  isAdmin: boolean;
}

type AdminTab = 'profile' | 'tracks' | 'videos' | 'live' | 'checklist';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function AdminStudioView({
  profile,
  tracks,
  videos,
  liveEvents,
  isAdmin,
}: AdminStudioViewProps) {
  const [tab, setTab] = useState<AdminTab>('profile');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Profile state
  const [profileForm, setProfileForm] = useState<SiteProfile>(profile);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);

  // Track form state
  const [trackTitle, setTrackTitle] = useState('');
  const [trackRelease, setTrackRelease] = useState('');
  const [trackYear, setTrackYear] = useState(String(new Date().getFullYear()));
  const [trackNumber, setTrackNumber] = useState(String(tracks.length + 1));
  const [trackDuration, setTrackDuration] = useState('');
  const [trackAccess, setTrackAccess] = useState<'member' | 'preview'>('member');
  const [trackPublished, setTrackPublished] = useState(true);
  const [trackNotes, setTrackNotes] = useState('');
  const [trackAudioFile, setTrackAudioFile] = useState<File | null>(null);
  const [trackCoverFile, setTrackCoverFile] = useState<File | null>(null);

  // Video form state
  const [videoTitle, setVideoTitle] = useState('');
  const [videoDesc, setVideoDesc] = useState('');
  const [videoDuration, setVideoDuration] = useState('');
  const [videoReleaseDate, setVideoReleaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [videoSourceType, setVideoSourceType] = useState<'cloudflare' | 'upload'>('cloudflare');
  const [videoCloudflareUid, setVideoCloudflareUid] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoThumbFile, setVideoThumbFile] = useState<File | null>(null);
  const [videoAccess, setVideoAccess] = useState<'member' | 'preview'>('member');
  const [videoPublished, setVideoPublished] = useState(true);

  // Live state
  const [owncastUrl, setOwncastUrl] = useState('');
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventDesc, setEventDesc] = useState('');
  const [eventStatus, setEventStatus] = useState<'scheduled' | 'live' | 'ended'>('scheduled');

  // Integrations status
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);

  useEffect(() => {
    setProfileForm(profile);
  }, [profile]);

  useEffect(() => {
    setTrackNumber(String(tracks.length + 1));
  }, [tracks.length]);

  useEffect(() => {
    if (!isAdmin) return;
    fetchAdminLiveConfig()
      .then((cfg) => setOwncastUrl(cfg.owncastEmbedUrl || ''))
      .catch(() => {});
    fetchAdminIntegrations()
      .then((info) => setIntegrations(info))
      .catch(() => {});
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-[#2A223B] bg-[#110E19] p-10 text-sm text-[#B8AECB]">
        Admin Studio is restricted to the osohigh artist account.
      </div>
    );
  }

  const showOk = (text: string) => setStatusMsg({ type: 'ok', text });
  const showErr = (err: unknown, fallback: string) =>
    setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : fallback });

  const buildProfilePayload = (p: SiteProfile) => ({
    artistName: clipString(p.artistName || 'osohigh', BLUEPRINT_LIMITS.artistName),
    domain: clipString(p.domain || 'osohigh.com', BLUEPRINT_LIMITS.domain),
    tagline: clipString(p.tagline, BLUEPRINT_LIMITS.tagline),
    bio: clipString(p.bio, BLUEPRINT_LIMITS.bio),
    heroImageUrl: clipString(p.heroImageUrl, BLUEPRINT_LIMITS.imageUrl),
    galleryImage1Url: clipString(p.galleryImage1Url, BLUEPRINT_LIMITS.imageUrl),
    galleryImage2Url: clipString(p.galleryImage2Url, BLUEPRINT_LIMITS.imageUrl),
    galleryImage3Url: clipString(p.galleryImage3Url, BLUEPRINT_LIMITS.imageUrl),
    galleryImage4Url: clipString(p.galleryImage4Url, BLUEPRINT_LIMITS.imageUrl),
    instagramUrl: clipString(p.instagramUrl, BLUEPRINT_LIMITS.socialUrl),
    youtubeUrl: clipString(p.youtubeUrl, BLUEPRINT_LIMITS.socialUrl),
    xUrl: clipString(p.xUrl, BLUEPRINT_LIMITS.socialUrl),
    tiktokUrl: clipString(p.tiktokUrl, BLUEPRINT_LIMITS.socialUrl),
    contactEmail: clipString(p.contactEmail, BLUEPRINT_LIMITS.email),
    isLiveNow: Boolean(p.isLiveNow),
    liveHeadline: clipString(p.liveHeadline, BLUEPRINT_LIMITS.liveHeadline),
    updatedAt: serverTimestamp(),
  });

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    const ref = doc(db, 'siteProfile', 'main');
    try {
      await setDoc(ref, buildProfilePayload(profileForm));
      showOk('Profile and visual slots saved.');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, 'siteProfile/main');
      } catch (wrapped) {
        showErr(wrapped, 'Failed to save profile.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleImageSlotUpload = async (
    field:
      | 'heroImageUrl'
      | 'galleryImage1Url'
      | 'galleryImage2Url'
      | 'galleryImage3Url'
      | 'galleryImage4Url',
    file: File | undefined
  ) => {
    if (!file) return;
    setUploadingSlot(field);
    setStatusMsg(null);
    try {
      const uploaded = await uploadPublicImage(file);
      const next = { ...profileForm, [field]: uploaded.url };
      setProfileForm(next);
      await setDoc(doc(db, 'siteProfile', 'main'), buildProfilePayload(next));
      showOk('Photo uploaded and published to your slot.');
    } catch (err) {
      showErr(err, 'Image upload failed.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleUploadTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackTitle.trim() || !trackAudioFile) {
      showErr(new Error('Provide a track title and select an audio file.'), '');
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      const uploadedAudio = await uploadPrivateAudio(trackAudioFile, {
        title: clipString(trackTitle, BLUEPRINT_LIMITS.title),
        accessLevel: trackAccess,
      });

      let coverUrl = '';
      if (trackCoverFile) {
        const uploadedCover = await uploadPublicImage(trackCoverFile);
        coverUrl = uploadedCover.url;
      }

      const id = makeDocId('trk');
      await setDoc(doc(collection(db, 'tracks'), id), {
        title: clipString(trackTitle, BLUEPRINT_LIMITS.title),
        releaseTitle: clipString(trackRelease, BLUEPRINT_LIMITS.releaseTitle),
        releaseYear: clipString(trackYear, BLUEPRINT_LIMITS.releaseYear),
        trackNumber: Math.max(0, Math.min(10000, Number(trackNumber) || 1)),
        duration: clipString(trackDuration, BLUEPRINT_LIMITS.duration),
        formatLabel: clipString(uploadedAudio.formatLabel, BLUEPRINT_LIMITS.formatLabel),
        coverUrl: clipString(coverUrl, BLUEPRINT_LIMITS.imageUrl),
        storageKey: uploadedAudio.storageKey,
        accessLevel: trackAccess,
        published: trackPublished,
        notes: clipString(trackNotes, BLUEPRINT_LIMITS.notes),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setTrackTitle('');
      setTrackDuration('');
      setTrackNotes('');
      setTrackAudioFile(null);
      setTrackCoverFile(null);
      showOk("Track uploaded to private storage and added to This Month's Releases.");
    } catch (err) {
      showErr(err, 'Failed to upload track.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTrackPublish = async (track: TrackItem) => {
    try {
      await updateDoc(doc(db, 'tracks', track.id), {
        published: !track.published,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      showErr(err, 'Failed to update track visibility.');
    }
  };

  const handleToggleTrackAccess = async (track: TrackItem) => {
    const nextAccess = track.accessLevel === 'member' ? 'preview' : 'member';
    try {
      await syncMediaAcl({
        storageKey: track.storageKey,
        kind: 'audio',
        accessLevel: nextAccess,
        title: track.title,
      });
      await updateDoc(doc(db, 'tracks', track.id), {
        accessLevel: nextAccess,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      showErr(err, 'Failed to update track access level.');
    }
  };

  const handleDeleteTrack = async (track: TrackItem) => {
    try {
      await deleteDoc(doc(db, 'tracks', track.id));
      await deletePrivateMedia('audio', track.storageKey);
      showOk(`Removed "${track.title}" from this month's releases and private storage.`);
    } catch (err) {
      showErr(err, 'Failed to delete track.');
    }
  };

  const handleAddVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoTitle.trim()) {
      showErr(new Error('Video title is required.'), '');
      return;
    }
    if (videoSourceType === 'cloudflare' && !videoCloudflareUid.trim()) {
      showErr(new Error('Enter the Cloudflare Stream Video UID.'), '');
      return;
    }
    if (videoSourceType === 'upload' && !videoFile) {
      showErr(new Error('Select an MP4/WebM video file to upload.'), '');
      return;
    }

    setSaving(true);
    setStatusMsg(null);
    try {
      let storageKey = '';
      if (videoSourceType === 'upload' && videoFile) {
        const uploaded = await uploadPrivateVideo(videoFile, {
          title: clipString(videoTitle, BLUEPRINT_LIMITS.title),
          accessLevel: videoAccess,
        });
        storageKey = uploaded.storageKey;
      }

      let thumbnailUrl = '';
      if (videoThumbFile) {
        const uploadedThumb = await uploadPublicImage(videoThumbFile);
        thumbnailUrl = uploadedThumb.url;
      }

      const id = makeDocId('vid');
      await setDoc(doc(collection(db, 'videos'), id), {
        title: clipString(videoTitle, BLUEPRINT_LIMITS.title),
        description: clipString(videoDesc, BLUEPRINT_LIMITS.videoDescription),
        duration: clipString(videoDuration, BLUEPRINT_LIMITS.duration),
        releaseDate: clipString(videoReleaseDate, 40),
        thumbnailUrl: clipString(thumbnailUrl, BLUEPRINT_LIMITS.imageUrl),
        sourceType: videoSourceType,
        cloudflareStreamUid:
          videoSourceType === 'cloudflare'
            ? clipString(videoCloudflareUid, BLUEPRINT_LIMITS.cloudflareUid)
            : '',
        storageKey,
        accessLevel: videoAccess,
        published: videoPublished,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setVideoTitle('');
      setVideoDesc('');
      setVideoDuration('');
      setVideoCloudflareUid('');
      setVideoFile(null);
      setVideoThumbFile(null);
      showOk('Video added to the gated Video Room.');
    } catch (err) {
      showErr(err, 'Failed to add video.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVideo = async (video: VideoItem) => {
    try {
      await deleteDoc(doc(db, 'videos', video.id));
      if (video.sourceType === 'upload' && video.storageKey) {
        await deletePrivateMedia('video', video.storageKey);
      }
      showOk(`Removed "${video.title}".`);
    } catch (err) {
      showErr(err, 'Failed to delete video.');
    }
  };

  const handleSaveLiveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      await updateAdminLiveConfig(owncastUrl);
      await setDoc(doc(db, 'siteProfile', 'main'), buildProfilePayload(profileForm));
      setIntegrations((prev) =>
        prev ? { ...prev, owncastConfigured: Boolean(owncastUrl.trim()) } : prev
      );
      showOk('Owncast configuration and live broadcast state updated.');
    } catch (err) {
      showErr(err, 'Failed to save Owncast settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddLiveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim() || !eventDate.trim()) {
      showErr(new Error('Provide an event title and date/time.'), '');
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      const id = makeDocId('evt');
      await setDoc(doc(collection(db, 'liveEvents'), id), {
        title: clipString(eventTitle, BLUEPRINT_LIMITS.title),
        description: clipString(eventDesc, BLUEPRINT_LIMITS.eventDescription),
        scheduledFor: clipString(eventDate, BLUEPRINT_LIMITS.scheduledFor),
        status: eventStatus,
        published: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setEventTitle('');
      setEventDate('');
      setEventDesc('');
      showOk('Live broadcast event scheduled.');
    } catch (err) {
      showErr(err, 'Failed to schedule live event.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLiveEvent = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'liveEvents', id));
      showOk('Live event deleted.');
    } catch (err) {
      showErr(err, 'Failed to delete event.');
    }
  };

  const checklistItems = [
    {
      label: 'Hero Portrait Photo (3:4 vertical)',
      done: Boolean(profile.heroImageUrl),
      target: 'profile' as AdminTab,
    },
    {
      label: 'Visual Archive Photos (4 artwork slots)',
      done: Boolean(
        profile.galleryImage1Url &&
          profile.galleryImage2Url &&
          profile.galleryImage3Url &&
          profile.galleryImage4Url
      ),
      target: 'profile' as AdminTab,
    },
    {
      label: 'Bio & Tagline Copy',
      done: Boolean(profile.tagline && profile.bio),
      target: 'profile' as AdminTab,
    },
    {
      label: 'Social Links & Contact Email',
      done: Boolean(
        profile.instagramUrl ||
          profile.youtubeUrl ||
          profile.xUrl ||
          profile.tiktokUrl ||
          profile.contactEmail
      ),
      target: 'profile' as AdminTab,
    },
    {
      label: "This Month's First Master Track + 1:1 Cover Art",
      done: tracks.length > 0,
      target: 'tracks' as AdminTab,
    },
    {
      label: 'First Gated Video (Cloudflare Stream UID or MP4 upload)',
      done: videos.length > 0,
      target: 'videos' as AdminTab,
    },
    {
      label: 'Private Owncast Live Stream URL',
      done: Boolean(integrations?.owncastConfigured || owncastUrl),
      target: 'live' as AdminTab,
    },
    {
      label: 'Stripe Billing Secret Key ($5.99/mo Checkout & Webhooks)',
      done: Boolean(integrations?.stripeConfigured),
      target: 'checklist' as AdminTab,
    },
  ];

  const inputClass =
    'w-full px-4 py-3 rounded-xl bg-[#07060B] border border-[#2A223B] text-sm text-[#F7F4FB] placeholder:text-[#807596] focus:outline-none focus:border-[#FF38B8] transition-colors';

  return (
    <div className="space-y-8 pt-2">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#2A223B]">
        <div className="space-y-1.5">
          <p className="text-xs font-mono text-[#FF38B8]">Artist Control Center</p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-[#F7F4FB]">
            Admin Studio
          </h1>
          <p className="text-sm text-[#B8AECB]">
            Upload your photos, this month&apos;s private tracks, gated videos, and Owncast live stream settings.
          </p>
        </div>

        {/* Segmented Tab Controls */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#110E19] border border-[#2A223B]">
          {[
            { id: 'profile' as AdminTab, label: 'Profile & Slots', icon: ImageIcon },
            { id: 'tracks' as AdminTab, label: 'Releases', icon: Music },
            { id: 'videos' as AdminTab, label: 'Videos', icon: Film },
            { id: 'live' as AdminTab, label: 'Live', icon: Radio },
            { id: 'checklist' as AdminTab, label: 'Checklist', icon: ListChecks },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setStatusMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#FF38B8] text-[#07060B] font-semibold'
                    : 'text-[#B8AECB] hover:text-[#F7F4FB]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {statusMsg && (
        <div
          className={`px-5 py-4 rounded-xl border text-sm ${
            statusMsg.type === 'err'
              ? 'border-red-500/30 bg-red-950/20 text-red-200'
              : 'border-[#B6F238]/40 bg-[#B6F238]/10 text-[#F7F4FB]'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* TAB 1: PROFILE & VISUAL SLOTS */}
      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="space-y-8">
          <section className="rounded-2xl border border-[#2A223B] bg-[#110E19] p-6 md:p-8 space-y-6">
            <h2 className="font-display text-xl font-semibold text-[#F7F4FB]">
              Photo Slots
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
              {(
                [
                  { key: 'heroImageUrl', label: '00 · Hero Portrait' },
                  { key: 'galleryImage1Url', label: '01 · ZBC / Slot 1' },
                  { key: 'galleryImage2Url', label: '02 · Old Moves / Slot 2' },
                  { key: 'galleryImage3Url', label: '03 · Allergic / Slot 3' },
                  { key: 'galleryImage4Url', label: '04 · Emblem / Slot 4' },
                ] as const
              ).map((slot) => (
                <div key={slot.key} className="space-y-2.5">
                  <p className="text-xs font-mono text-[#B8AECB] truncate">{slot.label}</p>
                  <div className="aspect-square rounded-xl bg-[#07060B] border border-[#2A223B] overflow-hidden flex items-center justify-center">
                    {profileForm[slot.key] ? (
                      <img
                        src={profileForm[slot.key]}
                        alt={slot.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xs text-[#807596]">Empty Slot</span>
                    )}
                  </div>
                  <label className="inline-flex w-full items-center justify-center gap-2 px-3 py-2.5 min-h-[44px] rounded-xl border border-[#2A223B] bg-[#181324] text-xs font-medium text-[#F7F4FB] hover:border-[#FF38B8] cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingSlot === slot.key ? 'Uploading…' : 'Replace Image'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      className="hidden"
                      onChange={(e) => handleImageSlotUpload(slot.key, e.target.files?.[0])}
                    />
                  </label>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[#2A223B] bg-[#110E19] p-6 md:p-8 space-y-5">
            <h2 className="font-display text-xl font-semibold text-[#F7F4FB]">
              Artist Copy & Socials
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Artist Name</label>
                <input
                  value={profileForm.artistName}
                  onChange={(e) => setProfileForm({ ...profileForm, artistName: e.target.value })}
                  className={inputClass}
                  placeholder="osohigh"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Domain</label>
                <input
                  value={profileForm.domain}
                  onChange={(e) => setProfileForm({ ...profileForm, domain: e.target.value })}
                  className={inputClass}
                  placeholder="osohigh.com"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#B8AECB]">Tagline</label>
              <input
                value={profileForm.tagline}
                onChange={(e) => setProfileForm({ ...profileForm, tagline: e.target.value })}
                className={inputClass}
                placeholder="One-line statement shown beneath osohigh"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#B8AECB]">Artist Bio</label>
              <textarea
                rows={4}
                value={profileForm.bio}
                onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                className={inputClass}
                placeholder="Write your real bio here..."
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Instagram URL</label>
                <input
                  value={profileForm.instagramUrl}
                  onChange={(e) => setProfileForm({ ...profileForm, instagramUrl: e.target.value })}
                  className={inputClass}
                  placeholder="https://instagram.com/..."
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">YouTube URL</label>
                <input
                  value={profileForm.youtubeUrl}
                  onChange={(e) => setProfileForm({ ...profileForm, youtubeUrl: e.target.value })}
                  className={inputClass}
                  placeholder="https://youtube.com/@..."
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">X / Twitter URL</label>
                <input
                  value={profileForm.xUrl}
                  onChange={(e) => setProfileForm({ ...profileForm, xUrl: e.target.value })}
                  className={inputClass}
                  placeholder="https://x.com/..."
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">TikTok URL</label>
                <input
                  value={profileForm.tiktokUrl}
                  onChange={(e) => setProfileForm({ ...profileForm, tiktokUrl: e.target.value })}
                  className={inputClass}
                  placeholder="https://tiktok.com/@..."
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-xs text-[#B8AECB]">Public Contact Email</label>
                <input
                  value={profileForm.contactEmail}
                  onChange={(e) => setProfileForm({ ...profileForm, contactEmail: e.target.value })}
                  className={inputClass}
                  placeholder="booking@osohigh.com"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-3 min-h-[44px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors disabled:opacity-60"
              >
                {saving ? 'Saving…' : 'Save Profile'}
              </button>
            </div>
          </section>
        </form>
      )}

      {/* TAB 2: THIS MONTH'S RELEASES */}
      {tab === 'tracks' && (
        <div className="space-y-8">
          <form
            onSubmit={handleUploadTrack}
            className="rounded-2xl border border-[#2A223B] bg-[#110E19] p-6 md:p-8 space-y-5"
          >
            <h2 className="font-display text-xl font-semibold text-[#F7F4FB]">
              Upload to This Month&apos;s Releases
            </h2>
            <p className="text-xs text-[#B8AECB]">
              Audio files are saved to private server storage and streamed/downloaded exclusively through expiring signed links.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Track Title *</label>
                <input
                  required
                  value={trackTitle}
                  onChange={(e) => setTrackTitle(e.target.value)}
                  className={inputClass}
                  placeholder="Enter exact song title"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Project / Drop Name</label>
                <input
                  value={trackRelease}
                  onChange={(e) => setTrackRelease(e.target.value)}
                  className={inputClass}
                  placeholder="Optional drop or EP title"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Release Year</label>
                <input
                  value={trackYear}
                  onChange={(e) => setTrackYear(e.target.value)}
                  className={inputClass}
                  placeholder="2026"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs text-[#B8AECB]">Track #</label>
                  <input
                    type="number"
                    min={1}
                    value={trackNumber}
                    onChange={(e) => setTrackNumber(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-[#B8AECB]">Duration</label>
                  <input
                    value={trackDuration}
                    onChange={(e) => setTrackDuration(e.target.value)}
                    className={inputClass}
                    placeholder="3:42"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Private Audio File (MP3, WAV, FLAC, M4A) *</label>
                <input
                  type="file"
                  accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg"
                  onChange={(e) => setTrackAudioFile(e.target.files?.[0] || null)}
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Cover Art (1:1 JPG/PNG/WebP)</label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={(e) => setTrackCoverFile(e.target.files?.[0] || null)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Access Gate</label>
                <select
                  value={trackAccess}
                  onChange={(e) => setTrackAccess(e.target.value as 'member' | 'preview')}
                  className={inputClass}
                >
                  <option value="member">Members Only ($5.99/mo)</option>
                  <option value="preview">Free Stream Preview (Downloads stay Members Only)</option>
                </select>
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2.5 text-sm text-[#DFD8EE] cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={trackPublished}
                    onChange={(e) => setTrackPublished(e.target.checked)}
                    className="w-4 h-4 accent-[#FF38B8]"
                  />
                  <span>Publish immediately in This Month&apos;s Releases</span>
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3 min-h-[44px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors disabled:opacity-60"
            >
              {saving ? 'Uploading to Private Storage…' : 'Upload Track'}
            </button>
          </form>

          <section className="rounded-2xl border border-[#2A223B] bg-[#110E19] p-6 md:p-8 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#F7F4FB]">
              This Month&apos;s Uploaded Tracks ({tracks.length})
            </h3>
            {tracks.length === 0 ? (
              <p className="text-sm text-[#807596]">No tracks uploaded yet.</p>
            ) : (
              <div className="divide-y divide-[#2A223B]">
                {tracks.map((t) => (
                  <div key={t.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-[#F7F4FB]">{t.title}</p>
                      <p className="text-xs text-[#807596] font-mono">
                        #{t.trackNumber} · {t.formatLabel} · {t.accessLevel} · {t.published ? 'published' : 'draft'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleTrackAccess(t)}
                        className="px-3 py-2 min-h-[38px] rounded-lg border border-[#2A223B] text-xs text-[#DFD8EE] hover:border-[#A855F7]"
                      >
                        Switch to {t.accessLevel === 'member' ? 'Preview' : 'Members'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleTrackPublish(t)}
                        className="px-3 py-2 min-h-[38px] rounded-lg border border-[#2A223B] text-xs text-[#DFD8EE] hover:border-[#A855F7]"
                      >
                        {t.published ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTrack(t)}
                        aria-label={`Delete ${t.title}`}
                        className="p-2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#2A223B] text-red-400 hover:bg-red-950/30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: VIDEOS */}
      {tab === 'videos' && (
        <div className="space-y-8">
          <form
            onSubmit={handleAddVideo}
            className="rounded-2xl border border-[#2A223B] bg-[#110E19] p-6 md:p-8 space-y-5"
          >
            <h2 className="font-display text-xl font-semibold text-[#F7F4FB]">
              Add Gated Video
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Video Title *</label>
                <input
                  required
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  className={inputClass}
                  placeholder="Enter video title"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Delivery Source</label>
                <select
                  value={videoSourceType}
                  onChange={(e) => setVideoSourceType(e.target.value as 'cloudflare' | 'upload')}
                  className={inputClass}
                >
                  <option value="cloudflare">Cloudflare Stream (Signed RS256 Token)</option>
                  <option value="upload">Private Video File Upload (MP4/WebM)</option>
                </select>
              </div>
            </div>

            {videoSourceType === 'cloudflare' ? (
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Cloudflare Stream Video UID *</label>
                <input
                  value={videoCloudflareUid}
                  onChange={(e) => setVideoCloudflareUid(e.target.value)}
                  className={inputClass}
                  placeholder="e.g. 5d5bc37ffcf54c9b82e996823bffbb81"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Private Video File (MP4/WebM) *</label>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                  className={inputClass}
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Thumbnail Image (16:9)</label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={(e) => setVideoThumbFile(e.target.files?.[0] || null)}
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Duration</label>
                <input
                  value={videoDuration}
                  onChange={(e) => setVideoDuration(e.target.value)}
                  className={inputClass}
                  placeholder="4:15"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Release Date</label>
                <input
                  type="date"
                  value={videoReleaseDate}
                  onChange={(e) => setVideoReleaseDate(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#B8AECB]">Description</label>
              <textarea
                rows={3}
                value={videoDesc}
                onChange={(e) => setVideoDesc(e.target.value)}
                className={inputClass}
                placeholder="Credits, director, or studio notes..."
              />
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <select
                value={videoAccess}
                onChange={(e) => setVideoAccess(e.target.value as 'member' | 'preview')}
                className={`${inputClass} max-w-xs`}
              >
                <option value="member">Members Only ($5.99/mo)</option>
                <option value="preview">Public Preview</option>
              </select>
              <label className="inline-flex items-center gap-2 text-sm text-[#DFD8EE] cursor-pointer">
                <input
                  type="checkbox"
                  checked={videoPublished}
                  onChange={(e) => setVideoPublished(e.target.checked)}
                  className="w-4 h-4 accent-[#FF38B8]"
                />
                <span>Publish immediately</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3 min-h-[44px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving Video…' : 'Save Video'}
            </button>
          </form>

          <section className="rounded-2xl border border-[#2A223B] bg-[#110E19] p-6 md:p-8 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#F7F4FB]">
              Video Archive ({videos.length})
            </h3>
            {videos.length === 0 ? (
              <p className="text-sm text-[#807596]">No videos added yet.</p>
            ) : (
              <div className="divide-y divide-[#2A223B]">
                {videos.map((v) => (
                  <div key={v.id} className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#F7F4FB]">{v.title}</p>
                      <p className="text-xs text-[#807596] font-mono">
                        {v.sourceType} · {v.accessLevel} · {v.releaseDate || 'undated'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteVideo(v)}
                      aria-label={`Delete ${v.title}`}
                      className="p-2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#2A223B] text-red-400 hover:bg-red-950/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: LIVE / OWNCAST */}
      {tab === 'live' && (
        <div className="space-y-8">
          <form
            onSubmit={handleSaveLiveConfig}
            className="rounded-2xl border border-[#2A223B] bg-[#110E19] p-6 md:p-8 space-y-5"
          >
            <h2 className="font-display text-xl font-semibold text-[#F7F4FB]">
              Owncast Members-Only Stream
            </h2>
            <p className="text-xs text-[#B8AECB]">
              Stored privately on the server and served exclusively to verified active members via /api/live/access.
            </p>

            <div className="space-y-1.5">
              <label className="text-xs text-[#B8AECB]">Owncast Server or Embed URL</label>
              <input
                value={owncastUrl}
                onChange={(e) => setOwncastUrl(e.target.value)}
                className={inputClass}
                placeholder="https://live.osohigh.com"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#B8AECB]">Live Room Headline</label>
              <input
                value={profileForm.liveHeadline}
                onChange={(e) => setProfileForm({ ...profileForm, liveHeadline: e.target.value })}
                className={inputClass}
                placeholder="Late Night Listening Session"
              />
            </div>

            <label className="inline-flex items-center gap-2.5 text-sm text-[#DFD8EE] cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={profileForm.isLiveNow}
                onChange={(e) => setProfileForm({ ...profileForm, isLiveNow: e.target.checked })}
                className="w-4 h-4 accent-[#B6F238]"
              />
              <span>Broadcast is currently Live On Air</span>
            </label>

            <div>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-3 min-h-[44px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors"
              >
                {saving ? 'Saving…' : 'Save Live Settings'}
              </button>
            </div>
          </form>

          <form
            onSubmit={handleAddLiveEvent}
            className="rounded-2xl border border-[#2A223B] bg-[#110E19] p-6 md:p-8 space-y-5"
          >
            <h3 className="font-display text-lg font-semibold text-[#F7F4FB]">
              Schedule a Live Event
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Event Title *</label>
                <input
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  className={inputClass}
                  placeholder="Listening Party"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8AECB]">Date & Time *</label>
                <input
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className={inputClass}
                  placeholder="Dec 12, 2026 · 8:00 PM PST"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[#B8AECB]">Description</label>
              <textarea
                rows={2}
                value={eventDesc}
                onChange={(e) => setEventDesc(e.target.value)}
                className={inputClass}
                placeholder="What members can expect..."
              />
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <select
                value={eventStatus}
                onChange={(e) => setEventStatus(e.target.value as 'scheduled' | 'live' | 'ended')}
                className={`${inputClass} max-w-xs`}
              >
                <option value="scheduled">Scheduled</option>
                <option value="live">Live Now</option>
                <option value="ended">Completed</option>
              </select>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-3 min-h-[44px] rounded-xl bg-[#FF38B8] text-[#07060B] text-sm font-semibold hover:bg-[#FF57C4] transition-colors"
              >
                Add Scheduled Event
              </button>
            </div>

            {liveEvents.length > 0 && (
              <div className="pt-4 border-t border-[#2A223B] divide-y divide-[#2A223B]">
                {liveEvents.map((ev) => (
                  <div key={ev.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#F7F4FB]">{ev.title}</p>
                      <p className="text-xs font-mono text-[#807596]">
                        {ev.scheduledFor} · {ev.status}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteLiveEvent(ev.id)}
                      aria-label={`Delete ${ev.title}`}
                      className="p-2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#2A223B] text-red-400 hover:bg-red-950/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {/* TAB 5: CONTENT & LAUNCH CHECKLIST */}
      {tab === 'checklist' && (
        <section className="rounded-2xl border border-[#2A223B] bg-[#110E19] p-6 md:p-8 space-y-6">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-[#F7F4FB]">
              osohigh Content & Launch Checklist
            </h2>
            <p className="text-sm text-[#B8AECB]">
              Upload these items here or share them in chat anytime to populate every slot on osohigh.com.
            </p>
          </div>

          <div className="divide-y divide-[#2A223B] border-y border-[#2A223B]">
            {checklistItems.map((item) => (
              <div key={item.label} className="py-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-[#B6F238] shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-[#807596] shrink-0" />
                  )}
                  <span className={`text-sm ${item.done ? 'text-[#F7F4FB]' : 'text-[#B8AECB]'}`}>
                    {item.label}
                  </span>
                </div>
                {item.target !== 'checklist' && (
                  <button
                    type="button"
                    onClick={() => setTab(item.target)}
                    className="text-xs font-medium text-[#FF38B8] hover:underline whitespace-nowrap shrink-0"
                  >
                    {item.done ? 'Edit' : 'Fill Slot'}
                  </button>
                )}
              </div>
            ))}
          </div>

          {integrations && (
            <div className="pt-2 space-y-2 text-xs text-[#B8AECB]">
              <p className="font-medium text-[#F7F4FB]">Environment Secrets Reference (Settings → Secrets)</p>
              <p className="font-mono text-[#807596] leading-relaxed">
                Stripe: {integrations.stripeConfigured ? 'Configured' : 'Add STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET (+ optional STRIPE_PRICE_ID)'}
                <br />
                Cloudflare Stream: {integrations.cloudflareStreamConfigured ? 'Signed Tokens Active' : 'Optional: Add CLOUDFLARE_STREAM_SIGNING_KEY_ID + CLOUDFLARE_STREAM_SIGNING_KEY_PEM'}
                <br />
                Owncast Live: {integrations.owncastConfigured ? 'Configured' : 'Set in Live tab or OWNCAST_URL secret'}
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
