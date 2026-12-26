import os
import json
from groq import Groq

# Groq model IDs. Groq retires models over time; list the ones your key can use with
# Groq(api_key=...).models.list() and update these two lines when one disappears.
AI_MODEL_LARGE = "openai/gpt-oss-120b"
AI_MODEL_SMALL = "openai/gpt-oss-20b"

# Initialize Groq client
# Fallback to a placeholder if not found, but it should be set in environment
api_key = os.environ.get("GROQ_API_KEY", "")
client = Groq(api_key=api_key)

def match_consultant_to_engagement(engagement, consultants):
    """
    Semantically matches a new project to the single best-fit available
    consultant. Unlike a plain keyword/tag intersection, this treats
    closely related or synonymous terms as a match (e.g. "PE" / "Private
    Equity" / "Private Equity Fund", or "Fintech" relating to both
    "Financial Services" and "Technology"), so wording differences between
    how a project is described and how a consultant lists their expertise
    don't cause a real match to be missed.

    `consultants` must be a non-empty list of Consultant objects. Returns a
    dict {"consultant_id": <uuid str or None>, "rationale": str,
    "confidence": float} - the caller is responsible for validating that
    the returned id is actually one of the candidates before trusting it.
    """
    if not api_key or not consultants:
        return None

    candidates_text = "\n".join(
        f"- id: {c.id} | name: {c.full_name} | expertise: {', '.join(c.domain_expertise or []) or 'Not specified'} | "
        f"years_experience: {c.years_experience if c.years_experience is not None else 'unknown'} | bio: {c.bio or 'N/A'}"
        for c in consultants
    )

    prompt = f"""
    You are CONSSOR's consultant-matching specialist. Given a new project and a list of currently
    available consultants, pick the SINGLE consultant whose expertise best fits this project.

    PROJECT:
    - Domain/Industry: {engagement.domain or 'Not specified'}
    - Services requested: {', '.join(engagement.scope) if engagement.scope else 'Not specified'}
    - Stage: {engagement.stage or 'Not specified'}
    - Description: {engagement.description or 'Not provided'}
    - Task: {engagement.task or 'Not provided'}

    AVAILABLE CONSULTANTS:
    {candidates_text}

    Treat closely related or synonymous terms as a match (e.g. "PE" / "Private Equity" / "Private
    Equity Fund" are the same domain; "Fintech" relates to both "Financial Services" and
    "Technology"). If NONE of the consultants have any relevant expertise at all, return null for
    consultant_id rather than forcing a weak match.

    Respond ONLY with valid JSON:
    {{
      "consultant_id": "<one of the ids listed above, or null>",
      "rationale": "<1-2 sentence explanation referencing the specific matching expertise>",
      "confidence": <0.0-1.0>
    }}
    """

    try:
        response = client.chat.completions.create(
            messages=[{"role": "user", "content": prompt}],
            model=AI_MODEL_SMALL,
            reasoning_effort="low",
            temperature=0.2,
            response_format={"type": "json_object"}
        )
        result = json.loads(response.choices[0].message.content)
        return {
            'consultant_id': result.get('consultant_id'),
            'rationale': result.get('rationale', ''),
            'confidence': result.get('confidence', 0.0),
        }
    except Exception as e:
        print(f"Groq API Error: {e}")
        return None


