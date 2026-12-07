import calendar
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


class Budget(models.Model):
    """A spending limit for one expense category over one period."""

    PERIOD_MONTHLY = "monthly"
    PERIOD_CHOICES = (
        (PERIOD_MONTHLY, "Monthly"),
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="budgets",
    )
    # PROTECT: a category that has budgets cannot be deleted.
    category = models.ForeignKey(
        "categories.Category",
        on_delete=models.PROTECT,
        related_name="budgets",
    )
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    period = models.CharField(max_length=10, choices=PERIOD_CHOICES, default=PERIOD_MONTHLY)
    start_date = models.DateField()
    end_date = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-start_date", "category__name"]
        indexes = [
            models.Index(fields=["user", "start_date"], name="budget_user_start_idx"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "category", "period", "start_date"],
                name="unique_budget_per_category_period",
            ),
            models.CheckConstraint(
                condition=models.Q(amount__gt=0),
                name="budget_amount_positive",
            ),
            models.CheckConstraint(
                condition=models.Q(end_date__gte=models.F("start_date")),
                name="budget_end_after_start",
            ),
        ]

    def save(self, *args, **kwargs):
        # end_date is always derived from start_date, never trusted from input.
        if self.period == self.PERIOD_MONTHLY and self.start_date:
            self.end_date = self.month_end(self.start_date)
        super().save(*args, **kwargs)

    @staticmethod
    def month_end(day):
        last = calendar.monthrange(day.year, day.month)[1]
        return day.replace(day=last)

    def __str__(self):
        return f"{self.category} {self.start_date:%Y-%m}: {self.amount}"
