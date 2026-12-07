import datetime

from django.utils import timezone
from rest_framework import serializers

from categories.models import Category

from .models import Transaction


class TransactionSerializer(serializers.ModelSerializer):
    """Validates and formats a transaction belonging to the logged-in user."""

    category_name = serializers.CharField(source='category.name', read_only=True)

    class Meta:
        model = Transaction
        fields = [
            'id', 'category', 'category_name', 'amount', 'description',
            'type', 'date', 'created_at',
        ]
        read_only_fields = ['id', 'created_at']

    def get_fields(self):
        fields = super().get_fields()
        # Only the user's own categories are valid choices. Another user's
        # category ID gets the same "does not exist" error as a made-up ID,
        # so nothing about other users is revealed.
        request = self.context.get('request')
        if request is not None and request.user.is_authenticated:
            fields['category'].queryset = Category.objects.filter(user=request.user)
        else:
            fields['category'].queryset = Category.objects.none()
        return fields

    def validate_date(self, value):
        # The server clock is UTC, so for users east of UTC "today" can be
        # tomorrow on the server. Allow one day of leeway; reject anything later.
        latest_allowed = timezone.localdate() + datetime.timedelta(days=1)
        if value > latest_allowed:
            raise serializers.ValidationError('Transaction date cannot be in the future.')
        return value

    def validate(self, attrs):
        # On PATCH only some fields are sent; fall back to stored values so the
        # type/category rule is checked against the final result.
        category = attrs.get('category', getattr(self.instance, 'category', None))
        txn_type = attrs.get('type', getattr(self.instance, 'type', None))
        if category is not None and txn_type is not None and category.type != txn_type:
            raise serializers.ValidationError(
                {'category': f"'{category.name}' is an {category.type} category; "
                             f"it can't be used for an {txn_type} transaction."}
            )
        return attrs
