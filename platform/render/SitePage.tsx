import { Storefront } from './Storefront';
/**
 * Rendu public d'une page de site (composants serveur). Le thème passe par des variables CSS et une feuille de style
 * commune (`pk-…`) : un design sur mesure = un autre thème, d'autres variantes ou d'autres sections, jamais une
 * réécriture des services. Aucun identifiant interne (site, workspace) n'est écrit dans le HTML.
 */
import React from 'react';
import type { CSSProperties } from 'react';
import type { PageDef, SectionInstance } from '../core/types';
import type { PublicSite } from '../core/sites';
import type { ArticleSummary } from '../modules/blog';
import type { PublicProperty } from '../core/properties';
import { formatPrice } from '../core/view';
import { DemoInterestForm } from './DemoInterestForm';
import { DemoActivate } from './DemoActivate';
import { DemoTracker } from './DemoTracker';
import { SimplyMeetBooking } from './SimplyMeetBooking';
import { LeadForm } from './LeadForm';
import { BookingForm } from './BookingForm';
import { Countdown } from './Countdown';
import { TextObject, TextCarousel, ImagePoints, ImageAccordion, ScrollStory } from './gallery/Scenes';
import { photoModes, type Scene } from '../core/scenes';
import { ArticleBody } from './gallery/ArticleBody';
import { MotionGallery } from './gallery/MotionGallery';
import { BeforeAfter } from './BeforeAfter';
import { CardFilter } from './CardFilter';
import { BUSINESS_CSS, businessSection } from './business/sections';
import { isBusinessType } from '../core/business';
import { DAYS, parseDay } from '../core/hours';
import { readableOn } from '../core/contrast';
import { PaymentReturn } from './PaymentReturn';
import { FocusSection } from './FocusSection';
import { resolveStyle, styleAttributes } from '../core/style';

type S = Record<string, any>;

/** Contexte de rendu : préfixe des liens internes quand le site est servi sous /s/<slug> de l'application. */
export interface RenderCtx {
  base?: string; siteSlug?: string;
  /** Aperçu de l'éditeur : repères de section (data-sid). */ preview?: boolean;
  /** Canevas de l'éditeur : textes marqués `data-edit="<chemin du réglage>"`, modifiables dans la page. */ edit?: boolean;
}

/** Marque un texte modifiable dans le canevas (chemin dans les réglages de la section : `title`, `items.2.text`…). */
const ed = (ctx: RenderCtx, path: string) => (ctx.edit ? { 'data-edit': path } : {});

