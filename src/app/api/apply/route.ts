import { NextResponse } from 'next/server';
import {
  COHORT_SCHEDULE,
  FACULTIES,
  isProgramPubliclyVisible,
  isRegistrationOpen,
} from '@/data/academyData';
import {
  createSupabaseAdminClient,
  createSupabasePublicClient,
} from '@/lib/supabase/admin';

export async function POST(request: Request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request payload.' },
      { status: 400 }
    );
  }

  try {
    const now = new Date();
    const registrationOpen = isRegistrationOpen(now);
    const {
      fullName,
      email,
      phone,
      faculty,
      program,
      programId,
      experience,
      goals,
      portfolioUrl,
    } = body || {};

    if (!fullName || !email || !faculty) {
      return NextResponse.json(
        { error: 'Missing required application fields (Full Name, Email, Faculty Track).' },
        { status: 400 }
      );
    }

    const matchedProgram = FACULTIES.flatMap((f) => f.programs).find(
      (p) =>
        (programId && p.id === programId) ||
        (typeof program === 'string' &&
          (program.includes(p.code) ||
            program.toLowerCase().includes(p.title.toLowerCase())))
    );

    if (matchedProgram && !isProgramPubliclyVisible(matchedProgram, now)) {
      return NextResponse.json(
        {
          error: `Registration for the one-off ${matchedProgram.code} trial run closed on ${COHORT_SCHEDULE.registrationCloses}. Access is now restricted to registered, vetted ongoing students.`,
        },
        { status: 410 }
      );
    }

    const intakeType = registrationOpen ? 'january-cohort' : 'next-cohort-waitlist';

    // Generate unique institutional registration reference
    const refCode = `NIT7-${Math.floor(100000 + Math.random() * 900000)}`;

    // Persist incoming application into Supabase portal_applications when configured
    try {
      const db = createSupabaseAdminClient() ?? createSupabasePublicClient();
      if (db) {
        const { error: insertError } = await db.from('portal_applications').insert({
          ref_code: refCode,
          full_name: String(fullName).trim(),
          email: String(email).trim().toLowerCase(),
          phone: phone ? String(phone).trim() : null,
          faculty: String(faculty).trim(),
          program: String(program || 'Comprehensive Track').trim(),
          program_id: matchedProgram?.id || programId || null,
          program_code: matchedProgram?.code || null,
          experience: experience ? String(experience).trim() : null,
          goals: goals ? String(goals).trim() : null,
          portfolio_url: portfolioUrl ? String(portfolioUrl).trim() : null,
          intake_type: intakeType,
          status: 'pending',
        });

        if (insertError) {
          console.warn('[NIT7ER ACADEMY INTAKE]: Supabase sync warning:', insertError.message);
        }
      }
    } catch (syncErr) {
      console.warn('[NIT7ER ACADEMY INTAKE]: Non-fatal Supabase sync error:', syncErr);
    }

    console.log('[NIT7ER ACADEMY INTAKE]: New Application Received', {
      refCode,
      intakeType,
      fullName,
      email,
      phone,
      faculty,
      program: program || 'Comprehensive Track',
      programId: matchedProgram?.id || programId || null,
      experience,
      goals,
      portfolioUrl,
      timestamp: now.toISOString(),
    });

    return NextResponse.json({
      success: true,
      refCode,
      intakeType,
      message: registrationOpen
        ? 'Application successfully registered in NIT7ER January 20 cohort intake queue.'
        : 'Registration for the January 20 cohort closed on January 28. Your profile has been added to the NIT7ER next-cohort priority waitlist.',
    });
  } catch (error) {
    console.error('Application API error:', error);
    return NextResponse.json(
      { error: 'Internal server error while processing application.' },
      { status: 500 }
    );
  }
}
