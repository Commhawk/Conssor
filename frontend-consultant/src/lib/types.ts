export interface KycDocument {
  id: string;
  type: string;
  status: string;
  reason: string | null;
}

export interface Profile {
  full_name: string;
  email: string;
  phone: string | null;
  bio: string | null;
  years_experience: number | null;
  linkedin_url: string | null;
  domain_expertise: string[];
  resume_url: string | null;
  kyc_status: string;
  kyc_documents: KycDocument[];
  availability_status: string;
  rating: number;
  signature_image: string | null;
}

export interface Milestone {
  id: string;
  name: string;
  due_date: string;
  status: string;
  owner: string;
  notes: string | null;
}

export interface Quote {
  id: string;
  project_name: string;
  final_price: number;
  timeline_weeks: number;
  pointers: string | null;
  terms_and_conditions: string | null;
  mvp_description: string | null;
  ai_scope_of_work: string | null;
  status: string;
  created_at: string;
  generated_pdf_url: string | null;
  signed_pdf_url: string | null;
  pending_amendment_text: string | null;
  pending_suggested_price: number | null;
  pending_suggested_timeline_weeks: number | null;
  pending_suggested_pointers: string | null;
  pending_amendment_explanation: string | null;
}

/** An accepted project. The API lists these as "clients", one per engagement. */
export interface Engagement {
  id: string;
  client_id: string;
  name: string;
  contact: string;
  domain: string;
  title: string;
  scope: string[];
  description: string;
  task: string | null;
  project_name: string;
  project_summary: string;
  stage: string;
  status: string;
  payment_status: string;
  start: string;
  end: string | null;
  milestones: Milestone[];
  direct_chat_unlocked: boolean;
  noc_status: string;
  noc_document_url: string | null;
  noc_pending_clauses: string | null;
  noc_ai_suggestion: string | null;
  noc_clauses: string | null;
  latest_quote: Quote | null;
}

/** A project matched to this consultant that they haven't answered yet. */
export interface Lead {
  id: string;
  title: string;
  client_name: string;
  project_name: string;
  project_summary: string;
  domain_tags: string[];
  scope: string[];
  stage: string;
  price_info: { ai_price: number; final_price: number; counter_price: number | null; status: string } | null;
  created_at: string;
}

export interface Payment {
  id: string;
  engagement_id: string;
  client_name: string;
  title: string;
  scope: string[];
  gross: number;
  fee: number;
  net: number;
  currency: string;
  installment: string;
  status: string;
  paid_at: string | null;
}

export interface Payout {
  id: string;
  month: number;
  year: number;
  gross: number;
  fee: number;
  referral_bonus: number;
  total_due: number;
  status: string;
  paid_at: string | null;
}

export interface Referral {
  id: string;
  organization_name: string;
  contact_email: string;
  domain: string;
  engagement_type: string;
  estimated_value: number;
  pipeline_stage: string;
  referral_bonus_amount: number | null;
  referral_bonus_status: string;
  submitted_at: string;
}

export interface ChatMessage {
  id: string;
  sender_type: string;
  text: string;
  created_at: string;
  is_ai_thread?: boolean;
}

export interface DisputeTicket {
  id: string;
  status: string;
}

export interface Notification {
  id: string;
  message: string;
  engagement_id: string | null;
  is_read: boolean;
  created_at: string;
}
