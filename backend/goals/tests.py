import datetime
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from categories.models import Category
from transactions.models import Transaction

from .models import GoalContribution, SavingsGoal

User = get_user_model()
TODAY = datetime.date(2026, 12, 8)


# Fix "today" so date rules are tested against a known date.
@mock.patch('django.utils.timezone.localdate', return_value=TODAY)
class GoalAPITests(APITestCase):
    url = reverse('goal-list')

    def setUp(self):
        self.alice = User.objects.create_user('alice', 'alice@example.com', 'x')
        self.bob = User.objects.create_user('bob', 'bob@example.com', 'x')
        self.client.force_authenticate(self.alice)

    def goal(self, name='Holiday', target='1000.00', user=None, target_date=None):
        return SavingsGoal.objects.create(
            user=user or self.alice, name=name,
            target_amount=Decimal(target), target_date=target_date,
        )

    def add(self, goal, amount, kind='deposit', date=TODAY):
        return GoalContribution.objects.create(goal=goal, kind=kind, amount=Decimal(amount), date=date)

    def detail(self, goal):
        return reverse('goal-detail', args=[goal.pk])

    # --- authentication and ownership -------------------------------------

    def test_requires_authentication(self, _today):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_list_shows_only_own_goals(self, _today):
        self.goal()
        self.goal(user=self.bob, name='Bike')
        response = self.client.get(self.url)
        self.assertEqual([g['name'] for g in response.data['results']], ['Holiday'])

    def test_other_users_goal_is_not_found(self, _today):
        goal = self.goal(user=self.bob)
        self.assertEqual(self.client.get(self.detail(goal)).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.patch(self.detail(goal), {'name': 'x'}).status_code, 404)
        self.assertEqual(self.client.delete(self.detail(goal)).status_code, 404)
        self.assertTrue(SavingsGoal.objects.filter(pk=goal.pk).exists())

    # --- create -----------------------------------------------------------

    def test_create_sets_owner_and_starts_at_zero(self, _today):
        response = self.client.post(self.url, {
            'name': 'Emergency fund', 'target_amount': '5000', 'target_date': '2027-06-30',
            'user': self.bob.pk, 'saved_amount': '999',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(SavingsGoal.objects.get().user, self.alice)
        self.assertEqual(response.data['saved_amount'], '0.00')
        self.assertEqual(response.data['remaining_amount'], '5000.00')
        self.assertEqual(response.data['percent_complete'], 0.0)
        self.assertFalse(response.data['is_complete'])

    def test_target_date_is_optional(self, _today):
        response = self.client.post(self.url, {'name': 'Someday', 'target_amount': '100'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertIsNone(response.data['target_date'])

    def test_target_must_be_positive(self, _today):
        for amount in ('0', '-5'):
            response = self.client.post(self.url, {'name': 'x', 'target_amount': amount}, format='json')
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn('target_amount', response.data)

    def test_name_required_and_not_blank(self, _today):
        response = self.client.post(self.url, {'name': '   ', 'target_amount': '10'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('name', response.data)

    def test_duplicate_name_is_rejected_ignoring_case(self, _today):
        self.goal(name='Holiday')
        response = self.client.post(self.url, {'name': 'holiday', 'target_amount': '10'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data['name'], ['You already have a goal with this name.'])

    def test_same_name_allowed_for_different_users(self, _today):
        self.goal(user=self.bob, name='Holiday')
        response = self.client.post(self.url, {'name': 'Holiday', 'target_amount': '10'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_database_clash_becomes_400(self, _today):
        # Simulates two identical requests racing past the duplicate check.
        with mock.patch('goals.serializers.SavingsGoalSerializer.save', side_effect=IntegrityError):
            response = self.client.post(self.url, {'name': 'Race', 'target_amount': '10'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('name', response.data)

    def test_target_date_cannot_be_in_the_past(self, _today):
        response = self.client.post(
            self.url, {'name': 'Late', 'target_amount': '10', 'target_date': '2026-12-01'}, format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data['target_date'], ['Target date cannot be in the past.'])

    def test_target_date_allows_one_day_of_timezone_leeway(self, _today):
        response = self.client.post(
            self.url, {'name': 'Edge', 'target_amount': '10', 'target_date': '2026-12-07'}, format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    # --- progress ---------------------------------------------------------

    def test_progress_counts_deposits_minus_withdrawals(self, _today):
        goal = self.goal(target='1000.00')
        self.add(goal, '400.00')
        self.add(goal, '150.50')
        self.add(goal, '50.50', kind='withdrawal')
        data = self.client.get(self.detail(goal)).data
        self.assertEqual(data['saved_amount'], '500.00')
        self.assertEqual(data['remaining_amount'], '500.00')
        self.assertEqual(data['percent_complete'], 50.0)
        self.assertFalse(data['is_complete'])

    def test_overshooting_target_is_complete_with_nothing_remaining(self, _today):
        goal = self.goal(target='100.00')
        self.add(goal, '130.00')
        data = self.client.get(self.detail(goal)).data
        self.assertTrue(data['is_complete'])
        self.assertEqual(data['remaining_amount'], '0.00')
        self.assertEqual(data['percent_complete'], 130.0)

    def test_list_progress_is_per_goal(self, _today):
        # Two goals with contributions must not mix their totals.
        a = self.goal(name='A', target='100')
        b = self.goal(name='B', target='100')
        self.add(a, '10')
        self.add(b, '70')
        self.add(b, '5', kind='withdrawal')
        saved = {g['name']: g['saved_amount'] for g in self.client.get(self.url).data['results']}
        self.assertEqual(saved, {'A': '10.00', 'B': '65.00'})

    def test_transactions_do_not_count_towards_goals(self, _today):
        goal = self.goal()
        category = Category.objects.create(user=self.alice, name='Food', type='expense')
        Transaction.objects.create(user=self.alice, category=category, amount=50, type='expense', date=TODAY)
        self.assertEqual(self.client.get(self.detail(goal)).data['saved_amount'], '0.00')

    def test_status_filter(self, _today):
        done = self.goal(name='Done', target='50')
        self.add(done, '50')
        self.goal(name='Open', target='50')
        names = lambda s: [g['name'] for g in self.client.get(self.url, {'status': s}).data['results']]
        self.assertEqual(names('completed'), ['Done'])
        self.assertEqual(names('active'), ['Open'])
        self.assertEqual(self.client.get(self.url, {'status': 'nope'}).status_code, 400)

    def test_ordering_soonest_target_date_first_undated_last(self, _today):
        self.goal(name='No date')
        self.goal(name='Later', target_date=datetime.date(2027, 6, 1))
        self.goal(name='Sooner', target_date=datetime.date(2027, 1, 1))
        names = [g['name'] for g in self.client.get(self.url).data['results']]
        self.assertEqual(names, ['Sooner', 'Later', 'No date'])

    # --- update and delete ------------------------------------------------

    def test_patch_updates_and_returns_progress(self, _today):
        goal = self.goal(target='1000')
        self.add(goal, '300')
        response = self.client.patch(self.detail(goal), {'target_amount': '600'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data['saved_amount'], '300.00')
        self.assertEqual(response.data['percent_complete'], 50.0)

    def test_patch_keeping_own_name_is_not_a_duplicate(self, _today):
        goal = self.goal(name='Holiday')
        response = self.client.patch(self.detail(goal), {'name': 'Holiday', 'target_amount': '5'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

    def test_patch_rename_to_existing_name_is_rejected(self, _today):
        self.goal(name='Car')
        goal = self.goal(name='Holiday')
        response = self.client.patch(self.detail(goal), {'name': 'CAR'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_past_target_date_can_be_kept_when_editing(self, _today):
        goal = self.goal(target_date=datetime.date(2026, 1, 1))
        response = self.client.put(self.detail(goal), {
            'name': 'Renamed', 'target_amount': '1000', 'target_date': '2026-01-01',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        # ...but cannot be changed to another past date.
        response = self.client.patch(self.detail(goal), {'target_date': '2026-02-01'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_delete_goal_deletes_its_contributions(self, _today):
        goal = self.goal()
        self.add(goal, '10')
        self.assertEqual(self.client.delete(self.detail(goal)).status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(GoalContribution.objects.exists())


@mock.patch('django.utils.timezone.localdate', return_value=TODAY)
class ContributionAPITests(APITestCase):

    def setUp(self):
        self.alice = User.objects.create_user('alice', 'alice@example.com', 'x')
        self.bob = User.objects.create_user('bob', 'bob@example.com', 'x')
        self.goal = SavingsGoal.objects.create(user=self.alice, name='Holiday', target_amount=Decimal('1000'))
        self.bob_goal = SavingsGoal.objects.create(user=self.bob, name='Bike', target_amount=Decimal('500'))
        self.client.force_authenticate(self.alice)

    def url(self, goal=None):
        return reverse('goal-contribution-list', args=[(goal or self.goal).pk])

    def item_url(self, contribution, goal=None):
        return reverse('goal-contribution-detail', args=[(goal or self.goal).pk, contribution.pk])

    def post(self, goal=None, **data):
        body = {'kind': 'deposit', 'amount': '100.00', 'date': '2026-12-08'}
        body.update(data)
        return self.client.post(self.url(goal), body, format='json')

    def add(self, amount, kind='deposit', goal=None, date=TODAY):
        return GoalContribution.objects.create(
            goal=goal or self.goal, kind=kind, amount=Decimal(amount), date=date,
        )

    def test_requires_authentication(self, _today):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url()).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_add_deposit(self, _today):
        response = self.post(note='First pay day')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        contribution = GoalContribution.objects.get()
        self.assertEqual(contribution.goal, self.goal)
        self.assertEqual(response.data['note'], 'First pay day')

    def test_kind_defaults_to_deposit(self, _today):
        response = self.client.post(self.url(), {'amount': '5', 'date': '2026-12-08'}, format='json')
        self.assertEqual(response.data['kind'], 'deposit')

    def test_amount_must_be_positive(self, _today):
        for amount in ('0', '-1'):
            self.assertEqual(self.post(amount=amount).status_code, status.HTTP_400_BAD_REQUEST)

    def test_date_cannot_be_in_the_future(self, _today):
        response = self.post(date='2026-12-10')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data['date'], ['Date cannot be in the future.'])
        # One day ahead is allowed for users east of UTC.
        self.assertEqual(self.post(date='2026-12-09').status_code, status.HTTP_201_CREATED)

    def test_withdrawal_up_to_saved_amount(self, _today):
        self.add('100')
        self.assertEqual(self.post(kind='withdrawal', amount='100').status_code, status.HTTP_201_CREATED)

    def test_withdrawal_more_than_saved_is_rejected(self, _today):
        self.add('100')
        self.add('30', kind='withdrawal')
        response = self.post(kind='withdrawal', amount='70.01')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data['amount'], ['You can withdraw at most 70.00 from this goal.'])
        self.assertEqual(GoalContribution.objects.count(), 2)

    def test_withdrawal_limit_uses_thousands_separator(self, _today):
        self.add('1500')
        response = self.post(kind='withdrawal', amount='2000')
        self.assertEqual(response.data['amount'], ['You can withdraw at most 1,500.00 from this goal.'])

    def test_cannot_add_to_another_users_goal(self, _today):
        self.assertEqual(self.post(goal=self.bob_goal).status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(GoalContribution.objects.exists())

    def test_goal_in_body_is_ignored(self, _today):
        self.post(goal_id=self.bob_goal.pk, goal=None)
        self.assertEqual(GoalContribution.objects.get().goal, self.goal)

    def test_list_is_newest_first_and_only_this_goal(self, _today):
        other = SavingsGoal.objects.create(user=self.alice, name='Car', target_amount=Decimal('10'))
        self.add('1', date=datetime.date(2026, 12, 1))
        self.add('2', date=datetime.date(2026, 12, 5))
        self.add('3', goal=other)
        response = self.client.get(self.url())
        self.assertEqual([c['amount'] for c in response.data['results']], ['2.00', '1.00'])

    def test_cannot_list_another_users_contributions(self, _today):
        self.add('5', goal=self.bob_goal)
        self.assertEqual(self.client.get(self.url(self.bob_goal)).status_code, status.HTTP_404_NOT_FOUND)

    def test_delete_contribution(self, _today):
        c = self.add('10')
        self.assertEqual(self.client.delete(self.item_url(c)).status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(GoalContribution.objects.exists())

    def test_delete_withdrawal_always_allowed(self, _today):
        self.add('50')
        w = self.add('50', kind='withdrawal')
        self.assertEqual(self.client.delete(self.item_url(w)).status_code, status.HTTP_204_NO_CONTENT)

    def test_delete_deposit_that_withdrawals_depend_on_is_blocked(self, _today):
        d = self.add('100')
        self.add('80', kind='withdrawal')
        response = self.client.delete(self.item_url(d))
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertTrue(GoalContribution.objects.filter(pk=d.pk).exists())

    def test_delete_deposit_allowed_when_balance_stays_non_negative(self, _today):
        d = self.add('100')
        self.add('50')
        self.add('50', kind='withdrawal')
        self.assertEqual(self.client.delete(self.item_url(d)).status_code, status.HTTP_204_NO_CONTENT)

    def test_cannot_delete_through_another_goal_or_user(self, _today):
        c = self.add('5', goal=self.bob_goal)
        # Bob's contribution under Bob's goal, and under Alice's goal: both 404.
        self.assertEqual(self.client.delete(self.item_url(c, goal=self.bob_goal)).status_code, 404)
        self.assertEqual(self.client.delete(self.item_url(c)).status_code, 404)
        self.assertTrue(GoalContribution.objects.filter(pk=c.pk).exists())
