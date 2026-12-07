"""Shared parsing for query-string parameters.

Each helper returns a clean Python value or raises a DRF ValidationError,
which becomes a 400 response naming the bad parameter (never a 500).
"""
import calendar
import datetime

from django.utils.dateparse import parse_date
from rest_framework.exceptions import ValidationError


def parse_date_param(name, value):
    """'YYYY-MM-DD' -> date."""
    # parse_date returns None for a malformed string but raises ValueError
    # for a well-formed impossible date such as 2026-13-01; treat both as 400.
    try:
        parsed = parse_date(value)
    except ValueError:
        parsed = None
    if parsed is None:
        raise ValidationError({name: 'Use a valid date in the format YYYY-MM-DD.'})
    return parsed


def parse_month_param(name, value):
    """'YYYY-MM' -> (first day, last day) of that month."""
    try:
        first_day = datetime.datetime.strptime(value, '%Y-%m').date()
    except ValueError:
        raise ValidationError({name: 'Use a valid month in the format YYYY-MM.'})
    last_day = first_day.replace(day=calendar.monthrange(first_day.year, first_day.month)[1])
    return first_day, last_day