const CSS = `
.pk{--wrap:1120px;background:var(--c-bg);color:var(--c-text);font-family:var(--f-body);line-height:1.6;min-height:100vh;-webkit-font-smoothing:antialiased}
.pk *{box-sizing:border-box}.pk img{max-width:100%;display:block}
:where(.pk) a{color:inherit}.pk h1,.pk h2,.pk h3{font-family:var(--f-head);line-height:1.15;margin:0;overflow-wrap:anywhere}
.pk-wrap{max-width:var(--wrap);margin:0 auto;padding:0 22px}
.pk-sec{padding:var(--sp,84px) 0}.pk-sec.alt{background:color-mix(in srgb,var(--c-primary) 5%,var(--c-bg))}
.pk-head{text-align:center;max-width:720px;margin:0 auto 44px}.pk-head h2{font-size:clamp(28px,4vw,40px);color:var(--c-primary)}
.pk-head p{margin:12px 0 0;opacity:.75;font-size:18px}
.pk-btn{display:inline-flex;align-items:center;gap:8px;background:var(--c-accent);color:var(--c-on);border:0;padding:14px 26px;border-radius:var(--radius);font-weight:700;text-decoration:none;cursor:pointer;font-size:16px;transition:transform .15s,box-shadow .15s}
.pk-btn:hover{transform:translateY(-1px);box-shadow:0 8px 24px -10px var(--c-accent)}.pk-btn[disabled]{opacity:.6}
.pk-btn.ghost{background:transparent;color:inherit;box-shadow:inset 0 0 0 2px currentColor}
.pk-grid{display:grid;gap:24px;grid-template-columns:var(--grid-cols,repeat(auto-fit,minmax(min(100%,var(--min,260px)),1fr)))}
@media(max-width:1000px){.pk-grid{grid-template-columns:var(--grid-cols-t,repeat(auto-fit,minmax(min(100%,var(--min,260px)),1fr)))}}
@media(max-width:620px){.pk-grid{grid-template-columns:var(--grid-cols-m,repeat(auto-fit,minmax(min(100%,var(--min,260px)),1fr)))}}
.pk-card{background:var(--c-bg);border:var(--card-bd,1px solid color-mix(in srgb,var(--c-text) 10%,transparent));border-radius:var(--card-r,var(--radius));padding:var(--card-pad,28px);box-shadow:var(--card-sh,0 1px 2px rgba(0,0,0,.04));aspect-ratio:var(--card-ratio,auto);overflow:hidden}
.pk-card h3{font-size:20px;color:var(--c-primary);margin-bottom:8px}.pk-card p{margin:0;opacity:.85}
.pk-icon{font-size:30px;line-height:1;margin-bottom:14px}
.pk-banner{background:var(--c-accent);color:var(--c-on);text-align:center;padding:10px 16px;font-size:15px}.pk-banner a{font-weight:700;margin-left:10px}
.pk-header{position:sticky;top:0;z-index:20;background:color-mix(in srgb,var(--c-bg) 92%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid color-mix(in srgb,var(--c-text) 8%,transparent)}
.pk-header .pk-wrap{display:flex;align-items:center;justify-content:space-between;gap:20px;height:72px}
.pk-logo{font-family:var(--f-head);font-weight:800;font-size:22px;color:var(--c-primary);text-decoration:none}
.pk-nav{display:flex;gap:26px;align-items:center}.pk-nav a{text-decoration:none;font-weight:500;opacity:.85}.pk-nav a:hover{opacity:1;color:var(--c-accent)}
.pk-burger{display:none}.pk-burger summary{list-style:none;cursor:pointer;font-size:26px}.pk-burger summary::-webkit-details-marker{display:none}
.pk-burger nav{position:absolute;right:16px;top:64px;background:var(--c-bg);border-radius:var(--radius);box-shadow:0 12px 40px rgba(0,0,0,.15);padding:14px 20px;display:grid;gap:12px;min-width:200px}
@media(max-width:760px){.pk-nav{display:none}.pk-burger{display:block}.pk-sec{padding:var(--sp-m,60px) 0}}
.pk-hero{position:relative;overflow:hidden}.pk-hero .eyebrow{display:inline-block;text-transform:uppercase;letter-spacing:.14em;font-size:13px;font-weight:700;opacity:.85;margin-bottom:16px}
.pk-hero h1{font-size:clamp(38px,6.5vw,68px);margin-bottom:20px}.pk-hero p.sub{font-size:clamp(18px,2.2vw,22px);opacity:.9;max-width:640px;margin:0 0 32px}
.pk-hero .ctas{display:flex;gap:14px;flex-wrap:wrap}
.pk-hero.plein{background:var(--c-primary);color:#fff;padding:120px 0}
.pk-hero.centre{padding:120px 0;text-align:center}.pk-hero.centre p.sub{margin-left:auto;margin-right:auto}.pk-hero.centre .ctas{justify-content:center}.pk-hero.centre h1{color:var(--c-primary)}
.pk-hero.image{color:#fff;padding:160px 0;background-size:cover;background-position:center}.pk-hero.image::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.65),rgba(0,0,0,.25))}.pk-hero.image .pk-wrap{position:relative}
.pk-hero.split{padding:96px 0}.pk-hero.split .pk-wrap{display:grid;grid-template-columns:1.1fr 1fr;gap:56px;align-items:center}.pk-hero.split h1{color:var(--c-primary)}
.pk-hero.split img{border-radius:calc(var(--radius) * 1.5);aspect-ratio:4/3;object-fit:cover;width:100%;box-shadow:0 30px 60px -30px rgba(0,0,0,.4)}
@media(max-width:860px){.pk-hero.split .pk-wrap{grid-template-columns:1fr}}
.pk-ti{display:grid;grid-template-columns:1fr 1fr;gap:56px;align-items:center}.pk-ti.left .pk-ti-img{order:-1}
.pk-ti h2{font-size:clamp(26px,3.5vw,36px);color:var(--c-primary);margin-bottom:16px}.pk-ti img{border-radius:var(--card-r,var(--radius));width:100%;aspect-ratio:var(--img-r,4/3);object-fit:cover}
@media(max-width:860px){.pk-ti{grid-template-columns:1fr}.pk-ti.left .pk-ti-img{order:0}}
.pk-logos{display:flex;flex-wrap:wrap;justify-content:center;gap:40px;align-items:center;opacity:.75}.pk-logos img{height:40px;width:auto;filter:grayscale(1)}.pk-logos span{font-weight:800;font-size:20px;letter-spacing:.04em}
.pk-stats{display:grid;gap:24px;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));text-align:center}.pk-stats strong{display:block;font-family:var(--f-head);font-size:clamp(34px,5vw,52px);color:var(--c-accent);line-height:1.1}.pk-stats span{opacity:.75}
.pk-svc img{border-radius:calc(var(--card-r,var(--radius)) * .7);aspect-ratio:var(--img-r,16/10);object-fit:cover;width:100%;margin-bottom:16px}.pk-price{margin-top:14px;font-weight:700;color:var(--c-accent)}
.pk-steps{counter-reset:s}.pk-steps .pk-card{position:relative;padding-top:56px}.pk-steps .pk-card::before{counter-increment:s;content:counter(s);position:absolute;top:20px;left:28px;width:30px;height:30px;border-radius:50%;background:var(--c-accent);color:var(--c-on);font-weight:800;display:grid;place-items:center;font-size:15px}
.pk-quote-card blockquote{margin:0 0 18px;font-size:17px}.pk-quote-card .who{font-weight:700}.pk-quote-card .role{opacity:.65;font-size:14px}.pk-stars{color:#f5b301;letter-spacing:2px;margin-bottom:10px}
.pk-pricing .pk-card{display:flex;flex-direction:column}.pk-pricing .hl{border:2px solid var(--c-accent);transform:scale(1.03);box-shadow:0 24px 50px -28px var(--c-accent)}
.pk-pricing .amount{font-family:var(--f-head);font-size:42px;color:var(--c-primary);margin:8px 0}.pk-pricing .amount small{font-size:16px;opacity:.6}
.pk-pricing ul{list-style:none;padding:0;margin:16px 0 24px;flex:1}.pk-pricing li{padding:6px 0 6px 26px;position:relative}.pk-pricing li::before{content:"✓";position:absolute;left:0;color:var(--c-accent);font-weight:800}
.pk-team{text-align:center}.pk-team img,.pk-team .ph{width:140px;height:140px;border-radius:50%;object-fit:cover;margin:0 auto 14px;background:color-mix(in srgb,var(--c-primary) 15%,var(--c-bg))}
.pk-gallery{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr))}.pk-gallery figure{margin:0}.pk-gallery img{width:100%;aspect-ratio:var(--img-r,1);object-fit:cover;border-radius:calc(var(--radius) * .6)}.pk-gallery figcaption{font-size:14px;opacity:.7;margin-top:6px}
.pk-bigquote{text-align:center;max-width:820px;margin:0 auto}.pk-bigquote p{font-family:var(--f-head);font-size:clamp(24px,3.4vw,36px);line-height:1.3;color:var(--c-primary);margin:0}.pk-bigquote cite{display:block;margin-top:18px;font-style:normal;opacity:.7}
.pk-rich{max-width:760px;margin:0 auto}.pk-rich h2{font-size:clamp(26px,3.5vw,36px);color:var(--c-primary);margin-bottom:18px}.pk-rich p,.pk-rich ul{margin:0 0 16px;font-size:17px}
.pk-video{position:relative;aspect-ratio:16/9;border-radius:var(--radius);overflow:hidden;background:#000}.pk-video iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.pk-loc{display:grid;grid-template-columns:1fr 1.3fr;gap:40px;align-items:stretch}.pk-loc iframe{width:100%;min-height:340px;height:100%;border:0;border-radius:var(--radius)}.pk-loc dl{margin:0}.pk-loc dt{font-weight:700;margin-top:16px}.pk-loc dd{margin:4px 0 0;white-space:pre-line}
@media(max-width:860px){.pk-loc{grid-template-columns:1fr}}
.pk-imgfull img{width:100%;object-fit:cover;height:420px}.pk-imgfull.grande img{height:620px}.pk-imgfull figure{margin:0}.pk-imgfull figcaption{text-align:center;opacity:.7;padding:12px}
.pk-cta{background:var(--c-primary);color:#fff;border-radius:calc(var(--radius) * 1.5);padding:64px 32px;text-align:center}.pk-cta h2{font-size:clamp(28px,4vw,40px);margin-bottom:12px}.pk-cta p{opacity:.85;margin:0 0 28px;font-size:18px}
.pk-faq details{border-bottom:1px solid color-mix(in srgb,var(--c-text) 12%,transparent);padding:18px 0}.pk-faq summary{font-weight:700;cursor:pointer;font-size:18px}.pk-faq details p{margin:12px 0 0;opacity:.85}
.pk-form{display:grid;gap:16px;max-width:640px;width:100%}.pk-form-row{display:grid;gap:16px;grid-template-columns:1fr 1fr}@media(max-width:620px){.pk-form-row{grid-template-columns:1fr}}
.pk-field{display:grid;gap:6px;font-weight:600;font-size:14px}.pk-input{font:inherit;padding:12px 14px;border-radius:calc(var(--radius) * .6);border:1px solid color-mix(in srgb,var(--c-text) 20%,transparent);background:var(--c-bg);color:var(--c-text);width:100%}
.pk-input:focus{outline:2px solid var(--c-accent);outline-offset:1px}.pk-trap{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}
.pk-form-done{padding:18px;border-radius:var(--radius);background:color-mix(in srgb,var(--c-accent) 12%,var(--c-bg));font-weight:600}.pk-form-error{color:#b42318;margin:0}
.pk-newsletter{text-align:center}.pk-newsletter-form{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;max-width:520px;margin:0 auto}.pk-newsletter-form .pk-input{flex:1 1 240px}
.pk-booking fieldset{border:0;padding:0;margin:0;min-width:0}.pk-booking legend{font-weight:600;font-size:14px;margin-bottom:6px}.pk-chips{display:flex;flex-wrap:wrap;gap:8px}.pk-chip{font:inherit;font-size:14px;font-weight:600;padding:9px 14px;border-radius:999px;border:1px solid color-mix(in srgb,var(--c-text) 20%,transparent);background:var(--c-bg);color:var(--c-text);cursor:pointer}.pk-chip[aria-pressed=true]{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-on)}.pk-chip:focus-visible{outline:2px solid var(--c-accent);outline-offset:2px}.pk-booking-other{display:flex;align-items:center;gap:10px;margin-top:10px;font-size:14px}.pk-booking-other .pk-input{max-width:220px}
.pk-note{padding:16px;border-radius:var(--radius);background:color-mix(in srgb,var(--c-text) 6%,transparent)}
.pk-prop img{aspect-ratio:4/3;object-fit:cover;width:100%;border-radius:calc(var(--radius) * .7);margin-bottom:14px}.pk-prop .meta{font-size:14px;opacity:.7}.pk-prop a{text-decoration:none}
.pk-search{display:flex;gap:10px;max-width:520px;margin:0 auto 32px}
.pk-footer{background:color-mix(in srgb,var(--c-primary) 94%,#000);color:#fff;padding:56px 0 32px;margin-top:0}.pk-footer .cols{display:grid;gap:32px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}
.pk-logo img{height:44px;width:auto;max-width:200px;display:block;object-fit:contain}
.pk-wa{position:fixed;right:18px;bottom:18px;z-index:40;display:flex;align-items:center;gap:8px;background:#25d366;color:#fff;border-radius:999px;padding:12px 16px;font-weight:700;text-decoration:none;box-shadow:0 10px 30px rgba(0,0,0,.2)}
.pk-wa svg{width:22px;height:22px}@media(max-width:760px){.pk-wa span{display:none}.pk-wa{padding:13px}}
.pk-footer a{opacity:.85;text-decoration:none}.pk-footer .legal{margin-top:40px;padding-top:20px;border-top:1px solid rgba(255,255,255,.15);font-size:14px;opacity:.7}
.pk-hero.degrade{color:#fff;padding:130px 0;background:linear-gradient(120deg,var(--c-primary),color-mix(in srgb,var(--c-primary) 55%,var(--c-accent)),var(--c-accent),var(--c-primary));background-size:300% 300%;animation:pk-grad 14s ease infinite}
.pk-hero.degrade::after{content:"";position:absolute;width:520px;height:520px;right:-140px;top:-160px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.22),transparent 65%);pointer-events:none}
@keyframes pk-grad{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}
.pk-card{transition:box-shadow .25s,border-color .25s}.pk-grid>.pk-card:hover,.pk-bento>div:hover{box-shadow:0 22px 44px -26px color-mix(in srgb,var(--c-primary) 55%,transparent);border-color:color-mix(in srgb,var(--c-accent) 45%,transparent)}
.pk-cmp{width:100%;border-collapse:separate;border-spacing:0;max-width:860px;margin:0 auto;background:var(--c-bg);border-radius:var(--radius);overflow:hidden;box-shadow:0 1px 2px rgba(0,0,0,.05),0 20px 40px -30px rgba(0,0,0,.25)}
.pk-cmp th,.pk-cmp td{padding:16px 18px;text-align:center;border-bottom:1px solid color-mix(in srgb,var(--c-text) 8%,transparent)}.pk-cmp th:first-child,.pk-cmp td:first-child{text-align:left}
.pk-cmp thead th{font-family:var(--f-head);font-size:17px}.pk-cmp .us{background:color-mix(in srgb,var(--c-accent) 10%,var(--c-bg));font-weight:700}.pk-cmp thead .us{background:var(--c-accent);color:var(--c-on)}
.pk-yes{color:#16a34a;font-weight:800;font-size:20px}.pk-no{color:#dc2626;font-weight:800;font-size:20px;opacity:.75}
.pk-tl{list-style:none;padding:0;margin:0 auto;max-width:760px;position:relative}.pk-tl::before{content:"";position:absolute;left:11px;top:6px;bottom:6px;width:2px;background:color-mix(in srgb,var(--c-accent) 40%,transparent)}
.pk-tl li{position:relative;padding:0 0 34px 48px}.pk-tl li::before{content:"";position:absolute;left:4px;top:5px;width:16px;height:16px;border-radius:50%;background:var(--c-accent);box-shadow:0 0 0 5px color-mix(in srgb,var(--c-accent) 18%,var(--c-bg))}
.pk-tl .date{font-size:13px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--c-accent)}.pk-tl h3{font-size:21px;color:var(--c-primary);margin:4px 0 6px}.pk-tl p{margin:0;opacity:.8}
.pk-countdown{background:var(--c-primary);color:#fff;text-align:center}.pk-countdown h2{font-size:clamp(28px,4vw,42px)}.pk-countdown p.lead{opacity:.85;font-size:18px;margin:12px 0 28px}
.pk-count{display:flex;justify-content:center;gap:14px;flex-wrap:wrap;margin-bottom:30px}.pk-count div{min-width:92px;padding:18px 10px;border-radius:var(--radius);background:rgba(255,255,255,.1);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.18)}
.pk-count strong{display:block;font-family:var(--f-head);font-size:clamp(34px,5vw,50px);line-height:1;font-variant-numeric:tabular-nums}.pk-count span{font-size:12px;text-transform:uppercase;letter-spacing:.12em;opacity:.75}
.pk-count-end{font-size:20px;font-weight:600;margin:0 0 24px}
.pk-ctaimg{display:grid;grid-template-columns:1fr 1fr;border-radius:calc(var(--radius) * 1.5);overflow:hidden;background:var(--c-primary);color:#fff;box-shadow:0 30px 60px -36px rgba(0,0,0,.5)}
.pk-ctaimg .txt{padding:56px 48px;display:flex;flex-direction:column;justify-content:center;gap:16px}.pk-ctaimg h2{font-size:clamp(28px,3.6vw,40px)}.pk-ctaimg p{margin:0;opacity:.85;font-size:18px}.pk-ctaimg img{width:100%;height:100%;min-height:320px;object-fit:cover}
.pk-ctaimg.left .pic{order:-1}@media(max-width:860px){.pk-ctaimg{grid-template-columns:1fr}.pk-ctaimg.left .pic{order:0}.pk-ctaimg .txt{padding:40px 28px}}
.pk-cc{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))}.pk-cc a,.pk-cc div.c{display:flex;flex-direction:column;gap:6px;padding:26px;border-radius:var(--radius);text-decoration:none;background:var(--c-bg);border:1px solid color-mix(in srgb,var(--c-text) 10%,transparent);transition:box-shadow .25s,border-color .25s}
.pk-cc a:hover{border-color:var(--c-accent);box-shadow:0 18px 36px -24px var(--c-accent)}.pk-cc .ic{font-size:28px}.pk-cc .k{font-size:13px;text-transform:uppercase;letter-spacing:.1em;opacity:.6;font-weight:700}.pk-cc .v{font-weight:700;font-size:17px;color:var(--c-primary);overflow-wrap:anywhere;white-space:pre-line}
.pk-social{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}.pk-social a{display:inline-flex;align-items:center;gap:8px;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:700;border:2px solid color-mix(in srgb,var(--c-primary) 25%,transparent);transition:background .2s,color .2s}.pk-social a:hover{background:var(--c-primary);color:#fff}
.pk-marquee{overflow:hidden;padding:22px 0;background:var(--c-accent);color:var(--c-on);white-space:nowrap}.pk-marquee.contour{background:transparent;color:var(--c-primary);border-block:1px solid color-mix(in srgb,var(--c-text) 12%,transparent)}
.pk-marquee .track{display:inline-flex;gap:0;animation:pk-scroll 32s linear infinite}.pk-marquee span{font-family:var(--f-head);font-size:clamp(20px,3vw,30px);font-weight:700;padding:0 28px}.pk-marquee span::after{content:"✦";margin-left:56px;opacity:.6}
.pk-marquee.contour span{-webkit-text-stroke:1px var(--c-primary);color:transparent}
@keyframes pk-scroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}
.pk-ba-wrap{display:grid;gap:28px;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))}.pk-ba{margin:0}.pk-ba figcaption{text-align:center;margin-top:10px;opacity:.75}
.pk-ba-box{position:relative;aspect-ratio:4/3;border-radius:var(--radius);overflow:hidden;user-select:none}.pk-ba-box img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.pk-ba-box .bar{position:absolute;top:0;bottom:0;width:3px;margin-left:-1.5px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.15);pointer-events:none}.pk-ba-box .bar::after{content:"⇆";position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:42px;height:42px;border-radius:50%;background:#fff;color:#111;display:grid;place-items:center;font-weight:800;box-shadow:0 6px 18px rgba(0,0,0,.3)}
.pk-ba-box input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:ew-resize;margin:0}.pk-ba-box .tag{position:absolute;top:12px;padding:4px 10px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font-size:13px;font-weight:700}.pk-ba-box .tag.l{left:12px}.pk-ba-box .tag.r{right:12px}
.pk-bento{display:grid;gap:18px;grid-template-columns:repeat(3,1fr);grid-auto-rows:minmax(200px,auto)}.pk-bento>div{position:relative;overflow:hidden;border-radius:calc(var(--radius) * 1.2);padding:28px;background:color-mix(in srgb,var(--c-primary) 6%,var(--c-bg));border:1px solid color-mix(in srgb,var(--c-text) 8%,transparent);display:flex;flex-direction:column;justify-content:flex-end;transition:box-shadow .25s,border-color .25s}
.pk-bento .grande{grid-column:span 2;grid-row:span 2}.pk-bento .img{color:#fff}.pk-bento .img img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform .6s}.pk-bento .img:hover img{transform:scale(1.05)}
.pk-bento .img::before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(0deg,rgba(0,0,0,.7),rgba(0,0,0,0) 60%)}.pk-bento .img>*:not(img){position:relative;z-index:2}
.pk-bento h3{font-size:22px;margin-bottom:6px}.pk-bento>div:not(.img) h3{color:var(--c-primary)}.pk-bento p{margin:0;opacity:.85}
@media(max-width:860px){.pk-bento{grid-template-columns:1fr 1fr}.pk-bento .grande{grid-column:span 2;grid-row:span 1}}@media(max-width:560px){.pk-bento{grid-template-columns:1fr}.pk-bento .grande{grid-column:auto}}
.pk-wa{position:fixed;right:20px;bottom:20px;z-index:40;display:inline-flex;align-items:center;gap:10px;background:#25d366;color:#fff!important;text-decoration:none;font-weight:700;padding:14px 20px;border-radius:999px;box-shadow:0 12px 30px -10px rgba(37,211,102,.8)}
.pk-wa::before{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:0 0 0 0 rgba(37,211,102,.6);animation:pk-pulse 2.4s infinite}@keyframes pk-pulse{70%{box-shadow:0 0 0 16px rgba(37,211,102,0)}100%{box-shadow:0 0 0 0 rgba(37,211,102,0)}}
@keyframes pk-rise{from{opacity:0;translate:0 32px}to{opacity:1;translate:0 0}}@keyframes pk-in{from{opacity:0;translate:0 18px}to{opacity:1;translate:0 0}}
@media(prefers-reduced-motion:no-preference){
.pk-hero .eyebrow,.pk-hero h1,.pk-hero p.sub,.pk-hero .ctas,.pk-hero.split img{animation:pk-in .9s cubic-bezier(.2,.7,.2,1) both}.pk-hero h1{animation-delay:.08s}.pk-hero p.sub{animation-delay:.16s}.pk-hero .ctas{animation-delay:.24s}.pk-hero.split img{animation-delay:.2s}
@supports (animation-timeline:view()){.pk-sec .pk-head,.pk-grid>*,.pk-ti>*,.pk-gallery figure,.pk-stats>div,.pk-tl li,.pk-bento>div,.pk-cc>*,.pk-cmp,.pk-ba,.pk-ctaimg,.pk-cta,.pk-bigquote{animation:pk-rise linear both;animation-timeline:view();animation-range:entry 0% entry 35%}}
}
@media(prefers-reduced-motion:reduce){.pk-marquee .track,.pk-hero.degrade,.pk-wa::before{animation:none}.pk-marquee{white-space:normal}}
.pk-styled.pk-al-gauche .pk-head,.pk-styled.pk-al-gauche .pk-cblocks{text-align:left;margin-left:0}.pk-al-gauche .pk-head p{margin-left:0}.pk-al-centre .pk-card,.pk-al-centre .pk-cblocks,.pk-al-centre .pk-head{text-align:center}.pk-al-centre .pk-icon{margin-left:auto;margin-right:auto}
.pk-hero.pk-al-centre{text-align:center}.pk-hero.pk-al-centre p.sub{margin-left:auto;margin-right:auto}.pk-hero.pk-al-centre .ctas{justify-content:center}.pk-hero.pk-al-gauche{text-align:left}.pk-hero.pk-al-gauche .ctas{justify-content:flex-start}.pk-hero.pk-al-gauche p.sub{margin-left:0}
@media(max-width:760px){.pk-alm-centre .pk-head,.pk-alm-centre .pk-card,.pk-alm-centre .pk-cblocks,.pk-hero.pk-alm-centre{text-align:center}.pk-alm-centre .ctas{justify-content:center}.pk-alm-gauche .pk-head,.pk-alm-gauche .pk-card,.pk-alm-gauche .pk-cblocks,.pk-hero.pk-alm-gauche{text-align:left}.pk-alm-gauche .ctas{justify-content:flex-start}}
.pk-pal-clair{background:var(--c-bg)}.pk-pal-doux{background:color-mix(in srgb,var(--c-primary) 6%,var(--c-bg))}
.pk-pal-primaire{background:var(--c-primary);color:#fff}.pk-pal-accent{background:var(--c-accent);color:var(--c-on)}.pk-pal-sombre{background:#111318;color:#f4f4f5}
.pk-pal-primaire .pk-head h2,.pk-pal-accent .pk-head h2,.pk-pal-sombre .pk-head h2,.pk-pal-primaire h2,.pk-pal-accent h2,.pk-pal-sombre h2,.pk-pal-primaire .pk-card h3,.pk-pal-accent .pk-card h3,.pk-pal-sombre .pk-card h3{color:inherit}
.pk-pal-primaire .pk-card,.pk-pal-accent .pk-card,.pk-pal-sombre .pk-card{background:rgba(255,255,255,.07);color:inherit;border-color:rgba(255,255,255,.16)}
.pk-pal-accent .pk-btn{background:#fff;color:var(--c-accent)}
.pk-btn-contour .pk-btn{background:transparent;color:var(--c-accent);box-shadow:inset 0 0 0 2px var(--c-accent)}.pk-pal-primaire.pk-btn-contour .pk-btn,.pk-pal-sombre.pk-btn-contour .pk-btn,.pk-pal-accent.pk-btn-contour .pk-btn{color:#fff;box-shadow:inset 0 0 0 2px #fff}
.pk-btn-lien .pk-btn{background:none;color:var(--c-accent);padding:4px 0;box-shadow:none;text-decoration:underline;text-underline-offset:4px}.pk-btn-lien .pk-btn:hover{transform:none}
.pk-cards .pk-card{display:flex;flex-direction:column}.pk-cards .pk-card img{width:calc(100% + 2 * var(--card-pad,28px));max-width:none;margin:calc(-1 * var(--card-pad,28px)) calc(-1 * var(--card-pad,28px)) 18px;aspect-ratio:var(--img-r,16/10);object-fit:cover}
.pk-cards .pk-card .tag{display:inline-block;align-self:flex-start;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--c-accent);margin-bottom:6px}.pk-al-centre .pk-cards .pk-card .tag{align-self:center}
.pk-cards .pk-card .more{margin-top:auto;padding-top:14px;font-weight:700;color:var(--c-accent);text-decoration:none}
.pk-filters{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:0 0 28px}.pk-al-gauche .pk-filters{justify-content:flex-start}.pk-filters button{font:inherit;cursor:pointer;padding:8px 16px;border-radius:999px;border:1px solid color-mix(in srgb,var(--c-text) 18%,transparent);background:transparent;color:inherit}.pk-filters button[aria-pressed=true]{background:var(--c-primary);color:#fff;border-color:var(--c-primary)}
.pk-cardsf[data-f="0"] .pk-grid>[data-t]:not([data-t="0"]){display:none}.pk-cardsf[data-f="1"] .pk-grid>[data-t]:not([data-t="1"]){display:none}.pk-cardsf[data-f="2"] .pk-grid>[data-t]:not([data-t="2"]){display:none}.pk-cardsf[data-f="3"] .pk-grid>[data-t]:not([data-t="3"]){display:none}.pk-cardsf[data-f="4"] .pk-grid>[data-t]:not([data-t="4"]){display:none}.pk-cardsf[data-f="5"] .pk-grid>[data-t]:not([data-t="5"]){display:none}.pk-cardsf[data-f="6"] .pk-grid>[data-t]:not([data-t="6"]){display:none}.pk-cardsf[data-f="7"] .pk-grid>[data-t]:not([data-t="7"]){display:none}.pk-cardsf[data-f="8"] .pk-grid>[data-t]:not([data-t="8"]){display:none}.pk-cardsf[data-f="9"] .pk-grid>[data-t]:not([data-t="9"]){display:none}.pk-cardsf[data-f="10"] .pk-grid>[data-t]:not([data-t="10"]){display:none}.pk-cardsf[data-f="11"] .pk-grid>[data-t]:not([data-t="11"]){display:none}
.pk-cblocks{display:grid;gap:22px;max-width:var(--wrap)}.pk-cblocks.centre{text-align:center;justify-items:center}.pk-cblocks.centre .pk-grid{width:100%}
.pk-cblocks.deux{grid-template-columns:1fr 1fr;gap:48px;align-items:start}.pk-cblocks.deux>.col{display:grid;gap:22px}@media(max-width:860px){.pk-cblocks.deux{grid-template-columns:1fr}}
.pk-cblocks .t-S{font-size:clamp(22px,2.6vw,28px)}.pk-cblocks .t-M{font-size:clamp(28px,4vw,40px)}.pk-cblocks .t-L{font-size:clamp(36px,5.5vw,58px)}.pk-cblocks h2{color:var(--c-primary)}
.pk-cblocks .txt p{margin:0 0 12px;font-size:17px}.pk-cblocks .txt p:last-child{margin:0}.pk-cblocks img.blk{width:100%;border-radius:var(--card-r,var(--radius));aspect-ratio:var(--img-r,auto);object-fit:cover}
.pk-cblocks ul.lst{list-style:none;padding:0;margin:0;display:grid;gap:10px}.pk-cblocks ul.lst li{display:flex;gap:10px;align-items:flex-start}.pk-cblocks ul.lst .ic{color:var(--c-accent);font-weight:800}
.pk-cblocks hr{border:0;border-top:1px solid color-mix(in srgb,currentColor 18%,transparent);width:100%;margin:6px 0}
.pk-cblocks .pk-card img{width:100%;aspect-ratio:var(--img-r,16/10);object-fit:cover;border-radius:calc(var(--card-r,var(--radius)) * .6);margin-bottom:14px}
.pk-demo{background:#111;color:#fff;padding:10px 20px;font-size:14px;display:flex;gap:16px;align-items:center;flex-wrap:wrap;justify-content:space-between}
` + BUSINESS_CSS;

