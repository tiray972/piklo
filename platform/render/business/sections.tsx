/** Rendu des sections « commerces et métiers de service » (`core/business.ts`). Composants serveur, sauf les parties animées. */
import React from 'react';
import type { SectionInstance } from '../../core/types';
import { DAYS, parseDay } from '../../core/hours';
import { SimplyMeetBooking } from '../SimplyMeetBooking';
import { BookingForm } from '../BookingForm';
import { BookButton } from './BookButton';
import { Lookbook } from './Lookbook';
import { OpenHours } from './OpenHours';
import { QuoteSimulator } from './QuoteSimulator';
import { Tabs } from './Tabs';
import { COMMERCE_CSS, commerceSection } from './commerce';

type S = Record<string, any>;
export interface BusinessHelpers {
  alt: string; demo: boolean; siteSlug?: string; preview?: boolean; edit?: boolean;
  /** Repère de texte modifiable dans le canevas. */ ed: (path: string) => Record<string, string>;
  /** Lien interne préfixé. */ to: (href: string | undefined) => string;
  head: (title?: string, subtitle?: string) => React.ReactNode;
}

const lines = (v: unknown, sep = /\n/) => String(v || '').split(sep).map((x) => x.trim()).filter(Boolean);
const tel = (v: unknown) => `tel:${String(v).replace(/[^+\d]/g, '')}`;
const wa = (v: unknown) => `https://wa.me/${String(v).replace(/\D/g, '').replace(/^0(?=[67])/, '33')}`;
const SOURCES: Record<string, string> = { google: 'Google', planity: 'Planity', treatwell: 'Treatwell', facebook: 'Facebook', tripadvisor: 'Tripadvisor', trustpilot: 'Trustpilot', autre: '' };

