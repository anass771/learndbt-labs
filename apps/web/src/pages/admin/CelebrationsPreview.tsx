import { celebrate, type CelebrationData } from '../../components/Celebration';
import type { BadgeData } from '../../components/Badge';
import { PageHead } from '../../components/ui';

import { t } from '../../i18n';
/** Lets admins see every congratulations (fireworks + GIF) on the real platform, without finishing a lesson. */
const PHASE_BADGES: BadgeData[] = [
  { id: 'phase-2', tier: 'silver', icon: 'code', title: { en: 'Builder', fr: 'Bâtisseur' } },
  { id: 'sprint', tier: 'silver', icon: 'arrow', title: { en: 'Sprint', fr: 'Sprint' } },
];
const SAMPLES: { label: string; hint: string; data: CelebrationData[]; badges?: BadgeData[] }[] = [
  { label: t('Leçon terminée'), hint: t('Petit format, se ferme seul après 3 s'), data: [{ kind: 'lesson', level: 1, title: t('Essential shell commands'), stats: { done: 1, total: 2 } }] },
  { label: t('Lab terminé'), hint: t('Du premier coup, sans indice'), data: [{ kind: 'lab', level: 2, title: t('Organise a messy project folder'), stats: { steps: 3, hints: 0, attempts: 3, first_try: true, minutes: 18 } }] },
  { label: t('Lab après beaucoup d’essais'), hint: t('Affiche toujours Harold'), data: [{ kind: 'lab', level: 2, title: t('Declare your sources'), stats: { steps: 3, hints: 3, attempts: 9, first_try: false, minutes: 42 } }] },
  { label: t('Quiz réussi'), hint: t('90 %, seuil 70 %'), data: [{ kind: 'quiz', level: 2, title: t('Sources & Staging — check'), stats: { score: 90, pass_score: 70, first_try: true, perfect: false } }] },
  { label: t('Module terminé'), hint: t('Avec la leçon qui l’a terminé'), data: [{ kind: 'module', level: 2, title: t('Sources & Staging'), stats: { lessons: 4, labs: 2, quiz: 85 } }, { kind: 'lesson', level: 1, title: t('Freshness checks'), stats: { done: 4, total: 4 } }] },
  { label: t('Phase terminée'), hint: t('Grand format + son « Congratulations » + badges'), data: [{ kind: 'phase', level: 3, title: t('Build with dbt'), stats: { phase: 2, modules: 6 } }], badges: PHASE_BADGES },
  { label: t('Capstone terminé'), hint: t('Grand format'), data: [{ kind: 'capstone', level: 3, title: t('Jaffle Shop analytics platform'), stats: { steps: 13, minutes: 240, hints: 4, attempts: 20 } }] },
  { label: t('Parcours terminé'), hint: t('Grand format + son + bouton « Donner mon avis »'), data: [{ kind: 'plan', level: 3, title: t('Certification'), stats: { modules: 16 } }], badges: [{ id: 'graduate', tier: 'gold', icon: 'cert', title: { en: 'Graduate', fr: 'Diplômé·e' } }] },
  { label: t('Badge seul'), hint: t('Notification discrète (ex. série de 3 jours)'), data: [], badges: [{ id: 'streak-3', tier: 'bronze', icon: 'spark', title: { en: 'Warming up', fr: 'En jambes' } }] },
];

export default function CelebrationsPreview() {
  return (
    <div className="page">
      <PageHead eyebrow={t('Content')} title={t('Congratulations preview.')} lede={t('Click a milestone to see exactly what a learner sees: fireworks around the page and the message with its GIF in the centre. Texts follow the language of your account (Settings).')} />
      <div className="grid g-4">
        {SAMPLES.map((s) => (
          <button key={s.label} className="card" style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit' }} onClick={() => celebrate(s.data, s.badges)}>
            <strong style={{ display: 'block', marginBottom: 4 }}>{s.label}</strong>
            <span className="hint">{s.hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
