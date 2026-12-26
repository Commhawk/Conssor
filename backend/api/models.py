import uuid
from django.db import models
from django.contrib.auth.models import User

class Client(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, null=True, blank=True)
    organization_name = models.CharField(max_length=255, null=True, blank=True)
    contact_name = models.CharField(max_length=255)
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=50)
    country = models.CharField(max_length=100)
    domain_tags = models.JSONField(default=list)
    engagement_scope = models.JSONField(default=list)
    project_stage = models.CharField(max_length=100)
    signature_image = models.FileField(upload_to='signatures/', null=True, blank=True)
    project_summary = models.TextField()
    project_name = models.CharField(max_length=255, blank=True)
    assigned_consultant_id = models.UUIDField(null=True, blank=True)
    assignment_status = models.CharField(max_length=50, choices=[('unassigned', 'Unassigned'), ('assigned', 'Assigned'), ('active', 'Active'), ('completed', 'Completed')], default='unassigned')
    onboarded_at = models.DateTimeField(auto_now_add=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.organization_name} ({self.contact_name})"

class Consultant(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, null=True, blank=True)
    full_name = models.CharField(max_length=255)
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=50, null=True, blank=True)
    domain_expertise = models.JSONField(default=list)
    bio = models.TextField(null=True, blank=True)
    years_experience = models.IntegerField(null=True, blank=True)
    linkedin_url = models.URLField(null=True, blank=True)
    availability_status = models.CharField(max_length=50, choices=[('available', 'Available'), ('busy', 'Busy'), ('on_leave', 'On Leave')], default='available')
    kyc_status = models.CharField(max_length=50, choices=[('pending', 'Pending'), ('partial', 'Partial'), ('verified', 'Verified'), ('flagged', 'Flagged')], default='pending')
    active_client_count = models.IntegerField(default=0)
    rating = models.FloatField(default=0.0)
    resume_url = models.URLField(max_length=500, null=True, blank=True)
    resume_file = models.FileField(upload_to='resumes/', null=True, blank=True)
    signature_image = models.FileField(upload_to='signatures/', null=True, blank=True)
    onboarded_at = models.DateTimeField(auto_now_add=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.full_name

class KYCDocument(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    consultant = models.ForeignKey(Consultant, on_delete=models.CASCADE, related_name='kyc_documents')
    document_type = models.CharField(max_length=50, choices=[('aadhaar', 'Aadhaar'), ('pan', 'PAN'), ('bank_account', 'Bank Account'), ('background_check', 'Background Check'), ('photo', 'Photo'), ('agreement', 'Agreement')])
    file_url = models.URLField(max_length=500, null=True, blank=True)
    file = models.FileField(upload_to='kyc_docs/', null=True, blank=True)
    submitted_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.UUIDField(null=True, blank=True)
    status = models.CharField(max_length=50, choices=[('not_submitted', 'Not Submitted'), ('submitted', 'Submitted'), ('verified', 'Verified'), ('rejected', 'Rejected')], default='not_submitted')
    rejection_reason = models.TextField(null=True, blank=True)

class Engagement(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name='engagements')
    consultant = models.ForeignKey(Consultant, null=True, blank=True, on_delete=models.CASCADE, related_name='engagements')
    title = models.CharField(max_length=255, default="Project Engagement")
    description = models.TextField(default="")
    task = models.TextField(blank=True, null=True)
    scope = models.JSONField(default=list) # List of services
    domain = models.CharField(max_length=255, blank=True, null=True)
    stage = models.CharField(max_length=100)
    noc_requested = models.BooleanField(default=False)
    noc_clauses = models.TextField(null=True, blank=True)
    noc_document_url = models.URLField(max_length=500, null=True, blank=True)
    noc_status = models.CharField(max_length=50, choices=[('not_requested', 'Not Requested'), ('pending', 'Pending Clauses'), ('generated', 'Generated'), ('consultant_review', 'Consultant Review'), ('signed', 'Signed')], default='not_requested')
    # Client's latest requested clause text awaiting consultant review, and the
    # AI mediator's suggested revision of it - distinct from noc_clauses, which
    # holds the last accepted/signed text. Cleared once the consultant resolves
    # the pending request (approve or request changes).
    noc_pending_clauses = models.TextField(null=True, blank=True)
    noc_ai_suggestion = models.TextField(null=True, blank=True)
    reassign_requested = models.BooleanField(default=False)
    reassign_reason = models.TextField(null=True, blank=True)
    direct_chat_unlocked = models.BooleanField(default=False)
    status = models.CharField(max_length=50, choices=[('assigned', 'Assigned'), ('active', 'Active'), ('on_hold', 'On Hold'), ('completed', 'Completed'), ('cancelled', 'Cancelled')], default='active')
    payment_status = models.CharField(max_length=50, choices=[('unpaid', 'Unpaid'), ('partially_paid', 'Partially Paid'), ('paid', 'Paid')], default='unpaid')
    consultant_acceptance_status = models.CharField(max_length=50, choices=[('pending', 'Pending'), ('accepted', 'Accepted'), ('declined', 'Declined')], default='pending')
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

class Milestone(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    engagement = models.ForeignKey(Engagement, on_delete=models.CASCADE, related_name='milestones')
    name = models.CharField(max_length=255)
    due_date = models.DateField()
    status = models.CharField(max_length=50, choices=[('not_started', 'Not Started'), ('in_progress', 'In Progress'), ('completed', 'Completed'), ('overdue', 'Overdue')], default='not_started')
    owner = models.CharField(max_length=50, choices=[('client', 'Client'), ('consultant', 'Consultant'), ('both', 'Both')])
    notes = models.TextField(null=True, blank=True)
    attachment_url = models.URLField(max_length=500, null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

class Lead(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    submitted_by = models.ForeignKey(Consultant, on_delete=models.CASCADE, related_name='leads')
    organization_name = models.CharField(max_length=255)
    contact_email = models.EmailField()
    contact_phone = models.CharField(max_length=50, null=True, blank=True)
    domain = models.CharField(max_length=100)
    estimated_value = models.DecimalField(max_digits=12, decimal_places=2)
    engagement_type = models.CharField(max_length=50)
    description = models.TextField()
    source = models.CharField(max_length=100)
    pipeline_stage = models.CharField(max_length=50, choices=[('submitted', 'Submitted'), ('under_review', 'Under Review'), ('contacted', 'Contacted'), ('proposal_sent', 'Proposal Sent'), ('won', 'Won'), ('lost', 'Lost')], default='submitted')
    referral_bonus_amount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    referral_bonus_status = models.CharField(max_length=50, choices=[('not_applicable', 'Not Applicable'), ('pending', 'Pending'), ('approved', 'Approved'), ('paid', 'Paid')], default='not_applicable')
    submitted_at = models.DateTimeField(auto_now_add=True)

class Payout(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    consultant = models.ForeignKey(Consultant, on_delete=models.CASCADE, related_name='payouts')
    period_month = models.IntegerField()
    period_year = models.IntegerField()
    gross_earnings = models.DecimalField(max_digits=12, decimal_places=2)
    platform_fee_pct = models.DecimalField(max_digits=5, decimal_places=4)
    platform_fee_amount = models.DecimalField(max_digits=10, decimal_places=2)
    net_payout = models.DecimalField(max_digits=12, decimal_places=2)
    referral_bonus = models.DecimalField(max_digits=10, decimal_places=2)
    total_due = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(max_length=50, choices=[('pending', 'Pending'), ('approved', 'Approved'), ('paid', 'Paid')], default='pending')
    approved_by = models.UUIDField(null=True, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)

class EngagementQuote(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    engagement = models.ForeignKey(Engagement, on_delete=models.CASCADE, related_name='quotes')
    project_name = models.CharField(max_length=255, default="Project Quote")
    mvp_description = models.TextField(null=True, blank=True)
    timeline_weeks = models.IntegerField(default=1)
    pointers = models.TextField(null=True, blank=True)
    terms_and_conditions = models.TextField(null=True, blank=True)
    generated_pdf_url = models.URLField(max_length=500, null=True, blank=True)
    signed_pdf_url = models.URLField(max_length=500, null=True, blank=True)
    ai_recommended_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    ai_price_range_low = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    ai_price_range_high = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    ai_rationale = models.TextField(null=True, blank=True)
    ai_scope_of_work = models.TextField(null=True, blank=True)
    ai_confidence_score = models.FloatField(null=True, blank=True)
    ai_estimated_weeks = models.IntegerField(null=True, blank=True)
    final_price = models.DecimalField(max_digits=12, decimal_places=2)
    counter_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    negotiation_reason = models.TextField(null=True, blank=True)
    client_amendments = models.TextField(null=True, blank=True)
    ai_review_notes = models.TextField(null=True, blank=True)
    # Client's latest amendment request awaiting consultant review, and the AI
    # mediator's suggested resolution of it. The consultant accepts (optionally
    # editing further before resending) or rejects via resolve_amendment - the
    # AI's suggestion is never auto-applied. Cleared once resolved.
    pending_amendment_text = models.TextField(null=True, blank=True)
    pending_suggested_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    pending_suggested_timeline_weeks = models.IntegerField(null=True, blank=True)
    pending_suggested_pointers = models.TextField(null=True, blank=True)
    pending_amendment_explanation = models.TextField(null=True, blank=True)
    status = models.CharField(max_length=50, choices=[
        ('ai_verifying', 'AI Verifying'),
        ('ai_rejected', 'AI Rejected - Revision Required'),
        ('pending_admin', 'Pending Admin'),
        ('sent_to_client', 'Sent to Client'),
        ('revision_requested', 'Revision Requested'),
        ('accepted', 'Accepted'),
        ('negotiating', 'Negotiating'),
        ('archived', 'Archived')
    ], default='ai_verifying')
    created_at = models.DateTimeField(auto_now_add=True)
    sent_at = models.DateTimeField(null=True, blank=True)

class ClientPayment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    engagement = models.ForeignKey(Engagement, on_delete=models.CASCADE, related_name='payments')
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name='payments')
    quote = models.ForeignKey(EngagementQuote, on_delete=models.CASCADE, related_name='payments')
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=10, choices=[('INR', 'INR'), ('USD', 'USD'), ('EUR', 'EUR')])
    gateway = models.CharField(max_length=50)
    gateway_payment_id = models.CharField(max_length=255)
    installment_number = models.IntegerField(default=1)
    total_installments = models.IntegerField(default=1)
    platform_fee_pct = models.DecimalField(max_digits=5, decimal_places=4)
    platform_fee_amount = models.DecimalField(max_digits=10, decimal_places=2)
    consultant_payout_amount = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(max_length=50, choices=[('pending', 'Pending'), ('paid', 'Paid'), ('failed', 'Failed'), ('refunded', 'Refunded')], default='pending')
    paid_at = models.DateTimeField(null=True, blank=True)
    refunded_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

class ConsultantSubscription(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    consultant = models.ForeignKey(Consultant, on_delete=models.CASCADE, related_name='subscriptions')
    plan = models.CharField(max_length=50, choices=[('starter', 'Starter'), ('professional', 'Professional'), ('growth', 'Growth')])
    billing_cycle = models.CharField(max_length=50, choices=[('weekly', 'Weekly'), ('monthly', 'Monthly'), ('annual', 'Annual')])
    price_inr = models.DecimalField(max_digits=10, decimal_places=2)
    price_usd = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(max_length=50, choices=[('trial', 'Trial'), ('active', 'Active'), ('past_due', 'Past Due'), ('cancelled', 'Cancelled'), ('expired', 'Expired')])
    gateway = models.CharField(max_length=50)
    gateway_subscription_id = models.CharField(max_length=255)
    trial_ends_at = models.DateTimeField(null=True, blank=True)
    current_period_start = models.DateTimeField()
    current_period_end = models.DateTimeField()
    cancelled_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

class Message(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    engagement = models.ForeignKey(Engagement, on_delete=models.CASCADE, related_name='messages')
    sender_type = models.CharField(max_length=20, choices=[('client', 'Client'), ('consultant', 'Consultant'), ('system_ai', 'System AI Bot')])
    sender_id = models.UUIDField(null=True, blank=True) # ID of the Client or Consultant, null if system_ai
    text = models.TextField()
    is_read = models.BooleanField(default=False)
    is_ai_thread = models.BooleanField(default=False)
    # For AI-thread messages: whose private conversation with the AI mediator
    # this belongs to (the Client's or Consultant's id). The AI mediator is a
    # 1:1 line per party, not a shared group chat - the other party never
    # sees this unless a separate copy is created for them. Unused for direct
    # (non-AI) messages, which remain shared once unlocked.
    ai_thread_owner_id = models.UUIDField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"From {self.sender_type} in {self.engagement_id}"

class DisputeTicket(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    engagement = models.ForeignKey(Engagement, on_delete=models.CASCADE, related_name='disputes')
    created_by_type = models.CharField(max_length=20, choices=[('client', 'Client'), ('consultant', 'Consultant')])
    created_by_id = models.UUIDField()
    status = models.CharField(max_length=20, choices=[('open', 'Open'), ('escalated', 'Escalated to Admin'), ('resolved', 'Resolved')], default='open')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

class DisputeMessage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ticket = models.ForeignKey(DisputeTicket, on_delete=models.CASCADE, related_name='messages')
    sender_type = models.CharField(max_length=20, choices=[('client', 'Client'), ('consultant', 'Consultant'), ('system', 'System AI'), ('admin', 'Admin')])
    sender_id = models.UUIDField(null=True, blank=True)
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

class Notification(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recipient_type = models.CharField(max_length=20, choices=[('admin', 'Admin'), ('client', 'Client'), ('consultant', 'Consultant')], default='admin')
    # Which specific client/consultant this is for. Null for 'admin' -
    # those are broadcast to every admin viewer.
    recipient_id = models.UUIDField(null=True, blank=True)
    notif_type = models.CharField(max_length=50)
    message = models.TextField()
    engagement = models.ForeignKey(Engagement, null=True, blank=True, on_delete=models.SET_NULL, related_name='notifications')
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"[{self.recipient_type}] {self.notif_type}"
