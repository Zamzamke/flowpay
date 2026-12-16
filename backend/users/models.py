from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    email = models.EmailField(unique=True)
    # Google's permanent ID for the account ("sub" in its ID token). Set when
    # the user signs in with Google; empty for password-only accounts.
    google_sub = models.CharField(max_length=255, unique=True, null=True, blank=True)
