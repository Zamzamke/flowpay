from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


class Transaction(models.Model):
    TRANSACTION_TYPES = (
        ("income", "Income"),
        ("expense", "Expense"),
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="transactions",
    )

    # Required. PROTECT stops a category from being deleted while any
    # transaction still uses it (the API returns 409 before reaching this).
    category = models.ForeignKey(
        "categories.Category",
        on_delete=models.PROTECT,
        related_name="transactions",
    )

    # Decimal, never float, for money. Must be positive: the direction of
    # the money is given by `type`, not by the sign of the amount.
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    description = models.TextField(blank=True)
    type = models.CharField(max_length=10, choices=TRANSACTION_TYPES)
    date = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-created_at"]
        indexes = [
            # Transaction lists and date-range filters.
            models.Index(fields=["user", "date"], name="txn_user_date_idx"),
            # Income/expense totals on the dashboard.
            models.Index(fields=["user", "type"], name="txn_user_type_idx"),
        ]
        constraints = [
            # Database-level safety net in case data bypasses the API.
            models.CheckConstraint(
                condition=models.Q(amount__gt=0),
                name="txn_amount_positive",
            ),
        ]

    def __str__(self):
        return f"{self.type} - {self.amount}"