function themeStyle(site: PublicSite): CSSProperties {
  const t = site.content.theme;
  return {
    ['--c-primary' as string]: t.primary, ['--c-bg' as string]: t.background, ['--c-text' as string]: t.text,
    ['--c-accent' as string]: t.accent, ['--c-on' as string]: readableOn(t.accent), ['--radius' as string]: `${t.radius}px`,
    ['--f-head' as string]: t.headingFont, ['--f-body' as string]: t.bodyFont,
  };
}

/** Lien interne préfixé (site servi sous /s/<slug>) ; liens externes, mailto: et tel: inchangés. */
function to(href: string | undefined, ctx: RenderCtx): string {
  if (!href) return '#';
  return href.startsWith('/') && ctx.base ? `${ctx.base}${href === '/' ? '' : href}` || '/' : href;
}

function Head({ title, subtitle, ctx = {}, sk = 'subtitle' }: { title?: string; subtitle?: string; ctx?: RenderCtx; sk?: string }) {
  if (!title && !subtitle) return null;
  return <div className="pk-head">{title && <h2 {...ed(ctx, 'title')}>{title}</h2>}{subtitle && <p {...ed(ctx, sk)}>{subtitle}</p>}</div>;
}

/** Texte libre : paragraphes (ligne vide), listes (« - »), **gras**. Jamais de HTML brut. */
function Rich({ text }: { text: string }) {
  const inline = (line: string) => line.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <React.Fragment key={i}>{part}</React.Fragment>));
  return <>{text.split(/\n\s*\n/).map((block, i) => {
    const lines = block.split('\n');
    if (lines.every((l) => /^\s*[-•]\s+/.test(l))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*[-•]\s+/, ''))}</li>)}</ul>;
    return <p key={i}>{lines.map((l, j) => <React.Fragment key={j}>{j > 0 && <br />}{inline(l)}</React.Fragment>)}</p>;
  })}</>;
}

