from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import DecimalField, F, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from .models import GoalContribution, SavingsGoal
from .serializers import GoalContributionSerializer, SavingsGoalSerializer

MONEY = DecimalField(max_digits=14, decimal_places=2)
ZERO = Value(Decimal('0'), output_field=MONEY)
DUPLICATE_MESSAGE = 'You already have a goal with this name.'


def annotate_saved(queryset):
    """Add `saved_amount` = deposits - withdrawals, calculated in the database."""
    deposits = Coalesce(
        Sum('contributions__amount', filter=Q(contributions__kind=GoalContribution.KIND_DEPOSIT)),
        ZERO, output_field=MONEY,
    )
    withdrawals = Coalesce(
        Sum('contributions__amount', filter=Q(contributions__kind=GoalContribution.KIND_WITHDRAWAL)),
        ZERO, output_field=MONEY,
    )
    return queryset.annotate(saved_amount=deposits - withdrawals)


def saved_amount(goal):
    """The goal's current saved amount, read fresh from the database."""
    return annotate_saved(SavingsGoal.objects.filter(pk=goal.pk)).values_list('saved_amount', flat=True).get()


class UserGoalMixin:
    """Shared by the goal views.

    - Every query is limited to the logged-in user's goals (others: 404).
    - Saves turn a unique-constraint clash into a 400 instead of a 500.
    - Responses after a save are re-read with the saved amount.
    """

    serializer_class = SavingsGoalSerializer

    def get_queryset(self):
        goals = annotate_saved(SavingsGoal.objects.filter(user=self.request.user))
        # Django ignores Meta.ordering on grouped (aggregate) queries, so the
        # order is repeated here: soonest target date first, undated last.
        return goals.order_by(*SavingsGoal._meta.ordering)

    def save_or_400(self, serializer, **kwargs):
        try:
            with transaction.atomic():
                return serializer.save(**kwargs)
        except IntegrityError:
            # Two identical requests at once can both pass the duplicate
            # check; the unique constraint stops the second one.
            raise ValidationError({'name': [DUPLICATE_MESSAGE]})

    def annotated_response(self, goal, status_code=status.HTTP_200_OK):
        goal = self.get_queryset().get(pk=goal.pk)
        return Response(self.get_serializer(goal).data, status=status_code)


class GoalListCreateView(UserGoalMixin, generics.ListCreateAPIView):
    """GET  /api/goals/ - own goals with progress (optional ?status=active|completed)
    POST /api/goals/ - create a goal
    """

    def get_queryset(self):
        queryset = super().get_queryset()
        goal_status = self.request.query_params.get('status')
        if goal_status == 'active':
            queryset = queryset.filter(saved_amount__lt=F('target_amount'))
        elif goal_status == 'completed':
            queryset = queryset.filter(saved_amount__gte=F('target_amount'))
        elif goal_status:
            raise ValidationError({'status': ['Use "active" or "completed".']})
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # Owner always comes from the token, never from the request body.
        goal = self.save_or_400(serializer, user=request.user)
        return self.annotated_response(goal, status.HTTP_201_CREATED)


class GoalDetailView(UserGoalMixin, generics.RetrieveUpdateDestroyAPIView):
    """GET / PUT / PATCH / DELETE /api/goals/{id}/

    Deleting a goal also deletes its contributions.
    """

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        serializer = self.get_serializer(self.get_object(), data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        goal = self.save_or_400(serializer)
        return self.annotated_response(goal)


class GoalContributionMixin:
    """Contributions are reached through a goal the user owns."""

    serializer_class = GoalContributionSerializer

    def get_goal(self, lock=False):
        goals = SavingsGoal.objects.filter(user=self.request.user)
        if lock:
            # Lock the goal row so two withdrawals sent at once cannot both
            # pass the balance check (needs an open transaction).
            goals = goals.select_for_update()
        return get_object_or_404(goals, pk=self.kwargs['goal_pk'])

    def get_queryset(self):
        return GoalContribution.objects.filter(
            goal__user=self.request.user, goal_id=self.kwargs['goal_pk'],
        )


class GoalContributionListCreateView(GoalContributionMixin, generics.ListCreateAPIView):
    """GET  /api/goals/{goal_id}/contributions/ - the goal's history, newest first
    POST /api/goals/{goal_id}/contributions/ - add a deposit or withdrawal
    """

    def list(self, request, *args, **kwargs):
        self.get_goal()  # 404 for a goal that isn't the user's
        return super().list(request, *args, **kwargs)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        with transaction.atomic():
            goal = self.get_goal(lock=True)
            serializer.is_valid(raise_exception=True)
            data = serializer.validated_data
            if data.get('kind') == GoalContribution.KIND_WITHDRAWAL:
                available = saved_amount(goal)
                if data['amount'] > available:
                    # A list, like the serializer's own field errors.
                    raise ValidationError(
                        {'amount': [f'You can withdraw at most {available:,.2f} from this goal.']}
                    )
            serializer.save(goal=goal)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class GoalContributionDestroyView(GoalContributionMixin, generics.DestroyAPIView):
    """DELETE /api/goals/{goal_id}/contributions/{id}/

    Contributions are not edited: delete one and add it again instead. A
    deposit cannot be deleted if later withdrawals depend on it.
    """

    def destroy(self, request, *args, **kwargs):
        with transaction.atomic():
            goal = self.get_goal(lock=True)
            contribution = self.get_object()
            is_deposit = contribution.kind == GoalContribution.KIND_DEPOSIT
            if is_deposit and saved_amount(goal) - contribution.amount < 0:
                return Response(
                    {'detail': 'Deleting this deposit would leave the goal with a negative balance. '
                               'Delete the withdrawals that use it first.'},
                    status=status.HTTP_409_CONFLICT,
                )
            contribution.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
