from django.utils.dateparse import parse_date
from rest_framework import generics
from rest_framework.exceptions import ValidationError

from .models import Transaction
from .serializers import TransactionSerializer


class UserTransactionQuerysetMixin:
    """Limits every query to the logged-in user's own transactions.

    Another user's transaction is simply not found (404).
    """

    def get_queryset(self):
        # select_related avoids one extra query per row for category_name.
        return Transaction.objects.filter(user=self.request.user).select_related('category')


class TransactionListCreateView(UserTransactionQuerysetMixin, generics.ListCreateAPIView):
    """GET  /api/transactions/ - paginated list, newest first.
         Optional filters: ?type=income|expense, ?category=<id>,
         ?date_from=YYYY-MM-DD, ?date_to=YYYY-MM-DD
    POST /api/transactions/ - create a transaction
    """

    serializer_class = TransactionSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params

        txn_type = params.get('type')
        if txn_type:
            if txn_type not in dict(Transaction.TRANSACTION_TYPES):
                raise ValidationError({'type': 'Must be "income" or "expense".'})
            queryset = queryset.filter(type=txn_type)

        category = params.get('category')
        if category:
            if not category.isdigit():
                raise ValidationError({'category': 'Must be a category ID.'})
            queryset = queryset.filter(category_id=category)

        for param, lookup in (('date_from', 'date__gte'), ('date_to', 'date__lte')):
            value = params.get(param)
            if value:
                queryset = queryset.filter(**{lookup: self.parse_date_param(param, value)})

        return queryset

    @staticmethod
    def parse_date_param(name, value):
        # parse_date returns None for a malformed string but raises ValueError
        # for a well-formed impossible date such as 2026-13-01; treat both as 400.
        try:
            parsed = parse_date(value)
        except ValueError:
            parsed = None
        if parsed is None:
            raise ValidationError({name: 'Use a valid date in the format YYYY-MM-DD.'})
        return parsed

    def perform_create(self, serializer):
        # Owner always comes from the token, never from the request body.
        serializer.save(user=self.request.user)


class TransactionDetailView(UserTransactionQuerysetMixin, generics.RetrieveUpdateDestroyAPIView):
    """GET / PUT / PATCH / DELETE /api/transactions/{id}/"""

    serializer_class = TransactionSerializer