function embedUrl(url: string): string | null {
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,20})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d{5,12})/);
  return vm ? `https://player.vimeo.com/video/${vm[1]}` : null;
}

function PropertyCard({ p, ctx }: { p: PublicProperty; ctx: RenderCtx }) {
  const img = p.images?.[0];
  const where = [p.location?.area, p.location?.city].filter(Boolean).join(', ');
  return <a className="pk-card pk-prop" href={to(`/biens/${p.slug}`, ctx)} data-bien={p.slug}>
    {img?.url && <img src={img.url} alt={img.alt || p.title} loading="lazy" />}
    <h3>{p.title}</h3>
    <p className="meta">{[where, p.bedrooms != null ? `${p.bedrooms} ch.` : '', p.size ? `${p.size} ${p.sizeUnit}` : ''].filter(Boolean).join(' · ')}</p>
    <p className="pk-price">{formatPrice(p)}</p>
  </a>;
}

export interface SectionData { articles: ArticleSummary[]; properties?: PublicProperty[]; query?: string }

/** Section rendue + style résolu (thème → variante → instance) appliqué par classes et variables CSS. */
function Section(props: { s: SectionInstance; site: PublicSite; data: SectionData; ctx: RenderCtx; index: number }) {
  const { s, site, ctx } = props;
  const style = resolveStyle(site.content.theme.style, s.type, s.settings, s.style);
  const { className, vars } = styleAttributes(style);
  const el = SectionBody({ ...props, alternate: !style.palette });
  if (!el || !React.isValidElement(el)) return el;
  const p = el.props as { className?: string; style?: CSSProperties };
  if (!className && !ctx.preview) return el;
  const inline: Record<string, unknown> = { ...(p.style || {}), ...vars };
  if (style.spacing) delete inline.padding;
  return React.cloneElement(el as React.ReactElement<Record<string, unknown>>, {
    className: [p.className, className].filter(Boolean).join(' '),
    style: Object.keys(inline).length ? inline : undefined,
    ...(ctx.preview ? { 'data-sid': s.id } : {}),
  });
}

