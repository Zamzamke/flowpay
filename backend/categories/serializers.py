from rest_framework import serializers

from .models import Category


class CategorySerializer(serializers.ModelSerializer):
    """Validates and formats a category belonging to the logged-in user."""

    class Meta:
        model = Category
        fields = ['id', 'name', 'type', 'created_at']
        read_only_fields = ['id', 'created_at']

    def validate_name(self, value):
        # CharField already trims surrounding whitespace; reject names that
        # are empty after trimming (e.g. "   ").
        if not value:
            raise serializers.ValidationError('Name cannot be blank.')
        return value

    def validate(self, attrs):
        # The user is not an input field (it comes from the token), so DRF
        # cannot check the unique constraint by itself. Check it here,
        # case-insensitively, to return a clear 400 instead of a database error.
        user = self.context['request'].user
        duplicates = Category.objects.filter(
            user=user,
            name__iexact=attrs['name'],
            type=attrs['type'],
        )
        if self.instance is not None:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise serializers.ValidationError(
                {'name': f"You already have an {attrs['type']} category with this name."}
            )
        return attrs
