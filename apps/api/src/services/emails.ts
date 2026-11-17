/**
 * Transactional email templates (FR / EN): HTML with inline styles (email clients ignore
 * stylesheets) + a plain-text alternative. Every dynamic value is HTML-escaped.
 */
import { config } from '../config.js';

export type Locale = 'en' | 'fr';
export type Template = 'request_received' | 'admin_new_request' | 'approved' | 'rejected' | 'suspended' | 'reactivated' | 'password_reset' | 'test';

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const nl2br = (s: string) => esc(s).replace(/\n/g, '<br>');

interface Block { subject: string; heading: string; paragraphs: string[]; note?: string; cta?: { label: string; url: string }; footerHint?: string }

function layout(b: Block, locale: Locale) {
  const brand = '#0f1535';
  const accent = '#c2410c';
  const primary = '#3d4ef2';
  const footer = locale === 'fr'
    ? `Vous recevez cet email car un compte a été créé sur LearnDBT Labs avec cette adresse.${config.mailReplyTo ? ` Une question ? Répondez simplement à cet email.` : ''}`
    : `You received this email because an account was created on LearnDBT Labs with this address.${config.mailReplyTo ? ' Questions? Just reply to this email.' : ''}`;
  const html = `<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(b.subject)}</title></head>
<body style="margin:0;padding:0;background:#f5f6fa;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;color:#11163a;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f6fa;padding:32px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e3e6ef;border-radius:12px;overflow:hidden;">
<tr><td style="background:${brand};padding:22px 32px;">
  <img src="${config.publicUrl}/brand/icon-192.png" width="28" height="28" alt="" style="display:inline-block;width:28px;height:28px;border:0;border-radius:7px;background:#ff694a;vertical-align:middle;">
  <span style="color:#ffffff;font-weight:700;font-size:17px;vertical-align:middle;margin-left:10px;">LearnDBT Labs</span>
</td></tr>
<tr><td style="padding:32px 32px 8px;">
  <h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;color:${brand};">${esc(b.heading)}</h1>
  ${b.paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;">${p}</p>`).join('\n  ')}
  ${b.note ? `<div style="margin:18px 0;padding:14px 16px;border-left:3px solid ${accent};background:#fff0ea;border-radius:6px;font-size:14px;line-height:1.6;">${b.note}</div>` : ''}
  ${b.cta ? `<p style="margin:26px 0 8px;"><a href="${esc(b.cta.url)}" style="display:inline-block;background:${primary};color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:8px;">${esc(b.cta.label)}</a></p>
  <p style="margin:0 0 6px;font-size:12px;color:#5a6382;">${esc(b.cta.url)}</p>` : ''}
  ${b.footerHint ? `<p style="margin:18px 0 0;font-size:14px;color:#5a6382;">${b.footerHint}</p>` : ''}
