import datetime
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction as db_transaction
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from categories.models import Category
from transactions.models import Transaction

from .models import Budget
from .serializers import BudgetSerializer

User = get_user_model()
DEC = datetime.date(2026, 12, 1)
NOV = datetime.date(2026, 11, 1)


class BudgetAPITests(APITestCase):
    url = reverse('budget-list')

    def setUp(self):
        self.alice = User.objects.create_user('alice', 'alice@example.com', 'x')
        self.bob = User.objects.create_user('bob', 'bob@example.com', 'x')
        self.food = Category.objects.create(user=self.alice, name='Food', type='expense')
        self.rent = Category.objects.create(user=self.alice, name='Rent', type='expense')
        self.salary = Category.objects.create(user=self.alice, name='Salary', type='income')
        self.bob_food = Category.objects.create(user=self.bob, name='Food', type='expense')
        self.client.force_authenticate(self.alice)

    def post(self, **overrides):
        data = {'category': self.food.pk, 'amount': '300.00', 'start_date': '2026-12-01'}
        data.update(overrides)
        return self.client.post(self.url, data, format='json')

    def budget(self, user=None, category=None, amount='300.00', start=DEC):
        return Budget.objects.create(
            user=user or self.alice, category=category or self.food,
            amount=Decimal(amount), start_date=start,
        )

    def spend(self, amount, date, category=None, user=None, type='expense'):
        Transaction.objects.create(
            user=user or self.alice, category=category or self.food,
            amount=Decimal(amount), type=type, date=date,
        )

    # --- authentication -------------------------------------------------

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.post().status_code, status.HTTP_401_UNAUTHORIZED)

    # --- create ---------------------------------------------------------

    def test_create_sets_user_and_month_end(self):
        response = self.post(user=self.bob.pk, end_date='2027-06-30')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        budget = Budget.objects.get()
        self.assertEqual(budget.user, self.alice)
        self.assertEqual(budget.end_date, datetime.date(2026, 12, 31))
        self.assertEqual(budget.period, 'monthly')
        self.assertEqual(response.data['spent'], '0.00')
        self.assertEqual(response.data['remaining'], '300.00')

    def test_create_response_includes_existing_spending(self):
        self.spend('120.00', datetime.date(2026, 12, 5))
        response = self.post()
        self.assertEqual(response.data['spent'], '120.00')
        self.assertEqual(response.data['remaining'], '180.00')

    def test_february_end_date(self):
        self.post(start_date='2028-02-01')  # leap year
        self.assertEqual(Budget.objects.get().end_date, datetime.date(2028, 2, 29))

    def test_start_must_be_first_of_month(self):
        response = self.post(start_date='2026-12-15')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('start_date', response.data)

    def test_income_category_rejected(self):
        response = self.post(category=self.salary.pk)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('category', response.data)

    def test_other_users_category_rejected(self):
        response = self.post(category=self.bob_food.pk)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('category', response.data)

    def test_amount_must_be_positive(self):
        for amount in ['0', '-10', 'abc']:
            with self.subTest(amount=amount):
                self.assertEqual(self.post(amount=amount).status_code, status.HTTP_400_BAD_REQUEST)

    def test_invalid_period_rejected(self):
        self.assertEqual(self.post(period='weekly').status_code, status.HTTP_400_BAD_REQUEST)

    def test_duplicate_budget_rejected(self):
        self.post()
        response = self.post(amount='500.00')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('category', response.data)
        self.assertEqual(Budget.objects.count(), 1)

    def test_same_category_different_month_allowed(self):
        self.post()
        self.assertEqual(self.post(start_date='2027-01-01').status_code, status.HTTP_201_CREATED)

    # --- list and spending ----------------------------------------------

    def test_lists_only_own_budgets(self):
        self.budget()
        self.budget(user=self.bob, category=self.bob_food)
        response = self.client.get(self.url)
        self.assertEqual(response.data['count'], 1)
        self.assertEqual(response.data['results'][0]['category_name'], 'Food')

    def test_spending_counts_only_matching_transactions(self):
        self.budget(amount='100.00')
        self.spend('30.00', datetime.date(2026, 12, 1))     # first day: counted
        self.spend('45.50', datetime.date(2026, 12, 31))    # last day: counted
        self.spend('99.00', datetime.date(2026, 11, 30))    # previous month
        self.spend('99.00', datetime.date(2027, 1, 1))      # next month
        self.spend('99.00', datetime.date(2026, 12, 10), category=self.rent)  # other category
        self.spend('99.00', datetime.date(2026, 12, 10), user=self.bob, category=self.bob_food)
        data = self.client.get(self.url).data['results'][0]
        self.assertEqual(data['spent'], '75.50')
        self.assertEqual(data['remaining'], '24.50')
        self.assertEqual(data['percent_used'], 75.5)
        self.assertFalse(data['is_over_budget'])

    def test_over_budget(self):
        self.budget(amount='50.00')
        self.spend('80.00', datetime.date(2026, 12, 3))
        data = self.client.get(self.url).data['results'][0]
        self.assertEqual(data['remaining'], '-30.00')
        self.assertEqual(data['percent_used'], 160.0)
        self.assertTrue(data['is_over_budget'])

    def test_each_budget_has_its_own_total(self):
        self.budget(category=self.food)
        self.budget(category=self.rent, amount='1000.00')
        self.budget(category=self.food, start=NOV)
        self.spend('10.00', datetime.date(2026, 12, 2), category=self.food)
        self.spend('700.00', datetime.date(2026, 12, 2), category=self.rent)
        self.spend('20.00', datetime.date(2026, 11, 2), category=self.food)
        results = self.client.get(self.url).data['results']
        spent = {(r['category_name'], r['start_date']): r['spent'] for r in results}
        self.assertEqual(spent, {
            ('Food', '2026-12-01'): '10.00',
            ('Rent', '2026-12-01'): '700.00',
            ('Food', '2026-11-01'): '20.00',
        })

    def test_list_uses_constant_number_of_queries(self):
        for category in (self.food, self.rent):
            for start in (NOV, DEC):
                self.budget(category=category, start=start)
        # One COUNT for pagination plus one SELECT for the page, however many budgets.
        with self.assertNumQueries(2):
            self.client.get(self.url)

    def test_month_filter(self):
        self.budget(start=NOV)
        self.budget(start=DEC)
        results = self.client.get(self.url, {'month': '2026-11'}).data['results']
        self.assertEqual([r['start_date'] for r in results], ['2026-11-01'])

    def test_invalid_month_filter(self):
        for month in ['2026-13', '2026-00', '0000-01', '2026-1x', 'november']:
            with self.subTest(month=month):
                response = self.client.get(self.url, {'month': month})
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_simultaneous_duplicate_returns_400_not_500(self):
        self.post()
        # Simulate a second request whose duplicate check ran before the
        # first request was saved: only the database constraint can stop it.
        with mock.patch.object(BudgetSerializer, 'validate', lambda self, attrs: attrs):
            response = self.post()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Budget.objects.count(), 1)

    # --- retrieve / edit / delete ---------------------------------------

    def detail(self, budget):
        return reverse('budget-detail', args=[budget.pk])

    def test_retrieve_own_with_spending(self):
        budget = self.budget(amount='100.00')
        self.spend('40.00', datetime.date(2026, 12, 3))
        response = self.client.get(self.detail(budget))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['spent'], '40.00')
        self.assertEqual(response.data['remaining'], '60.00')

    def test_other_users_budget_is_not_found(self):
        budget = self.budget(user=self.bob, category=self.bob_food)
        url = self.detail(budget)
        self.assertEqual(self.client.get(url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.patch(url, {'amount': '1'}, format='json').status_code,
                         status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.put(url, {'category': self.food.pk, 'amount': '1',
                                               'start_date': '2026-12-01'}, format='json').status_code,
                         status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.delete(url).status_code, status.HTTP_404_NOT_FOUND)
        budget.refresh_from_db()
        self.assertEqual(budget.amount, Decimal('300.00'))

    def test_patch_amount_only(self):
        budget = self.budget(amount='100.00')
        self.spend('80.00', datetime.date(2026, 12, 3))
        response = self.client.patch(self.detail(budget), {'amount': '50.00'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data['amount'], '50.00')
        self.assertEqual(response.data['remaining'], '-30.00')
        self.assertTrue(response.data['is_over_budget'])

    def test_patch_month_recalculates_end_date_and_spending(self):
        budget = self.budget()
        self.spend('10.00', datetime.date(2026, 12, 3))
        self.spend('25.00', datetime.date(2027, 2, 14))
        response = self.client.patch(self.detail(budget), {'start_date': '2027-02-01'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data['end_date'], '2027-02-28')
        self.assertEqual(response.data['spent'], '25.00')

    def test_patch_category_recalculates_spending(self):
        budget = self.budget()
        self.spend('10.00', datetime.date(2026, 12, 3), category=self.food)
        self.spend('700.00', datetime.date(2026, 12, 3), category=self.rent)
        response = self.client.patch(self.detail(budget), {'category': self.rent.pk}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data['category_name'], 'Rent')
        self.assertEqual(response.data['spent'], '700.00')

    def test_put_replaces_fields(self):
        budget = self.budget()
        data = {'category': self.rent.pk, 'amount': '1200.00', 'start_date': '2027-01-01'}
        response = self.client.put(self.detail(budget), data, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        budget.refresh_from_db()
        self.assertEqual((budget.category, budget.amount, budget.start_date, budget.end_date),
                         (self.rent, Decimal('1200.00'), datetime.date(2027, 1, 1),
                          datetime.date(2027, 1, 31)))

    def test_edit_validation_rules(self):
        budget = self.budget()
        cases = [
            ({'amount': '0'}, 'amount'),
            ({'start_date': '2026-12-15'}, 'start_date'),
            ({'category': self.salary.pk}, 'category'),
            ({'category': self.bob_food.pk}, 'category'),
        ]
        for data, field in cases:
            with self.subTest(data=data):
                response = self.client.patch(self.detail(budget), data, format='json')
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn(field, response.data)
        budget.refresh_from_db()
        self.assertEqual((budget.amount, budget.category), (Decimal('300.00'), self.food))

    def test_edit_into_existing_budget_period_rejected(self):
        self.budget(category=self.rent)
        budget = self.budget(category=self.food)
        response = self.client.patch(self.detail(budget), {'category': self.rent.pk}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('category', response.data)

    def test_resaving_same_values_is_not_a_duplicate(self):
        budget = self.budget()
        data = {'category': self.food.pk, 'amount': '300.00', 'start_date': '2026-12-01'}
        self.assertEqual(self.client.put(self.detail(budget), data, format='json').status_code,
                         status.HTTP_200_OK)

    def test_simultaneous_conflicting_edit_returns_400_not_500(self):
        self.budget(category=self.rent)
        budget = self.budget(category=self.food)
        with mock.patch.object(BudgetSerializer, 'validate', lambda self, attrs: attrs):
            response = self.client.patch(self.detail(budget), {'category': self.rent.pk}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_read_only_fields_ignored(self):
        budget = self.budget()
        self.client.patch(self.detail(budget), {'end_date': '2030-01-01', 'user': self.bob.pk},
                          format='json')
        budget.refresh_from_db()
        self.assertEqual((budget.end_date, budget.user), (datetime.date(2026, 12, 31), self.alice))

    def test_delete_own(self):
        budget = self.budget()
        self.spend('10.00', datetime.date(2026, 12, 3))
        self.assertEqual(self.client.delete(self.detail(budget)).status_code,
                         status.HTTP_204_NO_CONTENT)
        self.assertFalse(Budget.objects.exists())
        # Deleting a budget never touches transactions.
        self.assertEqual(Transaction.objects.count(), 1)

    def test_deleting_last_budget_frees_category_for_deletion(self):
        budget = self.budget()
        self.client.delete(self.detail(budget))
        response = self.client.delete(reverse('category-detail', args=[self.food.pk]))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    # --- related rules --------------------------------------------------

    def test_category_with_budget_cannot_be_deleted(self):
        self.budget()
        response = self.client.delete(reverse('category-detail', args=[self.food.pk]))
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertTrue(Category.objects.filter(pk=self.food.pk).exists())

    def test_database_rejects_non_positive_amount(self):
        with self.assertRaises(IntegrityError), db_transaction.atomic():
            self.budget(amount='0')
