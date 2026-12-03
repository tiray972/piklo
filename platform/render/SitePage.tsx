/**
 * Rendu public d'une page de site (composants serveur). Le thème passe par des variables CSS : un design sur mesure =
 * un autre thème ou d'autres sections, pas une réécriture des services.
 */
import React from 'react';
import type { CSSProperties } from 'react';
import type { PageDef, SectionInstance } from '../core/types';
import type { PublicSite } from '../core/sites';
import type { ArticleSummary } from '../modules/blog';
import { DemoInterestForm } from './DemoInterestForm';

type S = Record<string, any>;

function themeStyle(site: PublicSite): CSSProperties {
  const t = site.content.theme;
  return {
    ['--c-primary' as string]: t.primary, ['--c-bg' as string]: t.background, ['--c-text' as string]: t.text,
    ['--c-accent' as string]: t.accent, ['--radius' as string]: `${t.radius}px`,
    background: t.background, color: t.text, fontFamily: t.bodyFont, minHeight: '100vh',
  };
}

const wrap: CSSProperties = { maxWidth: 1080, margin: '0 auto', padding: '56px 20px' };
const h2 = (font: string): CSSProperties => ({ fontFamily: font, fontSize: 30, margin: '0 0 20px', color: 'var(--c-primary)' });
const button: CSSProperties = { display: 'inline-block', background: 'var(--c-accent)', color: '#fff', padding: '12px 22px', borderRadius: 'var(--radius)', textDecoration: 'none', fontWeight: 700 };

function Section({ s, site, articles }: { s: SectionInstance; site: PublicSite; articles: ArticleSummary[] }) {
  const st = s.settings as S;
  const hf = site.content.theme.headingFont;
  switch (s.type) {
    case 'hero':
      return <section data-section="hero" style={{ background: 'var(--c-primary)', color: '#fff' }}>
        <div style={{ ...wrap, padding: '96px 20px' }}>
          <h1 style={{ fontFamily: hf, fontSize: 'clamp(32px, 7vw, 48px)', lineHeight: 1.1, margin: '0 0 16px', overflowWrap: 'anywhere' }}>{st.title}</h1>
          {st.subtitle && <p style={{ fontSize: 20, maxWidth: 640, opacity: .9 }}>{st.subtitle}</p>}
          {st.ctaLabel && st.ctaHref && <a href={st.ctaHref} style={{ ...button, marginTop: 20 }}>{st.ctaLabel}</a>}
        </div>
      </section>;
    case 'text-image':
      return <section data-section="text-image"><div style={{ ...wrap, display: 'flex', gap: 32, flexWrap: 'wrap', flexDirection: st.imageSide === 'left' ? 'row-reverse' : 'row' }}>
        <div style={{ flex: '1 1 320px' }}><h2 style={h2(hf)}>{st.title}</h2><p style={{ whiteSpace: 'pre-line', lineHeight: 1.6 }}>{st.text}</p></div>
        {st.image && <img src={st.image} alt="" style={{ flex: '1 1 320px', maxWidth: '100%', borderRadius: 'var(--radius)', objectFit: 'cover' }} />}
      </div></section>;
    case 'features':
      return <section data-section="features"><div style={wrap}>
        {st.title && <h2 style={h2(hf)}>{st.title}</h2>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20 }}>
          {(st.items as S[]).map((it, i) => <div key={i} style={{ border: '1px solid rgba(0,0,0,.08)', borderRadius: 'var(--radius)', padding: 20 }}>
            <h3 style={{ margin: '0 0 8px', fontFamily: hf, color: 'var(--c-primary)' }}>{it.title}</h3><p style={{ margin: 0, lineHeight: 1.5 }}>{it.text}</p>
          </div>)}
        </div>
      </div></section>;
    case 'faq':
      return <section data-section="faq"><div style={wrap}>
        {st.title && <h2 style={h2(hf)}>{st.title}</h2>}
        {(st.items as S[]).map((it, i) => <details key={i} style={{ borderBottom: '1px solid rgba(0,0,0,.1)', padding: '12px 0' }}><summary style={{ fontWeight: 700, cursor: 'pointer' }}>{it.q}</summary><p style={{ lineHeight: 1.6 }}>{it.a}</p></details>)}
      </div></section>;
    case 'cta':
      return <section data-section="cta" style={{ background: 'rgba(0,0,0,.04)' }}><div style={{ ...wrap, textAlign: 'center' }}>
        <h2 style={h2(hf)}>{st.title}</h2>{st.text && <p>{st.text}</p>}<a href={st.href} style={button}>{st.label}</a>
      </div></section>;
    case 'contact':
      return <section data-section="contact"><div style={wrap}>
        <h2 style={h2(hf)}>{st.title}</h2>{st.text && <p>{st.text}</p>}
        {site.status === 'demo'
          ? <p data-simule="formulaire" style={{ padding: 16, borderRadius: 'var(--radius)', background: 'rgba(0,0,0,.05)' }}>Formulaire de démonstration : les envois sont désactivés sur ce site d&apos;exemple.</p>
          : <p data-a-venir="formulaire" style={{ padding: 16, borderRadius: 'var(--radius)', background: 'rgba(0,0,0,.05)' }}>Formulaire en cours de raccordement.</p>}
      </div></section>;
    case 'blog-list':
      return <section data-section="blog-list"><div style={wrap}>
        {st.title && <h2 style={h2(hf)}>{st.title}</h2>}
        {articles.length === 0 ? <p>Aucun article pour le moment.</p> :
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20 }}>
            {articles.slice(0, Number(st.limit) || 3).map((a) => <a key={a.slug} href={`/blog/${a.slug}`} style={{ color: 'inherit', textDecoration: 'none', border: '1px solid rgba(0,0,0,.08)', borderRadius: 'var(--radius)', padding: 20 }}>
              <small style={{ opacity: .6 }}>{a.date}</small><h3 style={{ fontFamily: hf, margin: '6px 0' }}>{a.title}</h3><p style={{ margin: 0 }}>{a.excerpt}</p>
            </a>)}
          </div>}
      </div></section>;
    default:
      return null;
  }
}