</td></tr>
<tr><td style="padding:22px 32px 28px;font-size:12px;line-height:1.6;color:#666e8c;border-top:1px solid #eef0f6;">${esc(footer)}</td></tr>
</table></td></tr></table></body></html>`;
  const strip = (s: string) => s.replace(/<br>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const text = [b.heading, '', ...b.paragraphs.map(strip), b.note ? `\n${strip(b.note)}` : '', b.cta ? `\n${b.cta.label}: ${b.cta.url}` : '', b.footerHint ? `\n${strip(b.footerHint)}` : '', '', '—', footer]
    .filter((l) => l !== undefined).join('\n');
  return { subject: b.subject, html, text };
}

export interface EmailVars {
  name?: string; email?: string; plan?: string | null; cohort?: string | null; message?: string | null; reason?: string | null;
  company?: string | null; job_title?: string | null; motivation?: string | null; locale?: string; link?: string; minutes?: number; days?: number;
}

export function renderEmail(template: Template, locale: Locale, v: EmailVars) {
  const fr = locale === 'fr';
  const name = esc(v.name ?? '');
  const login = `${config.publicUrl}/login`;
  switch (template) {
    case 'request_received':
      return layout({
        subject: fr ? 'Votre demande d\'accès à LearnDBT Labs a bien été reçue' : 'We received your LearnDBT Labs access request',
        heading: fr ? `Merci ${name} !` : `Thank you, ${name}!`,
        paragraphs: fr
          ? ['Nous avons bien reçu votre demande d\'accès à <strong>LearnDBT Labs</strong>, la plateforme de formation pratique à dbt et au métier d\'Analytics Engineer.',
            'Notre équipe l\'examine et vous recevrez un email dès qu\'elle sera validée.']
          : ['We have received your request to join <strong>LearnDBT Labs</strong>, the hands-on training platform for dbt and Analytics Engineering.',
            'Our team is reviewing it and you will receive an email as soon as it is approved.'],
      }, locale);
    case 'admin_new_request':
      return layout({
        subject: `Nouvelle demande d'accès : ${v.name ?? ''}`,
        heading: 'Nouvelle demande d\'accès',
        paragraphs: [
          `<strong>${name}</strong> &lt;${esc(v.email)}&gt;`,
          `Entreprise / école : ${esc(v.company || '—')}<br>Poste : ${esc(v.job_title || '—')}<br>Langue : ${esc(v.locale === 'fr' ? 'Français' : 'English')}`,
          v.motivation ? `Motivation :<br><em>${nl2br(v.motivation)}</em>` : 'Aucune motivation indiquée.',
        ],
        cta: { label: 'Examiner la demande', url: `${config.publicUrl}/admin/requests` },
      }, 'fr');
    case 'approved':
      return layout({
        subject: fr ? '🎉 Bienvenue sur LearnDBT Labs — votre accès est activé' : '🎉 Welcome to LearnDBT Labs — your access is active',
        heading: fr ? `Félicitations ${name} !` : `Congratulations, ${name}!`,
        paragraphs: fr
          ? ['Votre demande d\'accès à <strong>LearnDBT Labs</strong> a été acceptée.',
            v.plan ? `Votre parcours <strong>${esc(v.plan)}</strong> vous attend : leçons, labs pratiques dans votre propre environnement VS Code, quiz et préparation à la certification dbt Analytics Engineer.`
              : 'Votre parcours vous attend : leçons, labs pratiques dans votre propre environnement VS Code, quiz et préparation à la certification dbt Analytics Engineer.',
            ...(v.cohort ? [`Vous faites partie de la promotion <strong>${esc(v.cohort)}</strong>.`] : []),
            ...(v.link ? ['Pour commencer, <strong>choisissez votre mot de passe</strong> avec le bouton ci-dessous.'] : [])]
          : ['Your request to join <strong>LearnDBT Labs</strong> has been approved.',
            v.plan ? `Your <strong>${esc(v.plan)}</strong> learning path is ready: lessons, hands-on labs in your own VS Code environment, quizzes and preparation for the dbt Analytics Engineer certification.`
              : 'Your learning path is ready: lessons, hands-on labs in your own VS Code environment, quizzes and preparation for the dbt Analytics Engineer certification.',
            ...(v.cohort ? [`You are part of the <strong>${esc(v.cohort)}</strong> cohort.`] : []),
            ...(v.link ? ['To get started, <strong>choose your password</strong> with the button below.'] : [])],
        note: v.message ? nl2br(v.message) : undefined,
        cta: v.link ? { label: fr ? 'Choisir mon mot de passe' : 'Choose my password', url: v.link } : { label: fr ? 'Accéder à ma formation' : 'Start learning', url: login },
        footerHint: v.link
          ? (fr ? `Ce lien est valable ${v.days ?? 7} jours et ne peut servir qu'une fois. Ensuite, connectez-vous avec l'adresse <strong>${esc(v.email)}</strong> sur <a href="${login}">${login}</a>.<br>Bonne formation,<br>L'équipe LearnDBT Labs`
            : `This link is valid for ${v.days ?? 7} days and can only be used once. Then sign in with <strong>${esc(v.email)}</strong> at <a href="${login}">${login}</a>.<br>Enjoy your training,<br>The LearnDBT Labs team`)
          : (fr ? `Connectez-vous avec l'adresse : <strong>${esc(v.email)}</strong><br>Bonne formation,<br>L'équipe LearnDBT Labs`
            : `Sign in with: <strong>${esc(v.email)}</strong><br>Enjoy your training,<br>The LearnDBT Labs team`),
      }, locale);
    case 'rejected':
      return layout({
        subject: fr ? 'Votre demande d\'accès à LearnDBT Labs' : 'Your LearnDBT Labs access request',
        heading: fr ? `Bonjour ${name},` : `Hello ${name},`,
        paragraphs: fr
          ? ['Merci pour l\'intérêt que vous portez à <strong>LearnDBT Labs</strong>.', 'Nous ne pouvons malheureusement pas donner suite à votre demande d\'accès pour le moment.']
          : ['Thank you for your interest in <strong>LearnDBT Labs</strong>.', 'Unfortunately we are not able to approve your access request at this time.'],
        note: v.reason ? `${fr ? 'Motif' : 'Reason'} : ${nl2br(v.reason)}` : undefined,
        footerHint: fr ? 'Cordialement,<br>L\'équipe LearnDBT Labs' : 'Best regards,<br>The LearnDBT Labs team',
      }, locale);
    case 'suspended':
      return layout({
        subject: fr ? 'Votre accès à LearnDBT Labs est suspendu' : 'Your LearnDBT Labs access has been suspended',
        heading: fr ? `Bonjour ${name},` : `Hello ${name},`,
        paragraphs: fr
          ? ['Votre accès à <strong>LearnDBT Labs</strong> a été suspendu. Vos données et votre travail sont conservés.']
          : ['Your access to <strong>LearnDBT Labs</strong> has been suspended. Your data and work are kept.'],
        note: v.reason ? `${fr ? 'Motif' : 'Reason'} : ${nl2br(v.reason)}` : undefined,
        footerHint: fr ? 'Cordialement,<br>L\'équipe LearnDBT Labs' : 'Best regards,<br>The LearnDBT Labs team',
      }, locale);
    case 'reactivated':
      return layout({
        subject: fr ? 'Votre accès à LearnDBT Labs est réactivé' : 'Your LearnDBT Labs access is active again',
        heading: fr ? `Bon retour ${name} !` : `Welcome back, ${name}!`,
        paragraphs: fr ? ['Votre accès à <strong>LearnDBT Labs</strong> est de nouveau actif. Vous retrouvez votre progression et vos fichiers.']
          : ['Your access to <strong>LearnDBT Labs</strong> is active again. Your progress and files are waiting for you.'],
        cta: { label: fr ? 'Reprendre ma formation' : 'Resume learning', url: login },
      }, locale);
    case 'password_reset':
      return layout({
        subject: fr ? 'Réinitialisation de votre mot de passe LearnDBT Labs' : 'Reset your LearnDBT Labs password',
        heading: fr ? `Bonjour ${name},` : `Hello ${name},`,
        paragraphs: fr
          ? ['Nous avons reçu une demande de réinitialisation du mot de passe de votre compte <strong>LearnDBT Labs</strong>.',
            `Ce lien est valable ${v.minutes ?? 60} minutes et ne peut servir qu'une fois.`]
          : ['We received a request to reset the password of your <strong>LearnDBT Labs</strong> account.',
            `This link is valid for ${v.minutes ?? 60} minutes and can only be used once.`],
        cta: { label: fr ? 'Choisir un nouveau mot de passe' : 'Choose a new password', url: v.link ?? login },
        footerHint: fr ? 'Si vous n\'êtes pas à l\'origine de cette demande, ignorez cet email : votre mot de passe ne change pas.'
          : 'If you did not ask for this, ignore this email: your password stays the same.',
      }, locale);
    case 'test':
      return layout({
        subject: 'LearnDBT Labs — email de test',
        heading: 'La configuration email fonctionne ✅',
        paragraphs: [`Cet email de test a été envoyé depuis <strong>${esc(config.publicUrl)}</strong> le ${esc(new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }))}.`,
          'Les emails de validation des comptes seront envoyés depuis la même adresse.'],
      }, 'fr');
  }
}
