import { useState } from 'react';
import { t } from '../i18n';

/** The public promo video (English, 1080p). Nothing is downloaded until the visitor clicks play. */
const SRC = '/promo/learndbt-labs-promo.mp4';
const POSTER = '/promo/learndbt-labs-promo-poster.jpg';

export default function PromoVideo() {
  const [playing, setPlaying] = useState(false);
  const [noPoster, setNoPoster] = useState(false);
  return (
    <div className="promo-video">
      {playing ? (
        <video src={SRC} poster={noPoster ? undefined : POSTER} controls autoPlay playsInline preload="auto" controlsList="nodownload" disablePictureInPicture
          onContextMenu={(e) => e.preventDefault()} aria-label={t('LearnDBT Labs promo video (in English)')} />
      ) : (
        <button type="button" className="promo-play" onClick={() => setPlaying(true)} aria-label={t('Play the promo video (in English)')}>
          {!noPoster && <img src={POSTER} alt="" onError={() => setNoPoster(true)} />}
          <span className="promo-btn" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
          <span className="promo-label">{t('Watch the platform in 4 minutes')} · {t('video in English')}</span>
        </button>
      )}
    </div>
  );
}