function SectionBody({ s, site, data, ctx, index, alternate }: { s: SectionInstance; site: PublicSite; data: SectionData; ctx: RenderCtx; index: number; alternate: boolean }) {
  const st = s.settings as S;
  const alt = alternate && index % 2 === 1 ? ' alt' : '';
  const surface = {
    ...(st.backgroundColor ? { background:st.backgroundColor, '--c-bg':st.backgroundColor } : {}),
    ...(st.inkColor ? { color:st.inkColor, '--c-text':st.inkColor, '--c-primary':st.inkColor } : {}),
  } as CSSProperties;
  if (isBusinessType(s.type)) return businessSection(s, {
    alt, demo: site.status === 'demo', siteSlug: ctx.siteSlug, preview: ctx.preview, edit: ctx.edit,
    ed: (path) => ed(ctx, path) as Record<string, string>, to: (href) => to(href, ctx), head: (title, subtitle) => <Head title={title} subtitle={subtitle} ctx={ctx} />,
  });
  switch (s.type) {
    case 'hero': {
      const variant = ['plein', 'centre', 'image', 'split', 'degrade'].includes(st.variant) ? st.variant : 'plein';
      const useImage = variant === 'image' && st.image;
      const body = <div>
        {st.eyebrow && <span className="eyebrow" {...ed(ctx, 'eyebrow')}>{st.eyebrow}</span>}
        <h1 {...ed(ctx, 'title')}>{st.title}</h1>
        {st.subtitle && <p className="sub" {...ed(ctx, 'subtitle')}>{st.subtitle}</p>}
        {(st.ctaLabel || st.secondaryLabel) && <div className="ctas">
          {st.ctaLabel && st.ctaHref && <a className="pk-btn" href={to(st.ctaHref, ctx)} {...ed(ctx, 'ctaLabel')}>{st.ctaLabel}</a>}
          {st.secondaryLabel && st.secondaryHref && <a className="pk-btn ghost" href={to(st.secondaryHref, ctx)} {...ed(ctx, 'secondaryLabel')}>{st.secondaryLabel}</a>}
        </div>}
      </div>;
      return <section data-section="hero" className={`pk-hero ${useImage ? 'image' : variant === 'image' ? 'plein' : variant}`} style={useImage ? { backgroundImage: `url("${String(st.image).replace(/"/g, '')}")` } : undefined}>
        <div className="pk-wrap">{body}{variant === 'split' && st.image && <img src={st.image} alt="" />}</div>
      </section>;
    }
    case 'banner':
      return <div data-section="banner" className="pk-banner"><span {...ed(ctx, 'text')}>{st.text}</span>{st.linkLabel && st.href && <a href={to(st.href, ctx)}>{st.linkLabel} →</a>}</div>;
    case 'text-image':
      return <section data-section="text-image" className={`pk-sec${alt}`}><div className={`pk-wrap pk-ti ${st.imageSide === 'left' ? 'left' : ''}`}>
        <div><h2 {...ed(ctx, 'title')}>{st.title}</h2><div className="pk-rich" style={{ margin: 0 }}><Rich text={String(st.text)} /></div></div>
        {st.image && <div className="pk-ti-img"><img src={st.image} alt="" loading="lazy" /></div>}
      </div></section>;
    case 'features':
      return <section data-section="features" className={`pk-sec${alt}`}><div className="pk-wrap">
        <Head title={st.title} subtitle={st.subtitle} ctx={ctx} />
        <div className="pk-grid">{(st.items as S[]).map((it, i) => <div key={i} className="pk-card">{it.icon && <div className="pk-icon">{it.icon}</div>}<h3 {...ed(ctx, `items.${i}.title`)}>{it.title}</h3><p {...ed(ctx, `items.${i}.text`)}>{it.text}</p></div>)}</div>
      </div></section>;
    case 'services':
      return <section data-section="services" className={`pk-sec${alt}`}><div className="pk-wrap">
        <Head title={st.title} subtitle={st.subtitle} ctx={ctx} />
        <div className="pk-grid">{(st.items as S[]).map((it, i) => <div key={i} className="pk-card pk-svc">
          {it.image ? <img src={it.image} alt="" loading="lazy" /> : it.icon && <div className="pk-icon">{it.icon}</div>}
          <h3 {...ed(ctx, `items.${i}.title`)}>{it.title}</h3>{it.text && <p {...ed(ctx, `items.${i}.text`)}>{it.text}</p>}{it.price && <div className="pk-price" {...ed(ctx, `items.${i}.price`)}>{it.price}</div>}
        </div>)}</div>
      </div></section>;
    case 'logos':
      return <section data-section="logos" className="pk-sec" style={{ padding: '48px 0' }}><div className="pk-wrap">
        {st.title && <p style={{ textAlign: 'center', opacity: .6, marginTop: 0, marginBottom: 24, textTransform: 'uppercase', letterSpacing: '.12em', fontSize: 13 }} {...ed(ctx, 'title')}>{st.title}</p>}
        <div className="pk-logos">{(st.items as S[]).map((it, i) => (it.image ? <img key={i} src={it.image} alt={it.name} loading="lazy" /> : <span key={i}>{it.name}</span>))}</div>
      </div></section>;
    case 'stats':
      return <section data-section="stats" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} ctx={ctx} />
        <div className="pk-stats">{(st.items as S[]).map((it, i) => <div key={i}><strong {...ed(ctx, `items.${i}.value`)}>{it.value}</strong><span {...ed(ctx, `items.${i}.label`)}>{it.label}</span></div>)}</div>
      </div></section>;
    case 'steps':
      return <section data-section="steps" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} ctx={ctx} />
        <div className="pk-grid pk-steps">{(st.items as S[]).map((it, i) => <div key={i} className="pk-card"><h3 {...ed(ctx, `items.${i}.title`)}>{it.title}</h3><p {...ed(ctx, `items.${i}.text`)}>{it.text}</p></div>)}</div>
      </div></section>;
    case 'testimonials':
      return <section data-section="testimonials" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} ctx={ctx} />
        <div className="pk-grid" style={{ ['--min' as string]: '300px' }}>{(st.items as S[]).map((it, i) => <figure key={i} className="pk-card pk-quote-card" style={{ margin: 0 }}>
          {it.rating && <div className="pk-stars" aria-label={`${it.rating} sur 5`}>{'★'.repeat(it.rating)}{'☆'.repeat(5 - it.rating)}</div>}
          <blockquote>« <span {...ed(ctx, `items.${i}.quote`)}>{it.quote}</span> »</blockquote><figcaption><div className="who" {...ed(ctx, `items.${i}.author`)}>{it.author}</div>{it.role && <div className="role" {...ed(ctx, `items.${i}.role`)}>{it.role}</div>}</figcaption>
        </figure>)}</div>
      </div></section>;
    case 'pricing':
      return <section data-section="pricing" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} subtitle={st.subtitle} ctx={ctx} />
        <div className="pk-grid pk-pricing" style={{ ['--min' as string]: '250px', alignItems: 'center' }}>{(st.items as S[]).map((it, i) => <div key={i} className={`pk-card${it.highlighted ? ' hl' : ''}`}>
          <h3 {...ed(ctx, `items.${i}.name`)}>{it.name}</h3><div className="amount">{it.price}{it.period && <small> {it.period}</small>}</div>
          {it.features && <ul>{String(it.features).split('\n').filter((l: string) => l.trim()).map((l: string, j: number) => <li key={j}>{l.replace(/^\s*[-•]\s*/, '')}</li>)}</ul>}
          {it.ctaLabel && it.ctaHref && <a className={`pk-btn${it.highlighted ? '' : ' ghost'}`} href={to(it.ctaHref, ctx)} style={{ justifyContent: 'center' }} {...ed(ctx, `items.${i}.ctaLabel`)}>{it.ctaLabel}</a>}
        </div>)}</div>
      </div></section>;
    case 'team':
      return <section data-section="team" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} ctx={ctx} />
        <div className="pk-grid pk-team" style={{ ['--min' as string]: '200px' }}>{(st.items as S[]).map((it, i) => <div key={i}>
          {it.image ? <img src={it.image} alt={it.name} loading="lazy" /> : <div className="ph" />}<h3 style={{ fontSize: 19 }} {...ed(ctx, `items.${i}.name`)}>{it.name}</h3>{it.role && <p style={{ margin: 0, opacity: .7 }} {...ed(ctx, `items.${i}.role`)}>{it.role}</p>}
        </div>)}</div>
      </div></section>;
    case 'text-object':
    case 'text-carousel':
    case 'image-points':
    case 'image-accordion':
    case 'scroll-story': {
      const content = {...st, ctaHref:st.ctaHref ? to(st.ctaHref,ctx) : undefined};
      return <section data-section={s.type} className={`pk-sec pk-scene${alt}`} style={surface}>
        <div className="pk-wrap">
          {s.type==='text-object' && <TextObject config={content as Scene<'text-object'>} edit={ctx.edit}/>}
          {s.type==='text-carousel' && <TextCarousel config={content as Scene<'text-carousel'>} edit={ctx.edit}/>}
          {s.type==='image-points' && <ImagePoints config={st as Scene<'image-points'>} edit={ctx.edit}/>}
          {s.type==='image-accordion' && <ImageAccordion config={st as Scene<'image-accordion'>} edit={ctx.edit}/>}
          {s.type==='scroll-story' && <ScrollStory config={st as Scene<'scroll-story'>} edit={ctx.edit}/>}
        </div>
      </section>;
    }
    case 'photo-deck':
    case 'photo-ribbon':
    case 'photo-carousel':
      return <section data-section={s.type} className={`pk-sec${alt}`} style={surface}>
        <div className="pk-wrap"><Head title={st.title} ctx={ctx} /></div>
        <MotionGallery title={st.title} edit={ctx.edit} items={st.items} layout={photoModes[s.type]}
          stageSize={st.stageSize} showCaptions={st.showCaptions}/>
      </section>;
    case 'vitrine-3d':
      return <section data-section="vitrine-3d" style={surface} className={`pk-sec${alt}`}>
        <div className="pk-wrap"><Head title={st.title} ctx={ctx} /></div>
        <MotionGallery layout="showcase" showcase={{...st, moreHref:st.moreHref ? to(st.moreHref,ctx) : undefined}} edit={ctx.edit} items={st.items.map((item:S)=>({
          image:item.image, caption:item.caption, description:item.description, eyebrow:item.eyebrow,
          ctaLabel:item.ctaLabel, ctaHref:item.ctaHref ? to(item.ctaHref,ctx) : undefined,
        }))}/>
      </section>;
    case 'gallery':
      if (['deck', 'ribbon', 'carousel', 'showcase'].includes(st.layout) && st.items.length >= 3) {
        return <section data-section="gallery" className={`pk-sec${alt}`}>
          <div className="pk-wrap"><Head title={st.title} ctx={ctx} /></div>
          <MotionGallery items={st.items} layout={st.layout} title={st.title} edit={ctx.edit} />
        </section>;
      }
      return <section data-section="gallery" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} ctx={ctx} />
        <div className="pk-gallery">{(st.items as S[]).map((it, i) => <figure key={i}><img src={it.image} alt={it.caption || ''} loading="lazy" />{it.caption && <figcaption {...ed(ctx, `items.${i}.caption`)}>{it.caption}</figcaption>}</figure>)}</div>
      </div></section>;
    case 'quote':
      return <section data-section="quote" className={`pk-sec${alt}`}><div className="pk-wrap"><figure className="pk-bigquote" style={{ margin: '0 auto' }}><p>« <span {...ed(ctx, 'text')}>{st.text}</span> »</p>{st.author && <cite>— <span {...ed(ctx, 'author')}>{st.author}</span></cite>}</figure></div></section>;
    case 'rich-text':
      return <section data-section="rich-text" className={`pk-sec${alt}`}><div className="pk-wrap"><div className="pk-rich">{st.title && <h2 {...ed(ctx, 'title')}>{st.title}</h2>}<Rich text={String(st.text)} /></div></div></section>;
    case 'video': {
      const src = embedUrl(String(st.url || ''));
      return <section data-section="video" className={`pk-sec${alt}`}><div className="pk-wrap" style={{ maxWidth: 960 }}><Head title={st.title} subtitle={st.text} ctx={ctx} sk="text" />
        {src ? <div className="pk-video"><iframe src={src} title={st.title || 'Vidéo'} loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" /></div> : <p className="pk-note">Vidéo indisponible.</p>}
      </div></section>;
    }
    case 'location':
      return <section data-section="location" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} ctx={ctx} />
        <div className="pk-loc" style={st.map === false ? { gridTemplateColumns: '1fr' } : undefined}>
          <dl>
            <dt>Adresse</dt><dd>{st.address}</dd>
            {st.hours && <><dt>Horaires</dt><dd>{st.hours}</dd></>}
            {st.phone && <><dt>Téléphone</dt><dd><a href={`tel:${String(st.phone).replace(/[^+\d]/g, '')}`}>{st.phone}</a></dd></>}
            {st.email && <><dt>E-mail</dt><dd><a href={`mailto:${st.email}`}>{st.email}</a></dd></>}
          </dl>
          {st.map !== false && <iframe title={`Carte : ${st.address}`} loading="lazy" referrerPolicy="no-referrer" src={`https://maps.google.com/maps?q=${encodeURIComponent(String(st.address))}&z=15&output=embed`} />}
        </div>
      </div></section>;
    case 'image-full':
      return <section data-section="image-full" className={`pk-imgfull${st.height === 'grande' ? ' grande' : ''}`}><figure><img src={st.image} alt={st.caption || ''} loading="lazy" />{st.caption && <figcaption {...ed(ctx, 'caption')}>{st.caption}</figcaption>}</figure></section>;
    case 'faq':
      return <section data-section="faq" className={`pk-sec${alt}`}><div className="pk-wrap pk-faq" style={{ maxWidth: 820 }}><Head title={st.title} ctx={ctx} />
        {(st.items as S[]).map((it, i) => <details key={i}><summary><span {...ed(ctx, `items.${i}.q`)}>{it.q}</span></summary><p {...ed(ctx, `items.${i}.a`)}>{it.a}</p></details>)}
      </div></section>;
    case 'cta':
      return <section data-section="cta" className="pk-sec"><div className="pk-wrap"><div className="pk-cta">
        <h2 {...ed(ctx, 'title')}>{st.title}</h2>{st.text && <p {...ed(ctx, 'text')}>{st.text}</p>}<a className="pk-btn" href={to(st.href, ctx)} {...ed(ctx, 'label')}>{st.label}</a>
      </div></div></section>;
    case 'newsletter':
      return <section data-section="newsletter" className={`pk-sec pk-newsletter${alt}`}><div className="pk-wrap"><Head title={st.title} subtitle={st.text} ctx={ctx} sk="text" />
        {site.status === 'demo'
          ? <p data-simule="formulaire" className="pk-note" style={{ maxWidth: 520, margin: '0 auto' }}>Inscription de démonstration : désactivée sur ce site d&apos;exemple.</p>
          : <LeadForm kind="newsletter" siteSlug={ctx.siteSlug} buttonLabel={st.buttonLabel} />}
      </div></section>;
    case 'booking':
      return <section data-section="booking" className={`pk-sec${alt}`}><div className="pk-wrap" style={{ maxWidth: 760 }}><Head title={st.title} subtitle={st.text} ctx={ctx} sk="text" />
        <div style={{ display: 'flex', justifyContent: 'center' }}>{(() => {
          const request = <BookingForm siteSlug={ctx.siteSlug} demo={site.status === 'demo'} motifs={st.motifs as string[]} slots={st.slots as string[]} daysAhead={Number(st.daysAhead) || 30} withPhone={st.phone !== false} buttonLabel={st.buttonLabel as string} />;
          // Agenda SimplyMeet choisi : vrais créneaux (la demande de créneau reste le repli si l'agenda est vide ou injoignable).
          return st.simplymeetServiceId && !ctx.preview
            ? <SimplyMeetBooking serviceId={String(st.simplymeetServiceId)} siteSlug={ctx.siteSlug} demo={site.status === 'demo'} withPhone={st.phone !== false} buttonLabel={st.buttonLabel as string} fallback={request} />
            : request;
        })()}</div>
        {st.externalUrl ? <p style={{ textAlign: 'center', marginTop: 18 }}><a className="pk-btn ghost" href={String(st.externalUrl)} target="_blank" rel="noopener noreferrer">{String(st.externalLabel || 'Réserver en ligne')} ↗</a></p> : null}
      </div></section>;
    case 'contact':
      return <section data-section="contact" className={`pk-sec${alt}`}><div className="pk-wrap" style={{ maxWidth: 760 }}><Head title={st.title} subtitle={st.text} ctx={ctx} sk="text" />
        {site.status === 'demo'
          ? <p data-simule="formulaire" className="pk-note">Formulaire de démonstration : les envois sont désactivés sur ce site d&apos;exemple.</p>
          : <div style={{ display: 'flex', justifyContent: 'center' }}><LeadForm kind="contact" siteSlug={ctx.siteSlug} withPhone={st.phone !== false} buttonLabel={st.buttonLabel} /></div>}
      </div></section>;
    case 'blog-list':
      return <section data-section="blog-list" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} ctx={ctx} />
        {data.articles.length === 0 ? <p style={{ textAlign: 'center' }}>Aucun article pour le moment.</p> :
          <div className="pk-grid">{data.articles.slice(0, Number(st.limit) || 3).map((a) => <a key={a.slug} href={to(`/blog/${a.slug}`, ctx)} className="pk-card" style={{ textDecoration: 'none' }}>
            {a.image && <img src={a.image} alt={a.imageAlt || ''} loading="lazy" style={{ width: '100%', aspectRatio: '16/10', objectFit: 'cover', borderRadius: 'calc(var(--radius) * .7)', marginBottom: 12 }} />}
            <small style={{ opacity: .6 }}>{a.date}</small><h3 style={{ margin: '6px 0' }}>{a.title}</h3><p>{a.excerpt}</p>
          </a>)}</div>}
      </div></section>;
    case 'property-list': {
      const list = (data.properties || []).filter((p) => !st.transaction || p.transaction === st.transaction).slice(0, Number(st.limit) || 6);
      return <section data-section="property-list" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} ctx={ctx} />
        {st.search && <form className="pk-search" method="get"><input className="pk-input" name="q" defaultValue={data.query || ''} placeholder="Quartier, type de bien, référence…" aria-label="Rechercher un bien" /><button className="pk-btn">Rechercher</button></form>}
        {list.length === 0 ? <p style={{ textAlign: 'center' }}>{data.query ? 'Aucun bien ne correspond à cette recherche.' : 'Aucun bien publié pour le moment.'}</p>
          : <div className="pk-grid" style={{ ['--min' as string]: '280px' }}>{list.map((p) => <PropertyCard key={p.id} p={p} ctx={ctx} />)}</div>}
      </div></section>;
    }
    case 'comparison': {
      const cell = (v: string, us: boolean) => /^(oui|yes|✓|✔)$/i.test(v.trim()) ? <span className="pk-yes" aria-label="oui">✓</span> : /^(non|no|✗|✕|×)$/i.test(v.trim()) ? <span className="pk-no" aria-label="non">✗</span> : <span style={us ? undefined : { opacity: .75 }}>{v}</span>;
      return <section data-section="comparison" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} subtitle={st.subtitle} ctx={ctx} />
        <div style={{ overflowX: 'auto' }}><table className="pk-cmp"><thead><tr><td /><th scope="col" className="us">{st.usLabel || 'Avec nous'}</th><th scope="col">{st.themLabel || 'Ailleurs'}</th></tr></thead>
          <tbody>{(st.items as S[]).map((it, i) => <tr key={i}><th scope="row" style={{ fontWeight: 600 }} {...ed(ctx, `items.${i}.point`)}>{it.point}</th><td className="us">{cell(String(it.us), true)}</td><td>{cell(String(it.them), false)}</td></tr>)}</tbody></table></div>
      </div></section>;
    }
    case 'timeline':
      return <section data-section="timeline" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} ctx={ctx} />
        <ol className="pk-tl">{(st.items as S[]).map((it, i) => <li key={i}><div className="date" {...ed(ctx, `items.${i}.date`)}>{it.date}</div><h3 {...ed(ctx, `items.${i}.title`)}>{it.title}</h3>{it.text && <p {...ed(ctx, `items.${i}.text`)}>{it.text}</p>}</li>)}</ol>
      </div></section>;
    case 'countdown':
      return <section data-section="countdown" className="pk-sec pk-countdown"><div className="pk-wrap">
        <h2 {...ed(ctx, 'title')}>{st.title}</h2>{st.text && <p className="lead" {...ed(ctx, 'text')}>{st.text}</p>}
        <Countdown until={String(st.until)} endedText={st.endedText} />
        {st.ctaLabel && st.ctaHref && <a className="pk-btn" href={to(st.ctaHref, ctx)} {...ed(ctx, 'ctaLabel')}>{st.ctaLabel}</a>}
      </div></section>;
    case 'cta-image':
      return <section data-section="cta-image" className="pk-sec"><div className="pk-wrap"><div className={`pk-ctaimg${st.imageSide === 'left' ? ' left' : ''}`}>
        <div className="txt"><h2 {...ed(ctx, 'title')}>{st.title}</h2>{st.text && <p {...ed(ctx, 'text')}>{st.text}</p>}<div><a className="pk-btn" href={to(st.href, ctx)} {...ed(ctx, 'label')}>{st.label}</a></div></div>
        <div className="pic"><img src={st.image} alt="" loading="lazy" /></div>
      </div></div></section>;
    case 'contact-cards': {
      const wa = st.whatsapp ? String(st.whatsapp).replace(/[^\d]/g, '') : '';
      const cards = [
        st.phone && <a key="t" href={`tel:${String(st.phone).replace(/[^+\d]/g, '')}`}><span className="ic">📞</span><span className="k">Téléphone</span><span className="v">{st.phone}</span></a>,
        wa && <a key="w" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><span className="ic">💬</span><span className="k">WhatsApp</span><span className="v">{st.whatsapp}</span></a>,
        st.email && <a key="e" href={`mailto:${st.email}`}><span className="ic">✉️</span><span className="k">E-mail</span><span className="v">{st.email}</span></a>,
        st.address && <a key="a" href={`https://maps.google.com/?q=${encodeURIComponent(String(st.address))}`} target="_blank" rel="noreferrer"><span className="ic">📍</span><span className="k">Adresse</span><span className="v">{st.address}</span></a>,
        st.hours && <div key="h" className="c"><span className="ic">🕘</span><span className="k">Horaires</span><span className="v">{st.hours}</span></div>,
      ].filter(Boolean);
      if (cards.length === 0) return null;
      return <section data-section="contact-cards" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} ctx={ctx} /><div className="pk-cc">{cards}</div></div></section>;
    }
    case 'social': {
      const NAMES: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', tiktok: 'TikTok', youtube: 'YouTube', x: 'X', pinterest: 'Pinterest', site: 'Site web' };
      return <section data-section="social" className={`pk-sec${alt}`} style={{ padding: '56px 0' }}><div className="pk-wrap"><Head title={st.title} ctx={ctx} />
        <div className="pk-social">{(st.items as S[]).map((it, i) => <a key={i} href={it.url} target="_blank" rel="noreferrer">{NAMES[it.network] || it.network} ↗</a>)}</div>
      </div></section>;
    }
    case 'marquee': {
      const items = String(st.text).split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 12);
      const row = (k: string) => items.map((t, i) => <span key={`${k}${i}`} aria-hidden={k === 'a' ? undefined : true}>{t}</span>);
      return <div data-section="marquee" className={`pk-marquee${st.style === 'contour' ? ' contour' : ''}`}><div className="track">{row('a')}{row('a2')}{row('b')}{row('b2')}</div></div>;
    }
    case 'before-after':
      return <section data-section="before-after" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} subtitle={st.subtitle} ctx={ctx} />
        <div className="pk-ba-wrap">{(st.items as S[]).map((it, i) => <BeforeAfter key={i} before={it.before} after={it.after} caption={it.caption} />)}</div>
      </div></section>;
    case 'bento':
      return <section data-section="bento" className={`pk-sec${alt}`}><div className="pk-wrap"><Head title={st.title} subtitle={st.subtitle} ctx={ctx} />
        <div className="pk-bento">{(st.items as S[]).map((it, i) => <div key={i} className={[it.size === 'grande' ? 'grande' : '', it.image ? 'img' : ''].filter(Boolean).join(' ') || undefined}>
          {it.image && <img src={it.image} alt="" loading="lazy" />}{!it.image && it.icon && <div className="pk-icon">{it.icon}</div>}<h3 {...ed(ctx, `items.${i}.title`)}>{it.title}</h3>{it.text && <p {...ed(ctx, `items.${i}.text`)}>{it.text}</p>}
        </div>)}</div>
      </div></section>;
    case 'whatsapp': {
      const n = String(st.phone).replace(/[^\d]/g, '');
      return <a data-section="whatsapp" className="pk-wa" href={`https://wa.me/${n}${st.message ? `?text=${encodeURIComponent(st.message)}` : ''}`} target="_blank" rel="noreferrer" aria-label={`Écrire sur WhatsApp${st.label ? ` : ${st.label}` : ''}`}>💬 {st.label || 'WhatsApp'}</a>;
    }
    case 'cards': {
      const items = st.items as S[];
      const tags = st.filters ? [...new Set(items.map((it) => String(it.tag || '').trim()).filter(Boolean))].slice(0, 12) : [];
      const grid = <div className="pk-grid">{items.map((it, i) => <article key={i} className="pk-card" data-t={tags.length && it.tag ? String(tags.indexOf(String(it.tag).trim())) : undefined}>
        {it.image ? <img src={it.image} alt="" loading="lazy" /> : it.icon && <div className="pk-icon">{it.icon}</div>}
        {it.tag && <span className="tag" {...ed(ctx, `items.${i}.tag`)}>{it.tag}</span>}
        <h3 {...ed(ctx, `items.${i}.title`)}>{it.title}</h3>{it.text && <p {...ed(ctx, `items.${i}.text`)}>{it.text}</p>}
        {it.href && <a className="more" href={to(it.href, ctx)}>{it.linkLabel || 'En savoir plus'} →</a>}
      </article>)}</div>;
      return <section data-section="cards" className={`pk-sec pk-cards${alt}`}><div className="pk-wrap"><Head title={st.title} subtitle={st.subtitle} ctx={ctx} />
        {tags.length > 1 ? <CardFilter tags={tags}>{grid}</CardFilter> : grid}
      </div></section>;
    }
    case 'custom': {
      const blocks = st.blocks as S[];
      const block = (b: S, i: number) => {
        switch (b.kind) {
          case 'titre': return <h2 key={i} className={`t-${b.size || 'M'}`} {...ed(ctx, `blocks.${i}.text`)}>{b.text}</h2>;
          case 'texte': return <div key={i} className="txt"><Rich text={String(b.text)} /></div>;
          case 'image': return <img key={i} className="blk" src={b.src} alt={b.alt || ''} loading="lazy" />;
          case 'bouton': return <div key={i}><a className={`pk-btn${b.variant === 'contour' ? ' ghost' : ''}`} style={b.variant === 'lien' ? { background: 'none', color: 'var(--c-accent)', padding: '4px 0', textDecoration: 'underline' } : undefined} href={to(b.href, ctx)} {...ed(ctx, `blocks.${i}.label`)}>{b.label}</a></div>;
          case 'cartes': return <div key={i} className="pk-grid" style={{ width: '100%' }}>{(b.items as S[]).map((it, j) => {
            const inner = <>{it.image ? <img src={it.image} alt="" loading="lazy" /> : it.icon && <div className="pk-icon">{it.icon}</div>}<h3 {...ed(ctx, `blocks.${i}.items.${j}.title`)}>{it.title}</h3>{it.text && <p {...ed(ctx, `blocks.${i}.items.${j}.text`)}>{it.text}</p>}</>;
            return it.href ? <a key={j} className="pk-card" href={to(it.href, ctx)} style={{ textDecoration: 'none' }}>{inner}</a> : <div key={j} className="pk-card">{inner}</div>;
          })}</div>;
          case 'liste': return <ul key={i} className="lst">{String(b.text).split('\n').map((l) => l.trim().replace(/^[-•]\s*/, '')).filter(Boolean).map((l, j) => <li key={j}><span className="ic">{b.icon || '✓'}</span><span>{l}</span></li>)}</ul>;
          case 'separateur': return <hr key={i} />;
          default: return null;
        }
      };
      const layout = st.layout === 'deux-colonnes' ? 'deux' : st.layout === 'centre' ? 'centre' : 'pile';
      return <section data-section="custom" className={`pk-sec${alt}`}><div className="pk-wrap">
        {layout === 'deux'
          ? <div className="pk-cblocks deux">{[1, 2].map((c) => <div key={c} className="col">{blocks.map((b, i) => ((b.col || 1) === c ? block(b, i) : null))}</div>)}</div>
          : <div className={`pk-cblocks ${layout}`}>{blocks.map(block)}</div>}
      </div></section>;
    }
    default:
      return null;
  }
}

