import datetime
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import DecimalField, F, OuterRef, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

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


class BudgetListCreateView(generics.ListCreateAPIView):
    """GET  /api/budgets/ - own budgets with spending (optional ?month=YYYY-MM)
    POST /api/budgets/ - create a budget
    """

    serializer_class = BudgetSerializer

    def get_queryset(self):
        queryset = Budget.objects.filter(user=self.request.user).select_related('category')
        month = self.request.query_params.get('month')
        if month:
            first_day = self.parse_month(month)
            # A plain date range (not start_date__year/__month) lets the
            # database use the (user, start_date) index.
            queryset = queryset.filter(
                start_date__gte=first_day,
                start_date__lte=Budget.month_end(first_day),
            )
        return annotate_spending(queryset)

    @staticmethod
    def parse_month(value):
        """Turn 'YYYY-MM' into the first day of that month, or raise a 400."""
        try:
            return datetime.datetime.strptime(value, '%Y-%m').date()
        except ValueError:
            raise ValidationError({'month': 'Use a valid month in the format YYYY-MM.'})

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            # atomic() keeps the database usable if the insert fails.
            with transaction.atomic():
                # Owner always comes from the token, never from the request body.
                budget = serializer.save(user=request.user)
        except IntegrityError:
            # Two identical requests at once (e.g. a double-click) can both pass
            # the duplicate check in the serializer; the unique constraint then
            # stops the second one. Report it as a normal validation error.
            raise ValidationError(
                {'category': 'You already have a budget for this category in this period.'}
            )
        # Re-read with the spending annotations so the response includes them.
        budget = annotate_spending(Budget.objects.filter(pk=budget.pk)).select_related('category').get()
        return Response(self.get_serializer(budget).data, status=status.HTTP_201_CREATED)
