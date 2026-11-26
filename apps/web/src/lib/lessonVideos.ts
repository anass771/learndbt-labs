/**
 * Video explanations shown at the top of a lesson, in the language of the interface. Files are in
 * apps/web/public/videos/lessons/: <file>.mp4 (French) and <file>.en.mp4 (English), each with a preview image of the
 * same name (.jpg). Two generated lists: lessonVideos.data.ts (SQL Bootcamp, scripts/videos/place-dbms.py) and
 * lessonVideos.whiteboard.data.ts (chapters 6 and 7, scripts/videos/place-whiteboard.py; English only for now, shown to
 * French learners with the mention "in English"). A lesson can have several videos, shown in order. Only lessons
 * listed there get a player (no request for lessons without a video).
 */
import type { Locale } from '../i18n';
import { LESSON_VIDEOS as SQL_VIDEOS } from './lessonVideos.data';
import { WHITEBOARD_VIDEOS } from './lessonVideos.whiteboard.data';

type Entry = { file: string; only?: 'en'; fr: { title: string; minutes: string }; en: { title: string; minutes: string } };
export const LESSON_VIDEOS: Record<string, Entry[]> = { ...SQL_VIDEOS, ...WHITEBOARD_VIDEOS };

export const lessonVideos = (lessonId: string, locale: Locale) =>
  (LESSON_VIDEOS[lessonId] ?? []).map((v) => {
    const lang: Locale = v.only ? v.only : locale;   // a video that exists in English only is shown in both languages
    const file = `/videos/lessons/${v.file}${lang === 'en' ? '.en' : ''}`;
    return { ...v[locale], src: `${file}.mp4`, poster: `${file}.jpg`, inEnglish: lang === 'en' && locale === 'fr' };
  });