function Shell({ site, children }: { site: PublicSite; children: React.ReactNode }) {
  const nav = site.content.pages.filter((p) => !p.path.includes('/'));
  return <div style={themeStyle(site)}>
    {site.status === 'demo' && <div data-bandeau="demo" style={{ background: '#111', color: '#fff', padding: '10px 20px', fontSize: 14, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
      <span>Site de démonstration : contenus d&apos;exemple, formulaires désactivés.</span>
      <DemoInterestForm />
    </div>}
    <header style={{ borderBottom: '1px solid rgba(0,0,0,.08)' }}><div style={{ ...wrap, padding: '18px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
      <a href="/" style={{ fontFamily: site.content.theme.headingFont, fontWeight: 800, fontSize: 22, color: 'var(--c-primary)', textDecoration: 'none' }}>{site.content.name}</a>
      <nav style={{ display: 'flex', gap: 18 }}>{nav.filter((p) => p.path).map((p) => <a key={p.path} href={`/${p.path}`} style={{ color: 'inherit' }}>{p.title}</a>)}</nav>
    </div></header>
    <main>{children}</main>
    <footer style={{ borderTop: '1px solid rgba(0,0,0,.08)' }}><div style={{ ...wrap, padding: '28px 20px', fontSize: 14, opacity: .75 }}>
      {site.content.footer?.text}{site.content.footer?.email && <> · <a href={`mailto:${site.content.footer.email}`}>{site.content.footer.email}</a></>}
    </div></footer>
  </div>;
}

export function SitePage({ site, page, articles }: { site: PublicSite; page: PageDef; articles: ArticleSummary[] }) {
  return <Shell site={site}>{page.sections.map((s) => <Section key={s.id} s={s} site={site} articles={articles} />)}</Shell>;
}

export function ArticlePage({ site, article }: { site: PublicSite; article: { title: string; date: string; body: string } }) {
  return <Shell site={site}><article style={{ ...wrap, maxWidth: 760 }}>
    <small style={{ opacity: .6 }}>{article.date}</small>
    <h1 style={{ fontFamily: site.content.theme.headingFont, color: 'var(--c-primary)' }}>{article.title}</h1>
    <div style={{ whiteSpace: 'pre-line', lineHeight: 1.7 }}>{article.body}</div>
  </article></Shell>;
}
