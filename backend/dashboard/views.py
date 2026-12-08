from decimal import Decimal

from django.db.models import DecimalField, Q, Sum, Value
from django.db.models.functions import Coalesce
from rest_framework.response import Response
from rest_framework.views import APIView

from financetracker.query_params import parse_month_param
from transactions.models import Transaction
from transactions.serializers import TransactionSerializer

RECENT_TRANSACTION_COUNT = 5
MONEY = DecimalField(max_digits=14, decimal_places=2)
ZERO = Value(Decimal('0'), output_field=MONEY)


def money(value):
    """Format a Decimal like DRF does for money fields: '1234.50'."""
    return str(value.quantize(Decimal('0.01')))


def total(*q, **conditions):
    """SUM(amount) over the rows matching the conditions, 0 when there are none."""
    return Coalesce(Sum('amount', filter=Q(*q, **conditions)), ZERO, output_field=MONEY)


class DashboardView(APIView):
    """GET /api/dashboard/ - financial summary for the logged-in user.

    Optional ?month=YYYY-MM limits total_income, total_expenses, net and
    spending_by_category to that month. `balance` is always all-time.
    Everything is calculated by the database in three queries.
    """

    def get(self, request):
        transactions = Transaction.objects.filter(user=request.user)

        month = request.query_params.get('month')
        period = Q()  # empty Q() matches everything: all time
        if month:
            first_day, last_day = parse_month_param('month', month)
            period = Q(date__gte=first_day, date__lte=last_day)
            month = f'{first_day:%Y-%m}'  # normalised, e.g. '2026-1' -> '2026-01'

        # Query 1: all-time and period totals together.
        totals = transactions.aggregate(
            all_income=total(type='income'),
            all_expenses=total(type='expense'),
            period_income=total(period, type='income'),
            period_expenses=total(period, type='expense'),
        )

        # Query 2: expenses grouped by category, largest first.
        by_category = (
            transactions.filter(period, type='expense')
            .values('category_id', 'category__name')
            .annotate(total=Sum('amount'))
            .order_by('-total', 'category__name')
        )

        # Query 3: latest transactions (same format as /api/transactions/).
        recent = transactions.select_related('category')[:RECENT_TRANSACTION_COUNT]

        return Response({
            'month': month,
            'total_income': money(totals['period_income']),
            'total_expenses': money(totals['period_expenses']),
            'net': money(totals['period_income'] - totals['period_expenses']),
            'balance': money(totals['all_income'] - totals['all_expenses']),
            'spending_by_category': [
                {
                    'category_id': row['category_id'],
                    'category_name': row['category__name'],
                    'total': money(row['total']),
                }
                for row in by_category
            ],
            'recent_transactions': TransactionSerializer(
                recent, many=True, context={'request': request}
            ).data,
        })
