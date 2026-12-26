import os
import json
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework import status
from django.core.exceptions import ValidationError
from django.db.models import OuterRef, Subquery
from django.utils import timezone
from groq import Groq
from .models import Client, Engagement, EngagementQuote, ClientPayment, Consultant, Message, Lead, Payout, Notification
from .auth import (
    IsAdmin, IsClient, IsClientOrConsultant, IsConsultant, IsSignedIn, LoginAccountThrottle, LoginIPThrottle,
    file_url, issue_token, own_engagements, own_quotes, sign_message_links, signed_media_url,
)
from .ai_service import AI_MODEL_LARGE, AI_MODEL_SMALL, match_consultant_to_engagement

# gpt-oss models reason before answering, and those reasoning tokens count toward the
# token limit, so reserve room for them on top of the answer length each caller asks for.
REASONING_TOKEN_BUDGET = 1024

def _keyword_overlap_match(engagement, consultants):
    """
    Deterministic fallback matcher - plain tag intersection between the
    project's domain/scope and each consultant's expertise list. Used only
    when the AI matcher is unavailable or unconfident, so a new project
    still gets assigned to *someone* rather than sitting unassigned because
    the AI service happened to be down.
    """
    best_match = None
    max_overlap = 0

    requirements = set()
    if engagement.domain:
        requirements.add(engagement.domain.lower().strip())
    if engagement.scope:
        for s in engagement.scope:
            requirements.add(s.lower().strip())

    # Fallback: use client's global domain tags if engagement specific ones are sparse
    if not requirements and engagement.client.domain_tags:
        for tag in engagement.client.domain_tags:
            requirements.add(tag.lower().strip())

    for consultant in consultants:
        consultant_expertise = set(tag.lower().strip() for tag in (consultant.domain_expertise or []))
        overlap = len(requirements.intersection(consultant_expertise))

        if overlap > max_overlap:
            best_match = consultant
            max_overlap = overlap

    # If no expertise overlap but requirements were empty, just pick any available
    if not best_match and consultants and not requirements:
        best_match = consultants[0]

    if best_match:
        return best_match, f"Matched based on shared expertise ({max_overlap} overlapping fields)."
    return None, None


def auto_assign_consultant_to_engagement(engagement):
    """
    Finds the best available consultant for a new project. Uses the AI
    matcher to semantically compare the project's domain/scope/description
    against every available consultant's expertise/bio - e.g. a "Private
    Equity" project auto-assigns to a consultant listing "Private Equity"
    (or a close synonym) in their expertise, not just an exact tag string
    match. Falls back to a deterministic keyword-overlap match if the AI
    call fails, returns no confident match, or the API key isn't configured.
    """
    available_consultants = list(Consultant.objects.filter(availability_status='available'))
    if not available_consultants:
        return None, None

    best_match = None
    rationale = None

    ai_result = match_consultant_to_engagement(engagement, available_consultants)
    if ai_result and ai_result.get('consultant_id'):
        best_match = next(
            (c for c in available_consultants if str(c.id) == str(ai_result['consultant_id'])),
            None
        )
        if best_match:
            rationale = ai_result.get('rationale') or "Matched by AI on relevant expertise."

    if not best_match:
        best_match, rationale = _keyword_overlap_match(engagement, available_consultants)

    if best_match:
        engagement.consultant = best_match
        engagement.consultant_acceptance_status = 'pending'
        engagement.save()

        # Update client record for global visibility
        client = engagement.client
        client.assigned_consultant_id = best_match.id
        client.assignment_status = 'assigned'
        client.save()

        return best_match, rationale

    return None, None

def call_groq_api(messages, preferred_model=AI_MODEL_SMALL, fallback_model=AI_MODEL_LARGE, response_format=None, max_tokens=2048):
    """
    Helper to call Groq API with automatic fallback to a secondary model.
    """
    api_key = os.environ.get("GROQ_API_KEY")
    if not api_key:
        raise Exception("GROQ_API_KEY not found in environment variables.")

    client = Groq(api_key=api_key)

    def complete(model):
        completion = client.chat.completions.create(
            model=model,
            messages=messages,
            temperature=0.3 if response_format else 0.7,
            max_tokens=max_tokens + REASONING_TOKEN_BUDGET,
            reasoning_effort="low",
            response_format=response_format
        )
        return completion.choices[0].message.content

    try:
        return complete(preferred_model)
    except Exception as e:
        print(f"Groq Primary Model ({preferred_model}) Error: {str(e)}")
        print(f"Attempting fallback to {fallback_model}...")
        return complete(fallback_model)

def generate_pricing_prompt(engagement, engagement_type=None):
    scope_count = len(engagement.scope) if engagement.scope else 0
    industries = ', '.join(engagement.client.domain_tags) if engagement.client.domain_tags else 'Not specified'
    services = ', '.join(engagement.scope) if engagement.scope else 'Not specified'

    return f"""
You are CONSSOR's engagement pricing specialist. Analyze this consulting engagement request and provide a precise pricing recommendation.

CLIENT PROFILE:
- Organisation: {engagement.client.organization_name or 'Individual'}
- Contact: {engagement.client.contact_name}
- Email: {engagement.client.email}
- Phone: {engagement.client.phone}
- Country: {engagement.client.country}

ENGAGEMENT DETAILS:
- Title: {engagement.title}
- Industry Verticals: {industries}
- Services Requested: {services} ({scope_count} service{'s' if scope_count != 1 else ''})
- Project Stage: {engagement.stage}
- Engagement Type: {engagement_type or 'Not specified'}
- Project Summary: "{engagement.description or 'Not provided'}"
- Key Task / Objective: "{engagement.task or 'Not provided'}"

PRICING METHODOLOGY:
1. Industry complexity premium: Financial Services / Healthcare / M&A = 1.5–2.5x base; Tech / Energy = 1.2x; Retail / Agriculture = 1.0x
2. Multi-scope multiplier: 2 services = +30%, 3+ services = +50% above base
3. Project stage multiplier: Ideation = 1.0x, Validation = 1.2x, Growth = 1.5x, M&A / Transaction = 2.5x
4. Engagement type: Retainer = sustained delivery, add +20% to base; One-time = fixed scope pricing
5. Geographic cost index: India / Turkey / SE Asia = 0.7x; MENA / LATAM = 0.85x; US / UK / Europe / ANZ = 1.0x
6. Budget alignment: calibrate final recommendation within or just above the stated budget range where feasible

OUTPUT REQUIRED (respond ONLY with valid JSON, no markdown):
{{
  "recommended_price_usd": <number>,
  "price_range_low": <number>,
  "price_range_high": <number>,
  "pricing_rationale": "<2-3 sentence explanation referencing the client's specific industry, scope, geography, and project stage>",
  "ai_scope_of_work": "<detailed breakdown of what Conssor understood about the project, the core challenges, and exactly how Conssor's vetted experts and governance will ensure success. This should be 3-5 lines maximum.>",
  "estimated_duration_weeks": <number>,
  "confidence_score": <0.0-1.0>
}}
"""

def trigger_ai_quote(engagement, engagement_type=None):
    """
    Triggers the AI pricing engine to generate a quote for a specific engagement.
    """
    try:
        content = call_groq_api(
            messages=[{"role": "user", "content": generate_pricing_prompt(engagement, engagement_type=engagement_type)}],
            preferred_model=AI_MODEL_LARGE,
            fallback_model=AI_MODEL_SMALL,
            response_format={"type": "json_object"}
        )
        pricing = json.loads(content)
        
        quote = EngagementQuote.objects.create(
            engagement=engagement,
            ai_recommended_price=pricing.get('recommended_price_usd', 0),
            ai_price_range_low=pricing.get('price_range_low', 0),
            ai_price_range_high=pricing.get('price_range_high', 0),
            ai_rationale=pricing.get('pricing_rationale', ''),
            ai_scope_of_work=pricing.get('ai_scope_of_work', ''),
            ai_confidence_score=pricing.get('confidence_score', 0.5),
            ai_estimated_weeks=pricing.get('estimated_duration_weeks', 4),
            final_price=pricing.get('recommended_price_usd', 0),
            status='pending_admin'
        )
        return quote
    except Exception as e:
        print(f"AI Quote Generation Failed for Engagement {engagement.id}: {str(e)}")
        return None


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([LoginIPThrottle, LoginAccountThrottle])
def client_login(request):
    email = request.data.get('email', '').strip().lower()
    password = request.data.get('password', '')
    if not email or not password:
        return Response({"error": "Email and password are required."}, status=status.HTTP_400_BAD_REQUEST)

    from django.contrib.auth import authenticate
    user = authenticate(username=email, password=password)
    if not user:
        return Response({"error": "Invalid email or password."}, status=status.HTTP_401_UNAUTHORIZED)

    client = Client.objects.filter(user=user).first()
    if not client:
        return Response({"error": "This is not a client account."}, status=status.HTTP_403_FORBIDDEN)

    return Response({
        "success": True,
        "token": issue_token(user, 'client'),
        "user": {
            "email": user.email,
            "name": user.first_name,
            "client_id": str(client.id),
            "organization": client.organization_name,
        },
    })

@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([LoginIPThrottle, LoginAccountThrottle])
def consultant_login(request):
    email = request.data.get('email', '').strip().lower()
    password = request.data.get('password', '')
    if not email or not password:
        return Response({"error": "Email and password are required."}, status=status.HTTP_400_BAD_REQUEST)

    from django.contrib.auth import authenticate
    user = authenticate(username=email, password=password)
    if not user:
        return Response({"error": "Invalid email or password."}, status=status.HTTP_401_UNAUTHORIZED)

    try:
        consultant = Consultant.objects.get(user=user)
        consultant_data = {
            "email": user.email,
            "name": consultant.full_name,
            "consultant_id": str(consultant.id),
        }
        return Response({"success": True, "token": issue_token(user, 'consultant'), "user": consultant_data})
    except Consultant.DoesNotExist:
        return Response({"error": "Consultant profile not found for this user."}, status=status.HTTP_404_NOT_FOUND)

@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([LoginIPThrottle, LoginAccountThrottle])
def admin_login(request):
    identifier = request.data.get('email', '').strip()
    password = request.data.get('password', '')
    if not identifier or not password:
        return Response({"error": "Email and password are required."}, status=status.HTTP_400_BAD_REQUEST)

    from django.contrib.auth import authenticate
    from django.contrib.auth.models import User
    # Accept either the username or the email address of the account
    match = User.objects.filter(email__iexact=identifier, is_staff=True).first()
    user = authenticate(username=match.username if match else identifier, password=password)
    if not user:
        return Response({"error": "Invalid email or password."}, status=status.HTTP_401_UNAUTHORIZED)
    if not user.is_staff:
        return Response({"error": "This account does not have admin access."}, status=status.HTTP_403_FORBIDDEN)

    return Response({
        "success": True,
        "token": issue_token(user, 'admin'),
        "user": {"email": user.email, "name": user.get_full_name() or user.username},
    })

@api_view(['POST'])
@permission_classes([AllowAny])
def consultant_register(request):
    data = request.data
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    full_name = data.get('full_name', '')
    linkedin_url = data.get('linkedin', '')

    if not email or not password or not full_name:
        return Response({"error": "Email, password and full name are required."}, status=status.HTTP_400_BAD_REQUEST)

    from django.contrib.auth.models import User
    if User.objects.filter(email=email).exists():
        return Response({"error": "Email already registered."}, status=status.HTTP_400_BAD_REQUEST)

    user = User.objects.create_user(
        username=email,
        email=email,
        password=password,
        first_name=full_name.split(' ')[0] if ' ' in full_name else full_name
    )

    consultant = Consultant.objects.create(
        user=user,
        full_name=full_name,
        email=email,
        linkedin_url=linkedin_url
    )

    return Response({
        "success": True,
        "message": "Consultant application submitted successfully.",
        "consultant_id": str(consultant.id)
    })

@api_view(['POST'])
@permission_classes([AllowAny])
def check_email(request):
    email = request.data.get('email', '').strip().lower()
    if not email:
        return Response({"exists": False})
    from django.contrib.auth.models import User
    exists = User.objects.filter(email__iexact=email).exists()
    return Response({"exists": exists})