export function businessSection(s: SectionInstance, h: BusinessHelpers): React.ReactElement | null {
  const st = s.settings as S, { ed, to } = h;
  const wrap = (cls: string, children: React.ReactNode) => <section data-section={s.type} className={`pk-sec ${cls}${h.alt}`}><div className="pk-wrap">{children}</div></section>;
  /** Bouton d'agenda SimplyMeet, sinon lien simple ; rien si aucun des deux n'est réglé. */
  const book = (serviceId: unknown, title: string, label: string, href: string | undefined, className?: string) =>
    serviceId && !h.preview ? <BookButton serviceId={String(serviceId)} title={title} label={label} siteSlug={h.siteSlug} demo={h.demo} fallbackHref={to(href || '/contact')} className={className} />
      : serviceId || href ? <a className={className || 'pk-btn'} href={to(href || '/contact')} aria-label={`${label} : ${title}`}>{label}</a> : null;
  const cta = (label: unknown, href: unknown, path: string, ghost = false) => label && href ? <a className={`pk-btn${ghost ? ' ghost' : ''}`} href={to(String(href))} {...ed(path)}>{String(label)}</a> : null;

  switch (s.type) {
    case 'service-menu': {
      const items = (st.items as S[]).map((it, i) => ({ ...it, i } as S));
      const cats = [...new Set(items.map((it) => String(it.category || '').trim()))];
      const list = (cat: string) => <ul className="pk-menu">{items.filter((it) => String(it.category || '').trim() === cat).map((it) => <li key={it.i} className={it.highlighted ? 'hl' : undefined}>
        <div className="d"><h3 {...ed(`items.${it.i}.title`)}>{it.title}</h3>{it.highlighted && <em>Le plus demandé</em>}{it.text && <p {...ed(`items.${it.i}.text`)}>{it.text}</p>}</div>
        <div className="m">{it.duration && <span {...ed(`items.${it.i}.duration`)}>{it.duration}</span>}{it.price && <strong {...ed(`items.${it.i}.price`)}>{it.price}</strong>}</div>
        {book(it.simplymeetServiceId, it.title, st.bookLabel || 'Réserver', st.href, 'pk-btn sm')}
      </li>)}</ul>;
      const names = cats.map((c) => c || 'Autres prestations');
      return wrap('pk-menu-sec', <>{h.head(st.title, st.subtitle)}
        {cats.length > 1 && st.layout !== 'liste' && !h.edit ? <Tabs label={st.title || 'Prestations'} labels={names} panels={cats.map(list)} />
          : cats.map((c, i) => <div key={c} className="pk-menu-cat">{cats.length > 1 && <h3 className="cat">{names[i]}</h3>}{list(c)}</div>)}</>);
    }
    case 'hero-booking': {
      const request = <BookingForm siteSlug={h.siteSlug} demo={h.demo} motifs={(st.motifs || []) as string[]} slots={['matin', 'apres-midi', 'soir']} daysAhead={30} withPhone compact buttonLabel={st.buttonLabel} />;
      return <section data-section="hero-booking" className="pk-hero pk-hb" style={st.image ? { backgroundImage: `url("${String(st.image).replace(/"/g, '')}")` } : undefined}><div className="pk-wrap">
        <div>{st.eyebrow && <span className="eyebrow" {...ed('eyebrow')}>{st.eyebrow}</span>}<h1 {...ed('title')}>{st.title}</h1>{st.subtitle && <p className="sub" {...ed('subtitle')}>{st.subtitle}</p>}
          {st.facts && <ul>{lines(st.facts).slice(0, 5).map((f, i) => <li key={i}>{f}</li>)}</ul>}
          {st.phone && <a className="pk-btn ghost" href={tel(st.phone)}>{st.phone}</a>}</div>
        <div className="pk-card box"><h2 {...ed('cardTitle')}>{st.cardTitle || 'Prendre rendez-vous'}</h2>
          {st.simplymeetServiceId && !h.preview ? <SimplyMeetBooking serviceId={String(st.simplymeetServiceId)} siteSlug={h.siteSlug} demo={h.demo} fallback={request} /> : request}</div>
      </div></section>;
    }
    case 'hero-video':
      return <section data-section="hero-video" className="pk-hero image pk-hv" style={{ backgroundImage: `url("${String(st.image).replace(/"/g, '')}")` }}>
        {st.videoUrl && <video src={st.videoUrl} poster={st.image} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" tabIndex={-1} />}
        <div className="pk-wrap"><div>{st.eyebrow && <span className="eyebrow" {...ed('eyebrow')}>{st.eyebrow}</span>}<h1 {...ed('title')}>{st.title}</h1>{st.subtitle && <p className="sub" {...ed('subtitle')}>{st.subtitle}</p>}
          <div className="ctas">{cta(st.ctaLabel, st.ctaHref, 'ctaLabel')}{cta(st.secondaryLabel, st.secondaryHref, 'secondaryLabel', true)}</div></div></div>
      </section>;
    case 'opening-hours': {
      const week = DAYS.map((d) => parseDay(st[d]) || []);
      return wrap('', <>{h.head(st.title)}<div className="pk-card pk-hours-card"><OpenHours week={week} timezone={st.timezone || 'Europe/Paris'} />
        {st.note && <p className="note" {...ed('note')}>{st.note}</p>}
        {(st.phone || (st.ctaLabel && st.ctaHref)) && <div className="ctas">{cta(st.ctaLabel, st.ctaHref, 'ctaLabel')}{st.phone && <a className="pk-btn ghost" href={tel(st.phone)}>{st.phone}</a>}</div>}</div></>);
    }
    case 'team-cards':
      return wrap('', <>{h.head(st.title, st.subtitle)}<div className="pk-grid pk-people" style={{ ['--min' as string]: '270px' }}>{(st.items as S[]).map((it, i) => <article key={i} className="pk-card">
        {it.image ? <img src={it.image} alt={it.name} loading="lazy" /> : <div className="ph" aria-hidden="true">{String(it.name).slice(0, 1)}</div>}
        <h3 {...ed(`items.${i}.name`)}>{it.name}</h3>{it.role && <p className="role" {...ed(`items.${i}.role`)}>{it.role}</p>}{it.text && <p {...ed(`items.${i}.text`)}>{it.text}</p>}
        {it.specialties && <ul className="tags">{lines(it.specialties, /[,\n]/).slice(0, 8).map((t, j) => <li key={j}>{t}</li>)}</ul>}
        <div className="foot">{book(it.simplymeetServiceId, it.name, it.ctaLabel || 'Prendre rendez-vous', it.ctaHref, 'pk-btn sm')}{it.instagram && <a href={it.instagram} target="_blank" rel="noreferrer" aria-label={`Instagram de ${it.name}`}>Instagram ↗</a>}</div>
      </article>)}</div></>);
    case 'reviews': {
      const rating = Number(st.rating) || 0, source = SOURCES[st.source] ?? '';
      return wrap('', <div className="pk-reviews">{st.title && <h2 {...ed('title')}>{st.title}</h2>}
        {rating > 0 && <div className="score"><strong>{rating.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}</strong><span className="stars" role="img" aria-label={`${rating.toLocaleString('fr-FR')} sur 5`} style={{ ['--r' as string]: `${(rating / 5) * 100}%` }}>★★★★★</span>
          {(st.count || source) && <span>{st.count ? `${Number(st.count).toLocaleString('fr-FR')} avis` : 'Avis'}{source && ` sur ${source}`}</span>}</div>}
        {st.text && <p {...ed('text')}>{st.text}</p>}<a className="pk-btn" href={st.url} target="_blank" rel="noreferrer">{st.linkLabel || 'Lire tous les avis'} ↗</a></div>);
    }
    case 'tabs': {
      const items = st.items as S[];
      const panel = (it: S, i: number) => <div key={i} className={`pk-tabp${it.image ? ' img' : ''}`}><div>{it.title && <h3 {...ed(`items.${i}.title`)}>{it.title}</h3>}{h.edit ? <p {...ed(`items.${i}.text`)}>{it.text}</p> : lines(it.text, /\n\s*\n/).map((p, j) => <p key={j}>{p}</p>)}{cta(it.ctaLabel, it.ctaHref, `items.${i}.ctaLabel`)}</div>{it.image && <img src={it.image} alt="" loading="lazy" />}</div>;
      return wrap('', <>{h.head(st.title, st.subtitle)}{h.edit ? items.map((it, i) => <div key={i}><p className="pk-tabl" {...ed(`items.${i}.label`)}>{it.label}</p>{panel(it, i)}</div>) : <Tabs label={st.title || 'Onglets'} labels={items.map((it) => it.label)} panels={items.map(panel)} />}</>);
    }
    case 'gift-card':
      return wrap('', <div className="pk-gift"><div className="card" aria-hidden="true"><span>{st.cardLabel || 'Carte cadeau'}</span><i>✦</i></div>
        <div><h2 {...ed('title')}>{st.title}</h2>{st.text && <p {...ed('text')}>{st.text}</p>}{st.amounts && <ul className="tags">{lines(st.amounts, /[,\n]/).slice(0, 8).map((a, i) => <li key={i}>{a}</li>)}</ul>}
          {cta(st.ctaLabel || 'Offrir une carte', st.ctaHref, 'ctaLabel')}{st.note && <small {...ed('note')}>{st.note}</small>}</div></div>);
    case 'offers': {
      const today = new Date().toISOString().slice(0, 10);
      const items = (st.items as S[]).map((it, i) => ({ ...it, i } as S)).filter((it) => h.preview || !it.until || it.until >= today);
      if (items.length === 0) return null;
      return wrap('', <>{h.head(st.title, st.subtitle)}<div className="pk-grid pk-offers" style={{ ['--min' as string]: '290px' }}>{items.map((it) => <article key={it.i} className="pk-card">
        {it.image && <img src={it.image} alt="" loading="lazy" />}{it.badge && <span className="badge" {...ed(`items.${it.i}.badge`)}>{it.badge}</span>}
        <h3 {...ed(`items.${it.i}.title`)}>{it.title}</h3>{it.text && <p {...ed(`items.${it.i}.text`)}>{it.text}</p>}
        {(it.price || it.oldPrice) && <p className="amount">{it.price && <strong>{it.price}</strong>} {it.oldPrice && <s>{it.oldPrice}</s>}</p>}
        {it.until && <small>{it.until < today ? 'Offre terminée : masquée sur le site' : `Jusqu'au ${new Date(`${it.until}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' })}`}</small>}
        {cta(it.ctaLabel, it.ctaHref, `items.${it.i}.ctaLabel`)}
      </article>)}</div></>);
    }
    case 'lookbook':
      return wrap('', <>{h.head(st.title, st.subtitle)}<Lookbook items={(st.items as S[]).map((it) => ({ image: it.image, tag: it.tag, caption: it.caption }))} /></>);
    case 'zones': {
      const map = st.map !== false && st.address;
      return wrap('', <div className={`pk-zones${map ? ' map' : ''}`}><div><h2 {...ed('title')}>{st.title}</h2>{st.text && <p {...ed('text')}>{st.text}</p>}
        <ul className="tags">{lines(st.zones, /[\n,]/).slice(0, 60).map((z, i) => <li key={i}>{z}</li>)}</ul>
        <div className="ctas">{cta(st.ctaLabel, st.ctaHref, 'ctaLabel')}{st.phone && <a className="pk-btn ghost" href={tel(st.phone)}>{st.phone}</a>}</div></div>
        {map && <iframe title={`Carte : ${st.address}`} loading="lazy" referrerPolicy="no-referrer" src={`https://maps.google.com/maps?q=${encodeURIComponent(String(st.address))}&z=10&output=embed`} />}</div>);
    }
    case 'quote-simulator':
      return wrap('', <>{h.head(st.title, st.subtitle)}<QuoteSimulator key={(st.items as S[]).length} items={(st.items as S[]).map((it) => ({ title: it.title, text: it.text, amount: Number(it.amount) || 0, unit: it.unit, max: Number(it.max) || 1 }))} currency={st.currency || 'EUR'} note={st.note} buttonLabel={st.buttonLabel} siteSlug={h.siteSlug} demo={h.demo} /></>);
    case 'action-bar': {
      const links = [
        st.phone && <a key="t" href={tel(st.phone)}><i>📞</i>Appeler</a>,
        st.whatsapp && <a key="w" href={wa(st.whatsapp)} target="_blank" rel="noreferrer"><i>💬</i>WhatsApp</a>,
        st.address && <a key="a" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(String(st.address))}`} target="_blank" rel="noreferrer"><i>📍</i>Itinéraire</a>,
        st.ctaLabel && st.ctaHref && <a key="c" className="main" href={to(st.ctaHref)}>{st.ctaLabel}</a>,
      ].filter(Boolean);
      if (links.length === 0) return null;
      return <div role="group" data-section="action-bar" className={`pk-abar${h.preview ? ' show' : ''}`} aria-label="Actions rapides">{links}</div>;
    }
    default:
      return commerceSection(s, h, { wrap, book, cta, lines });
  }
}

export const BUSINESS_CSS = `
.pk-dialog .pk-note,.pk-hb .box .pk-note{text-align:left}
.pk-btn.sm{padding:10px 18px;font-size:15px}.pk .tags{list-style:none;display:flex;flex-wrap:wrap;gap:8px;padding:0;margin:14px 0}.pk .tags li{padding:6px 12px;border-radius:999px;font-size:14px;font-weight:600;background:color-mix(in srgb,var(--c-accent) 12%,transparent)}
.pk-tabs{display:flex;gap:6px;overflow-x:auto;justify-content:safe center;margin:0 0 28px;padding:4px;scrollbar-width:none}.pk-tabs button{font:inherit;font-weight:600;white-space:nowrap;cursor:pointer;border:0;background:transparent;color:inherit;padding:10px 18px;border-radius:999px;opacity:.7}.pk-tabs button[aria-selected=true]{background:var(--c-primary);color:#fff;opacity:1}.pk-tabs button:focus-visible{outline:2px solid var(--c-accent);outline-offset:2px}
.pk-pal-primaire .pk-tabs button[aria-selected=true],.pk-pal-accent .pk-tabs button[aria-selected=true],.pk-pal-sombre .pk-tabs button[aria-selected=true]{background:#fff;color:#111318}
.pk-menu{list-style:none;margin:0 auto;padding:0;max-width:820px}.pk-menu li{display:grid;grid-template-columns:1fr auto auto;gap:8px 24px;align-items:center;padding:20px 0;border-bottom:1px solid color-mix(in srgb,currentColor 12%,transparent)}
.pk-menu h3{font-size:19px;display:inline}.pk-menu em{font-style:normal;font-size:12px;font-weight:700;margin-left:10px;padding:3px 9px;border-radius:999px;background:var(--c-accent);color:var(--c-on);white-space:nowrap}.pk-menu p{margin:4px 0 0;opacity:.75;font-size:15px}
.pk-menu .m{text-align:right;display:grid}.pk-menu .m span{font-size:14px;opacity:.7}.pk-menu .m strong{font-size:18px;white-space:nowrap}.pk-menu-cat{margin-bottom:36px}.pk-menu-cat .cat{max-width:820px;margin:0 auto;font-size:24px;color:var(--c-primary)}
@media(max-width:620px){.pk-menu li{grid-template-columns:1fr auto}.pk-menu li>.pk-btn{grid-column:1/-1;justify-content:center}}
.pk-dialog{border:0;padding:0;margin:auto;background:var(--c-bg);color:var(--c-text);border-radius:calc(var(--radius) * 1.2);width:min(620px,calc(100vw - 24px));max-height:calc(100dvh - 24px);box-shadow:0 40px 90px -20px rgba(0,0,0,.5)}.pk-dialog::backdrop{background:rgba(10,12,18,.6);backdrop-filter:blur(3px)}
.pk-dialog-in{padding:22px;text-align:left}.pk-dialog-top{display:flex;justify-content:space-between;gap:16px;align-items:start;margin-bottom:12px}.pk-dialog-top h3{font-size:22px;color:var(--c-primary)}.pk-dialog-top button{all:unset;cursor:pointer;width:40px;height:40px;text-align:center;border-radius:50%;flex:none}.pk-dialog-top button:focus-visible{outline:2px solid var(--c-accent)}
.pk-hb{color:#fff;background:var(--c-primary) center/cover;padding:64px 0}.pk-hb::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.72),rgba(0,0,0,.35))}.pk-hb .pk-wrap{position:relative;display:grid;grid-template-columns:1.1fr 1fr;gap:48px;align-items:start}.pk-hb .pk-wrap>div:first-child{padding-top:min(9vh,72px)}.pk-hb h1{font-size:clamp(34px,5vw,56px)}
.pk-hb .pk-wrap>*{min-width:0}.pk-hb ul{list-style:none;padding:0;margin:0 0 24px;display:grid;gap:8px;font-weight:600}.pk-hb li::before{content:"✓";margin-right:10px;color:var(--c-accent)}.pk-hb .box{color:var(--c-text);background:var(--c-bg);box-shadow:0 40px 80px -30px rgba(0,0,0,.6)}.pk-hb .box h2{font-size:24px;color:var(--c-primary);margin-bottom:16px}
@media(max-width:860px){.pk-hb{padding:56px 0}.pk-hb .pk-wrap{grid-template-columns:1fr;gap:32px}.pk-hb .pk-wrap>div:first-child{padding-top:0}}
.pk-hv video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0}.pk-hero.image.pk-hv::before{z-index:1}.pk-hero.image.pk-hv .pk-wrap{z-index:2}@media(prefers-reduced-motion:reduce){.pk-hv video{display:none}}
.pk-hours-card{max-width:560px;margin:0 auto}.pk-open{display:inline-flex;align-items:center;gap:8px;margin:0 0 14px!important;font-weight:700;opacity:1!important}.pk-open::before{content:"";width:10px;height:10px;border-radius:50%;background:#b42318}.pk-open.on::before{background:#16a34a;box-shadow:0 0 0 4px rgba(22,163,74,.2)}
.pk-hours{width:100%;border-collapse:collapse}.pk-hours th,.pk-hours td{padding:9px 0;border-bottom:1px solid color-mix(in srgb,currentColor 10%,transparent);font-weight:400;text-align:left;font-variant-numeric:tabular-nums}.pk-hours td{text-align:right}.pk-hours .now th,.pk-hours .now td{font-weight:700;color:var(--c-accent)}.pk-hours-card .note{margin-top:14px}.pk-hours-card .ctas,.pk-zones .ctas{display:flex;flex-wrap:wrap;gap:12px;margin-top:20px}
.pk-people .pk-card{display:flex;flex-direction:column}.pk-people img,.pk-people .ph{width:calc(100% + 2 * var(--card-pad,28px));max-width:none;margin:calc(-1 * var(--card-pad,28px)) calc(-1 * var(--card-pad,28px)) 20px;aspect-ratio:var(--img-r,4/5);object-fit:cover}.pk-people .ph{display:grid;place-items:center;font-family:var(--f-head);font-size:72px;aspect-ratio:4/3;color:var(--c-primary);background:color-mix(in srgb,var(--c-primary) 10%,var(--c-bg))}.pk-people .role{font-weight:600;color:var(--c-accent);opacity:1;margin-bottom:8px}.pk-people .foot{margin-top:auto;padding-top:14px;display:flex;flex-wrap:wrap;gap:14px;align-items:center;font-weight:600}
.pk-reviews{text-align:center;max-width:680px;margin:0 auto}.pk-reviews h2{font-size:clamp(28px,4vw,40px);color:var(--c-primary);margin-bottom:18px}.pk-reviews .score{display:grid;justify-items:center;gap:4px;margin-bottom:18px}.pk-reviews .score strong{font-family:var(--f-head);font-size:72px;line-height:1}.pk-reviews .stars{font-size:32px;letter-spacing:4px;background:linear-gradient(90deg,#f5b301 var(--r),rgba(128,128,128,.35) var(--r));-webkit-background-clip:text;background-clip:text;color:transparent}.pk-reviews p{opacity:.8;margin:0 0 22px}
.pk-tabp{max-width:760px;margin:0 auto}.pk-tabp.img{max-width:none;display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:center}.pk-tabp h3{font-size:26px;color:var(--c-primary);margin-bottom:12px}.pk-tabp p{margin:0 0 14px;font-size:17px;white-space:pre-line}.pk-tabp img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--card-r,var(--radius))}.pk-tabl{font-weight:700;margin:28px 0 8px}@media(max-width:860px){.pk-tabp.img{grid-template-columns:1fr;gap:24px}}
.pk-gift{display:grid;grid-template-columns:1fr 1.1fr;gap:56px;align-items:center}.pk-gift .card{position:relative;overflow:hidden;aspect-ratio:1.6;border-radius:calc(var(--radius) * 1.5);padding:28px;color:#fff;background:linear-gradient(130deg,var(--c-primary),color-mix(in srgb,var(--c-primary) 45%,var(--c-accent)),var(--c-accent));box-shadow:0 40px 60px -34px var(--c-primary);transform:rotate(-3deg);transition:transform .4s}.pk-gift:hover .card{transform:none}.pk-gift .card span{font-family:var(--f-head);font-size:clamp(22px,3vw,32px)}.pk-gift .card i{position:absolute;right:24px;bottom:4px;font-size:96px;font-style:normal;opacity:.25}.pk-gift h2,.pk-zones h2{font-size:clamp(28px,4vw,40px);color:var(--c-primary);margin-bottom:12px}.pk-gift p{margin:0;opacity:.85;font-size:18px}.pk-gift small{display:block;margin-top:12px;opacity:.7}@media(max-width:860px){.pk-gift{grid-template-columns:1fr;gap:36px}}
.pk-offers .pk-card{display:flex;flex-direction:column;align-items:flex-start;gap:8px}.pk-offers .pk-card>img{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:calc(var(--radius) * .7)}.pk-offers .badge{background:var(--c-accent);color:var(--c-on);font-size:13px;font-weight:700;padding:5px 12px;border-radius:999px}.pk-offers .amount strong{font-size:30px;font-family:var(--f-head)}.pk-offers s{opacity:.6}.pk-offers small{opacity:.7}.pk-offers .pk-btn{margin-top:auto}
.pk-look{columns:4 220px;column-gap:14px}.pk-look button{all:unset;box-sizing:border-box;display:block;width:100%;margin:0 0 14px;break-inside:avoid;cursor:zoom-in;position:relative;border-radius:calc(var(--radius) * .7);overflow:hidden}.pk-look img{width:100%;transition:transform .5s}.pk-look button:nth-child(3n+1) img{aspect-ratio:3/4;object-fit:cover}.pk-look button:hover img{transform:scale(1.04)}.pk-look button:focus-visible{outline:3px solid var(--c-accent);outline-offset:2px}.pk-look span{position:absolute;inset:auto 0 0;padding:28px 14px 12px;color:#fff;font-size:14px;font-weight:600;background:linear-gradient(0deg,rgba(0,0,0,.65),transparent)}@media(max-width:520px){.pk-look{columns:2}}
.pk-zoom{width:auto;max-width:calc(100vw - 24px);background:transparent;color:#fff;box-shadow:none;overflow:visible}.pk-zoom figure{margin:0}.pk-zoom img{max-height:82dvh;max-width:100%;margin:auto;border-radius:var(--radius)}.pk-zoom figcaption{text-align:center;padding-top:10px}.pk-zoom button{position:absolute;top:50%;translate:0 -50%;width:46px;height:46px;border:0;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;font-size:24px;cursor:pointer}.pk-zoom .p{left:10px}.pk-zoom .n{right:10px}.pk-zoom .x{top:10px;right:10px;translate:0;font-size:18px}
.pk-zones.map{display:grid;grid-template-columns:1fr 1.1fr;gap:40px}.pk-zones:not(.map){max-width:760px;margin:0 auto;text-align:center}.pk-zones:not(.map) .tags,.pk-zones:not(.map) .ctas{justify-content:center}.pk-zones iframe{width:100%;min-height:360px;height:100%;border:0;border-radius:var(--radius)}@media(max-width:860px){.pk-zones.map{grid-template-columns:1fr}}
.pk-sim{display:grid;grid-template-columns:1.4fr 1fr;gap:32px;align-items:start}.pk-sim ul{list-style:none;margin:0;padding:0;display:grid;gap:12px}.pk-sim li{border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:var(--radius);padding:16px 18px;display:flex;justify-content:space-between;gap:16px;align-items:center}.pk-sim li.on{border-color:var(--c-accent);background:color-mix(in srgb,var(--c-accent) 7%,transparent)}.pk-sim li label{display:flex;justify-content:space-between;gap:16px;align-items:center;width:100%;cursor:pointer}.pk-sim .t{display:grid}.pk-sim small{opacity:.7;font-size:14px}.pk-sim input[type=checkbox]{width:22px;height:22px;accent-color:var(--c-accent);flex:none}
.pk-sim .q{display:flex;align-items:center;gap:6px}.pk-sim .q button{width:38px;height:38px;border-radius:50%;border:1px solid color-mix(in srgb,currentColor 25%,transparent);background:transparent;color:inherit;font-size:20px;cursor:pointer}.pk-sim .q button:disabled{opacity:.35}.pk-sim .q input{width:56px;font:inherit;text-align:center;padding:8px 4px;border-radius:8px;border:1px solid color-mix(in srgb,currentColor 20%,transparent);background:transparent;color:inherit}
.pk-sim .sum{position:sticky;top:92px;display:grid;gap:10px;padding:26px;border-radius:calc(var(--radius) * 1.2);background:var(--c-primary);color:#fff}.pk-sim .sum strong{font-family:var(--f-head);font-size:44px;line-height:1.1}.pk-sim .sum .pk-btn{justify-content:center}.pk-sim .sum .pk-form-error{color:#ffd5d0}.pk-sim .sum .pk-form-row{grid-template-columns:1fr}@media(max-width:860px){.pk-sim{grid-template-columns:1fr}.pk-sim .sum{position:static}}
.pk-abar{display:none}.pk-abar.show{display:flex;max-width:420px;margin:24px auto;border:1px dashed color-mix(in srgb,var(--c-text) 30%,transparent)}.pk-abar{gap:4px;background:var(--c-bg);padding:8px 10px}.pk-abar a{flex:1;display:grid;justify-items:center;align-content:center;gap:2px;text-decoration:none;font-size:12px;font-weight:600;min-height:48px;border-radius:12px}.pk-abar i{font-style:normal;font-size:18px;line-height:1.1}.pk-abar .main{flex:1.6;background:var(--c-accent);color:var(--c-on);font-size:16px;font-weight:700}
@media(max-width:760px){.pk-abar:not(.show){display:flex;position:fixed;inset:auto 0 0;z-index:45;padding-bottom:calc(8px + env(safe-area-inset-bottom));box-shadow:0 -8px 30px -12px rgba(0,0,0,.3)}.pk:has(.pk-abar:not(.show)){padding-bottom:calc(66px + env(safe-area-inset-bottom))}.pk:has(.pk-abar:not(.show)) .pk-wa{display:none}}
.pk-return{position:fixed;inset:auto 16px 16px;z-index:60;margin:auto;max-width:520px;padding:20px 22px;border-radius:var(--radius);background:var(--c-bg);color:var(--c-text);border-left:5px solid var(--c-accent);box-shadow:0 30px 70px -20px rgba(0,0,0,.45)}.pk-return p{margin:0}.pk-return button{all:unset;cursor:pointer;text-decoration:underline;margin-top:8px;font-weight:600}
` + COMMERCE_CSS;
