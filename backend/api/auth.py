"""
Who is calling, and what they may touch.

Login returns a signed token that expires. Every other request sends it as
"Authorization: Bearer <token>". Views must take the caller's identity from
request.auth, never from ids in the URL or body, and load projects through
own_engagements() / own_quotes() so nobody can reach somebody else's.
"""
import re
from dataclasses import dataclass
from urllib.parse import unquote

from django.conf import settings
from django.contrib.auth.models import User
from django.core import signing
from django.http import FileResponse, Http404
from django.utils._os import safe_join
from django.utils.crypto import constant_time_compare
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed, Throttled
from rest_framework.permissions import BasePermission
from rest_framework.throttling import SimpleRateThrottle

from .models import Client, Consultant, Engagement, EngagementQuote

TOKEN_SALT = 'conssor.auth.token'
MEDIA_SALT = 'conssor.auth.media'


# --- Tokens ---

@dataclass
class Identity:
    role: str  # 'client', 'consultant' or 'admin'
    user: User
    profile: object = None  # the Client or Consultant; None for admins

    @property
    def id(self):
        return self.profile.id if self.profile else None


def issue_token(user, role):
    # The session hash changes with the password, so a password change ends old logins.
    return signing.dumps({'u': user.pk, 'r': role, 'h': user.get_session_auth_hash()}, salt=TOKEN_SALT)


def load_identity(user, role):
    """The user's current identity in this role, or None if they no longer hold it."""
    if role == 'admin':
        return Identity('admin', user) if user.is_staff else None
    model = {'client': Client, 'consultant': Consultant}.get(role)
    profile = model.objects.filter(user=user).first() if model else None
    return Identity(role, user, profile) if profile else None


class BearerAuthentication(BaseAuthentication):
    def authenticate_header(self, request):
        return 'Bearer'

    def authenticate(self, request):
        parts = get_authorization_header(request).split()
        if not parts or parts[0].lower() != b'bearer':
            return None
        expired = AuthenticationFailed('Your session has ended. Please sign in again.')
        try:
            data = signing.loads(parts[1].decode(), salt=TOKEN_SALT, max_age=settings.AUTH_TOKEN_MAX_AGE)
            user = User.objects.get(pk=data['u'], is_active=True)
        except (IndexError, UnicodeDecodeError, signing.BadSignature, User.DoesNotExist):
            raise expired
        if not constant_time_compare(data['h'], user.get_session_auth_hash()):
            raise expired
        identity = load_identity(user, data['r'])
        if not identity:
            raise expired
        return user, identity


# --- Permissions ---

class _RolePermission(BasePermission):
    roles = ()

    def has_permission(self, request, view):
        identity = request.auth
        if not isinstance(identity, Identity) or identity.role not in self.roles:
            return False
        # Routes such as client/<client_id>/quotes/ are only for that client
        url_id = view.kwargs.get(f'{identity.role}_id')
        return url_id is None or url_id == identity.id


class IsAdmin(_RolePermission):
    roles = ('admin',)


class IsClient(_RolePermission):
    roles = ('client',)


class IsConsultant(_RolePermission):
    roles = ('consultant',)


class IsClientOrConsultant(_RolePermission):
    roles = ('client', 'consultant')


class IsSignedIn(_RolePermission):
    """Also the default for every view, so a new route is never public by accident."""
    roles = ('client', 'consultant', 'admin')


def own_engagements(request):
    """The projects the caller may see: their own, or all of them for admins."""
    identity = request.auth
    if identity.role == 'admin':
        return Engagement.objects.all()
    return Engagement.objects.filter(**{identity.role: identity.profile})


def own_quotes(request):
    return EngagementQuote.objects.filter(engagement__in=own_engagements(request))


# --- Login attempt limits ---

class LoginIPThrottle(SimpleRateThrottle):
    scope = 'login_ip'
    rate = '20/minute'

    def get_cache_key(self, request, view):
        return self.cache_format % {'scope': self.scope, 'ident': self.get_ident(request)}


class LoginAccountThrottle(SimpleRateThrottle):
    """Counts per account too, so guesses spread over many addresses are limited as well."""
    scope = 'login_account'
    rate = '20/hour'

    def get_cache_key(self, request, view):
        email = str(request.data.get('email', '')).strip().lower()
        return self.cache_format % {'scope': self.scope, 'ident': signing.Signer().signature(email)} if email else None


def api_exception_handler(exc, context):
    """The apps read errors from "error"; DRF's own errors use "detail"."""
    # Imported here because rest_framework.views itself loads the classes above from settings
    from rest_framework.views import exception_handler
    response = exception_handler(exc, context)
    if response is not None and isinstance(response.data, dict) and 'detail' in response.data:
        message = str(response.data['detail'])
        if isinstance(exc, Throttled):
            minutes = max(1, -(-int(exc.wait or 60) // 60))
            message = f"Too many attempts. Please try again in {minutes} minute{'s' if minutes > 1 else ''}."
        response.data = {'error': message}
    return response


# --- Uploaded and generated files ---
# Browsers open files through plain links, which cannot send the token. So the API
# hands out links that carry their own expiring signature, only to people allowed
# to see the file.

MEDIA_PATH = re.compile(r'/media/(?:quotes|noc)/[\w-]+\.(?:pdf|html)')


def signed_media_url(url):
    """Adds the signature to a /media/ link. Other links (or None) are returned unchanged."""
    if not url or not url.startswith('/media/'):
        return url
    url = url.split('?')[0]
    path = unquote(url[len('/media/'):])
    signature = signing.TimestampSigner(salt=MEDIA_SALT).sign(path)[len(path) + 1:]
    return f'{url}?t={signature}'


def file_url(file_field):
    return signed_media_url(file_field.url) if file_field else None


def sign_message_links(text, engagement):
    """
    Signs the document links in a chat message, but only for this project's own
    documents: message text can come from users, who could otherwise type any path
    and get a working link back.
    """
    if '/media/' not in text:
        return text
    own_ids = {str(engagement.id), *(str(pk) for pk in engagement.quotes.values_list('id', flat=True))}

    def sign(match):
        url = match.group(0)
        return signed_media_url(url) if any(pk in url for pk in own_ids) else url

    return MEDIA_PATH.sub(sign, text)


def serve_media(request, path):
    try:
        signing.TimestampSigner(salt=MEDIA_SALT).unsign(
            f"{path}:{request.GET.get('t', '')}", max_age=settings.AUTH_TOKEN_MAX_AGE
        )
        response = FileResponse(open(safe_join(settings.MEDIA_ROOT, path), 'rb'))
    except (signing.BadSignature, OSError, ValueError):
        raise Http404
    response['Cache-Control'] = 'private'
    if response['Content-Type'] != 'application/pdf':
        # Uploads can be HTML or SVG: never let one run scripts on the API's address
        response['Content-Security-Policy'] = "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'"
    return response
