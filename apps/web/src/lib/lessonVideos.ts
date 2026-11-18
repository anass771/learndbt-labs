/**
 * Video explanations shown at the top of a lesson, in the language of the interface. Files are in
 * apps/web/public/videos/lessons/: <lesson id>.mp4 (French) and <lesson id>.en.mp4 (English), each with a preview
 * image of the same name (.jpg). Only lessons listed here get a player (no request for lessons without a video).
 */
import type { Locale } from '../i18n';

interface Version { title: string; minutes: string }
export const LESSON_VIDEOS: Record<string, Record<Locale, Version>> = {
  // SQL Bootcamp · 2. Introduction to SQL
  'sb02-s01': { fr: { title: 'Qu’est-ce que SQL ?', minutes: '1:07' }, en: { title: 'What is SQL?', minutes: '1:04' } },
  'sb02-s02': { fr: { title: 'Qui parle à la base ? SGBD et serveur', minutes: '0:43' }, en: { title: 'Who talks to the database? DBMS and server', minutes: '0:40' } },
  'sb02-s03': { fr: { title: 'Les types de bases de données', minutes: '1:04' }, en: { title: 'Types of databases', minutes: '1:06' } },
  'sb02-s05': { fr: { title: 'Les familles de commandes SQL', minutes: '0:56' }, en: { title: 'The families of SQL commands', minutes: '0:54' } },
};

export const lessonVideo = (lessonId: string, locale: Locale) => {
  const v = LESSON_VIDEOS[lessonId]?.[locale];
  if (!v) return null;
  const file = `/videos/lessons/${lessonId}${locale === 'en' ? '.en' : ''}`;
  return { ...v, src: `${file}.mp4`, poster: `${file}.jpg` };
};