def audit_quote_by_client(quote, client_message):
    """
    Calls Groq to audit the quote when requested by the client in the chat.
    """
    if not api_key:
        return "I am unable to process audits right now (API Key missing)."

    prompt = f"""
    You are the 'Conssor AI Mediator', an unbiased expert evaluating a consultant's quote for a client.

    Quote Details:
    Project Name: {quote.project_name}
    Price: ${quote.final_price}
    Timeline: {quote.timeline_weeks} weeks
    MVP Description: {quote.mvp_description}
    Deliverables: {quote.pointers}

    The client says: "{client_message}"

    Respond directly and naturally to what the client actually said. Keep your response EXTREMELY short and punchy.
    Do NOT write a long letter. Do NOT use greetings like "Dear Client" or sign-offs.
    Do NOT force in an "audit" or "negotiate" menu unless they actually asked for one - repeating the same
    boilerplate options every message is confusing and reads like a stuck bot.
    If they ask for an audit, give 2-3 brief bullet points on whether the timeline and price make sense.
    If they want to change the price/timeline/scope, tell them to use the "Request a Change" option on the
    Quotes page so it gets a proper review - do not attempt to apply any change yourself here.
    If they seem ready to move forward, tell them to use the Accept button in this chat (or on the Quotes
    page) to formally accept and sign - do not treat any chat text as an acceptance yourself.
    If they mention an NOC (Non-Objection Certificate), tell them to use the "Generate NOC" button in this
    chat - do not try to collect clause text here.
    Whenever you reference the price or timeline, state the exact figures above (e.g. "$X over Y weeks") - never speak in vague terms like "a fair price".
    """

    try:
        response = client.chat.completions.create(
            messages=[{"role": "system", "content": prompt}],
            model=AI_MODEL_SMALL,
            reasoning_effort="low",
            temperature=0.5
        )

        return response.choices[0].message.content
    except Exception as e:
        print(f"Groq API Error: {e}")
        return "I am currently experiencing technical difficulties processing your audit."


def audit_quote_for_consultant(quote, consultant_message):
    """
    Calls Groq to answer a consultant's general question about their own
    submitted quote in the chat (not a change request - see
    parse_consultant_quote_update for that).
    """
    if not api_key:
        return "I am unable to process this right now (API Key missing)."

    prompt = f"""
    You are the 'Conssor AI Mediator', helping a consultant review the quote they submitted for their client.

    Quote Details:
    Project Name: {quote.project_name}
    Price: ${quote.final_price}
    Timeline: {quote.timeline_weeks} weeks
    MVP Description: {quote.mvp_description}
    Deliverables: {quote.pointers}
    Status: {quote.status}

    The consultant says: "{consultant_message}"

    Respond directly to the consultant (not the client). Keep your response EXTREMELY short, punchy, and formatted as a brief list of steps or points.
    Do NOT write a long letter. Do NOT use greetings or sign-offs.
    Do NOT force in the same boilerplate menu every message - respond to what they actually asked.
    Whenever you reference the price or timeline, state the exact figures above (e.g. "$X over Y weeks") - never speak in vague terms like "a fair price".
    If they want to change the price, timeline, or scope, tell them to state the new value directly (e.g. "update the price to $5000") and you'll apply it.
    """

    try:
        response = client.chat.completions.create(
            messages=[{"role": "system", "content": prompt}],
            model=AI_MODEL_SMALL,
            reasoning_effort="low",
            temperature=0.5
        )

        return response.choices[0].message.content
    except Exception as e:
        print(f"Groq API Error: {e}")
        return "I am currently experiencing technical difficulties processing that."


