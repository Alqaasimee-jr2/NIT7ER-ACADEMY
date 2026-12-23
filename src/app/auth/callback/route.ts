import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isOwnerAdminEmail, isSupabaseConfigured } from '@/lib/supabase/config';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const nextParam = searchParams.get('next') ?? '/portal';
  const safeNext = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/portal';

  if (code && isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const destination =
        safeNext === '/portal' && isOwnerAdminEmail(user?.email)
          ? '/portal/admin'
          : safeNext;
      return NextResponse.redirect(`${origin}${destination}`);
    }
  }

  return NextResponse.redirect(`${origin}/portal/login?error=auth_callback_failed`);
}
