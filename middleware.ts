// Multi-sites : un hôte de l'application (back-office) passe normalement ; tout autre hôte est servi par le rendu
// public des sites (/sites/<hôte>/…), qui répond 404 si l'hôte n'est rattaché à aucun site vérifié.
import { NextResponse, type NextRequest } from 'next/server';
import { appHosts, isUgmHost, normalizeHost } from './platform/core/hosts';
import { DEMO_CODE_MAX_AGE, demoCodeCookie } from './platform/core/demo-link';

// Démo protégée ouverte par un lien « ?code=… » : le code est gardé dans un cookie de la démo (un par démo sous
// /s/<slug> de l'application, un seul sur l'hôte propre de la démo), pour que la navigation dans la maquette et ses
// boutons (« Je veux ce site », « Mettre ce site en ligne ») ne le redemandent pas.
function keepDemoCode(request: NextRequest, response: NextResponse, slug: string | null) {
  const code = request.nextUrl.searchParams.get('code');
  if (code && code.length <= 64) response.cookies.set(demoCodeCookie(slug), code, { path: '/', httpOnly: true, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:', maxAge: DEMO_CODE_MAX_AGE });
  return response;
}

// Routes publiques du noyau ouvertes sur les sites (formulaires, intérêt d'une démo, visite, réservation SimplyMeet).
const PUBLIC_API = new Set(['/api/platform/demo-activate', '/api/platform/shop','/api/platform/interest', '/api/platform/lead', '/api/platform/track', '/api/platform/booking']);

export function middleware(request: NextRequest) {
  const host = normalizeHost(request.headers.get('x-forwarded-host') || request.headers.get('host'));
  const { pathname } = request.nextUrl;
  if (appHosts().has(host)) {
    // Le rendu public n'est pas accessible directement depuis l'application.
    if (pathname === '/sites' || pathname.startsWith('/sites/')) return new NextResponse('Not found', { status: 404 });
    // Adresse d'UGM : son accueil, pas celui de Piklo.
    if (isUgmHost(host) && (pathname === '/' || pathname === '/ugm')) {
      const url = request.nextUrl.clone();
      if (pathname === '/') { url.pathname = '/ugm'; return NextResponse.rewrite(url); }
      // Une seule adresse, sans /ugm ; hôte demandé, pas celui du serveur derrière le proxy.
      const proto = (request.headers.get('x-forwarded-proto') || url.protocol).split(',')[0].replace(':', '');
      return NextResponse.redirect(`${proto}://${host}/${url.search}`);
    }
    const demo = /^\/s\/([^/]+)/.exec(pathname);
    if (demo) return keepDemoCode(request, NextResponse.next(), decodeURIComponent(demo[1]));
    return NextResponse.next();
  }
  if (!host) return new NextResponse('Not found', { status: 404 });
  // Images téléversées des sites : même adresse sur l'application et sur les domaines des sites.
  if (pathname.startsWith('/m/')) return NextResponse.next();
  // Sur un site : seules les routes publiques du noyau sont ouvertes côté API.
  if (pathname.startsWith('/api/')) {
    return PUBLIC_API.has(pathname) ? NextResponse.next() : new NextResponse('Not found', { status: 404 });
  }
  const url = request.nextUrl.clone();
  url.pathname = `/sites/${encodeURIComponent(host)}${pathname === '/' ? '' : pathname}`;
  return keepDemoCode(request, NextResponse.rewrite(url), null);
}

export const config = { matcher: ['/((?!_next/|favicon.ico).*)'] };
