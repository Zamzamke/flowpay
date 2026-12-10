from django.contrib.auth import get_user_model
from rest_framework import generics, permissions
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.views import TokenObtainPairView

from .serializers import RegisterSerializer, UserSerializer

User = get_user_model()


class RegisterView(generics.CreateAPIView):
    """POST /api/auth/register/ - create a new account."""

    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    # Anyone may register; every other endpoint requires a token by default.
    permission_classes = [permissions.AllowAny]
    # Limits sign-ups per IP address (rate in settings.REST_FRAMEWORK).
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'register'


class LoginView(TokenObtainPairView):
    """POST /api/auth/token/ - username and password in, JWTs out.

    simplejwt's view with a per-IP limit on attempts, so passwords can't be
    guessed at speed.
    """

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'


class ProfileView(generics.RetrieveAPIView):
    """GET /api/auth/profile/ - the logged-in user's own profile."""

    serializer_class = UserSerializer

    def get_object(self):
        # Always the requesting user, so there is no ID to tamper with.
        return self.request.user