/** Pages légales servies d'office (sauf si le site a sa propre page à ce chemin). */
export const LEGAL_PATHS = { 'mentions-legales': 'Mentions légales', confidentialite: 'Confidentialité et cookies' } as const;
const waLink = (n: string) => `https://wa.me/${n.replace(/\D/g, '').replace(/^0(?=[67])/, '33')}`;

/** Données structurées (LocalBusiness) : sites actifs seulement, à partir des coordonnées saisies. */
function jsonLd(site: PublicSite) {
  const b = site.content.business, f = site.content.footer, brand = site.content.brand;
  const hours = site.content.pages.flatMap((p) => p.sections).find((s) => s.type === 'opening-hours')?.settings;
  const time = (min: number) => `${String(Math.floor((min % 1440) / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const opening = hours ? DAYS.flatMap((d, i) => (parseDay(hours[d]) || []).map((r) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: WEEK[i], opens: time(r.from), closes: time(r.to) }))) : [];
  const data = {
    '@context': 'https://schema.org', '@type': 'LocalBusiness', name: site.content.name,
    ...(site.content.seo?.description ? { description: site.content.seo.description } : {}),
    ...(f?.phone ? { telephone: f.phone } : {}), ...(f?.email ? { email: f.email } : {}),
    ...(b?.address ? { address: b.address } : {}),
    ...(opening.length ? { openingHoursSpecification: opening } : {}),
    ...(brand?.logo?.startsWith('https://') ? { logo: brand.logo } : {}),
    ...(brand?.shareImage?.startsWith('https://') ? { image: brand.shareImage } : {}),
  };
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

function Shell({ site, ctx, children }: { site: PublicSite; ctx: RenderCtx; children: React.ReactNode }) {
  const nav = site.content.pages.filter((p) => p.path && !p.path.includes('/') && !p.hideInMenu);
  const links = nav.map((p) => <a key={p.path} href={to(`/${p.path}`, ctx)}>{p.title}</a>);
  const f = site.content.footer, b = site.content.business, logo = site.content.brand?.logo;
  const legal = (Object.keys(LEGAL_PATHS) as Array<keyof typeof LEGAL_PATHS>).map((k) => <a key={k} href={to(`/${k}`, ctx)}>{LEGAL_PATHS[k]}</a>);
  return <div className="pk" style={themeStyle(site)}>
    <style dangerouslySetInnerHTML={{ __html: CSS }} />
    {site.status === 'active' && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(site) }} />}
    {site.status === 'demo' && <div data-bandeau="demo" className="pk-demo">
      <span>{site.agencyName ? `Maquette préparée par ${site.agencyName}` : 'Site de démonstration'} : contenus d&apos;exemple, formulaires désactivés.</span>
      {site.activation && !ctx.preview && <DemoActivate siteSlug={ctx.siteSlug} />}
      <DemoInterestForm siteSlug={ctx.siteSlug} />
      {!ctx.preview && <DemoTracker siteSlug={ctx.siteSlug} />}
    </div>}
    <header className="pk-header"><div className="pk-wrap">
      <a href={to('/', ctx)} className="pk-logo">{logo ? <img src={logo} alt={site.content.name} /> : site.content.name}</a>
      <nav className="pk-nav">{links}</nav>
      {links.length > 0 && <details className="pk-burger"><summary aria-label="Menu">☰</summary><nav>{links}</nav></details>}
    </div></header>
    <main>{children}</main>
    {site.status === 'active' && !ctx.preview && <PaymentReturn siteSlug={ctx.siteSlug} />}
    <footer className="pk-footer"><div className="pk-wrap">
      <div className="cols">
        <div><div className="pk-logo" style={{ color: '#fff' }}>{site.content.name}</div>{f?.text && <p style={{ opacity: .8 }}>{f.text}</p>}</div>
        {nav.length > 0 && <div><strong>Pages</strong><div style={{ display: 'grid', gap: 8, marginTop: 12 }}>{links}</div></div>}
        {(f?.email || f?.phone || b?.address) && <div><strong>Contact</strong><div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
          {f?.phone && <a href={`tel:${f.phone.replace(/[^+0-9]/g, '')}`}>{f.phone}</a>}
          {f?.email && <a href={`mailto:${f.email}`}>{f.email}</a>}
          {b?.address && <span style={{ opacity: .85 }}>{b.address}</span>}
        </div></div>}
      </div>
      <div className="legal" style={{ display: 'flex', flexWrap: 'wrap', gap: 18, justifyContent: 'space-between' }}>
        <span>© {new Date().getFullYear()} {b?.legalName || site.content.name}</span>
        <span style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>{legal}</span>
      </div>
    </div></footer>
    {b?.whatsapp && <a className="pk-wa" href={waLink(b.whatsapp)} target="_blank" rel="noreferrer" aria-label="Écrire sur WhatsApp" data-whatsapp>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 2 1.1 1 2 1.3 2.3 1.4.3.1.4.1.6-.1l.8-1c.2-.3.4-.2.6-.1l2 .9c.3.1.4.2.5.3.1.2.1.7-.1 1.2Z" /></svg>
      <span>WhatsApp</span></a>}
  </div>;
}

/** Page légale générée à partir des coordonnées du site (mentions légales ou confidentialité / cookies). */
export function LegalPage({ site, kind, ctx = {} }: { site: PublicSite; kind: keyof typeof LEGAL_PATHS; ctx?: RenderCtx }) {
  const b = site.content.business ?? {}, f = site.content.footer ?? {};
  const owner = b.legalName || site.content.name;
  const todo = (v: string | undefined, what: string) => v || <em style={{ opacity: .6 }}>{what} à compléter</em>;
  return <Shell site={site} ctx={ctx}><article className="pk-sec" data-legal={kind}><div className="pk-wrap pk-rich">
    <h1 style={{ color: 'var(--c-primary)', fontSize: 'clamp(30px,5vw,44px)', margin: '0 0 24px' }}>{LEGAL_PATHS[kind]}</h1>
    {site.status === 'demo' && <p><strong>Site de démonstration :</strong> les informations ci-dessous sont à compléter avant la mise en ligne.</p>}
    {kind === 'mentions-legales' ? <>
      <h2>Éditeur du site</h2>
      <p>{owner}<br />{todo(b.address, 'Adresse')}<br />{b.siret ? `SIREN / SIRET : ${b.siret}` : todo(undefined, 'SIREN / SIRET')}<br />
        {f.email && <>E-mail : <a href={`mailto:${f.email}`}>{f.email}</a><br /></>}{f.phone && <>Téléphone : {f.phone}<br /></>}
        Directeur de la publication : {todo(b.publisher, 'Nom')}</p>
      <h2>Hébergement</h2>
      <p>Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis — vercel.com</p>
      <h2>Propriété intellectuelle</h2>
      <p>Les textes, images et éléments graphiques de ce site appartiennent à {owner} ou sont utilisés avec autorisation. Toute reproduction sans accord préalable est interdite.</p>
    </> : <>
      <h2>Données collectées</h2>
      <p>Les formulaires de ce site (contact, demande de rendez-vous, newsletter…) recueillent les informations que vous saisissez : nom, coordonnées et message. Elles servent uniquement à répondre à votre demande et à assurer le suivi de la relation par {owner}, responsable du traitement.</p>
      <p>Elles sont enregistrées dans l&apos;outil de gestion des contacts de {owner}, ne sont ni vendues ni cédées, et sont conservées au plus trois ans après le dernier échange.</p>
      <h2>Vos droits</h2>
      <p>Vous pouvez demander l&apos;accès, la rectification ou la suppression de vos données, ou vous opposer à leur utilisation{f.email ? <>, en écrivant à <a href={`mailto:${f.email}`}>{f.email}</a></> : ' en contactant l\'éditeur du site'}. Vous pouvez aussi saisir la CNIL (cnil.fr).</p>
      <h2>Cookies</h2>
      <p>Ce site ne dépose aucun cookie publicitaire ni de mesure d&apos;audience. Aucun consentement n&apos;est donc demandé.</p>
    </>}
  </div></article></Shell>;
}

export function SitePage({ site, page, articles, properties, query, ctx = {} }: { site: PublicSite; page: PageDef; articles: ArticleSummary[]; properties?: PublicProperty[]; query?: string; ctx?: RenderCtx }) {
  const data: SectionData = { articles, properties, query };
  return <Shell site={site} ctx={ctx}>{page.sections.map((s, i) => <Section key={s.id} s={s} site={site} data={data} ctx={ctx} index={i} />)}{!page.path && <Storefront site={site} ctx={ctx} />}{ctx.preview && <FocusSection />}</Shell>;
}

/** Aperçu d'une seule section (bibliothèque de l'éditeur) : thème du site, sans en-tête ni pied de page. */
export function SectionOnly({ site, section, data }: { site: PublicSite; section: SectionInstance; data?: Partial<SectionData> }) {
  return <div className="pk" style={{ ...themeStyle(site), minHeight: 0 }}>
    <style dangerouslySetInnerHTML={{ __html: CSS }} />
    <Section s={section} site={site} data={{ articles: data?.articles || [], properties: data?.properties || [], query: '' }} ctx={{}} index={0} />
  </div>;
}

export function ArticlePage({ site, article, ctx = {} }: { site: PublicSite; article: { title: string; date: string; body: string; image?: string; imageAlt?: string }; ctx?: RenderCtx }) {
  return <Shell site={site} ctx={ctx}><article className="pk-sec"><div className="pk-wrap pk-rich">
    <a href={to('/blog', ctx)} style={{ opacity: .7 }}>← Tous les articles</a><br />
    <small style={{ opacity: .6 }}>{article.date}</small>
    <h1 style={{ color: 'var(--c-primary)', fontSize: 'clamp(30px,5vw,46px)', margin: '8px 0 24px' }}>{article.title}</h1>
    {article.image && <img src={article.image} alt={article.imageAlt || ''} style={{ width: '100%', borderRadius: 'var(--radius)', margin: '0 0 28px', aspectRatio: '16/9', objectFit: 'cover' }} />}
    <ArticleBody body={article.body} renderText={text=><Rich text={text}/>}/>
  </div></article></Shell>;
}

export function PropertyPage({ site, property: p, ctx = {} }: { site: PublicSite; property: PublicProperty; ctx?: RenderCtx }) {
  const where = [p.location?.area, p.location?.city].filter(Boolean).join(', ');
  return <Shell site={site} ctx={ctx}><article className="pk-sec" data-bien={p.slug}><div className="pk-wrap">
    <a href={to('/biens', ctx)} style={{ opacity: .7 }}>← Tous les biens</a>
    <h1 style={{ color: 'var(--c-primary)', fontSize: 'clamp(30px,5vw,46px)', margin: '12px 0 8px' }}>{p.title}</h1>
    <p style={{ opacity: .75, margin: 0 }}>{[where, p.reference ? `Réf. ${p.reference}` : ''].filter(Boolean).join(' · ')}</p>
    <p className="pk-price" style={{ fontSize: 26 }}>{formatPrice(p)}</p>
    {p.images?.length > 0 && <div className="pk-gallery" style={{ margin: '24px 0' }}>{p.images.slice(0, 12).map((img, i) => <figure key={i}><img src={img.url} alt={img.alt || p.title} loading="lazy" /></figure>)}</div>}
    <div style={{ display: 'grid', gap: 40, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,320px),1fr))', alignItems: 'start' }}>
      <div className="pk-rich" style={{ margin: 0 }}>
        <p style={{ fontWeight: 600 }}>{[p.bedrooms != null ? `${p.bedrooms} chambre(s)` : '', p.bathrooms != null ? `${p.bathrooms} salle(s) de bain` : '', p.size ? `${p.size} ${p.sizeUnit}` : ''].filter(Boolean).join(' · ')}</p>
        {p.summary && <p>{p.summary}</p>}
        {p.description && <Rich text={p.description} />}
      </div>
      <div className="pk-card"><h3>Ce bien vous intéresse ?</h3>
        {site.status === 'demo'
          ? <p data-simule="formulaire">Demande de démonstration : désactivée sur ce site d&apos;exemple.</p>
          : <LeadForm kind="property" siteSlug={ctx.siteSlug} propertyId={p.id} buttonLabel="Demander une visite" />}
      </div>
    </div>
  </div></article></Shell>;
}
