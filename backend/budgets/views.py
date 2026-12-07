from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import DecimalField, F, OuterRef, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from financetracker.query_params import parse_month_param
from transactions.models import Transaction

from .models import Budget
from .serializers import BudgetSerializer

MONEY = DecimalField(max_digits=14, decimal_places=2)


def annotate_spending(queryset):
    """Add `spent` and `remaining` to each budget, calculated in the database.

    spent = sum of the owner's expense transactions in the budget's category
            dated between start_date and end_date (inclusive).
    """
    spent_in_period = (
        Transaction.objects.filter(
            user=OuterRef('user'),
            category=OuterRef('category'),
            type='expense',
            date__gte=OuterRef('start_date'),
            date__lte=OuterRef('end_date'),
        )
        .order_by()
        .values('category')            # group by category ...
        .annotate(total=Sum('amount'))  # ... so this is one row: the total
        .values('total')
    )
    return queryset.annotate(
        spent=Coalesce(Subquery(spent_in_period, output_field=MONEY), Value(Decimal('0')), output_field=MONEY),
    ).annotate(
        remaining=F('amount') - F('spent'),
    )


DUPLICATE_MESSAGE = 'You already have a budget for this category in this period.'


class UserBudgetMixin:
    """Shared by the budget views.

    - Every query is limited to the logged-in user's budgets (others: 404).
    - Saves turn a unique-constraint clash into a 400 instead of a 500.
    - Responses after a save are re-read with spending annotations.
    """

    serializer_class = BudgetSerializer

    def get_queryset(self):
        return annotate_spending(
            Budget.objects.filter(user=self.request.user).select_related('category')
        )

    def save_or_400(self, serializer, **kwargs):
        try:
            # atomic() keeps the database usable if the write fails.
            with transaction.atomic():
                return serializer.save(**kwargs)
        except IntegrityError:
            # Two clashing requests at once (e.g. a double-click) can both pass
            # the duplicate check in the serializer; the unique constraint then
            # stops the second one. Report it as a normal validation error.
            raise ValidationError({'category': DUPLICATE_MESSAGE})

    def annotated_response(self, budget, status_code=status.HTTP_200_OK):
        # Spending depends on category and dates, which a save may have
        # changed, so re-read the budget with fresh annotations.
        budget = self.get_queryset().get(pk=budget.pk)
        return Response(self.get_serializer(budget).data, status=status_code)


class BudgetListCreateView(UserBudgetMixin, generics.ListCreateAPIView):
    """GET  /api/budgets/ - own budgets with spending (optional ?month=YYYY-MM)
    POST /api/budgets/ - create a budget
    """

    def get_queryset(self):
        queryset = super().get_queryset()
        month = self.request.query_params.get('month')
        if month:
            first_day, last_day = parse_month_param('month', month)
            # A plain date range (not start_date__year/__month) lets the
            # database use the (user, start_date) index.
            queryset = queryset.filter(start_date__gte=first_day, start_date__lte=last_day)
        return queryset


    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # Owner always comes from the token, never from the request body.
        budget = self.save_or_400(serializer, user=request.user)
        return self.annotated_response(budget, status.HTTP_201_CREATED)


class BudgetDetailView(UserBudgetMixin, generics.RetrieveUpdateDestroyAPIView):
    """GET / PUT / PATCH / DELETE /api/budgets/{id}/"""

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        serializer = self.get_serializer(self.get_object(), data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        budget = self.save_or_400(serializer)
        return self.annotated_response(budget)
