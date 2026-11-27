/**
 * Video explanations shown at the top of a lesson. Files are in apps/web/public/videos/lessons/, each with a preview
 * image of the same name (.jpg). Two generated lists:
 *  - lessonVideos.data.ts: SQL Bootcamp (scripts/videos/place-dbms.py), <file>.mp4 (French) and <file>.en.mp4 (English);
 *  - lessonVideos.whiteboard.data.ts: chapters 6 to 10 (scripts/videos/place-whiteboard.py), <lesson>.<en|fr>.mp4.
 * The video follows the language of the interface: a French learner sees the French video, an English learner the English
 * one. A video that exists in one language only is shown to everybody, with the mention of its language.
 * A lesson can have several videos, shown in order. Only lessons listed there get a player (no request otherwise).
 */
import type { Locale } from '../i18n';
import { LESSON_VIDEOS as SQL_VIDEOS } from './lessonVideos.data';
import { WHITEBOARD_VIDEOS, type VideoLang } from './lessonVideos.whiteboard.data';

export type { VideoLang };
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
    versions: (['fr', 'en'] as VideoLang[]).filter((l) => v.langs[l]).map((l) => version(v.file, l, v.langs[l]!)),
  })),
];

/** The version in the language of the interface; if it does not exist yet, the other one. */
export const pickVersion = (video: LessonVideo, locale: Locale): VideoVersion =>
  video.versions.find((v) => v.lang === locale) ?? video.versions[0];
