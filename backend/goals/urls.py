from django.urls import path

from .views import (
    GoalContributionDestroyView,
    GoalContributionListCreateView,
    GoalDetailView,
    GoalListCreateView,
)

urlpatterns = [
    path('', GoalListCreateView.as_view(), name='goal-list'),
    path('<int:pk>/', GoalDetailView.as_view(), name='goal-detail'),
    path('<int:goal_pk>/contributions/', GoalContributionListCreateView.as_view(), name='goal-contribution-list'),
    path(
        '<int:goal_pk>/contributions/<int:pk>/',
        GoalContributionDestroyView.as_view(),
        name='goal-contribution-detail',
    ),
]
