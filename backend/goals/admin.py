from django.contrib import admin

from .models import GoalContribution, SavingsGoal


class GoalContributionInline(admin.TabularInline):
    model = GoalContribution
    extra = 0


@admin.register(SavingsGoal)
class SavingsGoalAdmin(admin.ModelAdmin):
    list_display = ('name', 'target_amount', 'target_date', 'user')
    search_fields = ('name', 'user__username')
    list_select_related = ('user',)
    inlines = [GoalContributionInline]
