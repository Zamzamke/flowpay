import logging
import secrets
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

User = get_user_model()

# Generated at runtime, so no password-like literal sits in the source (secret
# scanners flag those) and each run uses a fresh value. The random part is
# long and unguessable; the suffix guarantees mixed character types, so it
# always passes AUTH_PASSWORD_VALIDATORS.
STRONG_PASSWORD = secrets.token_urlsafe(16) + 'Aa1!'


class RegisterTests(APITestCase):
    url = reverse('register')

    def setUp(self):
        # Throttle counts live in the cache, which outlives a single test.
        cache.clear()

    def register(self, **overrides):
        data = {'username': 'alice', 'email': 'alice@example.com', 'password': STRONG_PASSWORD}
        data.update(overrides)
        return self.client.post(self.url, data, format='json')

    def test_register_creates_user_with_hashed_password(self):
        response = self.register()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertNotIn('password', response.data)
        user = User.objects.get(username='alice')
        self.assertNotEqual(user.password, STRONG_PASSWORD)
        self.assertTrue(user.check_password(STRONG_PASSWORD))

    def test_weak_password_rejected(self):
        for weak in ['password', '12345678', 'short', 'aliceexample']:
            with self.subTest(password=weak):
                response = self.register(password=weak)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn('password', response.data)
        self.assertFalse(User.objects.exists())

    def test_email_is_stored_lowercase(self):
        self.register(email='Alice@Example.COM')
        self.assertEqual(User.objects.get().email, 'alice@example.com')

    def test_duplicate_email_rejected_case_insensitively(self):
        self.register()
        response = self.register(username='bob', email='ALICE@example.com')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', response.data)

    def test_duplicate_username_rejected(self):
        self.register()
        response = self.register(email='other@example.com')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('username', response.data)

    def test_email_required(self):
        response = self.client.post(
            self.url, {'username': 'alice', 'password': STRONG_PASSWORD}, format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', response.data)


class TokenTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user('alice', 'alice@example.com', STRONG_PASSWORD)

    def login(self, password=STRONG_PASSWORD):
        return self.client.post(
            reverse('token_obtain_pair'),
            {'username': 'alice', 'password': password},
            format='json',
        )

    def test_login_returns_access_and_refresh(self):
        response = self.login()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)

    def test_login_with_wrong_password_fails(self):
        self.assertEqual(self.login('wrong-password').status_code, status.HTTP_401_UNAUTHORIZED)

    def test_refresh_rotates_and_old_refresh_is_rejected(self):
        refresh = self.login().data['refresh']
        response = self.client.post(reverse('token_refresh'), {'refresh': refresh}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)
        # The old refresh token was blacklisted on rotation.
        again = self.client.post(reverse('token_refresh'), {'refresh': refresh}, format='json')
        self.assertEqual(again.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_blacklists_refresh_token(self):
        refresh = self.login().data['refresh']
        response = self.client.post(reverse('logout'), {'refresh': refresh}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        after = self.client.post(reverse('token_refresh'), {'refresh': refresh}, format='json')
        self.assertEqual(after.status_code, status.HTTP_401_UNAUTHORIZED)


class ProfileTests(APITestCase):
    url = reverse('profile')

    def setUp(self):
        self.alice = User.objects.create_user('alice', 'alice@example.com', STRONG_PASSWORD)
        self.bob = User.objects.create_user('bob', 'bob@example.com', STRONG_PASSWORD)

    def test_requires_authentication(self):
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_returns_only_own_profile_via_jwt(self):
        access = self.client.post(
            reverse('token_obtain_pair'),
            {'username': 'bob', 'password': STRONG_PASSWORD},
            format='json',
        ).data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['username'], 'bob')
        self.assertEqual(response.data['email'], 'bob@example.com')
        self.assertNotIn('password', response.data)

    def test_invalid_token_rejected(self):
        self.client.credentials(HTTP_AUTHORIZATION='Bearer not-a-real-token')
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)


