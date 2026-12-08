import datetime
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction as db_transaction
from django.db.models import ProtectedError
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from categories.models import Category

from .models import Transaction

User = get_user_model()
DAY = datetime.date(2026, 12, 1)


class TransactionTestBase(APITestCase):
    list_url = reverse('transaction-list')

    def setUp(self):
        self.alice = User.objects.create_user('alice', 'alice@example.com', 'x')
        self.bob = User.objects.create_user('bob', 'bob@example.com', 'x')
        self.food = Category.objects.create(user=self.alice, name='Food', type='expense')
        self.salary = Category.objects.create(user=self.alice, name='Salary', type='income')
        self.bob_food = Category.objects.create(user=self.bob, name='Food', type='expense')
        self.client.force_authenticate(self.alice)

    def detail_url(self, txn):
        return reverse('transaction-detail', args=[txn.pk])

    def make(self, user=None, category=None, amount='10.00', type='expense', date=DAY):
        return Transaction.objects.create(
            user=user or self.alice, category=category or self.food,
            amount=Decimal(amount), type=type, date=date,
        )

    def post(self, **overrides):
        data = {'category': self.food.pk, 'amount': '25.50', 'type': 'expense',
                'date': '2026-12-01', 'description': 'Lunch'}
        data.update(overrides)
        return self.client.post(self.list_url, data, format='json')


class CreateTransactionTests(TransactionTestBase):
    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.post().status_code, status.HTTP_401_UNAUTHORIZED)

    def test_create_assigns_logged_in_user(self):
        response = self.post(user=self.bob.pk)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        txn = Transaction.objects.get()
        self.assertEqual(txn.user, self.alice)
        self.assertEqual(txn.amount, Decimal('25.50'))
        self.assertEqual(response.data['category_name'], 'Food')
        self.assertNotIn('user', response.data)

    def test_category_required(self):
        data = {'amount': '5', 'type': 'expense', 'date': '2026-12-01'}
        response = self.client.post(self.list_url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('category', response.data)

    def test_other_users_category_rejected(self):
        response = self.post(category=self.bob_food.pk)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('category', response.data)
        self.assertFalse(Transaction.objects.exists())

    def test_category_type_must_match(self):
        response = self.post(category=self.salary.pk, type='expense')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('category', response.data)

    def test_amount_must_be_positive(self):
        for amount in ['0', '0.00', '-5', 'abc', '1.234']:
            with self.subTest(amount=amount):
                response = self.post(amount=amount)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn('amount', response.data)

    def test_invalid_type_rejected(self):
        self.assertEqual(self.post(type='transfer').status_code, status.HTTP_400_BAD_REQUEST)

    def test_date_required_and_validated(self):
        self.assertIn('date', self.post(date=None).data)
        self.assertIn('date', self.post(date='01/12/2026').data)

    def test_future_date_rejected_with_one_day_leeway(self):
        today = timezone.localdate()
        tomorrow = (today + datetime.timedelta(days=1)).isoformat()
        later = (today + datetime.timedelta(days=2)).isoformat()
        self.assertEqual(self.post(date=tomorrow).status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.post(date=later).status_code, status.HTTP_400_BAD_REQUEST)


class ListTransactionTests(TransactionTestBase):
    def test_lists_only_own_transactions_newest_first(self):
        old = self.make(date=datetime.date(2026, 11, 1))
        new = self.make(date=datetime.date(2026, 12, 5))
        self.make(user=self.bob, category=self.bob_food)
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['count'], 2)
        self.assertEqual([t['id'] for t in response.data['results']], [new.pk, old.pk])

    def test_filters(self):
        expense = self.make(date=datetime.date(2026, 11, 15))
        income = self.make(category=self.salary, type='income', date=datetime.date(2026, 12, 2))
        def ids(**params):
            return [t['id'] for t in self.client.get(self.list_url, params).data['results']]
        self.assertEqual(ids(type='income'), [income.pk])
        self.assertEqual(ids(category=self.food.pk), [expense.pk])
        self.assertEqual(ids(date_from='2026-12-01'), [income.pk])
        self.assertEqual(ids(date_to='2026-11-30'), [expense.pk])

    def test_invalid_filters_rejected(self):
        for params in [{'type': 'x'}, {'category': 'abc'}, {'date_from': '2026-13-01'},
                       {'date_to': 'yesterday'}]:
            with self.subTest(params=params):
                response = self.client.get(self.list_url, params)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class DetailTransactionTests(TransactionTestBase):
    def test_retrieve_own(self):
        txn = self.make()
        response = self.client.get(self.detail_url(txn))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['id'], txn.pk)

    def test_other_users_transaction_is_not_found(self):
        txn = self.make(user=self.bob, category=self.bob_food)
        url = self.detail_url(txn)
        self.assertEqual(self.client.get(url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.patch(url, {'amount': '1'}, format='json').status_code,
                         status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.delete(url).status_code, status.HTTP_404_NOT_FOUND)
        txn.refresh_from_db()
        self.assertEqual(txn.amount, Decimal('10.00'))

    def test_put_updates(self):
        txn = self.make()
        data = {'category': self.salary.pk, 'amount': '1000.00', 'type': 'income',
                'date': '2026-12-01', 'description': 'Pay'}
        response = self.client.put(self.detail_url(txn), data, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        txn.refresh_from_db()
        self.assertEqual((txn.type, txn.category, txn.amount), ('income', self.salary, Decimal('1000.00')))

    def test_patch_cannot_create_type_mismatch(self):
        txn = self.make()  # expense / Food
        response = self.client.patch(self.detail_url(txn), {'type': 'income'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        response = self.client.patch(self.detail_url(txn), {'category': self.salary.pk}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_patch_cannot_move_to_other_users_category(self):
        txn = self.make()
        response = self.client.patch(self.detail_url(txn), {'category': self.bob_food.pk}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_patch_amount(self):
        txn = self.make()
        response = self.client.patch(self.detail_url(txn), {'amount': '99.99'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        txn.refresh_from_db()
        self.assertEqual(txn.amount, Decimal('99.99'))

    def test_delete_own(self):
        txn = self.make()
        self.assertEqual(self.client.delete(self.detail_url(txn)).status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Transaction.objects.exists())


class DatabaseRuleTests(TransactionTestBase):
    """Rules enforced by the database itself, even if the API is bypassed."""

    def test_category_in_use_is_protected(self):
        self.make()
        with self.assertRaises(ProtectedError):
            self.food.delete()

    def test_non_positive_amount_rejected_by_database(self):
        with self.assertRaises(IntegrityError), db_transaction.atomic():
            self.make(amount='0')
