/**
 * Video explanations shown at the top of a lesson. Files are in apps/web/public/videos/lessons/<lesson id>.mp4, with a
 * preview image <lesson id>.jpg. Only lessons listed here get a player (no request for lessons without a video).
 */
export interface LessonVideo { title: string; minutes: string }

export const LESSON_VIDEOS: Record<string, LessonVideo> = {
  // SQL Bootcamp · 2. Introduction à SQL (videos narrated in French)
  'sb02-s01': { title: 'Qu’est-ce que SQL ?', minutes: '1:07' },
  'sb02-s02': { title: 'Qui parle à la base ? SGBD et serveur', minutes: '0:43' },
  'sb02-s03': { title: 'Les types de bases de données', minutes: '1:04' },
  'sb02-s05': { title: 'Les familles de commandes SQL', minutes: '0:56' },
};

export const lessonVideo = (lessonId: string) => {
  const v = LESSON_VIDEOS[lessonId];
  return v ? { ...v, src: `/videos/lessons/${lessonId}.mp4`, poster: `/videos/lessons/${lessonId}.jpg` } : null;
};
