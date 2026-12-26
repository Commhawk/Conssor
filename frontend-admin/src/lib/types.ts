export interface Lead {
  id: string;
  submitted_by: string;
  organization_name: string;
  contact_email: string;
  contact_phone: string | null;
  domain: string;
  engagement_type: string;
  source: string;
  description: string;
  estimated_value: number;
  pipeline_stage: string;
  submitted_at: string;
}

export interface KycDocument {
  id: string;
  type: string;
  url: string | null;
  status: "not_submitted" | "submitted" | "verified" | "rejected";
  submitted_at: string;
  rejection_reason: string | null;
}

export interface Consultant {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  years_experience: number | null;
  expertise: string[];
  status: string;
  kyc: string;
  rating: number;
  kyc_documents: KycDocument[];
}

export interface Client {
  id: string;
  organization: string | null;
  contact: string;
  email: string;
  country: string;
  status: string;
  joined_at: string;
}

export interface Engagement {
  id: string;
  title: string;
  client_id: string;
  client_name: string;
  consultant_id: string | null;
  consultant_name: string;
  acceptance: string;
  domain: string | null;
  stage: string;
  status: string;
  payment_status: string;
  start_date: string;
  created_at: string;
  scope: string[];
  reassign_requested: boolean;
  reassign_reason: string | null;
  milestones_total: number;
  milestones_done: number;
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
  final_price: number;
  ai_recommended_price: number;
  status: string;
  created_at: string;
  generated_pdf_url: string | null;
  signed_pdf_url: string | null;
}

/** What only the single-project endpoint returns. */
export interface EngagementDetail {
  id: string;
  description: string;
  task: string | null;
  end_date: string | null;
  noc_status: string;
  noc_document_url: string | null;
  client: { project_summary: string };
  milestones: Milestone[];
  quotes: Quote[];
}

export interface Payment {
  id: string;
  engagement_id: string;
  title: string;
  scope: string[];
  client_name: string;
  consultant_name: string | null;
  amount: number;
  fee: number;
  net: number;
  currency: string;
  installment: string;
  status: string;
  paid_at: string | null;
}

export interface Payout {
  id: string;
  consultant_id: string;
  consultant_name: string;
  month: number;
  year: number;
  gross: number;
  fee: number;
  referral_bonus: number;
  total_due: number;
  status: string;
  paid_at: string | null;
}

export interface Ticket {
  id: string;
  engagement_id: string;
  client_name: string;
  consultant_name: string | null;
  created_by_type: "client" | "consultant";
  status: "open" | "escalated" | "resolved";
  last_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface TicketMessage {
  id: string;
  sender_type: "client" | "consultant" | "system" | "admin";
  text: string;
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
