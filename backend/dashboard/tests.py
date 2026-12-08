import datetime
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from categories.models import Category
from transactions.models import Transaction

User = get_user_model()


class DashboardTests(APITestCase):
    url = reverse('dashboard')

    def setUp(self):
        self.alice = User.objects.create_user('alice', 'alice@example.com', 'x')
        self.bob = User.objects.create_user('bob', 'bob@example.com', 'x')
        self.salary = Category.objects.create(user=self.alice, name='Salary', type='income')
        self.food = Category.objects.create(user=self.alice, name='Food', type='expense')
        self.rent = Category.objects.create(user=self.alice, name='Rent', type='expense')
        self.bob_food = Category.objects.create(user=self.bob, name='Food', type='expense')
        self.client.force_authenticate(self.alice)

    def add(self, category, amount, date, user=None):
        return Transaction.objects.create(
            user=user or self.alice, category=category, amount=Decimal(amount),
            type=category.type, date=date,
        )

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_empty_dashboard(self):
        data = self.client.get(self.url).data
        self.assertEqual(data['total_income'], '0.00')
        self.assertEqual(data['total_expenses'], '0.00')
        self.assertEqual(data['net'], '0.00')
        self.assertEqual(data['balance'], '0.00')
        self.assertEqual(data['spending_by_category'], [])
        self.assertEqual(data['recent_transactions'], [])

    def test_all_time_totals_exclude_other_users(self):
        self.add(self.salary, '1000.00', datetime.date(2026, 11, 25))
        self.add(self.salary, '1000.00', datetime.date(2026, 12, 25))
        self.add(self.food, '45.50', datetime.date(2026, 11, 3))
        self.add(self.rent, '600.00', datetime.date(2026, 12, 1))
        self.add(self.bob_food, '999.00', datetime.date(2026, 12, 1), user=self.bob)
        data = self.client.get(self.url).data
        self.assertIsNone(data['month'])
        self.assertEqual(data['total_income'], '2000.00')
        self.assertEqual(data['total_expenses'], '645.50')
        self.assertEqual(data['net'], '1354.50')
        self.assertEqual(data['balance'], '1354.50')

    def test_month_filter_keeps_balance_all_time(self):
        self.add(self.salary, '1000.00', datetime.date(2026, 11, 25))
        self.add(self.food, '100.00', datetime.date(2026, 11, 30))
        self.add(self.food, '20.00', datetime.date(2026, 12, 1))
        self.add(self.rent, '600.00', datetime.date(2026, 12, 31))
        data = self.client.get(self.url, {'month': '2026-12'}).data
        self.assertEqual(data['month'], '2026-12')
        self.assertEqual(data['total_income'], '0.00')
        self.assertEqual(data['total_expenses'], '620.00')
        self.assertEqual(data['net'], '-620.00')
        self.assertEqual(data['balance'], '280.00')
        self.assertEqual([r['category_name'] for r in data['spending_by_category']], ['Rent', 'Food'])

    def test_spending_by_category_sorted_and_expenses_only(self):
        self.add(self.food, '10.00', datetime.date(2026, 12, 1))
        self.add(self.food, '15.25', datetime.date(2026, 12, 2))
        self.add(self.rent, '600.00', datetime.date(2026, 12, 1))
        self.add(self.salary, '5000.00', datetime.date(2026, 12, 1))
        self.add(self.bob_food, '999.00', datetime.date(2026, 12, 1), user=self.bob)
        rows = self.client.get(self.url).data['spending_by_category']
        self.assertEqual(rows, [
            {'category_id': self.rent.pk, 'category_name': 'Rent', 'total': '600.00'},
            {'category_id': self.food.pk, 'category_name': 'Food', 'total': '25.25'},
        ])

    def test_recent_transactions_latest_five_own_only(self):
        created = [self.add(self.food, '1.00', datetime.date(2026, 12, day)) for day in range(1, 8)]
        self.add(self.bob_food, '1.00', datetime.date(2026, 12, 9), user=self.bob)
        recent = self.client.get(self.url).data['recent_transactions']
        self.assertEqual([t['id'] for t in recent], [t.pk for t in reversed(created)][:5])
        self.assertEqual(recent[0]['category_name'], 'Food')

    def test_month_is_normalised_in_response(self):
        self.assertEqual(self.client.get(self.url, {'month': '2026-1'}).data['month'], '2026-01')

    def test_invalid_month_rejected(self):
        for month in ['2026-13', '0000-01', 'december']:
            with self.subTest(month=month):
                response = self.client.get(self.url, {'month': month})
                self.assertEqual(response.status_code, 400)
                self.assertIn('month', response.data)

    def test_uses_three_queries(self):
        for day in range(1, 11):
            self.add(self.food, '1.00', datetime.date(2026, 12, day))
            self.add(self.rent, '1.00', datetime.date(2026, 12, day))
        with self.assertNumQueries(3):
            self.client.get(self.url)