def review_quote_amendment(quote, amendment_text):
    """
    Impartially reviews a client's requested change to a quote. Does not
    simply defer to the client or the consultant - weighs the request
    against the existing scope/price/timeline and decides what, if
    anything, should change.
    """
    if not api_key:
        return {
            'decision': 'rejected',
            'updated_price': None,
            'updated_timeline_weeks': None,
            'updated_pointers': None,
            'explanation': 'Unable to process amendment right now (AI service unavailable).'
        }

    prompt = f"""
    You are the 'Conssor AI Mediator', an unbiased third party reviewing a client's requested
    amendment to an already-issued consulting quote. You do not automatically side with the
    client or the consultant - you judge the request on its merits against the existing scope.

    Current Quote:
    Project Name: {quote.project_name}
    Price: ${quote.final_price}
    Timeline: {quote.timeline_weeks} weeks
    MVP Description: {quote.mvp_description}
    Deliverables: {quote.pointers}

    Client's requested amendment: "{amendment_text}"

    Decide whether this amendment is reasonable given the current scope. You may fully approve,
    partially approve (e.g. adjust price/timeline moderately), or reject it with a clear reason.

    Respond ONLY in valid JSON with exactly these keys:
    "decision": one of "approved", "partial", "rejected"
    "updated_price": number (new final price if changed, otherwise the original price)
    "updated_timeline_weeks": integer (new timeline if changed, otherwise the original)
    "updated_pointers": string or null (revised deliverables text only if scope changed, else null)
    "explanation": string (short, plain, addressed to the client, explaining the decision - always state
    the exact resulting dollar figure and week count, never speak in vague terms like "a fair price")
    """

    try:
        response = client.chat.completions.create(
            messages=[{"role": "user", "content": prompt}],
            model=AI_MODEL_SMALL,
            reasoning_effort="low",
            temperature=0.2,
            response_format={"type": "json_object"}
        )
        result = json.loads(response.choices[0].message.content)
        return {
            'decision': result.get('decision', 'rejected'),
            'updated_price': result.get('updated_price'),
            'updated_timeline_weeks': result.get('updated_timeline_weeks'),
            'updated_pointers': result.get('updated_pointers'),
            'explanation': result.get('explanation', 'No explanation provided.'),
        }
    except Exception as e:
        print(f"Groq API Error: {e}")
        return {
            'decision': 'rejected',
            'updated_price': None,
            'updated_timeline_weeks': None,
            'updated_pointers': None,
            'explanation': 'I ran into a technical issue reviewing this amendment. Please try again shortly.'
        }


def suggest_relevant_tags(project_summary, task, domain_candidates, scope_candidates):
    """
    Reads the client's free-text project description (onboarding step 1) and
    narrows down the fixed industry/service tag lists to the subset actually
    relevant to what they described, so onboarding step 2 doesn't force them
    to hunt through every vertical/service the platform supports.

    Returns {"domain_tags": [...], "engagement_scope": [...]} restricted to
    items present in the given candidate lists - the caller should still
    validate the response against the candidates (a hallucinated tag must
    never leak through) and fall back to the full candidate lists if this
    returns empty or the API is unavailable.
    """
    if not api_key or not domain_candidates or not scope_candidates:
        return {"domain_tags": [], "engagement_scope": []}

    prompt = f"""
    You are CONSSOR's onboarding assistant. A prospective client just described their project.
    From the two fixed lists below, pick ONLY the entries that are actually relevant to what
    they described - do not invent new entries, and do not include an entry just because it's
    common; only include genuine matches. It's fine to return few entries, or entries from only
    one list, if that's all that's relevant.

    PROJECT DESCRIPTION: "{project_summary}"
    SPECIFIC TASK / OBJECTIVE: "{task or 'Not provided'}"

    INDUSTRY VERTICALS (choose relevant ones only): {', '.join(domain_candidates)}
    CONSULTING SERVICES (choose relevant ones only): {', '.join(scope_candidates)}

    Respond ONLY with valid JSON:
    {{
      "domain_tags": ["<exact entries from the INDUSTRY VERTICALS list>"],
      "engagement_scope": ["<exact entries from the CONSULTING SERVICES list>"]
    }}
    """

    try:
        response = client.chat.completions.create(
            messages=[{"role": "user", "content": prompt}],
            model=AI_MODEL_SMALL,
            reasoning_effort="low",
            temperature=0.2,
            response_format={"type": "json_object"}
        )
        result = json.loads(response.choices[0].message.content)
        domain_set = set(domain_candidates)
        scope_set = set(scope_candidates)
        return {
            "domain_tags": [t for t in result.get('domain_tags', []) if t in domain_set],
            "engagement_scope": [s for s in result.get('engagement_scope', []) if s in scope_set],
        }
    except Exception as e:
        print(f"Groq API Error: {e}")
        return {"domain_tags": [], "engagement_scope": []}


