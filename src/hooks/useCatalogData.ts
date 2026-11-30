import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_SITE_PROFILE,
  type LiveEventItem,
  type SiteProfile,
  type TrackItem,
  type VideoItem,
} from '../types/content';

export function useCatalogData(isAdmin: boolean, authReady: boolean) {
  const [profile, setProfile] = useState<SiteProfile>(DEFAULT_SITE_PROFILE);
  const [tracks, setTracks] = useState<TrackItem[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [liveEvents, setLiveEvents] = useState<LiveEventItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const profileRef = doc(db, 'siteProfile', 'main');
    const unsubProfile = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const rawName = typeof data.artistName === 'string' ? data.artistName.trim() : '';
          setProfile({
            artistName:
              !rawName || rawName === 'O-S-O-H-I-G-H'
                ? DEFAULT_SITE_PROFILE.artistName
                : rawName,
            domain: typeof data.domain === 'string' && data.domain ? data.domain : DEFAULT_SITE_PROFILE.domain,
            tagline: typeof data.tagline === 'string' ? data.tagline : '',
            bio: typeof data.bio === 'string' ? data.bio : '',
            heroImageUrl:
              typeof data.heroImageUrl === 'string' && data.heroImageUrl
                ? data.heroImageUrl
                : DEFAULT_SITE_PROFILE.heroImageUrl,
            galleryImage1Url:
              typeof data.galleryImage1Url === 'string' && data.galleryImage1Url
                ? data.galleryImage1Url
                : DEFAULT_SITE_PROFILE.galleryImage1Url,
            galleryImage2Url:
              typeof data.galleryImage2Url === 'string' && data.galleryImage2Url
                ? data.galleryImage2Url
                : DEFAULT_SITE_PROFILE.galleryImage2Url,
            galleryImage3Url:
              typeof data.galleryImage3Url === 'string' && data.galleryImage3Url
                ? data.galleryImage3Url
                : DEFAULT_SITE_PROFILE.galleryImage3Url,
            galleryImage4Url:
              typeof data.galleryImage4Url === 'string' && data.galleryImage4Url
                ? data.galleryImage4Url
                : DEFAULT_SITE_PROFILE.galleryImage4Url,
            instagramUrl: typeof data.instagramUrl === 'string' ? data.instagramUrl : '',
            youtubeUrl: typeof data.youtubeUrl === 'string' ? data.youtubeUrl : '',
            xUrl: typeof data.xUrl === 'string' ? data.xUrl : '',
            tiktokUrl: typeof data.tiktokUrl === 'string' ? data.tiktokUrl : '',
            contactEmail: typeof data.contactEmail === 'string' ? data.contactEmail : '',
            isLiveNow: Boolean(data.isLiveNow),
            liveHeadline: typeof data.liveHeadline === 'string' ? data.liveHeadline : '',
          });
        } else {
          setProfile(DEFAULT_SITE_PROFILE);
        }
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        try {
          handleFirestoreError(error, OperationType.GET, 'siteProfile/main');
        } catch {
          // Handled gracefully
        }
      }
    );

    return () => unsubProfile();
  }, []);

  useEffect(() => {
    if (!authReady) return;

    const tracksQuery = isAdmin
      ? query(collection(db, 'tracks'))
      : query(collection(db, 'tracks'), where('published', '==', true));

    const unsubTracks = onSnapshot(
      tracksQuery,
      (snap) => {
        const items: TrackItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || ''),
            releaseTitle: String(data.releaseTitle || ''),
            releaseYear: String(data.releaseYear || ''),
            trackNumber: typeof data.trackNumber === 'number' ? data.trackNumber : 0,
            duration: String(data.duration || ''),
            formatLabel: String(data.formatLabel || 'AUDIO'),
            coverUrl: String(data.coverUrl || ''),
            storageKey: String(data.storageKey || ''),
            accessLevel: data.accessLevel === 'preview' ? 'preview' : 'member',
            published: Boolean(data.published),
            notes: String(data.notes || ''),
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        });
        items.sort((a, b) => a.trackNumber - b.trackNumber || a.title.localeCompare(b.title));
        setTracks(items);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'tracks');
        } catch {
          // Handled gracefully
        }
      }
    );

    const videosQuery = isAdmin
      ? query(collection(db, 'videos'))
      : query(collection(db, 'videos'), where('published', '==', true));

    const unsubVideos = onSnapshot(
      videosQuery,
      (snap) => {
        const items: VideoItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || ''),
            description: String(data.description || ''),
            duration: String(data.duration || ''),
            releaseDate: String(data.releaseDate || ''),
            thumbnailUrl: String(data.thumbnailUrl || ''),
            sourceType: data.sourceType === 'upload' ? 'upload' : 'cloudflare',
            cloudflareStreamUid: String(data.cloudflareStreamUid || ''),
            storageKey: String(data.storageKey || ''),
            accessLevel: data.accessLevel === 'preview' ? 'preview' : 'member',
            published: Boolean(data.published),
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        });
        items.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
        setVideos(items);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'videos');
        } catch {
          // Handled gracefully
        }
      }
    );

    const eventsQuery = isAdmin
      ? query(collection(db, 'liveEvents'))
      : query(collection(db, 'liveEvents'), where('published', '==', true));

    const unsubEvents = onSnapshot(
      eventsQuery,
      (snap) => {
        const items: LiveEventItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || ''),
            description: String(data.description || ''),
            scheduledFor: String(data.scheduledFor || ''),
            status:
              data.status === 'live' || data.status === 'ended' ? data.status : 'scheduled',
            published: Boolean(data.published),
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        });
        items.sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));
        setLiveEvents(items);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'liveEvents');
        } catch {
          // Handled gracefully
        }
      }
    );

    return () => {
      unsubTracks();
      unsubVideos();
      unsubEvents();
    };
  }, [isAdmin, authReady]);

  return { profile, tracks, videos, liveEvents, loading };
}
