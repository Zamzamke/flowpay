from rest_framework import serializers

from categories.models import Category

from .models import Budget


class BudgetSerializer(serializers.ModelSerializer):
    """Validates a budget (create or edit) and shows progress against it.

    `spent` and `remaining` come from database annotations added in the view
    (see budgets.views.annotate_spending), so the list needs a single query.
    """

    category_name = serializers.CharField(source='category.name', read_only=True)
    spent = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    remaining = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    percent_used = serializers.SerializerMethodField()
    is_over_budget = serializers.SerializerMethodField()

    class Meta:
        model = Budget
        fields = [
            'id', 'category', 'category_name', 'amount', 'period',
            'start_date', 'end_date', 'spent', 'remaining',
            'percent_used', 'is_over_budget', 'created_at',
        ]
        read_only_fields = ['id', 'end_date', 'created_at']
        # The unique constraint is checked in validate() with a clearer message.
        validators = []

    def get_fields(self):
        fields = super().get_fields()
        # Only the user's own expense categories can have budgets.
        request = self.context.get('request')
        if request is not None and request.user.is_authenticated:
            fields['category'].queryset = Category.objects.filter(user=request.user)
        else:
            fields['category'].queryset = Category.objects.none()
        return fields

    def get_percent_used(self, budget):
        # A percentage, not money, so a rounded float is fine here.
        return round(float(budget.spent / budget.amount * 100), 1)

    def get_is_over_budget(self, budget):
        return budget.spent > budget.amount

    def validate_category(self, category):
        if category.type != 'expense':
            raise serializers.ValidationError('Budgets can only be set for expense categories.')
        return category

    def validate(self, attrs):
        # On PATCH only some fields are sent; fall back to the stored values
        # so the rules are checked against the budget as it will be saved.
        def value(field, default=None):
            return attrs.get(field, getattr(self.instance, field, default))

        period = value('period', Budget.PERIOD_MONTHLY)
        start_date = value('start_date')
        category = value('category')
        if period == Budget.PERIOD_MONTHLY and start_date.day != 1:
            raise serializers.ValidationError(
                {'start_date': 'A monthly budget must start on the first day of a month.'}
            )

        user = self.context['request'].user
        duplicates = Budget.objects.filter(
            user=user, category=category, period=period, start_date=start_date,
        )
        if self.instance is not None:
            # Editing a budget must not count the budget itself as a duplicate.
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise serializers.ValidationError(
                {'category': 'You already have a budget for this category in this period.'}
            )
        return attrs
