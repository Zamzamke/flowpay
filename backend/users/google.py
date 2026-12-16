"""Sign-in with Google: check Google's ID token and find or create the user."""

import re

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

User = get_user_model()

# Google's public keys are fetched once and cached by this session.
_session = google_requests.Request()


class GoogleAuthError(Exception):
    """The token was rejected. The message is safe to show the user."""

    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def verify_credential(credential):
    """Return the claims of a valid Google ID token meant for this app.

    verify_oauth2_token checks the signature against Google's keys, the
    expiry, the issuer, and that the audience is our client ID, so a token
    issued to some other site is refused.
    """
    try:
        claims = id_token.verify_oauth2_token(
            credential, _session, audience=settings.GOOGLE_CLIENT_ID
        )
    except ValueError:
        raise GoogleAuthError('Google sign-in failed. Please try again.', status=401)
    if not claims.get('email') or not claims.get('email_verified'):
        raise GoogleAuthError('Your Google account has no verified email address.', status=401)
    return claims


def _unique_username(email):
    base = re.sub(r'[^\w.@+-]', '', email.split('@')[0])[:140] or 'user'
    username, n = base, 1
    while User.objects.filter(username__iexact=username).exists():
        n += 1
        username = f'{base}{n}'
    return username


def get_or_create_user(claims):
    """Return (user, created) for verified Google claims.

    An account already linked to this Google ID signs in. A new email gets a
    new account with no password. An email that already belongs to a
    password account is refused rather than linked: FlowPay doesn't verify
    emails at sign-up, so that account may have been registered by someone
    else who knows its password, and linking would share it with them.
    """
    sub = claims['sub']
    email = User.objects.normalize_email(claims['email']).lower()

    user = User.objects.filter(google_sub=sub).first()
    if user:
        created = False
    elif User.objects.filter(email__iexact=email).exists():
        raise GoogleAuthError(
            'An account with this email already exists. Log in with your username and password.',
            status=409,
        )
    else:
        user = User(
            username=_unique_username(email),
            email=email,
            google_sub=sub,
            first_name=claims.get('given_name', '')[:150],
            last_name=claims.get('family_name', '')[:150],
        )
        user.set_unusable_password()
        try:
            with transaction.atomic():
                user.save()
        except IntegrityError:
            # Two sign-ins at once picked the same username or email.
            raise GoogleAuthError('Google sign-in failed. Please try again.', status=409)
        created = True

    if not user.is_active:
        raise GoogleAuthError('This account is disabled.', status=403)
    return user, created
