from django.contrib.auth import get_user_model
from rest_framework import generics, permissions

from .serializers import RegisterSerializer, UserSerializer

User = get_user_model()


class RegisterView(generics.CreateAPIView):
    """POST /api/auth/register/ - create a new account."""

    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    # Anyone may register; every other endpoint requires a token by default.
    permission_classes = [permissions.AllowAny]


class ProfileView(generics.RetrieveAPIView):
    """GET /api/auth/profile/ - the logged-in user's own profile."""

    serializer_class = UserSerializer

    def get_object(self):
        # Always the requesting user, so there is no ID to tamper with.
        return self.request.user
