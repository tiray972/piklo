// Multi-sites : un hôte de l'application (back-office) passe normalement ; tout autre hôte est servi par le rendu
// public des sites (/sites/<hôte>/…), qui répond 404 si l'hôte n'est rattaché à aucun site vérifié.
import { NextResponse, type NextRequest } from 'next/server';
import { appHosts, normalizeHost } from './platform/core/hosts';

// Routes publiques du noyau ouvertes sur les sites (formulaires, intérêt d'une démo, visite, réservation SimplyMeet).
const PUBLIC_API = new Set(['/api/platform/shop','/api/platform/interest', '/api/platform/lead', '/api/platform/track', '/api/platform/booking']);

export function middleware(request: NextRequest) {
  const host = normalizeHost(request.headers.get('x-forwarded-host') || request.headers.get('host'));
  const { pathname } = request.nextUrl;
  if (appHosts().has(host)) {
    // Le rendu public n'est pas accessible directement depuis l'application.
    if (pathname === '/sites' || pathname.startsWith('/sites/')) return new NextResponse('Not found', { status: 404 });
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
  return NextResponse.rewrite(url);
}

export const config = { matcher: ['/((?!_next/|favicon.ico).*)'] };
