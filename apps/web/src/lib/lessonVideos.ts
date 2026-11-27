/**
 * Video explanations shown at the top of a lesson. Files are in apps/web/public/videos/lessons/, each with a preview
 * image of the same name (.jpg). Two generated lists:
 *  - lessonVideos.data.ts: SQL Bootcamp (scripts/videos/place-dbms.py), <file>.mp4 (French) and <file>.en.mp4 (English);
 *  - lessonVideos.whiteboard.data.ts: chapters 6 to 10 (scripts/videos/place-whiteboard.py), <lesson>.<en|fr|ar>.mp4.
 * A lesson can have several videos, shown in order, and each video can exist in several languages: the learner picks the
 * language on the player (kept for the next lessons); it starts in the language of the interface when that version exists.
 * Only lessons listed there get a player (no request for lessons without a video).
 */
import type { Locale } from '../i18n';
import { LESSON_VIDEOS as SQL_VIDEOS } from './lessonVideos.data';
import { WHITEBOARD_VIDEOS, type VideoLang } from './lessonVideos.whiteboard.data';

export type { VideoLang };
export const VIDEO_LANGS: VideoLang[] = ['fr', 'en', 'ar'];
export interface VideoVersion { lang: VideoLang; src: string; poster: string; minutes: string }
export interface LessonVideo { title: string; versions: VideoVersion[] }

const version = (file: string, lang: VideoLang, minutes: string, legacyFrench = false): VideoVersion => {
  const base = `/videos/lessons/${file}${legacyFrench && lang === 'fr' ? '' : `.${lang}`}`;
  return { lang, src: `${base}.mp4`, poster: `${base}.jpg`, minutes };
};

export const lessonVideos = (lessonId: string, locale: Locale): LessonVideo[] => [
  ...(SQL_VIDEOS[lessonId] ?? []).map((v): LessonVideo => ({
    title: v[locale].title,
    versions: [version(v.file, 'fr', v.fr.minutes, true), version(v.file, 'en', v.en.minutes, true)],
  })),
  ...(WHITEBOARD_VIDEOS[lessonId] ?? []).map((v): LessonVideo => ({
    title: v.titles[locale],
    versions: VIDEO_LANGS.filter((l) => v.langs[l]).map((l) => version(v.file, l, v.langs[l]!)),
  })),
];

/** The version to play: the learner's choice, else the interface language, else whatever exists. */
export const pickVersion = (video: LessonVideo, preferred: VideoLang | null, locale: Locale): VideoVersion =>
  [preferred, locale, 'en', 'fr', 'ar'].map((l) => video.versions.find((v) => v.lang === l)).find(Boolean) ?? video.versions[0];

/** Languages that exist for at least one video of the lesson. */
export const videoLangs = (videos: LessonVideo[]): VideoLang[] => VIDEO_LANGS.filter((l) => videos.some((v) => v.versions.some((x) => x.lang === l)));

const KEY = 'ldl-video-lang';
export const savedVideoLang = (): VideoLang | null => { try { const v = localStorage.getItem(KEY); return v === 'fr' || v === 'en' || v === 'ar' ? v : null; } catch { return null; } };
export const saveVideoLang = (l: VideoLang) => { try { localStorage.setItem(KEY, l); } catch { /* storage unavailable */ } };