@api_view(['POST'])
@permission_classes([AllowAny])
def generate_quote(request):
    try:
        data = request.data
        
        # Validation
        project_summary = data.get('project_summary', '').strip()
        if not project_summary or len(project_summary.split()) < 20:
            return Response({"error": "Project summary is required and must be at least 20 words."}, status=status.HTTP_400_BAD_REQUEST)

        # 1. Create the Client
        client_email = (data.get('email') or f"temp_{timezone.now().timestamp()}@example.com").strip().lower()
        org_name = data.get('organization_name') or 'Individual Client'

        # This form is public, so it must never change an account that already exists
        from django.contrib.auth.models import User
        if (User.objects.filter(email__iexact=client_email).exists()
                or User.objects.filter(username__iexact=client_email).exists()
                or Client.objects.filter(email__iexact=client_email).exists()):
            return Response({"error": "This email is already registered. Please sign in instead."}, status=status.HTTP_409_CONFLICT)
        
        client = Client.objects.create(
            email=client_email,
            organization_name=org_name,
            contact_name=data.get('full_name', 'Unknown'),
            phone=data.get('phone', ''),
            country=data.get('country', ''),
            domain_tags=data.get('domain_tags', []),
            engagement_scope=data.get('engagement_scope', []),
            project_stage=data.get('project_stage', ''),
            project_summary=data.get('project_summary', ''),
            project_name=data.get('project_name', '')
        )
        
        # 2. Create Engagement stub (wait for consultant assignment)
        engagement = Engagement.objects.create(
            client=client,
            consultant_id=None, # System will assign later
            title=(data.get('project_name') or '').strip()[:255] or "Initial Engagement",
            description=data.get('project_summary', ''),
            task=data.get('task', ''),
            scope=data.get('engagement_scope', []),
            stage=data.get('project_stage', ''),
            status='active',
            start_date=timezone.now().date()
        )

        assigned_consultant, match_rationale = auto_assign_consultant_to_engagement(engagement)

        # 4. Handle Registration if password provided
        password = data.get('password')
        if password:
            client.user = User.objects.create_user(
                username=client.email,
                email=client.email,
                password=password,
                first_name=client.contact_name.split(' ')[0] if ' ' in client.contact_name else client.contact_name
            )
            client.save()
        
        return Response({
            "message": "Enquiry submitted and client registered successfully." if password else "Enquiry submitted successfully.",
            "engagement_id": str(engagement.id),
            "assigned_consultant_id": str(assigned_consultant.id) if assigned_consultant else None,
            "assigned_consultant_name": assigned_consultant.full_name if assigned_consultant else None,
            "assignment_rationale": match_rationale
        })

    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

CONSSOR_SYSTEM_PROMPT = (
    "You are the Conssor enquiry assistant. Conssor is a premium consulting marketplace that connects "
    "organisations with vetted domain experts across 16+ global industry verticals (Finance, Healthcare, "
    "Energy, Tech, M&A, and more). Services include Strategy & Advisory, Digital Transformation, Financial Advisory, "
    "Technical Architecture, M&A Due Diligence, Market Research, and Operations Consulting.\n\n"
    "HOW IT WORKS:\n"
    "- The client describes their project and creates an account. We match the project with an available consultant whose expertise fits.\n"
    "- The consultant sends a written quote with the scope, timeline and one price for the whole project. AI suggests a fair price to the "
    "consultant, but the consultant sets it. The client can accept, ask for a change or decline, and pays nothing before signing.\n"
    "- Milestones, documents, payments and messages are in the client's account.\n"
    "- If there is a problem, an AI mediator helps first and the client can escalate to our team or ask for a different consultant.\n\n"
    "RULES:\n"
    "- Use only the facts above. Never invent rates, fees, discounts, guarantees or timings; if you don't know, say so.\n"
    "- Answer ONLY questions about Conssor, its services, industries, or how it helps clients.\n"
    "- If asked anything unrelated, politely say you can only help with Conssor enquiries.\n"
    "- Keep every reply under 60 words. Be direct and helpful.\n"
    "- Do not collect personal data, run any onboarding protocol, or ask for names/emails/phone numbers.\n"
    "- If the user wants to get started or hire a consultant, tell them to choose Start Journey on this page."
)