class ThrottleTests(APITestCase):
    """Login and sign-up are limited per IP: 10 a minute and 10 an hour."""

    def setUp(self):
        cache.clear()
        User.objects.create_user('alice', 'alice@example.com', STRONG_PASSWORD)

    def login(self, password='wrong-password', **extra):
        return self.client.post(
            reverse('token_obtain_pair'),
            {'username': 'alice', 'password': password},
            format='json',
            **extra,
        )

    def test_login_is_blocked_after_ten_attempts(self):
        for _ in range(10):
            self.assertEqual(self.login().status_code, status.HTTP_401_UNAUTHORIZED)
        response = self.login()
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertIn('detail', response.data)
        # Blocked even with the right password: the limit is on attempts.
        self.assertEqual(
            self.login(STRONG_PASSWORD).status_code, status.HTTP_429_TOO_MANY_REQUESTS
        )

    def test_limit_is_per_client_address(self):
        # Behind Caddy, the client's address is the last X-Forwarded-For entry.
        for _ in range(10):
            self.login(HTTP_X_FORWARDED_FOR='203.0.113.1')
        blocked = self.login(HTTP_X_FORWARDED_FOR='203.0.113.1')
        self.assertEqual(blocked.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        other = self.login(STRONG_PASSWORD, HTTP_X_FORWARDED_FOR='203.0.113.2')
        self.assertEqual(other.status_code, status.HTTP_200_OK)

    def test_register_is_blocked_after_ten_signups(self):
        url = reverse('register')
        for i in range(10):
            response = self.client.post(
                url,
                {'username': f'user{i}', 'email': f'user{i}@example.com', 'password': STRONG_PASSWORD},
                format='json',
            )
            self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        response = self.client.post(
            url,
            {'username': 'user10', 'email': 'user10@example.com', 'password': STRONG_PASSWORD},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertFalse(User.objects.filter(username='user10').exists())

    def test_token_refresh_is_not_throttled(self):
        refresh = self.login(STRONG_PASSWORD).data['refresh']
        for _ in range(12):
            response = self.client.post(reverse('token_refresh'), {'refresh': refresh}, format='json')
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            refresh = response.data['refresh']


class ErrorLoggingTests(APITestCase):
    """With DEBUG=False, server errors must still reach the container logs."""

    def test_server_errors_are_written_to_stderr(self):
        logger = logging.getLogger('django.request')
        self.assertEqual(logger.level, logging.ERROR)
        self.assertFalse(logger.propagate)
        self.assertTrue(any(type(h) is logging.StreamHandler for h in logger.handlers))


@override_settings(GOOGLE_CLIENT_ID='test-client-id.apps.googleusercontent.com')
class GoogleLoginTests(APITestCase):
    """POST /api/auth/google/ with Google's token check mocked out."""

    url = reverse('google_login')

    def setUp(self):
        cache.clear()

    def claims(self, **overrides):
        claims = {
            'sub': '1234567890',
            'email': 'Carol@Example.com',
            'email_verified': True,
            'given_name': 'Carol',
            'family_name': 'Diaz',
        }
        claims.update(overrides)
        return claims

    def post(self, claims=None, error=None):
        with patch('users.google.id_token.verify_oauth2_token') as verify:
            if error:
                verify.side_effect = error
            else:
                verify.return_value = claims or self.claims()
            response = self.client.post(self.url, {'credential': 'a.b.c'}, format='json')
        return response, verify

    def test_new_google_user_is_created_and_logged_in(self):
        response, verify = self.post()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['created'])
        # The token is checked against our client ID, not any audience.
        self.assertEqual(
            verify.call_args.kwargs['audience'], 'test-client-id.apps.googleusercontent.com'
        )
        user = User.objects.get(google_sub='1234567890')
        self.assertEqual(user.email, 'carol@example.com')
        self.assertEqual(user.username, 'carol')
        self.assertEqual((user.first_name, user.last_name), ('Carol', 'Diaz'))
        self.assertFalse(user.has_usable_password())
        self.assertIsNotNone(user.last_login)

        # The returned access token works on a protected endpoint.
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        profile = self.client.get(reverse('profile'))
        self.assertEqual(profile.data['email'], 'carol@example.com')

    def test_returning_google_user_logs_in(self):
        self.post()
        # Same Google ID, even with a changed email: the same account.
        response, _ = self.post(self.claims(email='carol.new@example.com'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['created'])
        self.assertIn('refresh', response.data)
        self.assertEqual(User.objects.count(), 1)

    def test_username_taken_gets_a_number(self):
        User.objects.create_user('carol', 'someone@example.com', STRONG_PASSWORD)
        response, _ = self.post()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(User.objects.get(google_sub='1234567890').username, 'carol2')

    def test_existing_password_account_email_is_not_linked(self):
        User.objects.create_user('carol', 'carol@example.com', STRONG_PASSWORD)
        response, _ = self.post()
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertNotIn('access', response.data)
        self.assertIsNone(User.objects.get(username='carol').google_sub)

    def test_invalid_token_rejected(self):
        response, _ = self.post(error=ValueError('Wrong audience'))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(User.objects.exists())

    def test_unverified_email_rejected(self):
        response, _ = self.post(self.claims(email_verified=False))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(User.objects.exists())

    def test_disabled_account_rejected(self):
        self.post()
        User.objects.filter(google_sub='1234567890').update(is_active=False)
        response, _ = self.post()
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertNotIn('access', response.data)

    def test_missing_credential_rejected(self):
        response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    @override_settings(GOOGLE_CLIENT_ID='')
    def test_off_when_no_client_id(self):
        response, verify = self.post()
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        verify.assert_not_called()
