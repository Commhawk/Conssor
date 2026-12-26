export interface ClientProfile {
  id: string;
  organization_name: string;
  contact_name: string;
  email: string;
  phone?: string;
  country: string;
  domain_tags: string[];
  engagement_scope: string[];
  project_stage: string;
  project_name?: string;
  project_summary?: string;
  assignment_status: string;
  onboarded_at: string;
  signature_image?: string | null;
}

export interface Stats {
  active_engagements: number;
  total_engagements: number;
  pending_quotes: number;
  total_spend_usd: number;
  total_commitment_usd: number;
  total_budget?: number;
}

export interface Quote {
  id: string;
  title: string;
  scope: string[];
  stage: string;
  project_name?: string;
  ai_recommended_price: number;
  ai_price_range_low: number;
  ai_price_range_high: number;
  ai_rationale: string;
  ai_scope_of_work: string;
  ai_confidence_score: number;
  ai_estimated_weeks: number;
  final_price: number;
  timeline_weeks?: number;
  pointers?: string | null;
  terms_and_conditions?: string | null;
  status: string;
  created_at: string;
  generated_pdf_url?: string | null;
  signed_pdf_url?: string | null;
  client_amendments?: string | null;
  ai_review_notes?: string | null;
  negotiation_reason?: string | null;
  pending_amendment_text?: string | null;
  pending_suggested_price?: number | null;
  pending_suggested_timeline_weeks?: number | null;
  pending_suggested_pointers?: string | null;
  pending_amendment_explanation?: string | null;
}

export interface Consultant {
  full_name: string;
  email: string;
  bio: string;
  years_experience: number;
  domain_expertise: string[];
  rating: number;
  linkedin_url: string;
}

export interface Milestone {
  id: string;
  name: string;
  due_date: string;
  status: string;
  owner: string;
  notes: string;
}

export interface Engagement {
  id: string;
  title: string;
  description: string;
  task: string;
  scope: string[];
  domain: string;
  stage: string;
  status: string;
  payment_status: "unpaid" | "partially_paid" | "paid";
  direct_chat_unlocked?: boolean;
  noc_requested?: boolean;
  noc_clauses?: string | null;
  noc_document_url?: string | null;
  noc_status?: "not_requested" | "pending" | "generated" | "consultant_review" | "signed";
  noc_pending_clauses?: string | null;
  noc_ai_suggestion?: string | null;
  reassign_requested?: boolean;
  financials: {
    total_price: number;
    paid_amount: number;
    remaining_amount: number;
    paid_count: number;
    total_parts: number;
  };
  start_date: string;
  end_date: string | null;
  consultant: Consultant | null;
  client?: {
    id?: string;
    organization_name: string;
    project_summary: string;
    domain_tags: string[];
    signature_image?: string | null;
  };
  milestones: Milestone[];
  quotes: Quote[];
}

export interface StoredClient {
  token: string;
  client_id: string;
  email: string;
  name: string;
  organization?: string;
}

export interface Payment {
  id: string;
  engagement_title: string;
  engagement_scope: string[];
  amount: number;
  currency: string;
  installment: string;
  status: string;
  paid_at: string | null;
  gateway_payment_id: string;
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
  created_at: string;
}

export interface Notification {
  id: string;
  notif_type: string;
  message: string;
  engagement_id: string | null;
  is_read: boolean;
  created_at: string;
}
