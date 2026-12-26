import tempfile
from datetime import date
from unittest.mock import patch
from uuid import uuid4

from django.contrib.auth.models import User
from django.core import signing
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.permissions import AllowAny
from rest_framework.test import APIClient

from .auth import issue_token
from .models import (
    Client, ClientPayment, Consultant, DisputeMessage, DisputeTicket, Engagement, EngagementQuote, KYCDocument, Lead, Message,
    Milestone, Notification, Payout,
)
from .urls import urlpatterns

PASSWORD = 'correct-horse-9'
PUBLIC = {
    'generate_quote', 'suggest_onboarding_scope', 'client_login', 'check_email', 'advisory_chat',
    'consultant_register', 'consultant_login', 'admin_login',
}


# The fast hasher only keeps the tests quick
@override_settings(MEDIA_ROOT=tempfile.mkdtemp(), PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])
class AuthTests(TestCase):
    def setUp(self):
        cache.clear()
        self.a, self.b = self.party('a'), self.party('b')
        self.admin_user = User.objects.create_user('boss', 'boss@x.co', PASSWORD, is_staff=True)
        self.admin = self.api(self.admin_user, 'admin')

    def api(self, user=None, role=None):
        api = APIClient()
        if user:
            api.credentials(HTTP_AUTHORIZATION=f'Bearer {issue_token(user, role)}')
        return api

    def party(self, name):
        """A client and a consultant with a shared project, plus an API client for each."""
        class Party:
            pass
        p = Party()
        p.client_user = User.objects.create_user(f'client-{name}@x.co', f'client-{name}@x.co', PASSWORD)
        p.consultant_user = User.objects.create_user(f'cons-{name}@x.co', f'cons-{name}@x.co', PASSWORD)
        p.client = Client.objects.create(user=p.client_user, email=p.client_user.email, contact_name=name, organization_name=f'Org {name}')
        p.consultant = Consultant.objects.create(user=p.consultant_user, email=p.consultant_user.email, full_name=f'Cons {name}')
        p.engagement = Engagement.objects.create(
            client=p.client, consultant=p.consultant, stage='Growth', start_date=date(2026, 1, 1), direct_chat_unlocked=True)
        p.quote = EngagementQuote.objects.create(engagement=p.engagement, final_price=1000, ai_recommended_price=1000, status='sent_to_client')
        p.quote.generated_pdf_url = f'/media/quotes/quote_{p.quote.id}.pdf'
        p.quote.save()
        p.ticket = DisputeTicket.objects.create(
            engagement=p.engagement, created_by_type='client', created_by_id=p.client.id, status='escalated')
        p.note = Notification.objects.create(
            recipient_type='client', recipient_id=p.client.id, notif_type='x', message='hi', engagement=p.engagement)
        p.as_client = self.api(p.client_user, 'client')
        p.as_consultant = self.api(p.consultant_user, 'consultant')
        return p

    # --- Who can reach what ---

    def test_only_listed_routes_are_public(self):
        open_routes = {r.name for r in urlpatterns if AllowAny in r.callback.cls.permission_classes}
        self.assertEqual(open_routes, PUBLIC)

    def test_every_private_route_needs_a_login(self):
        for route in urlpatterns:
            if route.name in PUBLIC:
                continue
            url = '/api/' + str(route.pattern)
            for name in route.pattern.converters:
                url = url.replace(f'<uuid:{name}>', str(uuid4()))
            for method in ('get', 'post'):
                res = getattr(self.api(), method)(url)
                self.assertEqual(res.status_code, 401, f'{method} {url}')

    def test_admin_routes_reject_clients_and_consultants(self):
        for route in urlpatterns:
            if not str(route.pattern).startswith('admin/') or route.name == 'admin_login':
                continue
            for api in (self.a.as_client, self.a.as_consultant):
                self.assertEqual(api.get(f'/api/{route.pattern}').status_code, 403, route.name)
        self.assertEqual(self.admin.get('/api/admin/stats/').status_code, 200)

    def test_nobody_reads_another_accounts_pages(self):
        for page in ('overview', 'quotes', 'engagements', 'payments', 'notifications'):
            self.assertEqual(self.a.as_client.get(f'/api/client/{self.a.client.id}/{page}/').status_code, 200, page)
            self.assertEqual(self.a.as_client.get(f'/api/client/{self.b.client.id}/{page}/').status_code, 403, page)
            self.assertEqual(self.a.as_consultant.get(f'/api/client/{self.a.client.id}/{page}/').status_code, 403, page)
        for page in ('{}/dashboard', '{}/clients', '{}/assigned-leads', '{}/earnings', '{}/referrals', 'profile/{}', '{}/notifications'):
            own, other = (f'/api/consultant/{page.format(p.consultant.id)}/' for p in (self.a, self.b))
            self.assertEqual(self.a.as_consultant.get(own).status_code, 200, page)
            self.assertEqual(self.a.as_consultant.get(other).status_code, 403, page)

    def test_nobody_touches_another_accounts_project(self):
        e, q, t = self.b.engagement.id, self.b.quote.id, self.b.ticket.id
        before = EngagementQuote.objects.filter(pk=q).values().get()
        attempts = {
            self.a.as_client: [
                ('payments/process/', {'engagement_id': e}), (f'quotes/{q}/accept/', {}), (f'quotes/{q}/reject/', {}),
                (f'quotes/{q}/request_amendment/', {'amendment_text': 'x'}), (f'engagements/{e}/noc/generate/', {'clauses': 'x'}),
                (f'engagements/{e}/request_reassignment/', {}),
            ],
            self.a.as_consultant: [
                ('consultant/leads/respond/', {'engagement_id': e, 'action': 'decline'}),
                ('consultant/leads/negotiate/', {'engagement_id': e, 'counter_price': 1}),
                ('quotes/ai_price/', {'engagement_id': e}), (f'quotes/{q}/finalize/', {}),
                (f'quotes/{q}/resolve_amendment/', {'approved': True}), (f'engagements/{e}/noc/consultant_review/', {}),
            ],
        }
        shared = [
            (f'engagements/{e}/messages/send/', {'text': 'x'}), (f'engagements/{e}/messages/ai_chat/', {'text': 'x'}),
            ('ai_mediator/get_or_create/', {'engagement_id': e}), ('ai_mediator/send_message/', {'ticket_id': t, 'text': 'x'}),
            ('ai_mediator/escalate/', {'ticket_id': t}), ('ai_mediator/resolve/', {'engagement_id': e}),
            (f'notifications/{self.b.note.id}/read/', {}),
        ]
        for api, own in attempts.items():
            for url, body in own + shared:
                self.assertIn(api.post(f'/api/{url}', body, format='json').status_code, (400, 404), url)
            for url in (f'engagement/{e}/', f'engagements/{e}/messages/'):
                self.assertEqual(api.get(f'/api/{url}').status_code, 404, url)
        self.assertEqual(EngagementQuote.objects.filter(pk=q).values().get(), before)
        self.b.engagement.refresh_from_db()
        self.assertEqual(self.b.engagement.consultant_id, self.b.consultant.id)
        self.assertFalse(Message.objects.exists())

    def test_consultant_sees_only_their_own_earnings(self):
        for p in (self.a, self.b):
            ClientPayment.objects.create(
                engagement=p.engagement, client=p.client, quote=p.quote, amount=100, currency='USD', gateway='x',
                platform_fee_pct=0.12, platform_fee_amount=12, consultant_payout_amount=88, status='paid')
        data = self.a.as_consultant.get(f'/api/consultant/{self.a.consultant.id}/earnings/').data
        self.assertEqual([(p['client_name'], p['net']) for p in data['payments']], [('Org a', 88.0)])

    def test_consultant_can_refer_a_client(self):
        url = f'/api/consultant/{self.a.consultant.id}/referrals/'
        lead = {'organization_name': 'New Co', 'contact_email': 'n@new.co', 'domain': 'ICT', 'estimated_value': '5000',
                'engagement_type': 'Retainer', 'source': 'Referral', 'description': 'x', 'pipeline_stage': 'won'}
        for bad in ({'contact_email': 'nope'}, {'estimated_value': '-1'}, {'estimated_value': 'abc'}, {'organization_name': ''}):
            res = self.a.as_consultant.post(url, {**lead, **bad}, format='json')
            self.assertEqual(res.status_code, 400, bad)
            self.assertTrue(res.data['error'])
        self.assertEqual(self.a.as_consultant.post(url, lead, format='json').status_code, 200)
        saved = Lead.objects.get()
        self.assertEqual((saved.submitted_by, saved.pipeline_stage), (self.a.consultant, 'submitted'))
        self.assertEqual(self.b.as_consultant.get(f'/api/consultant/{self.b.consultant.id}/referrals/').data['referrals'], [])

    def test_consultant_cannot_accept_the_quote_for_the_client(self):
        self.assertEqual(self.a.as_consultant.post(f'/api/quotes/{self.a.quote.id}/accept/').status_code, 403)

    def test_sender_comes_from_the_login_not_the_request(self):
        fake = {'text': 'hello', 'sender_type': 'consultant', 'sender_id': str(self.b.consultant.id), 'is_ai_thread': True}
        self.assertEqual(self.a.as_client.post(f'/api/engagements/{self.a.engagement.id}/messages/send/', fake, format='json').status_code, 200)
        m = Message.objects.get()
        self.assertEqual((m.sender_type, m.sender_id, m.is_ai_thread), ('client', self.a.client.id, False))

        self.a.as_client.post('/api/ai_mediator/send_message/', {'ticket_id': self.a.ticket.id, 'text': 'hi', 'sender_type': 'admin'}, format='json')
        self.assertEqual(self.a.ticket.messages.get().sender_type, 'client')

    def test_direct_chat_stays_locked_until_the_quote_is_signed(self):
        Engagement.objects.update(direct_chat_unlocked=False)
        res = self.a.as_consultant.post(f'/api/engagements/{self.a.engagement.id}/messages/send/', {'text': 'x'}, format='json')
        self.assertEqual(res.status_code, 403)

    def test_ai_thread_is_private_to_its_owner(self):
        Message.objects.create(engagement=self.a.engagement, sender_type='client', sender_id=self.a.client.id,
                               text='secret', is_ai_thread=True, ai_thread_owner_id=self.a.client.id)
        url = f'/api/engagements/{self.a.engagement.id}/messages/?viewer_id={self.a.client.id}'
        self.assertEqual(len(self.a.as_client.get(url).data['messages']), 1)
        self.assertEqual(self.a.as_consultant.get(url).data['messages'], [])
        self.assertEqual(self.admin.get(url).data['messages'], [])

    def test_admin_can_read_and_answer_disputes(self):
        res = self.admin.post('/api/ai_mediator/get_or_create/', {'engagement_id': self.a.engagement.id}, format='json')
        self.assertEqual(res.status_code, 200)
        res = self.admin.post('/api/admin/disputes/reply/', {'ticket_id': self.a.ticket.id, 'text': 'ok', 'action': 'resolve'}, format='json')
        self.assertEqual(res.status_code, 200)

    def test_admin_lists_cover_everything_the_app_shows(self):
        ClientPayment.objects.create(
            engagement=self.a.engagement, client=self.a.client, quote=self.a.quote, amount=1000, currency='USD', gateway='x',
            gateway_payment_id='x', platform_fee_pct='0.12', platform_fee_amount=120, consultant_payout_amount=880, status='paid')
        Payout.objects.create(
            consultant=self.a.consultant, period_month=1, period_year=2026, gross_earnings=1000, platform_fee_pct='0.12',
            platform_fee_amount=120, net_payout=880, referral_bonus=0, total_due=880)
        Milestone.objects.create(engagement=self.a.engagement, name='m', due_date=date(2026, 2, 1), owner='both', status='completed')
        self.b.engagement.consultant = None
        self.b.engagement.save()
        self.b.ticket.status = 'open'
        self.b.ticket.save()
        DisputeMessage.objects.create(ticket=self.a.ticket, sender_type='client', text='It is late')
        DisputeMessage.objects.create(ticket=self.a.ticket, sender_type='system', text='I see')

        money = self.admin.get('/api/admin/payments/').data
        self.assertEqual([(p['amount'], p['fee'], p['net'], p['consultant_name']) for p in money['payments']], [(1000, 120, 880, 'Cons a')])
        self.assertEqual([(p['consultant_name'], p['total_due'], p['status']) for p in money['payouts']], [('Cons a', 880, 'pending')])
        projects = {e['client_name']: e for e in self.admin.get('/api/admin/projects/all/').data['engagements']}
        self.assertEqual((projects['Org a']['milestones_done'], projects['Org a']['milestones_total']), (1, 1))
        self.assertIsNone(projects['Org b']['consultant_id'])
        cases = {t['client_name']: t for t in self.admin.get('/api/admin/disputes/').data['tickets']}
        self.assertEqual((cases['Org a']['status'], cases['Org a']['last_message']), ('escalated', 'It is late'))
        self.assertEqual((cases['Org b']['status'], cases['Org b']['consultant_name']), ('open', None))

    # --- Logging in ---

    def test_each_app_only_accepts_its_own_accounts(self):
        logins = {
            'auth/login/': {self.a.client_user: 200, self.a.consultant_user: 403, self.admin_user: 401},
            'consultant/login/': {self.a.consultant_user: 200, self.a.client_user: 404},
            'admin/login/': {self.admin_user: 200, self.a.client_user: 403},
        }
        for url, users in logins.items():
            for user, expected in users.items():
                res = self.api().post(f'/api/{url}', {'email': user.email, 'password': PASSWORD}, format='json')
                self.assertEqual(res.status_code, expected, (url, user.email))
                self.assertEqual('token' in res.data, expected == 200)

    def test_login_token_works(self):
        res = self.api().post('/api/auth/login/', {'email': self.a.client_user.email, 'password': PASSWORD}, format='json')
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['token']}")
        self.assertEqual(api.get(f'/api/client/{self.a.client.id}/overview/').status_code, 200)

    def assertRejected(self, token):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        res = api.get(f'/api/client/{self.a.client.id}/overview/')
        self.assertEqual(res.status_code, 401)
        self.assertIn('error', res.data)

    def test_bad_expired_and_revoked_tokens_are_rejected(self):
        token = issue_token(self.a.client_user, 'client')
        self.assertRejected('nonsense')
        self.assertRejected(token[:-1] + ('a' if token[-1] != 'a' else 'b'))
        self.assertRejected(signing.dumps({'u': self.a.client_user.pk, 'r': 'client', 'h': 'x'}, salt='other'))
        # A role the user does not hold, even with a valid signature
        self.assertRejected(issue_token(self.a.client_user, 'admin'))
        self.assertRejected(issue_token(self.a.client_user, 'consultant'))
        with override_settings(AUTH_TOKEN_MAX_AGE=-1):
            self.assertRejected(token)
        self.a.client_user.set_password('another-pass-9')
        self.a.client_user.save()
        self.assertRejected(token)
        blocked = issue_token(self.b.client_user, 'client')
        User.objects.filter(pk=self.b.client_user.pk).update(is_active=False)
        self.assertRejected(blocked)

    def test_password_guessing_is_limited(self):
        def attempt(email, ip):
            return self.api().post('/api/auth/login/', {'email': email, 'password': 'no'}, format='json',
                                   REMOTE_ADDR=ip, HTTP_X_FORWARDED_FOR=str(uuid4())).status_code
        # One account, many addresses
        codes = [attempt('client-a@x.co', f'10.0.0.{i}') for i in range(21)]
        self.assertEqual(codes, [401] * 20 + [429])
        # One address, many accounts, with a faked X-Forwarded-For header
        codes = [attempt(f'u{i}@x.co', '10.9.9.9') for i in range(21)]
        self.assertEqual(codes, [401] * 20 + [429])

    # --- Public sign-up ---

    @patch('api.views.auto_assign_consultant_to_engagement', return_value=(None, ''))
    def test_sign_up_cannot_change_an_existing_account(self, _match):
        body = {'project_summary': 'word ' * 25, 'full_name': 'New Person', 'organization_name': 'Evil', 'password': PASSWORD}
        for email in ('client-a@x.co', 'CLIENT-A@x.co', 'cons-a@x.co'):
            self.assertEqual(self.api().post('/api/quotes/generate/', {**body, 'email': email}, format='json').status_code, 409)
        self.a.client.refresh_from_db()
        self.assertEqual(self.a.client.organization_name, 'Org a')
        self.assertEqual(self.api().post('/api/quotes/generate/', {**body, 'email': 'New@x.co', 'project_name': 'Stock overhaul'}, format='json').status_code, 200)
        self.assertEqual(Engagement.objects.get(client__email='new@x.co').title, 'Stock overhaul')
        self.assertEqual(self.api().post('/api/auth/login/', {'email': 'new@x.co', 'password': PASSWORD}, format='json').status_code, 200)

    # --- Files ---

    def test_files_need_a_signed_link(self):
        doc = KYCDocument.objects.create(consultant=self.a.consultant, document_type='pan',
                                         file=SimpleUploadedFile('my card.html', b'<script>1</script>'))
        self.assertEqual(self.api().get(doc.file.url).status_code, 404)
        self.assertEqual(self.api().get(doc.file.url + '?t=abc:def').status_code, 404)
        listed = next(c for c in self.admin.get('/api/admin/consultants/').data['consultants'] if c['id'] == str(self.a.consultant.id))
        url = listed['kyc_documents'][0]['url']
        res = self.api().get(url)
        self.assertEqual(res.status_code, 200)
        self.assertIn('sandbox', res['Content-Security-Policy'])
        # The signature is for that file only
        self.assertEqual(self.api().get('/media/other.pdf?' + url.split('?')[1]).status_code, 404)
        self.assertEqual(self.api().get('/media/../db.sqlite3?' + url.split('?')[1]).status_code, 404)

    def test_chat_only_signs_links_to_the_projects_own_documents(self):
        own, other = self.a.quote.generated_pdf_url, self.b.quote.generated_pdf_url
        Message.objects.create(engagement=self.a.engagement, sender_type='client', sender_id=self.a.client.id,
                               text=f'{own} {other} /media/kyc_docs/card.pdf')
        text = self.a.as_client.get(f'/api/engagements/{self.a.engagement.id}/messages/').data['messages'][0]['text']
        self.assertIn(f'{own}?t=', text)
        self.assertIn(f'{other} /media/kyc_docs/card.pdf', text)
        self.assertEqual(text.count('?t='), 1)
