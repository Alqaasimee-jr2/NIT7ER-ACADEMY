import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  getSupabaseAnonKey,
  getSupabaseUrl,
  isOwnerAdminEmail,
  isSupabaseConfigured,
} from '@/lib/supabase/config';

export async function proxy(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, searchParams } = request.nextUrl;
  const isOwner = Boolean(user && isOwnerAdminEmail(user.email));

  const isPortalLogin = pathname.startsWith('/portal/login');
  const isPortalAdminPage =
    pathname === '/portal/admin' || pathname.startsWith('/portal/admin/');
  const isPortalAdminApi = pathname.startsWith('/api/portal/admin');
  const isPortalPage = pathname === '/portal' || pathname.startsWith('/portal/');

  // Strict single-owner lock on admin API routes
  if (isPortalAdminApi) {
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }
    if (!isOwner) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }
    return response;
  }

  // Strict single-owner lock on /portal/admin pages
  if (isPortalAdminPage) {
    if (!user) {
      const loginUrl = new URL('/portal/login', request.url);
      return NextResponse.redirect(loginUrl);
    }
    if (!isOwner) {
      return NextResponse.redirect(new URL('/portal', request.url));
    }
    return response;
  }

  if (isPortalPage && !isPortalLogin && !user) {
    const loginUrl = new URL('/portal/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Owner Admin account is strictly Admin-only (routes to /portal/admin unless explicitly previewing ?preview=1)
  if (pathname === '/portal' && isOwner && searchParams.get('preview') !== '1') {
    return NextResponse.redirect(new URL('/portal/admin', request.url));
  }

  if (isPortalLogin && user && searchParams.get('mode') !== 'reset') {
    const target = isOwner ? '/portal/admin' : '/portal';
    return NextResponse.redirect(new URL(target, request.url));
  }

  return response;
}

export const config = {
  matcher: ['/portal/:path*', '/api/portal/:path*'],
};
