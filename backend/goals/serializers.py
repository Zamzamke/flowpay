import datetime

from django.utils import timezone
from rest_framework import serializers

from .models import GoalContribution, SavingsGoal

# The server clock is UTC, so "today" on the server can be a day ahead of or
# behind the user's own date. Date checks allow one day of leeway either way.
LEEWAY = datetime.timedelta(days=1)


class SavingsGoalSerializer(serializers.ModelSerializer):
    """Validates a goal (create or edit) and shows progress towards it.

    `saved_amount` comes from a database annotation added in the view
    (see goals.views.annotate_saved), so a list needs a single query.
    """

    saved_amount = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    remaining_amount = serializers.SerializerMethodField()
    percent_complete = serializers.SerializerMethodField()
    is_complete = serializers.SerializerMethodField()

    class Meta:
        model = SavingsGoal
        fields = [
            'id', 'name', 'target_amount', 'target_date', 'saved_amount',
            'remaining_amount', 'percent_complete', 'is_complete', 'created_at',
        ]
        read_only_fields = ['id', 'created_at']
        # The unique constraint is checked in validate() with a clearer message.
        validators = []

    def get_remaining_amount(self, goal):
        # Never negative: saving more than the target leaves nothing to go.
        remaining = max(goal.target_amount - goal.saved_amount, 0)
        return f'{remaining:.2f}'

    def get_percent_complete(self, goal):
        # A percentage, not money, so a rounded float is fine. Can pass 100.
        return round(float(goal.saved_amount / goal.target_amount * 100), 1)

    def get_is_complete(self, goal):
        return goal.saved_amount >= goal.target_amount

    def validate_name(self, value):
        if not value:
            raise serializers.ValidationError('Name cannot be blank.')
        return value

    def validate_target_date(self, value):
        # Only a new or changed date must be in the future: an existing goal
        # whose date has passed can still be edited (e.g. its name).
        unchanged = self.instance is not None and value == self.instance.target_date
        if value is not None and not unchanged and value < timezone.localdate() - LEEWAY:
            raise serializers.ValidationError('Target date cannot be in the past.')
        return value

    def validate(self, attrs):
        # The user comes from the token, not the request body, so DRF cannot
        # check the unique constraint itself. Check it here, ignoring case.
        name = attrs.get('name', getattr(self.instance, 'name', None))
        user = self.context['request'].user
        duplicates = SavingsGoal.objects.filter(user=user, name__iexact=name)
        if self.instance is not None:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise serializers.ValidationError({'name': 'You already have a goal with this name.'})
        return attrs


class GoalContributionSerializer(serializers.ModelSerializer):
    """A deposit into or withdrawal from a goal.

    The goal comes from the URL and the "can't withdraw more than is saved"
    rule is checked in the view, where the goal row can be locked.
    """

    class Meta:
        model = GoalContribution
        fields = ['id', 'kind', 'amount', 'date', 'note', 'created_at']
        read_only_fields = ['id', 'created_at']

    def validate_date(self, value):
        if value > timezone.localdate() + LEEWAY:
            raise serializers.ValidationError('Date cannot be in the future.')
        return value
