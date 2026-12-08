from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


class SavingsGoal(models.Model):
    """Something the user is saving towards, e.g. "Emergency fund: 5,000".

    How much has been saved is never stored here: it is always calculated
    from the goal's contributions, so it cannot drift out of step with them.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="savings_goals",
    )
    name = models.CharField(max_length=100)
    target_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    # Optional: not every goal has a deadline.
    target_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = [models.F("target_date").asc(nulls_last=True), "name"]
        constraints = [
            models.UniqueConstraint(fields=["user", "name"], name="unique_goal_name_per_user"),
            models.CheckConstraint(
                condition=models.Q(target_amount__gt=0),
                name="goal_target_positive",
            ),
        ]

    def __str__(self):
        return f"{self.name}: {self.target_amount}"


class GoalContribution(models.Model):
    """Money put into (deposit) or taken out of (withdrawal) a savings goal.

    Like transactions, the amount is always positive and `kind` gives the
    direction.
    """

    KIND_DEPOSIT = "deposit"
    KIND_WITHDRAWAL = "withdrawal"
    KIND_CHOICES = (
        (KIND_DEPOSIT, "Deposit"),
        (KIND_WITHDRAWAL, "Withdrawal"),
    )

    # CASCADE: deleting a goal deletes its history too.
    goal = models.ForeignKey(
        SavingsGoal,
        on_delete=models.CASCADE,
        related_name="contributions",
    )
    kind = models.CharField(max_length=10, choices=KIND_CHOICES, default=KIND_DEPOSIT)
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    date = models.DateField()
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-created_at"]
        indexes = [
            models.Index(fields=["goal", "date"], name="contribution_goal_date_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount__gt=0),
                name="contribution_amount_positive",
            ),
        ]

    def __str__(self):
        return f"{self.kind} {self.amount} to {self.goal.name}"