def review_noc_clauses(engagement, requested_clauses):
    """
    Impartially reviews the clause text a client is requesting for a
    Non-Objection Certificate before it goes to the consultant. Unlike
    review_quote_amendment there's no numeric approve/partial/reject
    decision to make - clause wording isn't a price - so this just offers a
    cleaned-up/tightened suggestion and a short explanation. The consultant
    always makes the final accept/reject call; this is never auto-applied.
    """
    if not api_key:
        return {
            'suggested_clauses': requested_clauses,
            'explanation': 'Unable to review these clauses right now (AI service unavailable) - shown as submitted.'
        }

    prompt = f"""
    You are the 'Conssor AI Mediator', reviewing the clause text a client wants included in a
    Non-Objection Certificate (NOC) for their consulting engagement, before it's sent to the
    consultant for approval.

    Engagement: {engagement.title} ({engagement.domain or 'Not specified'})

    Client's requested clause text: "{requested_clauses}"

    Tighten the wording for clarity and neutrality if needed, but do not change the substance or
    intent of what the client is asking for. If the text is already clear and reasonable, return
    it unchanged.

    Respond ONLY in valid JSON with exactly these keys:
    "suggested_clauses": string (the reviewed/tightened clause text)
    "explanation": string (1-2 short sentences addressed to the consultant, explaining what, if
    anything, was adjusted and why)
    """

    try:
        response = client.chat.completions.create(
            messages=[{"role": "user", "content": prompt}],
            model=AI_MODEL_SMALL,
            reasoning_effort="low",
            temperature=0.2,
            response_format={"type": "json_object"}
        )
        result = json.loads(response.choices[0].message.content)
        return {
            'suggested_clauses': result.get('suggested_clauses') or requested_clauses,
            'explanation': result.get('explanation', 'No adjustments suggested.'),
        }
    except Exception as e:
        print(f"Groq API Error: {e}")
        return {
            'suggested_clauses': requested_clauses,
            'explanation': 'I ran into a technical issue reviewing these clauses. Shown as submitted.'
        }


def parse_consultant_quote_update(quote, instruction_text):
    """
    Extracts the price/timeline/scope change a consultant is asking the AI
    to apply to their own quote. Unlike review_quote_amendment, this is not
    an impartial review - the consultant owns the quote, so whatever they
    ask to change is applied directly. Only the fields the consultant
    actually mentioned should come back non-null.
    """
    if not api_key:
        return {
            'new_price': None,
            'new_timeline_weeks': None,
            'new_pointers': None,
            'explanation': 'Unable to process this update right now (AI service unavailable).'
        }

    prompt = f"""
    You are the 'Conssor AI Mediator'. A consultant is asking you to update the quote they submitted
    for their client. Extract exactly what they want changed - do not invent changes they didn't ask for.

    Current Quote:
    Project Name: {quote.project_name}
    Price: ${quote.final_price}
    Timeline: {quote.timeline_weeks} weeks
    Deliverables: {quote.pointers}

    Consultant's instruction: "{instruction_text}"

    Respond ONLY in valid JSON with exactly these keys:
    "new_price": number or null (only if the consultant asked to change the price)
    "new_timeline_weeks": integer or null (only if the consultant asked to change the timeline)
    "new_pointers": string or null (only if the consultant asked to change deliverables/scope)
    "explanation": string (short, plain, addressed to the consultant, confirming exactly what changed -
    always state the exact resulting dollar figure and week count, never speak in vague terms)
    """

    try:
        response = client.chat.completions.create(
            messages=[{"role": "user", "content": prompt}],
            model=AI_MODEL_SMALL,
            reasoning_effort="low",
            temperature=0.2,
            response_format={"type": "json_object"}
        )
        result = json.loads(response.choices[0].message.content)
        return {
            'new_price': result.get('new_price'),
            'new_timeline_weeks': result.get('new_timeline_weeks'),
            'new_pointers': result.get('new_pointers'),
            'explanation': result.get('explanation', 'Quote updated.'),
        }
    except Exception as e:
        print(f"Groq API Error: {e}")
        return {
            'new_price': None,
            'new_timeline_weeks': None,
            'new_pointers': None,
            'explanation': 'I ran into a technical issue applying this update. Please try again shortly.'
        }


