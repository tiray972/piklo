/** Rendu des sections de `core/commerce.ts`. Même contrat que `sections.tsx`, qui l'appelle. */
import React from 'react';
import type { SectionInstance } from '../../core/types';
import type { BusinessHelpers } from './sections';
import { NextSlots } from './NextSlots';
import { Recommend } from './Recommend';
import { Reels } from './Reels';
import { Stories } from './Stories';

type S = Record<string, any>;
export interface CommerceTools {
  wrap: (cls: string, children: React.ReactNode) => React.ReactElement;
  book: (serviceId: unknown, title: string, label: string, href: string | undefined, className?: string) => React.ReactNode;
  cta: (label: unknown, href: unknown, path: string, ghost?: boolean) => React.ReactNode;
  lines: (v: unknown, sep?: RegExp) => string[];
}

const PRACTICAL = [['payments', 'Moyens de paiement'], ['access', 'Accès'], ['comfort', 'Sur place'], ['languages', 'Langues parlées']] as const;

export function commerceSection(s: SectionInstance, h: BusinessHelpers, { wrap, book, cta, lines }: CommerceTools): React.ReactElement | null {
  const st = s.settings as S, { ed, to } = h, items = (st.items || []) as S[];
  switch (s.type) {
    case 'next-slots': {
      const link = h.preview ? <p>Les heures libres de l'agenda s'affichent ici sur le site en ligne.</p> : cta(st.ctaLabel, st.ctaHref, 'ctaLabel') || <p>Aucun créneau en ligne pour le moment.</p>;
      return wrap('', <>{h.head(st.title, st.subtitle)}<NextSlots items={items.map((it) => ({ title: it.title, duration: it.duration, price: it.price, serviceId: h.preview ? undefined : it.simplymeetServiceId }))} siteSlug={h.siteSlug} demo={h.demo}>{link}</NextSlots></>);
    }
    case 'recommend': {
      const card = (it: S, i: number) => <article key={i} className={`pk-card${it.image ? ' img' : ''}`}>{it.image && <img src={it.image} alt="" loading="lazy" />}<div>
        <h3 {...ed(`items.${i}.title`)}>{it.title}</h3>{(it.duration || it.price) && <p className="m">{[it.duration, it.price].filter(Boolean).join(' · ')}</p>}{it.text && <p {...ed(`items.${i}.text`)}>{it.text}</p>}
        {book(it.simplymeetServiceId, it.title, it.ctaLabel || 'Réserver', it.ctaHref)}</div></article>;
      return wrap('', <>{h.head(st.title, st.subtitle)}{h.edit ? <div className="pk-reco">{items.map((it, i) => <div key={i}><p className="pk-tabl" {...ed(`items.${i}.label`)}>{it.label}</p>{card(it, i)}</div>)}</div>
        : <Recommend key={items.length} label={st.title || 'Votre besoin'} labels={items.map((it) => it.label)} results={items.map(card)} />}</>);
    }
    case 'stories':
      return wrap('pk-tight', <>{h.head(st.title)}<Stories items={items.map((it) => ({ image: it.image, label: it.label, caption: it.caption, ctaLabel: it.ctaLabel, ctaHref: it.ctaHref ? to(it.ctaHref) : undefined }))} /></>);
    case 'reels':
      return wrap('', <>{h.head(st.title, st.subtitle)}<Reels items={items.map((it) => ({ image: it.image, videoUrl: it.videoUrl, caption: it.caption, href: it.href ? to(it.href) : undefined }))} /></>);
    case 'events': {
      const today = new Date().toISOString().slice(0, 10);
      const next = items.map((it, i) => ({ ...it, i } as S)).filter((it) => h.preview || !it.date || it.date >= today).sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')));
      if (next.length === 0 && !st.emptyText) return null;
      return wrap('', <>{h.head(st.title, st.subtitle)}{next.length === 0 ? <p style={{ textAlign: 'center' }}>{st.emptyText}</p> : <ul className="pk-events">{next.map((it) => {
        const d = it.date ? new Date(`${it.date}T12:00:00Z`) : null;
        return <li key={it.i}>{d ? <time dateTime={it.date}><strong>{d.toLocaleDateString('fr-FR', { day: 'numeric', timeZone: 'UTC' })}</strong>{d.toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' })}</time> : <span className="tbd">Date à venir</span>}
          <div><h3 {...ed(`items.${it.i}.title`)}>{it.title}</h3>{(it.time || it.place || it.price) && <p className="m">{[it.time, it.place, it.price].filter(Boolean).join(' · ')}</p>}{it.text && <p {...ed(`items.${it.i}.text`)}>{it.text}</p>}{it.date && it.date < today && <small>Date passée : masquée sur le site</small>}</div>
          {it.image && <img src={it.image} alt="" loading="lazy" />}{book(it.simplymeetServiceId, it.title, it.ctaLabel || 'Réserver', it.ctaHref, 'pk-btn sm')}</li>;
      })}</ul>}</>);
    }
    case 'shelf':
      return wrap('', <>{h.head(st.title, st.subtitle)}<ul className="pk-shelf">{items.map((it, i) => <li key={i}>{it.image ? <img src={it.image} alt={it.title} loading="lazy" /> : <div className="ph" aria-hidden="true" />}
        {it.brand && <small {...ed(`items.${i}.brand`)}>{it.brand}</small>}<h3 {...ed(`items.${i}.title`)}>{it.title}</h3>{it.text && <p {...ed(`items.${i}.text`)}>{it.text}</p>}{it.price && <strong {...ed(`items.${i}.price`)}>{it.price}</strong>}{cta(it.ctaLabel, it.ctaHref, `items.${i}.ctaLabel`, true)}</li>)}</ul></>);
    case 'loyalty': {
      const n = Math.max(3, Math.min(12, Number(st.stamps) || 8));
      return wrap('', <div className="pk-loyal"><div><h2 {...ed('title')}>{st.title}</h2>{st.text && <p {...ed('text')}>{st.text}</p>}{cta(st.ctaLabel, st.ctaHref, 'ctaLabel')}{st.note && <small {...ed('note')}>{st.note}</small>}</div>
        <ol aria-label={`${n} cases, la dernière : ${st.reward || 'Offert'}`}>{Array.from({ length: n }, (_, i) => <li key={i} className={i === n - 1 ? 'win' : undefined}>{i === n - 1 ? st.reward || 'Offert' : i + 1}</li>)}</ol></div>);
    }
    case 'practical':
      return wrap('', <>{h.head(st.title)}<dl className="pk-practical">{PRACTICAL.filter(([k]) => st[k]).map(([k, name]) => <div key={k}><dt>{name}</dt>{lines(st[k], /[,\n]/).slice(0, 12).map((v, i) => <dd key={i}>{v}</dd>)}</div>)}</dl>
        {st.rules && <p className="pk-rules" {...ed('rules')}>{st.rules}</p>}</>);
    case 'downloads':
      return wrap('', <>{h.head(st.title, st.subtitle)}<ul className="pk-docs">{items.map((it, i) => <li key={i}><a href={to(it.href)} {...(/^https/.test(it.href) ? { target: '_blank', rel: 'noreferrer' } : {})}><span><strong {...ed(`items.${i}.title`)}>{it.title}</strong>{it.text && <span {...ed(`items.${i}.text`)}>{it.text}</span>}</span><em>{it.size || 'Ouvrir'} ↓</em></a></li>)}</ul></>);
    case 'statement':
      return wrap('', <div className="pk-state"><p {...ed('text')}>{st.text}</p>{st.author && <small {...ed('author')}>{st.author}</small>}{cta(st.ctaLabel, st.ctaHref, 'ctaLabel')}</div>);
    default:
      return null;
  }
}

export const COMMERCE_CSS = `
.pk-next,.pk-events,.pk-shelf,.pk-docs,.pk-stories,.pk-reels{list-style:none;margin:0;padding:0}
.pk-next{max-width:900px;margin:0 auto}.pk-next>li{display:grid;grid-template-columns:1fr 1.6fr;gap:12px 32px;padding:24px 0;border-bottom:1px solid color-mix(in srgb,currentColor 12%,transparent)}.pk-next h3{font-size:20px}.pk-next p{margin:4px 0 0;opacity:.75}.pk-next .t{display:grid;gap:12px;justify-items:start}.pk-next .d{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.pk-next .d>span{width:100%;font-weight:600;font-size:15px}.pk-next .d>span::first-letter{text-transform:uppercase}
.pk-next .more{font:inherit;font-weight:600;background:none;border:0;padding:6px 0;color:inherit;text-decoration:underline;text-underline-offset:4px;cursor:pointer}@media(max-width:700px){.pk-next>li{grid-template-columns:1fr}}
.pk-reco{max-width:760px;margin:0 auto}.pk-reco .pk-chips{justify-content:center;margin-bottom:24px}.pk-reco .pk-card.img{display:grid;grid-template-columns:1fr 1.4fr;gap:28px;align-items:center}.pk-reco .pk-card img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:calc(var(--radius)*.7)}.pk-reco h3{font-size:26px;color:var(--c-primary)}.pk-reco .m,.pk-events .m{font-weight:600;opacity:.8;margin:4px 0 10px}.pk-reco .pk-btn{margin-top:18px}@media(max-width:620px){.pk-reco .pk-card.img{grid-template-columns:1fr}}
.pk-tight{padding-top:36px;padding-bottom:36px}.pk-stories{display:flex;gap:20px;overflow-x:auto;justify-content:safe center;padding:6px}.pk-stories button{all:unset;cursor:pointer;display:grid;justify-items:center;gap:8px;width:92px;font-size:14px;font-weight:600;text-align:center}.pk-stories img{width:80px;height:80px;border-radius:50%;object-fit:cover;border:3px solid var(--c-bg);box-shadow:0 0 0 3px var(--c-accent)}.pk-stories button:focus-visible img{box-shadow:0 0 0 5px var(--c-primary)}
.pk-story[open]{display:block}.pk-story{width:min(430px,100vw);height:min(100dvh,764px);max-height:100dvh;max-width:100vw;overflow:hidden;background:#000;color:#fff}.pk-story>img{width:100%;height:100%;object-fit:cover}.pk-story .bars{position:absolute;z-index:2;inset:10px 12px auto;display:flex;gap:4px}.pk-story .bars i{flex:1;height:3px;border-radius:2px;background:rgba(255,255,255,.4)}.pk-story .bars i.on{background:#fff}
.pk-story button.p,.pk-story button.n{all:unset;position:absolute;inset:60px auto 130px 0;width:35%;cursor:pointer}.pk-story button.n{left:auto;right:0;width:65%}.pk-story button.p:focus-visible,.pk-story button.n:focus-visible{outline:2px solid #fff;outline-offset:-6px}.pk-story .x{all:unset;position:absolute;z-index:3;top:20px;right:8px;width:44px;height:44px;text-align:center;cursor:pointer;text-shadow:0 1px 6px #000}.pk-story .cap{position:absolute;inset:auto 0 0;padding:70px 20px 26px;background:linear-gradient(transparent,rgba(0,0,0,.8));pointer-events:none}.pk-story .cap a{pointer-events:auto;margin-top:12px}.pk-story .cap p{margin:4px 0 0}.pk-story .cap strong{font-size:20px}
.pk-reels{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:10px;justify-content:safe center}.pk-reels li{flex:0 0 min(240px,68vw);scroll-snap-align:start}.pk-reels button,.pk-reels a{all:unset;display:block;position:relative;cursor:pointer}.pk-reels button:focus-visible,.pk-reels a:focus-visible{outline:3px solid var(--c-accent);outline-offset:3px;border-radius:var(--radius)}.pk-reels img,.pk-reels video{width:100%;aspect-ratio:9/16;object-fit:cover;border-radius:var(--radius);display:block;background:#000}.pk-reels i{position:absolute;inset:0;margin:auto;width:58px;height:58px;display:grid;place-items:center;font-style:normal;color:#fff;font-size:20px;border-radius:50%;background:rgba(0,0,0,.6)}.pk-reels p{margin:8px 0 0;font-size:15px}
.pk-events{max-width:900px;margin:0 auto}.pk-events li{display:flex;gap:24px;align-items:center;padding:22px 0;border-bottom:1px solid color-mix(in srgb,currentColor 12%,transparent)}.pk-events li>div{flex:1;min-width:0}.pk-events time,.pk-events .tbd{flex:0 0 74px;text-align:center;font-weight:600;line-height:1.2}.pk-events time strong{display:block;font-family:var(--f-head);font-size:36px;line-height:1;color:var(--c-accent)}.pk-events .tbd{font-size:14px;opacity:.75}.pk-events h3{font-size:20px}.pk-events p{margin:0}.pk-events img{width:110px;aspect-ratio:1;object-fit:cover;border-radius:calc(var(--radius)*.7)}@media(max-width:620px){.pk-events li{flex-wrap:wrap;gap:12px 18px}.pk-events img{display:none}.pk-events li>div{flex-basis:calc(100% - 100px)}.pk-events .pk-btn{width:100%;justify-content:center}}
.pk-shelf{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:32px 24px}.pk-shelf li{display:flex;flex-direction:column;align-items:flex-start;gap:4px}.pk-shelf img,.pk-shelf .ph{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:var(--radius);margin-bottom:10px;background:color-mix(in srgb,var(--c-primary) 9%,transparent)}.pk-shelf small{opacity:.7;font-weight:600}.pk-shelf h3{font-size:18px}.pk-shelf p{margin:0;font-size:15px;opacity:.8}.pk-shelf .pk-btn{margin-top:10px}@media(max-width:520px){.pk-shelf{grid-template-columns:1fr 1fr;gap:24px 14px}}
.pk-loyal{display:grid;grid-template-columns:1fr 1.1fr;gap:56px;align-items:center}.pk-loyal h2{font-size:clamp(28px,4vw,40px);color:var(--c-primary);margin-bottom:14px}.pk-loyal small{display:block;margin-top:14px;opacity:.75}.pk-loyal ol{list-style:none;margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:14px;padding:26px;border-radius:calc(var(--radius)*1.4);background:var(--c-primary);color:#fff}.pk-loyal li{aspect-ratio:1;display:grid;place-items:center;border:2px dashed rgba(255,255,255,.5);border-radius:50%;font-weight:600;font-variant-numeric:tabular-nums}.pk-loyal li.win{border:0;background:var(--c-accent);color:var(--c-on);font-size:12px;line-height:1.15;text-align:center;padding:4px;overflow-wrap:anywhere}@media(max-width:860px){.pk-loyal{grid-template-columns:1fr;gap:32px}}
.pk-practical{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:28px;margin:0}.pk-practical dt{font-weight:700;color:var(--c-primary);margin-bottom:8px;font-size:18px}.pk-practical dd{margin:0;padding:4px 0}.pk-rules{margin:28px 0 0;padding:16px 20px;border-left:3px solid var(--c-accent);white-space:pre-line}.pk-pal-primaire .pk-practical dt,.pk-pal-sombre .pk-practical dt,.pk-pal-accent .pk-practical dt{color:inherit}
.pk-docs{max-width:760px;margin:0 auto;display:grid;gap:12px}.pk-docs a{display:flex;justify-content:space-between;gap:20px;align-items:center;padding:18px 22px;border-radius:var(--radius);text-decoration:none;border:1px solid color-mix(in srgb,currentColor 18%,transparent)}.pk-docs a:hover{border-color:var(--c-accent)}.pk-docs a>span{display:grid;gap:2px}.pk-docs em{font-style:normal;font-weight:600;white-space:nowrap}
.pk-state{max-width:920px;margin:0 auto;text-align:center}.pk-state p{margin:0;font-family:var(--f-head);font-size:clamp(28px,5vw,54px);line-height:1.2;text-wrap:balance}.pk-state small{display:block;margin-top:20px;font-size:16px;opacity:.75}.pk-state .pk-btn{margin-top:28px}
@supports(animation-timeline:view()){@media(prefers-reduced-motion:no-preference){.pk-state p{animation:pk-rise linear both;animation-timeline:view();animation-range:entry 10% cover 38%}@keyframes pk-rise{from{opacity:.25;transform:translateY(24px)}}}}
`;
