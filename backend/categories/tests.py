import datetime
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from transactions.models import Transaction

from .models import Category
from .serializers import CategorySerializer

User = get_user_model()


class CategoryAPITests(APITestCase):
    list_url = reverse('category-list')

    def setUp(self):
        self.alice = User.objects.create_user('alice', 'alice@example.com', 'x')
        self.bob = User.objects.create_user('bob', 'bob@example.com', 'x')
        self.client.force_authenticate(self.alice)

    def detail_url(self, category):
        return reverse('category-detail', args=[category.pk])

    def create(self, **data):
        payload = {'name': 'Food', 'type': 'expense'}
        payload.update(data)
        return self.client.post(self.list_url, payload, format='json')

    # --- authentication -------------------------------------------------

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.list_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.create().status_code, status.HTTP_401_UNAUTHORIZED)

    # --- create ---------------------------------------------------------

    def test_create_assigns_logged_in_user(self):
        response = self.create()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(set(response.data), {'id', 'name', 'type', 'created_at'})
        self.assertEqual(Category.objects.get().user, self.alice)

    def test_user_in_body_is_ignored(self):
        self.create(user=self.bob.pk)
        self.assertEqual(Category.objects.get().user, self.alice)

    def test_invalid_type_rejected(self):
        response = self.create(type='savings')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('type', response.data)

    def test_blank_name_rejected(self):
        response = self.create(name='   ')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('name', response.data)

    def test_duplicate_name_and_type_rejected_case_insensitively(self):
        self.create(name='Food')
        response = self.create(name='  FOOD ')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('name', response.data)
        self.assertEqual(Category.objects.count(), 1)

    def test_simultaneous_duplicate_returns_400_not_500(self):
        self.create(name='Food')
        with mock.patch.object(CategorySerializer, 'validate', lambda self, attrs: attrs):
            response = self.create(name='Food')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Category.objects.count(), 1)

    def test_same_name_allowed_for_other_type(self):
        self.create(name='Gifts', type='expense')
        self.assertEqual(self.create(name='Gifts', type='income').status_code, status.HTTP_201_CREATED)

    def test_same_name_allowed_for_other_user(self):
        Category.objects.create(user=self.bob, name='Food', type='expense')
        self.assertEqual(self.create(name='Food').status_code, status.HTTP_201_CREATED)

    # --- list -----------------------------------------------------------

    def test_list_shows_only_own_categories(self):
        Category.objects.create(user=self.alice, name='Rent', type='expense')
        Category.objects.create(user=self.bob, name='Bob only', type='expense')
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([c['name'] for c in response.data], ['Rent'])

    def test_list_filters_by_type(self):
        Category.objects.create(user=self.alice, name='Salary', type='income')
        Category.objects.create(user=self.alice, name='Rent', type='expense')
        response = self.client.get(self.list_url, {'type': 'income'})
        self.assertEqual([c['name'] for c in response.data], ['Salary'])

    # --- delete ---------------------------------------------------------

    def test_delete_own_unused_category(self):
        category = Category.objects.create(user=self.alice, name='Rent', type='expense')
        response = self.client.delete(self.detail_url(category))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Category.objects.exists())

    def test_cannot_delete_other_users_category(self):
        category = Category.objects.create(user=self.bob, name='Rent', type='expense')
        response = self.client.delete(self.detail_url(category))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(Category.objects.filter(pk=category.pk).exists())

    def test_cannot_delete_category_with_transactions(self):
        category = Category.objects.create(user=self.alice, name='Rent', type='expense')
        Transaction.objects.create(
            user=self.alice, category=category, amount=Decimal('500.00'),
            type='expense', date=datetime.date(2026, 12, 1),
        )
        response = self.client.delete(self.detail_url(category))
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertTrue(Category.objects.filter(pk=category.pk).exists())