@api_view(['POST'])
@permission_classes([AllowAny])
def advisory_chat(request):
    messages = request.data.get('messages', [])

    api_key = os.environ.get("GROQ_API_KEY")
    if not api_key:
        return Response({"error": "GROQ_API_KEY not configured."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    chat_context = [{"role": "system", "content": CONSSOR_SYSTEM_PROMPT}] + messages[-8:]

    try:
        bot_response = call_groq_api(
            messages=chat_context,
            preferred_model=AI_MODEL_SMALL,
            fallback_model=AI_MODEL_LARGE,
            max_tokens=120,
        )
        return Response({"message": bot_response})
    except Exception as e:
        return Response({"error": f"AI service unavailable: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
@permission_classes([IsClient])
def client_overview(_request, client_id):
    try:
        client = Client.objects.get(id=client_id)
    except Client.DoesNotExist:
        return Response({"error": "Client not found."}, status=status.HTTP_404_NOT_FOUND)

    from django.db.models import Sum
    engagements = Engagement.objects.filter(client=client)
    quotes = EngagementQuote.objects.filter(engagement__client=client)
    # Actual spend (paid)
    total_spend = ClientPayment.objects.filter(client=client, status='paid').aggregate(t=Sum('amount'))['t'] or 0
    
    # Total commitment (sum of latest accepted/sent quote final prices per engagement)
    latest_quote_price = EngagementQuote.objects.filter(
        engagement=OuterRef('pk')
    ).order_by('-created_at').values('final_price')[:1]
    
    total_commitment = engagements.annotate(
        lp=Subquery(latest_quote_price)
    ).aggregate(t=Sum('lp'))['t'] or 0

    return Response({
        "client": {
            "id": str(client.id),
            "organization_name": client.organization_name,
            "contact_name": client.contact_name,
            "email": client.email,
            "country": client.country,
            "domain_tags": client.domain_tags,
            "engagement_scope": client.engagement_scope,
            "project_stage": client.project_stage,
            "assignment_status": client.assignment_status,
            "onboarded_at": str(client.onboarded_at),
            "signature_image": file_url(client.signature_image),
        },
        "stats": {
            "active_engagements": engagements.filter(status='active').count(),
            "total_engagements": engagements.count(),
            "pending_quotes": quotes.filter(status__in=['pending_admin', 'sent_to_client']).count(),
            "total_spend_usd": float(total_spend),
            "total_commitment_usd": float(total_commitment),
            "total_budget": float(total_commitment),
        }
    })


@api_view(['GET'])
@permission_classes([IsClient])
def client_quotes(_request, client_id):
    try:
        client = Client.objects.get(id=client_id)
    except Client.DoesNotExist:
        return Response({"error": "Client not found."}, status=status.HTTP_404_NOT_FOUND)

    quotes = EngagementQuote.objects.filter(
        engagement__client=client
    ).select_related('engagement').order_by('-created_at')

    return Response({
        "client": {
            "organization_name": client.organization_name,
            "contact_name": client.contact_name,
            "email": client.email,
            "phone": client.phone,
            "country": client.country,
            "domain_tags": client.domain_tags,
            "engagement_scope": client.engagement_scope,
            "project_stage": client.project_stage,
            "project_summary": client.project_summary,
        },
        "quotes": [{
            "id": str(q.id),
            "title": q.engagement.title,
            "scope": q.engagement.scope,
            "stage": q.engagement.stage,
            "ai_recommended_price": float(q.ai_recommended_price) if q.ai_recommended_price is not None else 0,
            "ai_price_range_low": float(q.ai_price_range_low) if q.ai_price_range_low is not None else 0,
            "ai_price_range_high": float(q.ai_price_range_high) if q.ai_price_range_high is not None else 0,
            "ai_rationale": q.ai_rationale,
            "ai_scope_of_work": q.ai_scope_of_work,
            "ai_confidence_score": float(q.ai_confidence_score) if q.ai_confidence_score is not None else 0,
            "ai_estimated_weeks": q.ai_estimated_weeks,
            "final_price": float(q.final_price) if q.final_price is not None else 0,
            "status": q.status,
            "created_at": str(q.created_at),
            "generated_pdf_url": signed_media_url(q.generated_pdf_url),
            "signed_pdf_url": signed_media_url(q.signed_pdf_url),
            "client_amendments": q.client_amendments,
            "ai_review_notes": q.ai_review_notes,
            "negotiation_reason": q.negotiation_reason,
        } for q in quotes],
    })


@api_view(['GET'])
@permission_classes([IsClient])
def client_engagements(_request, client_id):
    try:
        client = Client.objects.get(id=client_id)
    except Client.DoesNotExist:
        return Response({"error": "Client not found."}, status=status.HTTP_404_NOT_FOUND)

    engagements = Engagement.objects.filter(client=client).prefetch_related('milestones', 'quotes').select_related('consultant').order_by('-start_date')

    data = []
    for e in engagements:
        consultant_info = None
        if e.consultant:
            c = e.consultant
            consultant_info = {
                "full_name": c.full_name,
                "email": c.email,
                "bio": c.bio,
                "years_experience": c.years_experience,
                "domain_expertise": c.domain_expertise,
                "rating": c.rating,
                "linkedin_url": c.linkedin_url,
            }
            
        # Financial stats
        try:
            quote = EngagementQuote.objects.filter(engagement=e).latest('created_at')
            total_price = float(quote.final_price)
        except EngagementQuote.DoesNotExist:
            total_price = 0
            
        payments = ClientPayment.objects.filter(engagement=e, status='paid')
        paid_amount = sum(float(p.amount) for p in payments)
        first_p = payments.first()
        
        data.append({
            "id": str(e.id),
            "scope": e.scope,
            "domain": e.domain,
            "stage": e.stage,
            "status": e.status,
            "payment_status": e.payment_status,
            "direct_chat_unlocked": e.direct_chat_unlocked,
            "noc_requested": e.noc_requested,
            "noc_status": e.noc_status,
            "noc_document_url": signed_media_url(e.noc_document_url),
            "noc_pending_clauses": e.noc_pending_clauses,
            "noc_ai_suggestion": e.noc_ai_suggestion,
            "reassign_requested": e.reassign_requested,
            "financials": {
                "total_price": total_price,
                "paid_amount": paid_amount,
                "remaining_amount": total_price - paid_amount,
                "paid_count": payments.count(),
                "total_parts": first_p.total_installments if first_p else 1,
            },
            "start_date": str(e.start_date),
            "end_date": str(e.end_date) if e.end_date else None,
            "consultant": consultant_info,
            "milestones": [{
                "id": str(m.id),
                "name": m.name,
                "due_date": str(m.due_date),
                "status": m.status,
                "owner": m.owner,
                "notes": m.notes,
            } for m in e.milestones.all().order_by('due_date')],
            "title": e.title,
            "description": e.description,
            "task": e.task,
            "quotes": [{
                "id": str(q.id),
                "project_name": q.project_name,
                "ai_recommended_price": float(q.ai_recommended_price) if q.ai_recommended_price is not None else 0,
                "ai_scope_of_work": q.ai_scope_of_work,
                "ai_rationale": q.ai_rationale,
                "ai_estimated_weeks": q.ai_estimated_weeks,
                "final_price": float(q.final_price) if q.final_price is not None else 0,
                "timeline_weeks": q.timeline_weeks,
                "pointers": q.pointers,
                "terms_and_conditions": q.terms_and_conditions,
                "status": q.status,
                "created_at": str(q.created_at),
                "generated_pdf_url": signed_media_url(q.generated_pdf_url),
                "signed_pdf_url": signed_media_url(q.signed_pdf_url),
                "pending_amendment_text": q.pending_amendment_text,
                "pending_suggested_price": float(q.pending_suggested_price) if q.pending_suggested_price is not None else None,
                "pending_suggested_timeline_weeks": q.pending_suggested_timeline_weeks,
                "pending_suggested_pointers": q.pending_suggested_pointers,
                "pending_amendment_explanation": q.pending_amendment_explanation,
            } for q in e.quotes.all().order_by('-created_at')],
        })

    return Response({"engagements": data})


@api_view(['GET'])
@permission_classes([IsSignedIn])
def engagement_detail(request, engagement_id):
    try:
        e = own_engagements(request).select_related('consultant', 'client').prefetch_related('milestones', 'quotes').get(id=engagement_id)
    except (Engagement.DoesNotExist, ValueError):
        return Response({"error": "Engagement not found."}, status=status.HTTP_404_NOT_FOUND)

    consultant_info = None
    if e.consultant:
        c = e.consultant
        consultant_info = {
            "full_name": c.full_name,
            "email": c.email,
            "bio": c.bio,
            "years_experience": c.years_experience,
            "domain_expertise": c.domain_expertise,
            "rating": c.rating,
            "linkedin_url": c.linkedin_url,
        }

    return Response({
        "engagement": {
            "id": str(e.id),
            "scope": e.scope,
            "domain": e.domain,
            "stage": e.stage,
            "status": e.status,
            "payment_status": e.payment_status,
            "direct_chat_unlocked": e.direct_chat_unlocked,
            "noc_requested": e.noc_requested,
            "noc_clauses": e.noc_clauses,
            "noc_document_url": signed_media_url(e.noc_document_url),
            "noc_status": e.noc_status,
            "reassign_requested": e.reassign_requested,
            "start_date": str(e.start_date),
            "end_date": str(e.end_date) if e.end_date else None,
            "consultant": consultant_info,
            "client": {
                "id": str(e.client.id),
                "organization_name": e.client.organization_name,
                "project_summary": e.client.project_summary,
                "domain_tags": e.client.domain_tags,
                "signature_image": file_url(e.client.signature_image),
            },
            "milestones": [{
                "id": str(m.id),
                "name": m.name,
                "due_date": str(m.due_date),
                "status": m.status,
                "owner": m.owner,
                "notes": m.notes,
            } for m in e.milestones.all().order_by('due_date')],
            "title": e.title,
            "description": e.description,
            "task": e.task,
            "quotes": [{
                "id": str(q.id),
                "ai_recommended_price": float(q.ai_recommended_price) if q.ai_recommended_price is not None else 0,
                "ai_price_range_low": float(q.ai_price_range_low) if q.ai_price_range_low is not None else 0,
                "ai_price_range_high": float(q.ai_price_range_high) if q.ai_price_range_high is not None else 0,
                "ai_rationale": q.ai_rationale,
                "ai_scope_of_work": q.ai_scope_of_work,
                "ai_confidence_score": float(q.ai_confidence_score) if q.ai_confidence_score is not None else 0,
                "ai_estimated_weeks": q.ai_estimated_weeks,
                "final_price": float(q.final_price) if q.final_price is not None else 0,
                "status": q.status,
                "created_at": str(q.created_at),
                "generated_pdf_url": signed_media_url(q.generated_pdf_url),
                "signed_pdf_url": signed_media_url(q.signed_pdf_url),
                "client_amendments": q.client_amendments,
                "ai_review_notes": q.ai_review_notes,
            } for q in e.quotes.all().order_by('-created_at')],
        }
    })


@api_view(['POST'])
@permission_classes([IsClient])
def process_payment(request):
    engagement_id = request.data.get('engagement_id')
    installments = int(request.data.get('installments', 1))
    action = request.data.get('action', 'initial') # initial, next, settle
    
    try:
        engagement = own_engagements(request).get(id=engagement_id)
        quote = EngagementQuote.objects.filter(engagement=engagement).latest('created_at')
    except (Engagement.DoesNotExist, EngagementQuote.DoesNotExist):
        return Response({"error": "Engagement or active quote not found."}, status=status.HTTP_404_NOT_FOUND)

    total_amount = float(quote.final_price)
    
    # Calculate how many installments exist
    existing_payments = ClientPayment.objects.filter(engagement=engagement, status='paid').count()
    
    if action == 'initial':
        installment_amount = total_amount / installments
        current_installment = 1
        total_parts = installments
    elif action == 'next':
        # Find the installment setup from the first payment
        first_payment = ClientPayment.objects.filter(engagement=engagement, status='paid').first()
        if not first_payment:
            return Response({"error": "No initial payment found."}, status=status.HTTP_400_BAD_REQUEST)
        total_parts = first_payment.total_installments
        installment_amount = total_amount / total_parts
        current_installment = existing_payments + 1
    elif action == 'settle':
        first_payment = ClientPayment.objects.filter(engagement=engagement, status='paid').first()
        if not first_payment:
            return Response({"error": "No initial payment found."}, status=status.HTTP_400_BAD_REQUEST)
        total_parts = first_payment.total_installments
        already_paid = (total_amount / total_parts) * existing_payments
        installment_amount = total_amount - already_paid
        current_installment = total_parts # Mark as reaching the end
    else:
        return Response({"error": "Invalid action."}, status=status.HTTP_400_BAD_REQUEST)

    import uuid
    payment = ClientPayment.objects.create(
        engagement=engagement,
        client=engagement.client,
        quote=quote,
        amount=installment_amount,
        currency='USD',
        gateway='Simulation',
        gateway_payment_id=f"SIM_{uuid.uuid4().hex[:10]}",
        installment_number=current_installment,
        total_installments=total_parts if action != 'settle' else first_payment.total_installments,
        platform_fee_pct=0.12,
        platform_fee_amount=installment_amount * 0.12,
        consultant_payout_amount=installment_amount * 0.88,
        status='paid',
        paid_at=timezone.now()
    )
    
    # Final status update
    total_paid_count = ClientPayment.objects.filter(engagement=engagement, status='paid').count()
    first_p = ClientPayment.objects.filter(engagement=engagement, status='paid').first()
    
    if action == 'settle' or (first_p and total_paid_count >= first_p.total_installments):
        engagement.payment_status = 'paid'
    else:
        engagement.payment_status = 'partially_paid'
    
    engagement.save()
    
    return Response({
        "success": True,
        "message": f"Payment of ${installment_amount:,.2f} processed. Current status: {engagement.payment_status}",
        "payment_status": engagement.payment_status
    })


@api_view(['GET'])
@permission_classes([IsClient])
def client_payments(_request, client_id):
    try:
        client = Client.objects.get(id=client_id)
    except Client.DoesNotExist:
        return Response({"error": "Client not found."}, status=status.HTTP_404_NOT_FOUND)

    payments = ClientPayment.objects.filter(client=client).select_related('engagement', 'quote').order_by('-paid_at')

    return Response({
        "payments": [{
            "id": str(p.id),
            "engagement_title": p.engagement.title,
            "engagement_scope": p.engagement.scope,
            "amount": float(p.amount),
            "currency": p.currency,
            "installment": f"{p.installment_number}/{p.total_installments}",
            "status": p.status,
            "paid_at": p.paid_at.strftime("%Y-%m-%d %H:%M") if p.paid_at else None,
            "gateway_payment_id": p.gateway_payment_id,
        } for p in payments]
    })


@api_view(['GET'])
@permission_classes([IsConsultant])
def consultant_dashboard(_request, consultant_id):
    try:
        consultant = Consultant.objects.get(id=consultant_id)
    except Consultant.DoesNotExist:
        return Response({"error": "Consultant not found."}, status=status.HTTP_404_NOT_FOUND)

    from django.db.models import Sum
    active_engagements = Engagement.objects.filter(consultant=consultant, status='active')
    total_earnings = ClientPayment.objects.filter(engagement__consultant=consultant, status='paid').aggregate(t=Sum('consultant_payout_amount'))['t'] or 0
    
    # Mock data for upcoming sessions and pending KYC for now
    return Response({
        "stats": {
            "active_clients": active_engagements.count(),
            "total_earnings_usd": float(total_earnings),
            "upcoming_sessions": 3,
            "pending_kyc": 2 if consultant.kyc_status != 'verified' else 0,
        },
        "recent_activity": [
            {"event": "System login", "time": "Just now"},
            {"event": "Profile updated", "time": "2 hours ago"}
        ]
    })

@api_view(['GET'])
@permission_classes([IsConsultant])
def consultant_clients(_request, consultant_id):
    try:
        consultant = Consultant.objects.get(id=consultant_id)
    except Consultant.DoesNotExist:
        return Response({"error": "Consultant not found."}, status=status.HTTP_404_NOT_FOUND)

    engagements = Engagement.objects.filter(
        consultant=consultant,
        consultant_acceptance_status='accepted'
    ).select_related('client').prefetch_related('milestones').order_by('-start_date')

    def _latest_quote_dict(e):
        quote = e.quotes.order_by('-created_at').first()
        if not quote:
            return None
        return {
            "id": str(quote.id),
            "project_name": quote.project_name,
            "final_price": float(quote.final_price) if quote.final_price is not None else 0,
            "timeline_weeks": quote.timeline_weeks,
            "pointers": quote.pointers,
            "terms_and_conditions": quote.terms_and_conditions,
            "status": quote.status,
            "created_at": quote.created_at,
            "mvp_description": quote.mvp_description,
            "ai_scope_of_work": quote.ai_scope_of_work,
            "generated_pdf_url": signed_media_url(quote.generated_pdf_url),
            "signed_pdf_url": signed_media_url(quote.signed_pdf_url),
            "pending_amendment_text": quote.pending_amendment_text,
            "pending_suggested_price": float(quote.pending_suggested_price) if quote.pending_suggested_price is not None else None,
            "pending_suggested_timeline_weeks": quote.pending_suggested_timeline_weeks,
            "pending_suggested_pointers": quote.pending_suggested_pointers,
            "pending_amendment_explanation": quote.pending_amendment_explanation,
        }

    return Response({
        "clients": [{
            "id": str(e.client.id),
            "engagement_id": str(e.id),
            "name": e.client.organization_name,
            "contact": e.client.contact_name,
            "domain": e.client.domain_tags[0] if e.client.domain_tags else "General",
            "stage": e.stage,
            "status": e.status,
            "start": str(e.start_date),
            "end": str(e.end_date) if e.end_date else None,
            "title": e.title,
            "scope": e.scope,
            "description": e.description,
            "task": e.task,
            "project_name": e.client.project_name,
            "project_summary": e.client.project_summary,
            "payment_status": e.payment_status,
            "milestones": [{
                "id": str(m.id),
                "name": m.name,
                "due_date": str(m.due_date),
                "status": m.status,
                "owner": m.owner,
                "notes": m.notes,
            } for m in sorted(e.milestones.all(), key=lambda m: m.due_date)],
            "direct_chat_unlocked": e.direct_chat_unlocked,
            "noc_status": e.noc_status,
            "noc_document_url": signed_media_url(e.noc_document_url),
            "noc_pending_clauses": e.noc_pending_clauses,
            "noc_ai_suggestion": e.noc_ai_suggestion,
            "noc_clauses": e.noc_clauses,
            "latest_quote": _latest_quote_dict(e),
        } for e in engagements]
    })

@api_view(['GET'])
@permission_classes([IsConsultant])
def consultant_earnings(request, consultant_id):
    """What clients have paid on this consultant's projects, and the monthly payouts made from it."""
    payments = ClientPayment.objects.filter(
        engagement__consultant=request.auth.profile
    ).select_related('engagement__client').order_by('-paid_at')

    return Response({
        "payments": [{
            "id": str(p.id),
            "engagement_id": str(p.engagement_id),
            "client_name": p.engagement.client.organization_name,
            "title": p.engagement.title,
            "scope": p.engagement.scope,
            "gross": float(p.amount),
            "fee": float(p.platform_fee_amount),
            "net": float(p.consultant_payout_amount),
            "currency": p.currency,
            "installment": f"{p.installment_number}/{p.total_installments}",
            "status": p.status,
            "paid_at": p.paid_at,
        } for p in payments],
        "payouts": [{
            "id": str(p.id),
            "month": p.period_month,
            "year": p.period_year,
            "gross": float(p.gross_earnings),
            "fee": float(p.platform_fee_amount),
            "referral_bonus": float(p.referral_bonus),
            "total_due": float(p.total_due),
            "status": p.status,
            "paid_at": p.paid_at,
        } for p in request.auth.profile.payouts.order_by('-period_year', '-period_month')],
    })


@api_view(['GET', 'POST'])
@permission_classes([IsConsultant])
def consultant_referrals(request, consultant_id):
    """Client opportunities this consultant has referred. Admins move them through the pipeline."""
    consultant = request.auth.profile

    if request.method == 'POST':
        fields = {
            name: str(request.data.get(name) or '').strip()
            for name in ('organization_name', 'contact_email', 'domain', 'engagement_type', 'source', 'description')
        }
        try:
            lead = Lead(submitted_by=consultant, estimated_value=request.data.get('estimated_value'), **fields)
            lead.full_clean()
            if lead.estimated_value <= 0:
                raise ValidationError({'estimated_value': ['Enter an amount above zero.']})
        except ValidationError as e:
            field, messages = next(iter(e.message_dict.items()))
            return Response({"error": f"{field.replace('_', ' ').capitalize()}: {messages[0]}"}, status=status.HTTP_400_BAD_REQUEST)
        lead.save()

    return Response({
        "referrals": [{
            "id": str(l.id),
            "organization_name": l.organization_name,
            "contact_email": l.contact_email,
            "domain": l.domain,
            "engagement_type": l.engagement_type,
            "estimated_value": float(l.estimated_value),
            "pipeline_stage": l.pipeline_stage,
            "referral_bonus_amount": float(l.referral_bonus_amount) if l.referral_bonus_amount is not None else None,
            "referral_bonus_status": l.referral_bonus_status,
            "submitted_at": l.submitted_at,
        } for l in consultant.leads.order_by('-submitted_at')]
    })


@api_view(['GET', 'POST'])
@permission_classes([IsConsultant])
def consultant_profile(request, consultant_id):
    try:
        consultant = Consultant.objects.get(id=consultant_id)
    except Consultant.DoesNotExist:
        return Response({"error": "Consultant not found."}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        kyc_docs = []
        from .models import KYCDocument
        for doc in KYCDocument.objects.filter(consultant=consultant):
            kyc_docs.append({
                "id": str(doc.id),
                "type": doc.document_type,
                "status": doc.status,
                "reason": doc.rejection_reason
            })
            
        return Response({
            "profile": {
                "full_name": consultant.full_name,
                "email": consultant.email,
                "phone": consultant.phone,
                "bio": consultant.bio,
                "years_experience": consultant.years_experience,
                "linkedin_url": consultant.linkedin_url,
                "domain_expertise": consultant.domain_expertise,
                "resume_url": file_url(consultant.resume_file) or consultant.resume_url,
                "kyc_status": consultant.kyc_status,
                "kyc_documents": kyc_docs,
                "availability_status": consultant.availability_status,
                "rating": consultant.rating,
                "signature_image": file_url(consultant.signature_image),
            }
        })
    
    elif request.method == 'POST':
        data = request.data
        consultant.full_name = data.get('full_name', consultant.full_name)
        consultant.phone = data.get('phone', consultant.phone)
        consultant.bio = data.get('bio', consultant.bio)
        consultant.years_experience = data.get('years_experience', consultant.years_experience)
        consultant.linkedin_url = data.get('linkedin_url', consultant.linkedin_url)
        consultant.domain_expertise = data.get('domain_expertise', consultant.domain_expertise)
        # The form sends back the uploaded file's temporary link, which must not be stored
        resume_url = data.get('resume_url', consultant.resume_url)
        if not (resume_url or '').startswith('/media/'):
            consultant.resume_url = resume_url
        consultant.availability_status = data.get('availability_status', consultant.availability_status)
        consultant.save()
        return Response({"success": True, "message": "Profile updated successfully."})

@api_view(['GET'])
@permission_classes([IsConsultant])
def consultant_assigned_leads(_request, consultant_id):
    try:
        consultant = Consultant.objects.get(id=consultant_id)
    except Consultant.DoesNotExist:
        return Response({"error": "Consultant not found."}, status=status.HTTP_404_NOT_FOUND)

    # Leads are engagements with status='assigned' or 'active' but acceptance is pending
    leads = Engagement.objects.filter(
        consultant=consultant,
        consultant_acceptance_status__in=['pending', 'declined']
    ).select_related('client').prefetch_related('quotes')

    data = []
    for lead in leads:
        try:
            quote = lead.quotes.latest('created_at')
            price_info = {
                "ai_price": float(quote.ai_recommended_price),
                "final_price": float(quote.final_price),
                "counter_price": float(quote.counter_price) if quote.counter_price else None,
                "status": quote.status
            }
        except EngagementQuote.DoesNotExist:
            price_info = None

        data.append({
            "id": str(lead.id),
            "title": lead.title,
            "client_name": lead.client.organization_name,
            "project_name": lead.client.project_name,
            "project_summary": lead.client.project_summary,
            "domain_tags": lead.client.domain_tags,
            "scope": lead.scope,
            "stage": lead.stage,
            "acceptance_status": lead.consultant_acceptance_status,
            "price_info": price_info,
            "created_at": lead.created_at
        })

    return Response({"leads": data})

@api_view(['POST'])
@permission_classes([IsConsultant])
def consultant_respond_lead(request):
    engagement_id = request.data.get('engagement_id')
    response_action = request.data.get('action') # 'accept' or 'decline'
    
    try:
        engagement = own_engagements(request).get(id=engagement_id)
    except Engagement.DoesNotExist:
        return Response({"error": "Engagement not found."}, status=status.HTTP_404_NOT_FOUND)

    if response_action == 'accept':
        engagement.consultant_acceptance_status = 'accepted'
        engagement.status = 'active'
        engagement.save()
        return Response({"success": True, "message": "Lead accepted. Engagement is now active."})
    elif response_action == 'decline':
        engagement.consultant_acceptance_status = 'declined'
        # If declined, it should probably be unassigned from this consultant
        engagement.consultant = None
        engagement.save()
        
        # Also update client assignment status
        client = engagement.client
        client.assignment_status = 'unassigned'
        client.save()
        
        return Response({"success": True, "message": "Lead declined and returned to unmatched pool."})
    else:
        return Response({"error": "Invalid action."}, status=status.HTTP_400_BAD_REQUEST)

@api_view(['POST'])
@permission_classes([IsClient])
def create_engagement(request):
    data = request.data
    client = request.auth.profile

    description = data.get('description', '').strip()
    if not description:
        return Response({"error": "Description is required."}, status=status.HTTP_400_BAD_REQUEST)

    engagement = Engagement.objects.create(
        client=client,
        title=data.get('title', 'New Engagement'),
        description=data.get('description', ''),
        task=data.get('task', ''),
        scope=data.get('services', []),
        domain=data.get('domain', ''),
        stage=data.get('stage', ''),
        status='active',
        start_date=timezone.now().date()
    )

    # Auto-assign consultant based on expertise
    auto_assign_consultant_to_engagement(engagement)

    # Trigger AI Quote for this new engagement
    trigger_ai_quote(engagement)

    return Response({
        "success": True,
        "message": "Engagement created successfully.",
        "engagement_id": str(engagement.id)
    })

@api_view(['POST'])
@permission_classes([IsConsultant])
def consultant_negotiate_lead(request):
    engagement_id = request.data.get('engagement_id')
    counter_price = request.data.get('counter_price')
    reason = request.data.get('reason')
    
    try:
        engagement = own_engagements(request).select_related('client').get(id=engagement_id)
        quote = engagement.quotes.latest('created_at')
    except (Engagement.DoesNotExist, EngagementQuote.DoesNotExist):
        return Response({"error": "Engagement or quote not found."}, status=status.HTTP_404_NOT_FOUND)

    # Call AI to mediate
    negotiation_prompt = f"""
You are CONSSOR's AI Conflict Mediator. A consultant is disagreeing with the AI-generated price for a project.
Analyze the original project and the consultant's counter-proposal, then settle on a final fair price.

PROJECT DETAILS:
- Client: {engagement.client.organization_name}
- Scope: {engagement.scope}
- Original AI Price: ${quote.ai_recommended_price}
- AI Rationale: {quote.ai_rationale}

CONSULTANT COUNTER-PROPOSAL:
- Requested Price: ${counter_price}
- Consultant's Reason: "{reason}"

RULES:
1. You must settle on a SINGLE final price.
2. If the consultant's reason is valid (e.g., hidden complexity), move the price closer to their request.
3. If the reason is vague, stay closer to the original AI price.
4. Output ONLY valid JSON.

OUTPUT FORMAT:
{{
  "settled_price": <number>,
  "mediation_note": "<1-2 sentence explanation of why this price was chosen>"
}}
"""
    try:
        content = call_groq_api(
            messages=[{"role": "user", "content": negotiation_prompt}],
            preferred_model=AI_MODEL_SMALL,
            fallback_model=AI_MODEL_LARGE,
            response_format={"type": "json_object"}
        )
        mediation = json.loads(content)
        
        quote.final_price = mediation.get('settled_price', quote.final_price)
        quote.negotiation_reason = f"CONSULTANT: {reason} | AI MEDIATOR: {mediation.get('mediation_note')}"
        quote.status = 'accepted' # Automatically accept the settled price for MVP
        quote.save()

        # Update engagement status if needed
        engagement.consultant_acceptance_status = 'accepted'
        engagement.status = 'active'
        engagement.save()

        return Response({
            "success": True, 
            "message": f"AI Mediator has settled the price at ${quote.final_price}. Lead is now accepted.",
            "settled_price": float(quote.final_price),
            "note": mediation.get('mediation_note')
        })
    except Exception as e:
        return Response({"error": f"AI mediation failed: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

@api_view(['GET'])
@permission_classes([IsSignedIn])
def get_messages(request, engagement_id):
    try:
        from django.db.models import Q
        engagement = own_engagements(request).get(id=engagement_id)

        # The AI mediator is a private line per party, not a shared group
        # chat - a viewer only sees their own AI-thread messages (direct
        # messages remain shared once unlocked).
        messages = engagement.messages.filter(
            Q(is_ai_thread=False) | Q(is_ai_thread=True, ai_thread_owner_id=request.auth.id)
        ) if request.auth.id else engagement.messages.filter(is_ai_thread=False)

        messages = messages.order_by('created_at')

        return Response({
            "messages": [{
                "id": str(m.id),
                "sender_type": m.sender_type,
                "sender_id": str(m.sender_id),
                "text": sign_message_links(m.text, engagement),
                "created_at": m.created_at,
                "is_read": m.is_read,
                "is_ai_thread": m.is_ai_thread
            } for m in messages]
        })
    except Engagement.DoesNotExist:
        return Response({"error": "Engagement not found."}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

@api_view(['POST'])
@permission_classes([IsClientOrConsultant])
def send_message(request, engagement_id):
    try:
        engagement = own_engagements(request).get(id=engagement_id)
        if not engagement.direct_chat_unlocked:
            return Response({"error": "Direct chat opens once the quote is signed."}, status=status.HTTP_403_FORBIDDEN)
        msg = Message.objects.create(
            engagement=engagement,
            sender_type=request.auth.role,
            sender_id=request.auth.id,
            text=request.data.get('text'),
            is_ai_thread=False
        )
        return Response({
            "success": True,
            "message": {
                "id": str(msg.id),
                "created_at": msg.created_at
            }
        })
    except Engagement.DoesNotExist:
        return Response({"error": "Engagement not found."}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

# --- SUPERADMIN VIEWS ---

@api_view(['GET'])
@permission_classes([IsAdmin])
def admin_dashboard_stats(_request):
    from django.db.models import Sum
    
    total_revenue = ClientPayment.objects.filter(status='paid').aggregate(t=Sum('amount'))['t'] or 0
    total_clients = Client.objects.count()
    total_consultants = Consultant.objects.count()
    active_projects = Engagement.objects.filter(status='active').count()
    unassigned_projects = Engagement.objects.filter(consultant__isnull=True).count()
    pending_leads = Lead.objects.filter(pipeline_stage='submitted').count()
    
    return Response({
        "stats": {
            "total_revenue": float(total_revenue),
            "total_clients": total_clients,
            "total_consultants": total_consultants,
            "active_projects": active_projects,
            "unassigned_projects": unassigned_projects,
            "pending_leads": pending_leads
        }
    })

@api_view(['GET'])
@permission_classes([IsAdmin])
def admin_list_unassigned_engagements(_request):
    engagements = Engagement.objects.filter(consultant__isnull=True).select_related('client').order_by('-created_at')
    
    return Response({
        "engagements": [{
            "id": str(e.id),
            "client_name": e.client.organization_name,
            "scope": e.scope,
            "stage": e.stage,
            "created_at": e.created_at,
            "status": e.status,
            "reassign_requested": e.reassign_requested,
            "reassign_reason": e.reassign_reason,
        } for e in engagements]
    })

@api_view(['POST'])
@permission_classes([IsAdmin])
def admin_assign_consultant(request):
    engagement_id = request.data.get('engagement_id')
    consultant_id = request.data.get('consultant_id')
    
    try:
        engagement = Engagement.objects.get(id=engagement_id)
        consultant = Consultant.objects.get(id=consultant_id)
        
        engagement.consultant = consultant
        engagement.consultant_acceptance_status = 'pending'
        engagement.reassign_requested = False
        engagement.reassign_reason = None
        engagement.save()
        
        # Update client status as well
        client = engagement.client
        client.assigned_consultant_id = consultant.id
        client.assignment_status = 'assigned'
        client.save()
        
        return Response({"success": True, "message": f"Assigned {consultant.full_name} to project."})
    except (Engagement.DoesNotExist, Consultant.DoesNotExist):
        return Response({"error": "Engagement or Consultant not found."}, status=status.HTTP_404_NOT_FOUND)

@api_view(['GET'])
@permission_classes([IsAdmin])
def admin_list_leads(_request):
    leads = Lead.objects.select_related('submitted_by').order_by('-submitted_at')
    
    return Response({
        "leads": [{
            "id": str(l.id),
            "submitted_by": l.submitted_by.full_name,
            "organization_name": l.organization_name,
            "contact_email": l.contact_email,
            "contact_phone": l.contact_phone,
            "domain": l.domain,
            "engagement_type": l.engagement_type,
            "source": l.source,
            "description": l.description,
            "estimated_value": float(l.estimated_value),
            "pipeline_stage": l.pipeline_stage,
            "submitted_at": l.submitted_at
        } for l in leads]
    })

@api_view(['POST'])
@permission_classes([IsAdmin])
def admin_update_lead_status(request):
    lead_id = request.data.get('lead_id')
    new_stage = request.data.get('pipeline_stage')
    
    try:
        lead = Lead.objects.get(id=lead_id)
        lead.pipeline_stage = new_stage
        lead.save()
        return Response({"success": True, "message": "Lead status updated."})
    except Lead.DoesNotExist:
        return Response({"error": "Lead not found."}, status=status.HTTP_404_NOT_FOUND)

@api_view(['GET'])
@permission_classes([IsAdmin])
def admin_list_consultants(_request):
    consultants = Consultant.objects.prefetch_related('kyc_documents').all().order_by('-onboarded_at')
    
    return Response({
        "consultants": [{
            "id": str(c.id),
            "full_name": c.full_name,
            "email": c.email,
            "phone": c.phone,
            "years_experience": c.years_experience,
            "expertise": c.domain_expertise,
            "status": c.availability_status,
            "kyc": c.kyc_status,
            "rating": c.rating,
            "kyc_documents": [{
                "id": str(d.id),
                "type": d.document_type,
                "url": file_url(d.file) or d.file_url,
                "status": d.status,
                "submitted_at": d.submitted_at,
                "rejection_reason": d.rejection_reason,
            } for d in c.kyc_documents.all()]
        } for c in consultants]
    })

@api_view(['GET'])
@permission_classes([IsAdmin])
def admin_list_clients(_request):
    clients = Client.objects.all().order_by('-onboarded_at')
    
    return Response({
        "clients": [{
            "id": str(c.id),
            "organization": c.organization_name,
            "contact": c.contact_name,
            "email": c.email,
            "country": c.country,
            "status": c.assignment_status,
            "joined_at": c.onboarded_at,
        } for c in clients]
    })

def _notify(recipient_type, recipient_id, message, engagement=None, notif_type='project_update'):
    """
    Creates a notification for a project-update event. Called alongside the
    existing cross-party system_ai Message creations (quote sent/updated/
    accepted, NOC submitted/reviewed, reassignment) so the other party gets
    a bell notification for the same events that already land in their AI
    thread - not for messages someone sends to their own thread.
    """
    Notification.objects.create(
        recipient_type=recipient_type, recipient_id=recipient_id,
        notif_type=notif_type, message=message, engagement=engagement,
    )


def _serialize_notifications(notifications):
    return [{
        "id": str(n.id),
        "notif_type": n.notif_type,
        "message": n.message,
        "engagement_id": str(n.engagement_id) if n.engagement_id else None,
        "is_read": n.is_read,
        "created_at": n.created_at,
    } for n in notifications]


@api_view(['GET'])
@permission_classes([IsAdmin])
def admin_list_notifications(_request):
    notifications = Notification.objects.filter(recipient_type='admin').order_by('-created_at')[:100]
    unread_count = Notification.objects.filter(recipient_type='admin', is_read=False).count()

    return Response({
        "unread_count": unread_count,
        "notifications": _serialize_notifications(notifications)
    })


@api_view(['GET'])
@permission_classes([IsClient])
def client_list_notifications(_request, client_id):
    notifications = Notification.objects.filter(
        recipient_type='client', recipient_id=client_id
    ).order_by('-created_at')[:100]
    unread_count = Notification.objects.filter(
        recipient_type='client', recipient_id=client_id, is_read=False
    ).count()

    return Response({
        "unread_count": unread_count,
        "notifications": _serialize_notifications(notifications)
    })


@api_view(['GET'])
@permission_classes([IsConsultant])
def consultant_list_notifications(_request, consultant_id):
    notifications = Notification.objects.filter(
        recipient_type='consultant', recipient_id=consultant_id
    ).order_by('-created_at')[:100]
    unread_count = Notification.objects.filter(
        recipient_type='consultant', recipient_id=consultant_id, is_read=False
    ).count()

    return Response({
        "unread_count": unread_count,
        "notifications": _serialize_notifications(notifications)
    })


@api_view(['POST'])
@permission_classes([IsSignedIn])
def mark_notification_read(request, notification_id):
    try:
        notification = Notification.objects.get(
            id=notification_id, recipient_type=request.auth.role, recipient_id=request.auth.id
        )
    except Notification.DoesNotExist:
        return Response({"error": "Notification not found."}, status=status.HTTP_404_NOT_FOUND)

    notification.is_read = True
    notification.save()
    return Response({"success": True})

@api_view(['GET'])
@permission_classes([IsAdmin])
def admin_list_all_engagements(_request):
    engagements = Engagement.objects.select_related('client', 'consultant').prefetch_related('milestones').order_by('-created_at')

    return Response({
        "engagements": [{
            "id": str(e.id),
            "title": e.title,
            "client_id": str(e.client_id),
            "client_name": e.client.organization_name or e.client.contact_name,
            "consultant_id": str(e.consultant_id) if e.consultant_id else None,
            "consultant_name": e.consultant.full_name if e.consultant else "Unassigned",
            "acceptance": e.consultant_acceptance_status,
            "domain": e.domain,
            "stage": e.stage,
            "status": e.status,
            "payment_status": e.payment_status,
            "start_date": e.start_date,
            "created_at": e.created_at,
            "scope": e.scope,
            "reassign_requested": e.reassign_requested,
            "reassign_reason": e.reassign_reason,
            "milestones_total": len(e.milestones.all()),
            "milestones_done": sum(m.status == 'completed' for m in e.milestones.all()),
        } for e in engagements]
    })


@api_view(['GET'])
@permission_classes([IsAdmin])
def admin_list_payments(_request):
    """Every client payment, and the monthly consultant payouts made from them."""
    payments = ClientPayment.objects.select_related('client', 'engagement__consultant').order_by('-created_at')
    payouts = Payout.objects.select_related('consultant').order_by('-period_year', '-period_month', 'consultant__full_name')

    return Response({
        "payments": [{
            "id": str(p.id),
            "engagement_id": str(p.engagement_id),
            "title": p.engagement.title,
            "scope": p.engagement.scope,
            "client_name": p.client.organization_name or p.client.contact_name,
            "consultant_name": p.engagement.consultant.full_name if p.engagement.consultant else None,
            "amount": float(p.amount),
            "fee": float(p.platform_fee_amount),
            "net": float(p.consultant_payout_amount),
            "currency": p.currency,
            "installment": f"{p.installment_number}/{p.total_installments}",
            "status": p.status,
            "paid_at": p.paid_at,
        } for p in payments],
        "payouts": [{
            "id": str(p.id),
            "consultant_id": str(p.consultant_id),
            "consultant_name": p.consultant.full_name,
            "month": p.period_month,
            "year": p.period_year,
            "gross": float(p.gross_earnings),
            "fee": float(p.platform_fee_amount),
            "referral_bonus": float(p.referral_bonus),
            "total_due": float(p.total_due),
            "status": p.status,
            "paid_at": p.paid_at,
        } for p in payouts],
    })

import PyPDF2
import uuid

@api_view(['POST'])
@permission_classes([IsConsultant])
def upload_resume(request, consultant_id):
    try:
        consultant = Consultant.objects.get(id=consultant_id)
    except Consultant.DoesNotExist:
        return Response({"error": "Consultant not found."}, status=status.HTTP_404_NOT_FOUND)

    if 'file' not in request.FILES:
        return Response({"error": "No file provided."}, status=status.HTTP_400_BAD_REQUEST)

    resume_file = request.FILES['file']
    consultant.resume_file = resume_file
    
    # Read PDF text for AI
    try:
        pdf_reader = PyPDF2.PdfReader(resume_file)
        text = ""
        for page in pdf_reader.pages:
            text += page.extract_text() + "\n"
            
        # Parse with Groq
        prompt = f"""
You are an expert HR parser. Extract the following from this resume text:
1. Total years of professional experience (integer only).
2. Domain expertise tags (array of strings, e.g., ["Finance", "M&A"]). Focus on industry verticals.
3. A short professional bio (2-3 sentences).

RESUME TEXT:
{text[:10000]}

OUTPUT REQUIRED (JSON ONLY):
{{
    "years_experience": <int>,
    "domain_expertise": [<strings>],
    "bio": "<string>"
}}
"""
        content = call_groq_api(
            messages=[{"role": "user", "content": prompt}],
            preferred_model=AI_MODEL_SMALL,
            fallback_model=AI_MODEL_LARGE,
            response_format={"type": "json_object"}
        )
        parsed = json.loads(content)
        
        consultant.years_experience = parsed.get("years_experience", consultant.years_experience)
        consultant.domain_expertise = parsed.get("domain_expertise", consultant.domain_expertise)
        consultant.bio = parsed.get("bio", consultant.bio)
        consultant.save()

        return Response({
            "success": True, 
            "message": "Resume uploaded and parsed.",
            "parsed_data": parsed,
            "resume_url": file_url(consultant.resume_file) or ""
        })
    except Exception as e:
        consultant.save() # Save file even if parsing fails
        return Response({"error": f"Failed to parse resume: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

@api_view(['POST'])
@permission_classes([IsConsultant])
def upload_kyc_document(request, consultant_id):
    try:
        consultant = Consultant.objects.get(id=consultant_id)
    except Consultant.DoesNotExist:
        return Response({"error": "Consultant not found."}, status=status.HTTP_404_NOT_FOUND)

    if 'file' not in request.FILES:
        return Response({"error": "No file provided."}, status=status.HTTP_400_BAD_REQUEST)

    doc_type = request.data.get('document_type')
    if not doc_type:
        return Response({"error": "Document type is required."}, status=status.HTTP_400_BAD_REQUEST)

    file_obj = request.FILES['file']
    
    from .models import KYCDocument
    kyc_doc, created = KYCDocument.objects.update_or_create(
        consultant=consultant,
        document_type=doc_type,
        defaults={
            'file': file_obj,
            'status': 'submitted'
        }
    )
    
    if consultant.kyc_status == 'pending':
        consultant.kyc_status = 'partial'
        consultant.save()

    return Response({
        "success": True,
        "message": "Document uploaded successfully.",
        "document_id": str(kyc_doc.id),
        "status": kyc_doc.status
    })

@api_view(['POST'])
@permission_classes([IsAdmin])
def admin_review_kyc(request):
    doc_id = request.data.get('document_id')
    action = request.data.get('action')
    reason = request.data.get('reason', '')
    
    from .models import KYCDocument
    try:
        doc = KYCDocument.objects.get(id=doc_id)
        consultant = doc.consultant
        
        if action == 'approve':
            doc.status = 'verified'
        elif action == 'reject':
            doc.status = 'rejected'
            doc.rejection_reason = reason
        else:
            return Response({"error": "Invalid action"}, status=status.HTTP_400_BAD_REQUEST)
            
        doc.reviewed_at = timezone.now()
        doc.save()
        
        all_docs = KYCDocument.objects.filter(consultant=consultant)
        if all_docs.filter(status='rejected').exists():
            consultant.kyc_status = 'flagged'
        elif all_docs.count() >= 3 and not all_docs.exclude(status='verified').exists():
            consultant.kyc_status = 'verified'
        
        consultant.save()
        
        return Response({"success": True, "message": f"Document {action}d."})
    except KYCDocument.DoesNotExist:
        return Response({"error": "Document not found."}, status=status.HTTP_404_NOT_FOUND)

MEDIATOR_FACT_RULES = """STRICT RULES ABOUT FACTS:
- The PROJECT RECORD is the only source of truth about this project. State names, dates, amounts and progress only if they appear there.
- What the client or consultant tells you is their claim, not a confirmed fact. Never add details they did not give, such as how late something is, what was agreed, or what the other side said or did.
- Each milestone says who is responsible for it. Blame a late milestone on exactly that party: never on the consultant alone or the client alone when they are jointly responsible.
- If something is not in the record, say you don't have that information. Never guess or invent it, and never pretend to look something up or contact anyone.
- If an earlier reply in the conversation contradicts the record, the earlier reply was wrong. Correct it."""


def build_mediator_context(engagement):
    """
    Plain-text project record for the AI mediator, so it answers from real data
    instead of guessing. The client and the consultant share one dispute thread,
    so leave out anything only one side may see: platform fees, payouts, contact
    details and quotes that have not been sent to the client yet.
    """
    today = timezone.localdate()
    consultant = engagement.consultant
    lines = [
        f"Today's date: {today}",
        f"Project ID: {engagement.id}",
        f"Client: {engagement.client.organization_name}",
        f"Consultant: {consultant.full_name if consultant else 'Not assigned yet'}",
        f"Services: {', '.join(engagement.scope) if engagement.scope else 'Not recorded'}",
        f"Project status: {engagement.get_status_display()}",
        f"Start date: {engagement.start_date}",
        f"End date: {engagement.end_date or 'Not set'}",
    ]
    if engagement.title and engagement.title != 'Project Engagement':
        lines.append(f"Project title: {engagement.title}")
    if engagement.description:
        lines.append(f"Description: {engagement.description}")
    if engagement.task:
        lines.append(f"Key objective: {engagement.task}")

    quote = engagement.quotes.filter(status__in=['accepted', 'sent_to_client']).order_by('-created_at').first()
    if quote:
        lines.append(f"Quote: ${quote.final_price:,.2f} ({quote.get_status_display()})")
        scope_of_work = quote.pointers or quote.ai_scope_of_work
        if scope_of_work:
            lines.append(f"Scope of work: {scope_of_work}")
    else:
        lines.append("Quote: None shared with the client yet")

    lines.append(f"Payment status: {engagement.get_payment_status_display()}")
    payments = list(engagement.payments.order_by('created_at'))
    for payment in payments:
        paid_on = f" on {payment.paid_at.date()}" if payment.paid_at else ""
        lines.append(f"- Payment of {payment.amount:,.2f} {payment.currency}: {payment.get_status_display()}{paid_on}")
    if not payments:
        lines.append("- No payments recorded")

    lines.append("Milestones:")
    milestones = list(engagement.milestones.order_by('due_date'))
    for milestone in milestones:
        state = milestone.get_status_display()
        responsible = {'client': 'client only', 'consultant': 'consultant only'}.get(milestone.owner, 'client and consultant jointly')
        if milestone.status == 'completed':
            if milestone.completed_at:
                state += f" on {milestone.completed_at.date()}"
        elif milestone.due_date < today:
            state += f", {(today - milestone.due_date).days} days past its due date"
        lines.append(f"- {milestone.name}: due {milestone.due_date}, {state}, responsible: {responsible}")
    if not milestones:
        lines.append("- None recorded")

    return "\n".join(lines)


@api_view(['POST'])
@permission_classes([IsClientOrConsultant])
def ai_mediator_resolve(request):
    engagement_id = request.data.get('engagement_id')
    dispute_text = request.data.get('dispute_text')
    submitted_by = request.auth.role
    
    try:
        engagement = own_engagements(request).get(id=engagement_id)
    except Engagement.DoesNotExist:
        return Response({"error": "Engagement not found."}, status=status.HTTP_404_NOT_FOUND)
    except Exception:
        return Response({"error": "Invalid Engagement ID format. Must be a valid UUID."}, status=status.HTTP_400_BAD_REQUEST)

    prompt = f"""
You are CONSSOR's AI Mediator. A dispute has been raised regarding an engagement.
Analyze the context and provide a fair, objective resolution or recommendation.

PROJECT RECORD:
{build_mediator_context(engagement)}

{MEDIATOR_FACT_RULES}
- If the record and the complaint are not enough to decide who is right, say so in the summary instead of giving a verdict, and use the steps to list what each side should provide.
- Any deadline you suggest must be after today's date. Every milestone date that has passed needs a new one.
- Always include all three keys in the output, with a fairness_score of 5.0 when there is no verdict.

DISPUTE SUBMITTED BY {submitted_by.upper() if submitted_by else 'SYSTEM'}:
"{dispute_text}"

OUTPUT REQUIRED (JSON ONLY):
{{
    "resolution_summary": "<1-2 sentence summary of the verdict>",
    "actionable_steps": ["<step 1>", "<step 2>"],
    "fairness_score": <0.0 to 10.0 indicating balance>
}}
"""
    try:
        content = call_groq_api(
            messages=[{"role": "user", "content": prompt}],
            preferred_model=AI_MODEL_LARGE,
            fallback_model=AI_MODEL_SMALL,
            response_format={"type": "json_object"}
        )
        resolution = json.loads(content)
        
        # We don't save to Message if model schema requires UUID for sender_id since SYSTEM isn't an ID easily
        # Let's just return the response directly
        return Response({
            "success": True,
            "resolution": resolution
        })
    except Exception as e:
        return Response({"error": f"Mediation failed: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

@api_view(['POST'])
@permission_classes([IsSignedIn])
def get_or_create_dispute(request):
    engagement_id = request.data.get('engagement_id')
    
    if not engagement_id:
        return Response({"error": "Engagement ID is required."}, status=status.HTTP_400_BAD_REQUEST)

    try:
        engagement = own_engagements(request).get(id=engagement_id)
    except (Engagement.DoesNotExist, ValidationError, ValueError):
        return Response({"error": "Invalid or non-existent Engagement ID."}, status=status.HTTP_400_BAD_REQUEST)
        
    from .models import DisputeTicket, DisputeMessage
    
    # Admins only read existing cases; the client or consultant opens them
    if request.auth.role == 'admin' and not DisputeTicket.objects.filter(engagement=engagement).exists():
        return Response({"error": "There is no dispute for this engagement."}, status=status.HTTP_404_NOT_FOUND)

    try:
        ticket, created = DisputeTicket.objects.get_or_create(
            engagement=engagement,
            defaults={
                'created_by_type': request.auth.role,
                'created_by_id': request.auth.id,
                'status': 'open'
            }
        )
        
        if created:
            # Create an initial bot message
            scope_name = engagement.scope[0] if (engagement.scope and len(engagement.scope) > 0) else "this project"
            DisputeMessage.objects.create(
                ticket=ticket,
                sender_type='system',
                text=f"Hello! I'm CONSSOR's AI Mediator. I understand you're facing an issue with '{scope_name}'. How can I help resolve this?"
            )
    except Exception as e:
        return Response({"error": f"Failed to initialize mediation: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        
    messages = DisputeMessage.objects.filter(ticket=ticket).order_by('created_at')
    
    return Response({
        "success": True,
        "ticket": {
            "id": str(ticket.id),
            "status": ticket.status,
            "created_at": ticket.created_at
        },
        "messages": [{
            "id": str(m.id),
            "sender_type": m.sender_type,
            "text": m.text,
            "created_at": m.created_at
        } for m in messages]
    })

@api_view(['POST'])
@permission_classes([IsClientOrConsultant])
def send_dispute_message(request):
    ticket_id = request.data.get('ticket_id')
    sender_type = request.auth.role
    sender_id = request.auth.id
    text = request.data.get('text')
    
    from .models import DisputeTicket, DisputeMessage
    try:
        ticket = DisputeTicket.objects.get(id=ticket_id, engagement__in=own_engagements(request))
    except Exception:
        return Response({"error": "Invalid Ticket ID."}, status=status.HTTP_400_BAD_REQUEST)
        
    if ticket.status == 'resolved':
        return Response({"error": "This dispute is already resolved."}, status=status.HTTP_400_BAD_REQUEST)
        
    # Create the user's message
    user_msg = DisputeMessage.objects.create(
        ticket=ticket,
        sender_type=sender_type,
        sender_id=sender_id,
        text=text
    )
    
    # If the ticket is open, the AI Bot responds
    if ticket.status == 'open':
        # Fetch previous messages for context
        history = DisputeMessage.objects.filter(ticket=ticket).order_by('created_at')
        
        system_prompt = (
            "You are CONSSOR's AI Mediator, an empathetic customer support bot. Your goal is to de-escalate conflicts between clients and consultants. Give short, helpful, conversational responses (like a chat bot). Ask clarifying questions if needed. If they seem very unhappy, remind them they can click 'Escalate to Admin'."
            f"\n\nThe latest message is from the {user_msg.get_sender_type_display().lower()}."
            f"\n\nPROJECT RECORD:\n{build_mediator_context(ticket.engagement)}"
            f"\n\n{MEDIATOR_FACT_RULES}"
            "\n\nWrite plain text: short sentences, or '-' bullets for a list. No tables, bold, headings or other Markdown."
        )
        prompt_messages = [{"role": "system", "content": system_prompt}]
        
        for msg in history:
            role = "assistant" if msg.sender_type == 'system' else "user"
            prompt_messages.append({"role": role, "content": msg.text})
            
        try:
            bot_reply = call_groq_api(
                messages=prompt_messages,
                preferred_model=AI_MODEL_SMALL
            )
            
            ai_msg = DisputeMessage.objects.create(
                ticket=ticket,
                sender_type='system',
                text=bot_reply
            )
            
            return Response({"success": True, "message": {"id": str(ai_msg.id), "sender_type": "system", "text": bot_reply, "created_at": ai_msg.created_at}})
        except Exception as e:
            return Response({"error": "AI could not process message."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            
    # If it's escalated, we just save the message for the Admin
    return Response({"success": True, "message": {"id": str(user_msg.id), "sender_type": sender_type, "text": text, "created_at": user_msg.created_at}})

@api_view(['POST'])
@permission_classes([IsClientOrConsultant])
def escalate_dispute(request):
    ticket_id = request.data.get('ticket_id')
    from .models import DisputeTicket, DisputeMessage
    try:
        ticket = DisputeTicket.objects.get(id=ticket_id, engagement__in=own_engagements(request))
        ticket.status = 'escalated'
        ticket.save()
        
        # Add system message to indicate escalation
        DisputeMessage.objects.create(
            ticket=ticket,
            sender_type='system',
            text="Your ticket has been escalated to our Admin team. A human representative will review your case and reply here shortly."
        )
        
        return Response({"success": True})
    except Exception:
        return Response({"error": "Invalid Ticket ID."}, status=status.HTTP_400_BAD_REQUEST)

@api_view(['GET'])
@permission_classes([IsAdmin])
def admin_list_disputes(_request):
    """Every case. Only escalated ones wait for an admin; open ones are still with the AI mediator."""
    from .models import DisputeMessage, DisputeTicket
    last_message = DisputeMessage.objects.filter(
        ticket=OuterRef('pk'), sender_type__in=['client', 'consultant']
    ).order_by('-created_at').values('text')[:1]
    tickets = DisputeTicket.objects.select_related(
        'engagement__client', 'engagement__consultant'
    ).annotate(last_message=Subquery(last_message)).order_by('-updated_at')
    return Response({
        "success": True,
        "tickets": [{
            "id": str(t.id),
            "engagement_id": str(t.engagement_id),
            "client_name": t.engagement.client.organization_name or t.engagement.client.contact_name,
            "consultant_name": t.engagement.consultant.full_name if t.engagement.consultant else None,
            "created_by_type": t.created_by_type,
            "status": t.status,
            "last_message": t.last_message,
            "created_at": t.created_at,
            "updated_at": t.updated_at,
        } for t in tickets]
    })

@api_view(['POST'])
@permission_classes([IsAdmin])
def admin_reply_dispute(request):
    ticket_id = request.data.get('ticket_id')
    text = request.data.get('text')
    action = request.data.get('action') # 'reply' or 'resolve'
    
    from .models import DisputeTicket, DisputeMessage
    try:
        ticket = DisputeTicket.objects.get(id=ticket_id)
        
        msg = DisputeMessage.objects.create(
            ticket=ticket,
            sender_type='admin',
            text=text
        )
        
        if action == 'resolve':
            ticket.status = 'resolved'
            ticket.save()
            DisputeMessage.objects.create(
                ticket=ticket,
                sender_type='system',
                text="This dispute has been marked as resolved by the Admin."
            )
            
        return Response({"success": True, "message": {"id": str(msg.id), "sender_type": "admin", "text": text, "created_at": msg.created_at}})
    except Exception:
        return Response({"error": "Invalid Ticket ID."}, status=status.HTTP_400_BAD_REQUEST)

from .ai_service import (
    audit_quote_by_client,
    audit_quote_for_consultant,
    review_quote_amendment,
    parse_consultant_quote_update,
    suggest_relevant_tags,
    review_noc_clauses,
)
from .pdf_service import generate_quote_pdf, sign_quote_pdf, generate_noc_document


@api_view(['POST'])
@permission_classes([AllowAny])
def suggest_onboarding_scope(request):
    """
    Onboarding step 1 -> step 2 transition: given the client's free-text
    project description, narrows the fixed industry/service tag lists down
    to what's actually relevant, so step 2 doesn't show every vertical/
    service the platform supports. Candidate lists are supplied by the
    caller (the frontend's own constants) rather than duplicated here.
    """
    project_summary = request.data.get('project_summary', '')
    task = request.data.get('task', '')
    domain_candidates = request.data.get('domain_candidates', [])
    scope_candidates = request.data.get('scope_candidates', [])

    result = suggest_relevant_tags(project_summary, task, domain_candidates, scope_candidates)
    return Response(result)

@api_view(['POST'])
@permission_classes([IsConsultant])
def ai_price_quote(request):
    """
    Consultant opens the "Generate Client Quote" modal: this runs the AI
    pricing engine (trigger_ai_quote) against the engagement and creates the
    draft EngagementQuote row. The consultant never enters a price - the
    returned ai_recommended_price IS what gets stored as final_price, and
    finalize_engagement_quote (below) never touches it. The consultant only
    fills in mvp/timeline/pointers/tncs before sending.
    """
    engagement_id = request.data.get('engagement_id')
    try:
        engagement = own_engagements(request).select_related('client').get(id=engagement_id)
    except Engagement.DoesNotExist:
        return Response({"error": "Engagement not found."}, status=status.HTTP_404_NOT_FOUND)

    quote = trigger_ai_quote(engagement)
    if not quote:
        return Response({"error": "AI pricing is currently unavailable. Please try again shortly."}, status=status.HTTP_502_BAD_GATEWAY)

    return Response({
        "success": True,
        "quote_id": str(quote.id),
        "project_name": engagement.client.project_name,
        "ai_recommended_price": float(quote.ai_recommended_price) if quote.ai_recommended_price is not None else None,
        "ai_price_range_low": float(quote.ai_price_range_low) if quote.ai_price_range_low is not None else None,
        "ai_price_range_high": float(quote.ai_price_range_high) if quote.ai_price_range_high is not None else None,
        "ai_rationale": quote.ai_rationale,
        "ai_scope_of_work": quote.ai_scope_of_work,
        "ai_confidence_score": quote.ai_confidence_score,
        "ai_estimated_weeks": quote.ai_estimated_weeks,
    })


@api_view(['POST'])
@permission_classes([IsConsultant])
def finalize_engagement_quote(request, quote_id):
    """
    Consultant sends the quote after reviewing the AI-set price from
    ai_price_quote. Fills in the remaining consultant-authored fields and
    sends to the client - final_price is left untouched (whatever
    trigger_ai_quote set), and project_name is taken server-side from the
    client's onboarding submission, never from the request body, so neither
    can be overridden by the consultant.
    """
    data = request.data
    mvp = data.get('mvp', '')
    timeline = data.get('timeline', 1)
    pointers = data.get('pointers', '')
    tncs = data.get('tncs', '')

    try:
        quote = own_quotes(request).select_related('engagement__client').get(id=quote_id)
    except EngagementQuote.DoesNotExist:
        return Response({"error": "Quote not found."}, status=status.HTTP_404_NOT_FOUND)

    engagement = quote.engagement
    project_name = engagement.client.project_name or quote.project_name or 'Project Quote'

    quote.project_name = project_name
    quote.mvp_description = mvp
    quote.timeline_weeks = timeline
    quote.pointers = pointers
    quote.terms_and_conditions = tncs
    quote.status = 'sent_to_client'
    quote.sent_at = timezone.now()
    quote.save()

    pdf_url = generate_quote_pdf(quote)
    quote.generated_pdf_url = pdf_url
    quote.save()

    Message.objects.create(
        engagement=engagement,
        sender_type='system_ai',
        text=f"Hello! Your quote for '{project_name}' has been generated. The total price is {quote.final_price}. You can view the attached PDF here: {pdf_url}",
        is_ai_thread=True,
        ai_thread_owner_id=engagement.client_id
    )
    _notify(
        'client', engagement.client_id,
        f"Your quote for '{project_name}' is ready - ${quote.final_price} over {timeline} weeks.",
        engagement=engagement, notif_type='quote_sent'
    )

    return Response({
        "success": True,
        "quote_id": str(quote.id),
        "status": quote.status,
    })

def _accept_quote_core(quote, engagement, client):
    """
    Shared acceptance logic used by both the dedicated Accept & Sign button
    (accept_quote view) and the chat-driven "accept the quote" action.
    Returns (ok, signed_pdf_url_or_None). ok=False means the client hasn't
    uploaded a signature yet - caller decides how to surface that.
    """
    if not client.signature_image:
        return False, None

    signed_pdf_url = sign_quote_pdf(quote, client)
    quote.signed_pdf_url = signed_pdf_url
    quote.status = 'accepted'
    quote.save()

    engagement.status = 'active'
    engagement.direct_chat_unlocked = True
    engagement.save()

    return True, signed_pdf_url


@api_view(['POST'])
@permission_classes([IsClient])
def accept_quote(request, quote_id):
    try:
        quote = own_quotes(request).get(id=quote_id)
        engagement = quote.engagement
        client = engagement.client

        ok, signed_pdf_url = _accept_quote_core(quote, engagement, client)
        if not ok:
            return Response({
                "success": False,
                "requires_signature": True,
                "message": "Please upload your signature in your Profile before signing this quote."
            }, status=status.HTTP_400_BAD_REQUEST)

        Message.objects.create(
            engagement=engagement,
            sender_type='system_ai',
            text=(
                f"The quote for '{quote.project_name}' has been signed and accepted. "
                f"Direct messaging with your consultant is now unlocked. Signed document: {signed_pdf_url}\n\n"
                "Would you also like a Non-Objection Certificate (NOC) for this engagement? Use the "
                "'Generate NOC' button above whenever you're ready."
            ),
            is_ai_thread=True,
            ai_thread_owner_id=client.id
        )

        if engagement.consultant_id:
            Message.objects.create(
                engagement=engagement,
                sender_type='system_ai',
                text=(
                    f"The client has signed and accepted the quote for '{quote.project_name}'. "
                    "Direct messaging is now unlocked."
                ),
                is_ai_thread=True,
                ai_thread_owner_id=engagement.consultant_id
            )
            _notify(
                'consultant', engagement.consultant_id,
                f"{client.organization_name or client.contact_name} accepted the quote for '{quote.project_name}'.",
                engagement=engagement, notif_type='quote_accepted'
            )

        return Response({
            "success": True,
            "message": "Quote accepted and document signed successfully.",
            "signed_pdf_url": signed_media_url(signed_pdf_url),
            "direct_chat_unlocked": True
        })
    except EngagementQuote.DoesNotExist:
        return Response({"error": "Quote not found."}, status=status.HTTP_404_NOT_FOUND)


@api_view(['POST'])
@permission_classes([IsClient])
def reject_quote(request, quote_id):
    """
    Explicit reject action (a chat/quotes-page button, not inferred from
    text) - flags the quote for revision and hands off to the existing
    "Request a Change" flow (request_quote_amendment) for the actual
    impartial review once the client explains what they'd like changed.
    """
    try:
        quote = own_quotes(request).get(id=quote_id)
    except EngagementQuote.DoesNotExist:
        return Response({"error": "Quote not found."}, status=status.HTTP_404_NOT_FOUND)

    engagement = quote.engagement
    client = engagement.client
    reason = (request.data.get('reason') or '').strip()
    client_id = request.auth.id

    quote.status = 'revision_requested'
    if reason:
        quote.client_amendments = reason
    quote.save()

    Message.objects.create(
        engagement=engagement,
        sender_type='client',
        sender_id=client_id,
        text=reason or "I'd like to request changes to this quote.",
        is_ai_thread=True,
        ai_thread_owner_id=client_id
    )

    reply = (
        "Got it - I've flagged this quote for revision. Describe what you'd like changed using "
        "'Request a Change' on the Quotes page and I'll review it impartially with your consultant."
    )
    ai_msg = Message.objects.create(
        engagement=engagement, sender_type='system_ai', text=reply, is_ai_thread=True,
        ai_thread_owner_id=client_id
    )

    if engagement.consultant_id:
        notify_text = f"The client requested a revision to the quote for '{quote.project_name}'."
        if reason:
            notify_text += f" Reason: {reason}"
        Message.objects.create(
            engagement=engagement, sender_type='system_ai', text=notify_text, is_ai_thread=True,
            ai_thread_owner_id=engagement.consultant_id
        )
        _notify(
            'consultant', engagement.consultant_id, notify_text,
            engagement=engagement, notif_type='quote_rejected'
        )

    return Response({
        "success": True,
        "status": quote.status,
        "ai_message": {"id": str(ai_msg.id), "text": ai_msg.text}
    })

# Chat action classification for the AI mediator. A message is routed to
# exactly one of a fixed set of actions rather than one catch-all keyword
# blob, so an information request ("send me the quote") can't misfire into
# the amendment-review path (which would wrongly flip the quote to
# 'negotiating' and run an LLM approve/reject judgment on a non-request).
FETCH_QUOTE_KEYWORDS = [
    'send me', 'send the', 'resend', 'show me', 'what is my quote', "what's my quote",
    'current quote', 'current price', 'view the quote', 'see the quote', 'pdf', 'my quote',
    'quote status', 'status of my quote', 'status of the quote',
]

CHANGE_QUOTE_KEYWORDS = [
    'change', 'update', 'increase', 'decrease', 'lower', 'reduce', 'discount',
    'raise', 'bump', 'extend', 'shorten', 'revise', 'amend', 'negotiat', 'adjust',
]


def classify_chat_intent(sender_type, text):
    """
    The AI mediator chat only takes an action when the message clearly asks
    for one - everything else gets a plain conversational reply (see
    audit_quote_by_client/audit_quote_for_consultant) rather than the AI
    trying to infer intent from every message. Accepting/rejecting a quote
    and generating an NOC are deliberately NOT inferable from free text at
    all - they're explicit buttons in the UI - because a chat message can
    legitimately contain words like "changes" (e.g. inside an NOC clause
    paragraph) without meaning "change the quote", and guessing wrong here
    silently mutates the quote or the NOC state.

    Returns one of 'fetch_quote' (either party, read-only, no side effects)
    or 'update_quote' (consultant only - deliberately still chat-driven
    since the consultant is asking the AI to edit their own quote, not
    guessing at a client's intent). Anything else returns 'general'.
    """
    lower = text.lower()
    if any(k in lower for k in FETCH_QUOTE_KEYWORDS):
        return 'fetch_quote'
    if sender_type == 'consultant' and any(k in lower for k in CHANGE_QUOTE_KEYWORDS):
        return 'update_quote'
    return 'general'


def _action_fetch_quote(quote):
    """
    Answers a "send me the quote" style request directly from the stored
    quote fields - no LLM call, so the price/timeline/link are always exact.
    """
    pdf_url = quote.signed_pdf_url or quote.generated_pdf_url
    lines = [
        f"Here is your current quote for '{quote.project_name}':",
        f"- Price: ${quote.final_price}",
        f"- Timeline: {quote.timeline_weeks} weeks",
        f"- Status: {quote.status.replace('_', ' ')}",
    ]
    if quote.pointers:
        lines.append(f"- Deliverables: {quote.pointers}")
    if pdf_url:
        lines.append(f"- Document: {pdf_url}")
    return "\n".join(lines)


def _action_consultant_update_quote(engagement, quote, instruction_text):
    """
    Applies a consultant's requested change to their own quote directly (no
    impartial-review gate - the consultant owns the quote) and auto-sends
    the updated quote to the client, same as when the quote was first
    issued.
    """
    update = parse_consultant_quote_update(quote, instruction_text)

    changed = False
    if update.get('new_price') is not None:
        quote.final_price = update['new_price']
        changed = True
    if update.get('new_timeline_weeks') is not None:
        quote.timeline_weeks = update['new_timeline_weeks']
        changed = True
    if update.get('new_pointers'):
        quote.pointers = update['new_pointers']
        changed = True

    if changed:
        quote.generated_pdf_url = generate_quote_pdf(quote)
        quote.status = 'sent_to_client'
        quote.save()

        if engagement.client_id:
            Message.objects.create(
                engagement=engagement,
                sender_type='system_ai',
                text=(
                    f"Your consultant updated the quote for '{quote.project_name}'. "
                    f"New price: ${quote.final_price} over {quote.timeline_weeks} weeks. "
                    f"Document: {quote.generated_pdf_url}"
                ),
                is_ai_thread=True,
                ai_thread_owner_id=engagement.client_id
            )
            _notify(
                'client', engagement.client_id,
                f"Your consultant updated the quote for '{quote.project_name}' - new price ${quote.final_price} over {quote.timeline_weeks} weeks.",
                engagement=engagement, notif_type='quote_updated'
            )

    return update['explanation'], changed


def _stage_amendment_suggestion(quote, message_text):
    """
    Shared logic: runs the unbiased AI review against a quote and stages the
    result as a pending suggestion for the consultant to accept or reject -
    it is never applied to the quote directly. The consultant has the final
    say via resolve_amendment.
    """
    quote.client_amendments = message_text
    quote.pending_amendment_text = message_text
    quote.status = 'negotiating'

    review = review_quote_amendment(quote, message_text)

    quote.pending_suggested_price = review.get('updated_price') if review['decision'] in ('approved', 'partial') else None
    quote.pending_suggested_timeline_weeks = review.get('updated_timeline_weeks') if review['decision'] in ('approved', 'partial') else None
    quote.pending_suggested_pointers = review.get('updated_pointers') if review['decision'] in ('approved', 'partial') else None
    quote.pending_amendment_explanation = review['explanation']
    quote.save()

    return review


@api_view(['POST'])
@permission_classes([IsClientOrConsultant])
def ai_chat_message(request, engagement_id):
    try:
        engagement = own_engagements(request).get(id=engagement_id)
        text = request.data.get('text', '')
        # The sender also owns the AI thread: it is their private mediator conversation.
        owner_id = request.auth.id
        sender_type = request.auth.role

        # Save the sender's message in their own private AI thread
        Message.objects.create(
            engagement=engagement,
            sender_type=sender_type,
            sender_id=owner_id,
            text=text,
            is_ai_thread=True,
            ai_thread_owner_id=owner_id
        )

        # Any quote at all (not just an open one) - lets fetch/status-check
        # and "is this already accepted" answers work post-acceptance too.
        latest_quote = engagement.quotes.exclude(status='archived').order_by('-created_at').first()
        open_quote = latest_quote if latest_quote and latest_quote.status in ('sent_to_client', 'negotiating') else None

        # The AI only takes an action (fetch the quote, or a consultant
        # editing their own quote) when the message clearly asks for one.
        # Accepting/rejecting a quote and generating an NOC are explicit
        # buttons, not something inferred from chat text - see
        # classify_chat_intent for why. Everything else is a plain
        # conversational reply with no side effects, same as a normal bot.
        if not latest_quote:
            response_text = "I don't see any active quotes on this engagement yet. Once your consultant sends one, I can review pricing or scope requests here."
        else:
            action = classify_chat_intent(sender_type, text)

            if action == 'fetch_quote':
                response_text = _action_fetch_quote(latest_quote)
            elif action == 'update_quote' and open_quote:
                response_text, _ = _action_consultant_update_quote(engagement, open_quote, text)
            elif sender_type == 'consultant':
                response_text = audit_quote_for_consultant(latest_quote, text)
            else:
                response_text = audit_quote_by_client(latest_quote, text)

        ai_msg = Message.objects.create(
            engagement=engagement,
            sender_type='system_ai',
            text=response_text,
            is_ai_thread=True,
            ai_thread_owner_id=owner_id
        )

        return Response({
            "success": True,
            "ai_message": {
                "id": str(ai_msg.id),
                "sender_type": "system_ai",
                "text": sign_message_links(ai_msg.text, engagement),
                "is_ai_thread": ai_msg.is_ai_thread,
                "created_at": ai_msg.created_at
            }
        })
    except Engagement.DoesNotExist:
        return Response({"error": "Engagement not found."}, status=status.HTTP_404_NOT_FOUND)


@api_view(['POST'])
@permission_classes([IsClient])
def upload_client_signature(request, client_id):
    try:
        client = Client.objects.get(id=client_id)
    except Client.DoesNotExist:
        return Response({"error": "Client not found."}, status=status.HTTP_404_NOT_FOUND)

    if 'file' not in request.FILES:
        return Response({"error": "No file provided."}, status=status.HTTP_400_BAD_REQUEST)

    client.signature_image = request.FILES['file']
    client.save()

    return Response({
        "success": True,
        "message": "Signature uploaded successfully.",
        "signature_image": file_url(client.signature_image)
    })


@api_view(['POST'])
@permission_classes([IsConsultant])
def upload_consultant_signature(request, consultant_id):
    try:
        consultant = Consultant.objects.get(id=consultant_id)
    except Consultant.DoesNotExist:
        return Response({"error": "Consultant not found."}, status=status.HTTP_404_NOT_FOUND)

    if 'file' not in request.FILES:
        return Response({"error": "No file provided."}, status=status.HTTP_400_BAD_REQUEST)

    consultant.signature_image = request.FILES['file']
    consultant.save()

    return Response({
        "success": True,
        "message": "Signature uploaded successfully.",
        "signature_image": file_url(consultant.signature_image)
    })


@api_view(['POST'])
@permission_classes([IsClient])
def request_quote_amendment(request, quote_id):
    """
    Client-requested change to an already-issued quote. The AI mediator
    reviews it impartially and stages a suggested resolution, but does NOT
    apply it - the consultant reviews the suggestion in a popup and either
    accepts it (optionally editing further before resending) or rejects it,
    via resolve_amendment below.
    """
    try:
        quote = own_quotes(request).get(id=quote_id)
    except EngagementQuote.DoesNotExist:
        return Response({"error": "Quote not found."}, status=status.HTTP_404_NOT_FOUND)

    engagement = quote.engagement
    amendment_text = request.data.get('amendment_text', '').strip()
    client_id = request.auth.id

    if not amendment_text:
        return Response({"error": "Please describe the change you'd like to request."}, status=status.HTTP_400_BAD_REQUEST)

    Message.objects.create(
        engagement=engagement,
        sender_type='client',
        sender_id=client_id,
        text=amendment_text,
        is_ai_thread=True,
        ai_thread_owner_id=client_id
    )

    review = _stage_amendment_suggestion(quote, amendment_text)

    reply_text = (
        "Thanks - I've reviewed your request and passed a suggestion along to your consultant "
        "for their sign-off. You'll hear back here once they've responded."
    )
    ai_msg = Message.objects.create(
        engagement=engagement,
        sender_type='system_ai',
        text=reply_text,
        is_ai_thread=True,
        ai_thread_owner_id=client_id
    )

    if engagement.consultant_id:
        Message.objects.create(
            engagement=engagement,
            sender_type='system_ai',
            text=(
                f"Your client requested an amendment to the quote for '{quote.project_name}': \"{amendment_text}\"\n\n"
                f"AI mediator's suggestion: {review['explanation']}\n\n"
                "Review it in the popup here to accept (and adjust before resending) or reject."
            ),
            is_ai_thread=True,
            ai_thread_owner_id=engagement.consultant_id
        )
        _notify(
            'consultant', engagement.consultant_id,
            f"The client requested an amendment to the quote for '{quote.project_name}' - review it to respond.",
            engagement=engagement, notif_type='quote_amendment_requested'
        )

    return Response({
        "success": True,
        "quote": {
            "id": str(quote.id),
            "final_price": float(quote.final_price),
            "timeline_weeks": quote.timeline_weeks,
            "pointers": quote.pointers,
            "status": quote.status,
            "pending_amendment_text": quote.pending_amendment_text,
            "pending_amendment_explanation": quote.pending_amendment_explanation,
        },
        "ai_message": {
            "id": str(ai_msg.id),
            "text": ai_msg.text,
        }
    })


@api_view(['POST'])
@permission_classes([IsConsultant])
def resolve_amendment(request, quote_id):
    """
    Consultant's decision on a pending amendment suggestion (see
    request_quote_amendment/_stage_amendment_suggestion). Reject leaves the
    quote exactly as it was and ends this round - the client can request
    another amendment later. Accept applies whatever final values the
    consultant submits (prefilled client-side from the AI's suggestion, but
    editable - this is the one point where price is a negotiated mutual
    agreement rather than AI-locked) and resends to the client.
    """
    try:
        quote = own_quotes(request).select_related('engagement').get(id=quote_id)
    except EngagementQuote.DoesNotExist:
        return Response({"error": "Quote not found."}, status=status.HTTP_404_NOT_FOUND)

    engagement = quote.engagement
    approved = bool(request.data.get('approved', False))

    if not approved:
        quote.pending_amendment_text = None
        quote.pending_suggested_price = None
        quote.pending_suggested_timeline_weeks = None
        quote.pending_suggested_pointers = None
        quote.pending_amendment_explanation = None
        quote.status = 'sent_to_client'
        quote.save()

        reply = f"Your consultant reviewed your amendment request and decided to keep the quote for '{quote.project_name}' as-is."
        ai_msg = Message.objects.create(
            engagement=engagement, sender_type='system_ai', text=reply, is_ai_thread=True,
            ai_thread_owner_id=engagement.client_id
        )
        if engagement.client_id:
            _notify(
                'client', engagement.client_id, reply,
                engagement=engagement, notif_type='quote_amendment_rejected'
            )
        return Response({
            "success": True,
            "approved": False,
            "quote": {"id": str(quote.id), "status": quote.status},
            "ai_message": {"id": str(ai_msg.id), "text": sign_message_links(ai_msg.text, engagement)},
        })

    final_price = request.data.get('final_price')
    timeline_weeks = request.data.get('timeline_weeks')
    pointers = request.data.get('pointers')
    tncs = request.data.get('terms_and_conditions')

    if final_price is not None:
        quote.final_price = final_price
    if timeline_weeks is not None:
        quote.timeline_weeks = timeline_weeks
    if pointers is not None:
        quote.pointers = pointers
    if tncs is not None:
        quote.terms_and_conditions = tncs

    quote.ai_review_notes = quote.pending_amendment_explanation
    quote.pending_amendment_text = None
    quote.pending_suggested_price = None
    quote.pending_suggested_timeline_weeks = None
    quote.pending_suggested_pointers = None
    quote.pending_amendment_explanation = None
    quote.status = 'sent_to_client'
    quote.save()

    quote.generated_pdf_url = generate_quote_pdf(quote)
    quote.save()

    reply = (
        f"Your consultant updated the quote for '{quote.project_name}' based on your request. "
        f"New price: ${quote.final_price} over {quote.timeline_weeks} weeks. Document: {quote.generated_pdf_url}"
    )
    ai_msg = Message.objects.create(
        engagement=engagement, sender_type='system_ai', text=reply, is_ai_thread=True,
        ai_thread_owner_id=engagement.client_id
    )
    if engagement.client_id:
        _notify(
            'client', engagement.client_id,
            f"Your consultant updated the quote for '{quote.project_name}' - new price ${quote.final_price} over {quote.timeline_weeks} weeks.",
            engagement=engagement, notif_type='quote_updated'
        )

    return Response({
        "success": True,
        "approved": True,
        "quote": {
            "id": str(quote.id),
            "final_price": float(quote.final_price),
            "timeline_weeks": quote.timeline_weeks,
            "pointers": quote.pointers,
            "status": quote.status,
            "generated_pdf_url": signed_media_url(quote.generated_pdf_url),
        },
        "ai_message": {"id": str(ai_msg.id), "text": sign_message_links(ai_msg.text, engagement)},
    })


@api_view(['POST'])
@permission_classes([IsClient])
def generate_noc(request, engagement_id):
    try:
        engagement = own_engagements(request).select_related('client').get(id=engagement_id)
    except Engagement.DoesNotExist:
        return Response({"error": "Engagement not found."}, status=status.HTTP_404_NOT_FOUND)

    client = engagement.client
    if not client.signature_image:
        return Response({
            "success": False,
            "requires_signature": True,
            "message": "Please upload your signature in your Profile before generating the NOC."
        }, status=status.HTTP_400_BAD_REQUEST)

    clauses = request.data.get('clauses', '').strip()
    client_id = request.auth.id
    if not clauses:
        return Response({"error": "Please provide the clause(s) for the NOC."}, status=status.HTTP_400_BAD_REQUEST)

    # Callable directly (e.g. from the Generate NOC modal) without a separate
    # "yes I want an NOC" step first - keep noc_requested consistent either way.
    ai_review = review_noc_clauses(engagement, clauses)

    engagement.noc_requested = True
    engagement.noc_pending_clauses = clauses
    engagement.noc_ai_suggestion = ai_review['suggested_clauses']
    engagement.noc_status = 'consultant_review'
    engagement.save()

    Message.objects.create(
        engagement=engagement, sender_type='client', sender_id=client_id, text=clauses, is_ai_thread=True,
        ai_thread_owner_id=client_id
    )
    ai_msg = Message.objects.create(
        engagement=engagement,
        sender_type='system_ai',
        text="Your requested NOC clauses have been sent to your consultant for review.",
        is_ai_thread=True,
        ai_thread_owner_id=client_id
    )

    if engagement.consultant_id:
        Message.objects.create(
            engagement=engagement,
            sender_type='system_ai',
            text=(
                f"Your client has requested a Non-Objection Certificate: \"{clauses}\"\n\n"
                f"AI mediator's suggestion: {ai_review['explanation']}\n\n"
                "Review it in the popup here to accept (and adjust before signing) or request changes."
            ),
            is_ai_thread=True,
            ai_thread_owner_id=engagement.consultant_id
        )
        _notify(
            'consultant', engagement.consultant_id,
            "Your client submitted a Non-Objection Certificate for your review.",
            engagement=engagement, notif_type='noc_submitted'
        )

    return Response({
        "success": True,
        "noc_status": engagement.noc_status,
        "noc_pending_clauses": engagement.noc_pending_clauses,
        "noc_ai_suggestion": engagement.noc_ai_suggestion,
        "ai_message": {"id": str(ai_msg.id), "text": ai_msg.text}
    })


@api_view(['POST'])
@permission_classes([IsConsultant])
def consultant_review_noc(request, engagement_id):
    """
    Consultant's decision on the client's pending NOC clause request (see
    generate_noc, which stages noc_pending_clauses + an AI suggestion but
    never applies it). Request-changes leaves noc_clauses untouched and ends
    this round - the client can resubmit. Approve writes the consultant's
    final clause text (prefilled client-side from the AI suggestion, but
    editable) to noc_clauses and signs.
    """
    try:
        engagement = own_engagements(request).select_related('consultant').get(id=engagement_id)
    except Engagement.DoesNotExist:
        return Response({"error": "Engagement not found."}, status=status.HTTP_404_NOT_FOUND)

    consultant = engagement.consultant
    approved = bool(request.data.get('approved', False))
    notes = (request.data.get('notes') or '').strip()
    final_clauses = (request.data.get('final_clauses') or '').strip()
    consultant_id = request.auth.id

    if approved:
        if not consultant or not consultant.signature_image:
            return Response({
                "success": False,
                "requires_signature": True,
                "message": "Please upload your signature in your Profile before approving the NOC."
            }, status=status.HTTP_400_BAD_REQUEST)

        engagement.noc_clauses = final_clauses or engagement.noc_ai_suggestion or engagement.noc_pending_clauses
        engagement.noc_pending_clauses = None
        engagement.noc_ai_suggestion = None
        engagement.noc_status = 'signed'
        engagement.save()
        noc_url = generate_noc_document(engagement)
        engagement.noc_document_url = noc_url
        engagement.save()

        reply = f"The consultant has approved the NOC. Final document: {noc_url}"
    else:
        engagement.noc_pending_clauses = None
        engagement.noc_ai_suggestion = None
        engagement.noc_status = 'pending'
        engagement.save()
        reply = f"The consultant requested changes to the NOC clauses: {notes or 'Please revise and resubmit.'}"

    Message.objects.create(
        engagement=engagement,
        sender_type='consultant',
        sender_id=consultant_id,
        text=notes or ("Approved" if approved else "Requested changes"),
        is_ai_thread=True,
        ai_thread_owner_id=consultant_id
    )
    ai_msg = Message.objects.create(
        engagement=engagement, sender_type='system_ai', text=reply, is_ai_thread=True,
        ai_thread_owner_id=consultant_id
    )

    # The outcome affects the client too (especially if changes were
    # requested, since they need to revise) - let them know in their own
    # private thread.
    if engagement.client_id:
        Message.objects.create(
            engagement=engagement, sender_type='system_ai', text=reply, is_ai_thread=True,
            ai_thread_owner_id=engagement.client_id
        )
        _notify(
            'client', engagement.client_id, reply,
            engagement=engagement, notif_type='noc_reviewed'
        )

    return Response({
        "success": True,
        "noc_status": engagement.noc_status,
        "noc_document_url": signed_media_url(engagement.noc_document_url),
        "ai_message": {"id": str(ai_msg.id), "text": sign_message_links(ai_msg.text, engagement)}
    })


@api_view(['POST'])
@permission_classes([IsClient])
def request_reassignment(request, engagement_id):
    try:
        engagement = own_engagements(request).select_related('client').get(id=engagement_id)
    except Engagement.DoesNotExist:
        return Response({"error": "Engagement not found."}, status=status.HTTP_404_NOT_FOUND)

    reason = (request.data.get('reason') or '').strip()

    engagement.consultant = None
    engagement.consultant_acceptance_status = 'pending'
    engagement.reassign_requested = True
    engagement.reassign_reason = reason
    # Sever the old consultant's unlocked direct line - a fresh unlock
    # happens naturally once the client accepts a quote from whichever
    # consultant is assigned next.
    engagement.direct_chat_unlocked = False
    engagement.save()

    # Archive (don't delete) any quote that was still live/negotiable under
    # the old consultant, so it stops being editable but stays on record.
    # Already-accepted (signed/paid) quotes are left untouched.
    engagement.quotes.filter(
        status__in=['pending_admin', 'sent_to_client', 'negotiating', 'ai_verifying']
    ).update(status='archived')

    client = engagement.client
    client.assigned_consultant_id = None
    client.assignment_status = 'unassigned'
    client.save()

    Notification.objects.create(
        recipient_type='admin',
        notif_type='reassignment_requested',
        engagement=engagement,
        message=f"{client.organization_name or client.contact_name} requested a different consultant. Reason: {reason or 'Not specified'}",
    )

    return Response({
        "success": True,
        "message": "Your request has been sent to our team. We'll assign a new consultant shortly."
    })

