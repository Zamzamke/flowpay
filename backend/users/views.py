from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import update_last_login
from rest_framework import generics, permissions, serializers, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from .google import GoogleAuthError, get_or_create_user, verify_credential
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


class GoogleCredentialSerializer(serializers.Serializer):
    credential = serializers.CharField(max_length=4096)


class GoogleLoginView(APIView):
    """POST /api/auth/google/ - sign up or log in with Google.

    The browser sends the ID token ("credential") that Google's sign-in
    button returned. A valid token gets the same access and refresh tokens
    as a password login: 201 when it created the account, 200 otherwise.
    """

    permission_classes = [permissions.AllowAny]
    # Shares the password login's per-IP limit.
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'

    def post(self, request):
        if not settings.GOOGLE_CLIENT_ID:
            return Response(
                {'detail': 'Google sign-in is not set up on this server.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        serializer = GoogleCredentialSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            claims = verify_credential(serializer.validated_data['credential'])
            user, created = get_or_create_user(claims)
        except GoogleAuthError as exc:
            return Response({'detail': str(exc)}, status=exc.status)

        refresh = RefreshToken.for_user(user)
        update_last_login(None, user)
        return Response(
            {'access': str(refresh.access_token), 'refresh': str(refresh), 'created': created},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ProfileView(generics.RetrieveAPIView):
    """GET /api/auth/profile/ - the logged-in user's own profile."""

    serializer_class = UserSerializer

    def get_object(self):
        # Always the requesting user, so there is no ID to tamper with.
        return self.request.user
