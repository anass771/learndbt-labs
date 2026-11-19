import { useState } from 'react';
import { getLocale, t } from '../i18n';

/** The public promo video (1080p), in the visitor's language. Nothing is downloaded until the visitor clicks play. */
const base = () => (getLocale() === 'fr' ? '/promo/learndbt-labs-promo-fr' : '/promo/learndbt-labs-promo');

export default function PromoVideo() {
  const [playing, setPlaying] = useState(false);
  const [noPoster, setNoPoster] = useState(false);
  const SRC = `${base()}.mp4`; const POSTER = `${base()}-poster.jpg`;
  return (
    <div className="promo-video">
      {playing ? (
        <video src={SRC} poster={noPoster ? undefined : POSTER} controls autoPlay playsInline preload="auto" controlsList="nodownload" disablePictureInPicture
          onContextMenu={(e) => e.preventDefault()} aria-label={t('LearnDBT Labs promo video')} />
      ) : (
        <button type="button" className="promo-play" onClick={() => setPlaying(true)} aria-label={t('Play the promo video')}>
          {!noPoster && <img src={POSTER} alt="" onError={() => setNoPoster(true)} />}
          <span className="promo-btn" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
          <span className="promo-label">{t('Watch the platform in 4 minutes')}</span>
        </button>
      )}
    </div>
  );
}
