export type PortalRole = 'student' | 'admin';
export type EnrollmentStatus = 'active' | 'completed' | 'revoked';
export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'scholarship';
export type AssignmentType = 'homework' | 'project';
export type SubmissionStatus = 'submitted' | 'reviewed' | 'needs_revision';
export type ApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface PortalProfile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: PortalRole;
  vetted: boolean;
  cohort_label: string;
  created_at: string;
  updated_at: string;
}

export interface PortalEnrollment {
  id: string;
  user_id: string;
  program_code: string;
  cohort_label: string;
  status: EnrollmentStatus;
  payment_status: PaymentStatus;
  amount_paid_ngn: number;
  payment_note: string | null;
  paid_at: string | null;
  enrolled_at: string;
}

export interface PortalPreapprovedEmail {
  id: string;
  email: string;
  full_name: string | null;
  program_codes: string[];
  role: PortalRole;
  cohort_label: string;
  payment_status: PaymentStatus;
  amount_paid_ngn: number;
  payment_note: string | null;
  created_at: string;
}

export interface PortalApplication {
  id: string;
  ref_code: string;
  full_name: string;
  email: string;
  phone: string | null;
  faculty: string;
  program: string;
  program_id: string | null;
  program_code: string | null;
  experience: string | null;
  goals: string | null;
  portfolio_url: string | null;
  intake_type: string;
  status: ApplicationStatus;
  created_at: string;
}

export interface PortalClassSession {
  id: string;
  program_code: string;
  title: string;
  meeting_url: string;
  recording_url: string | null;
  scheduled_at: string;
  duration_minutes: number;
  is_live: boolean;
  notes: string | null;
  created_at: string;
}

export interface PortalAssignment {
  id: string;
  program_code: string;
  type: AssignmentType;
  title: string;
  instructions: string;
  resource_url: string | null;
  due_at: string | null;
  max_score: number;
  created_at: string;
}

export interface PortalSubmission {
  id: string;
  assignment_id: string;
  user_id: string;
  submission_url: string | null;
  notes: string | null;
  file_path: string | null;
  file_name: string | null;
  file_size_bytes: number | null;
  file_mime_type: string | null;
  status: SubmissionStatus;
  score: number | null;
  feedback: string | null;
  submitted_at: string;
  graded_at: string | null;
}

export interface PortalAnnouncement {
  id: string;
  program_code: string | null;
  title: string;
  body: string;
  pinned: boolean;
  created_at: string;
}
