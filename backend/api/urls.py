from django.urls import path
from . import views

urlpatterns = [
    path('quotes/generate/', views.generate_quote, name='generate_quote'),
    path('onboarding/suggest-scope/', views.suggest_onboarding_scope, name='suggest_onboarding_scope'),
    path('auth/login/', views.client_login, name='client_login'),
    path('auth/check-email/', views.check_email, name='check_email'),
    path('advisory/chat/', views.advisory_chat, name='advisory_chat'),
    path('client/<uuid:client_id>/overview/', views.client_overview, name='client_overview'),
    path('client/<uuid:client_id>/quotes/', views.client_quotes, name='client_quotes'),
    path('client/<uuid:client_id>/engagements/', views.client_engagements, name='client_engagements'),
    path('client/<uuid:client_id>/payments/', views.client_payments, name='client_payments'),
    path('payments/process/', views.process_payment, name='process_payment'),
    path('consultant/register/', views.consultant_register, name='consultant_register'),
    path('consultant/login/', views.consultant_login, name='consultant_login'),
    path('consultant/<uuid:consultant_id>/dashboard/', views.consultant_dashboard, name='consultant_dashboard'),
    path('consultant/<uuid:consultant_id>/clients/', views.consultant_clients, name='consultant_clients'),
    path('consultant/<uuid:consultant_id>/assigned-leads/', views.consultant_assigned_leads, name='consultant_assigned_leads'),
    path('consultant/<uuid:consultant_id>/earnings/', views.consultant_earnings, name='consultant_earnings'),
    path('consultant/<uuid:consultant_id>/referrals/', views.consultant_referrals, name='consultant_referrals'),
    path('consultant/profile/<uuid:consultant_id>/', views.consultant_profile, name='consultant_profile'),
    path('consultant/leads/respond/', views.consultant_respond_lead, name='consultant_respond_lead'),
    path('consultant/leads/negotiate/', views.consultant_negotiate_lead, name='consultant_negotiate_lead'),
    path('engagements/create/', views.create_engagement, name='create_engagement'),
    path('engagement/<uuid:engagement_id>/', views.engagement_detail, name='engagement_detail'),
    path('engagements/<uuid:engagement_id>/messages/', views.get_messages, name='get_messages'),
    path('engagements/<uuid:engagement_id>/messages/send/', views.send_message, name='send_message'),
    path('engagements/<uuid:engagement_id>/messages/ai_chat/', views.ai_chat_message, name='ai_chat_message'),
    
    # Quotes workflow
    path('quotes/ai_price/', views.ai_price_quote, name='ai_price_quote'),
    path('quotes/<uuid:quote_id>/finalize/', views.finalize_engagement_quote, name='finalize_engagement_quote'),
    path('quotes/<uuid:quote_id>/accept/', views.accept_quote, name='accept_quote'),
    path('quotes/<uuid:quote_id>/reject/', views.reject_quote, name='reject_quote'),
    path('quotes/<uuid:quote_id>/request_amendment/', views.request_quote_amendment, name='request_quote_amendment'),
    path('quotes/<uuid:quote_id>/resolve_amendment/', views.resolve_amendment, name='resolve_amendment'),

    # Signatures
    path('client/<uuid:client_id>/signature/upload/', views.upload_client_signature, name='upload_client_signature'),
    path('consultant/<uuid:consultant_id>/signature/upload/', views.upload_consultant_signature, name='upload_consultant_signature'),

    # NOC workflow
    path('engagements/<uuid:engagement_id>/noc/generate/', views.generate_noc, name='generate_noc'),
    path('engagements/<uuid:engagement_id>/noc/consultant_review/', views.consultant_review_noc, name='consultant_review_noc'),

    # Reassignment
    path('engagements/<uuid:engagement_id>/request_reassignment/', views.request_reassignment, name='request_reassignment'),

    # Superadmin Routes
    path('admin/login/', views.admin_login, name='admin_login'),
    path('admin/stats/', views.admin_dashboard_stats, name='admin_stats'),
    path('admin/projects/unassigned/', views.admin_list_unassigned_engagements, name='admin_unassigned'),
    path('admin/projects/all/', views.admin_list_all_engagements, name='admin_all_projects'),
    path('admin/projects/assign/', views.admin_assign_consultant, name='admin_assign_consultant'),
    path('admin/leads/', views.admin_list_leads, name='admin_leads'),
    path('admin/leads/update/', views.admin_update_lead_status, name='admin_update_lead_status'),
    path('admin/consultants/', views.admin_list_consultants, name='admin_consultants'),
    path('admin/payments/', views.admin_list_payments, name='admin_payments'),
    path('admin/clients/', views.admin_list_clients, name='admin_clients'),
    path('admin/notifications/', views.admin_list_notifications, name='admin_list_notifications'),

    # Notifications (client/consultant lists; a single shared mark-read endpoint)
    path('client/<uuid:client_id>/notifications/', views.client_list_notifications, name='client_list_notifications'),
    path('consultant/<uuid:consultant_id>/notifications/', views.consultant_list_notifications, name='consultant_list_notifications'),
    path('notifications/<uuid:notification_id>/read/', views.mark_notification_read, name='mark_notification_read'),

    # New features
    path('consultant/<uuid:consultant_id>/upload_resume/', views.upload_resume, name='upload_resume'),
    path('consultant/<uuid:consultant_id>/upload_kyc/', views.upload_kyc_document, name='upload_kyc'),
    path('admin/review_kyc/', views.admin_review_kyc, name='admin_review_kyc'),
    path('ai_mediator/resolve/', views.ai_mediator_resolve, name='ai_mediator_resolve'),
    
    # Conversational AI Mediator
    path('ai_mediator/get_or_create/', views.get_or_create_dispute, name='get_or_create_dispute'),
    path('ai_mediator/send_message/', views.send_dispute_message, name='send_dispute_message'),
    path('ai_mediator/escalate/', views.escalate_dispute, name='escalate_dispute'),
    path('admin/disputes/', views.admin_list_disputes, name='admin_list_disputes'),
    path('admin/disputes/reply/', views.admin_reply_dispute, name='admin_reply_dispute'),
]
