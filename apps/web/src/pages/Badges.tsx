import { useEffect } from 'react';
import { useApi } from '../lib/hooks';
import { fmtDate } from '../lib/api';
import { useCrumbs } from '../components/Shell';
import { BadgeMedal, toastBadges, tr, useLocale, type BadgeData } from '../components/Badge';
import { ErrorBox, Loading, PageHead, Progress } from '../components/ui';

import { t } from '../i18n';
const ORDER = ['journey', 'pace', 'practice', 'mastery', 'community'];

export default function BadgesPage() {
  const lc = useLocale();
  const { data, error } = useApi<any>('/me/badges');
  useCrumbs([{ label: t('My badges') }]);
  useEffect(() => { if (data?.new_badges?.length) toastBadges(data.new_badges, lc); }, [data, lc]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const badges: BadgeData[] = data.badges;
  const earned = badges.filter((b) => b.earned_at).length;
  return (
    <div className="page">
      <PageHead eyebrow={t('Badges')} title={t('{0} of {1} badges.', earned, badges.length)}
        lede={t('One badge for each phase you finish, and more to encourage your pace, your practice and helping others.')} />
      <div className="stack-lg">
        {ORDER.filter((c) => badges.some((b) => b.category === c)).map((c) => {
          const list = badges.filter((b) => b.category === c);
          return (
            <section key={c} className="card">
              <div className="card-head"><h2 className="title-md">{tr(data.categories[c], lc)}</h2><span className="hint">{list.filter((b) => b.earned_at).length}/{list.length}</span></div>
              <ul className="badge-grid">
                {list.map((b) => {
                  const pct = b.min ? Math.round(((b.value ?? 0) / b.min) * 100) : 0;
                  return (
                    <li key={b.id} className={`badge-tile ${b.earned_at ? 'earned' : 'locked'} tier-${b.tier}`}>
                      <BadgeMedal badge={b} locked={!b.earned_at} />
                      <div className="badge-tile-body">
                        <strong>{tr(b.title, lc)}</strong>
                        <span className="muted">{tr(b.description, lc)}</span>
                        {b.earned_at
                          ? <span className="badge-tile-date">{t('Earned')} {fmtDate(b.earned_at)}</span>
                          : <span className="badge-tile-progress"><Progress value={pct} size="thin" label={t('{0} progress', tr(b.title, lc))} /><span className="num">{b.unit === '%' ? `${b.value} / ${b.min} %` : `${b.value}/${b.min}${b.unit ? ` ${b.unit}` : ''}`}</span></span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
