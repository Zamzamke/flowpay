from django.urls import path
from rest_framework_simplejwt.views import (
    TokenBlacklistView,
    TokenObtainPairView,
    TokenRefreshView,
)

from .views import ProfileView, RegisterView

urlpatterns = [
    path('register/', RegisterView.as_view(), name='register'),
    # Login: username + password -> access and refresh tokens.
    path('token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    # New access token (and, with rotation, a new refresh token).
    path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    # Logout: blacklists the given refresh token so it can't be used again.
    path('logout/', TokenBlacklistView.as_view(), name='logout'),
    path('profile/', ProfileView.as_view(), name='profile'),
]
