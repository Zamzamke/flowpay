from django.urls import path
from rest_framework_simplejwt.views import (
    TokenBlacklistView,
    TokenRefreshView,
)

from .views import GoogleLoginView, LoginView, ProfileView, RegisterView

urlpatterns = [
    path('register/', RegisterView.as_view(), name='register'),
    # Login: username + password -> access and refresh tokens.
    path('token/', LoginView.as_view(), name='token_obtain_pair'),
    # New access token (and, with rotation, a new refresh token).
    path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    # Logout: blacklists the given refresh token so it can't be used again.
    path('logout/', TokenBlacklistView.as_view(), name='logout'),
    # Sign up or log in with a Google ID token -> access and refresh tokens.
    path('google/', GoogleLoginView.as_view(), name='google_login'),
    path('profile/', ProfileView.as_view(), name='profile'),
]
