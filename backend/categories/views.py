from rest_framework import generics, status
from rest_framework.response import Response

from .models import Category
from .serializers import CategorySerializer


class UserCategoryQuerysetMixin:
    """Limits every query to the logged-in user's own categories.

    Another user's category is simply not found (404), so its existence
    is never revealed.
    """

    def get_queryset(self):
        return Category.objects.filter(user=self.request.user)


class CategoryListCreateView(UserCategoryQuerysetMixin, generics.ListCreateAPIView):
    """GET /api/categories/  - list own categories (optional ?type=income|expense)
    POST /api/categories/ - create a category
    """

    serializer_class = CategorySerializer
    # A user has a small number of categories and the frontend needs all of
    # them for dropdowns, so this list is not paginated.
    pagination_class = None

    def get_queryset(self):
        queryset = super().get_queryset()
        category_type = self.request.query_params.get('type')
        if category_type in dict(Category.CATEGORY_TYPES):
            queryset = queryset.filter(type=category_type)
        return queryset

    def perform_create(self, serializer):
        # Owner always comes from the token, never from the request body.
        serializer.save(user=self.request.user)


class CategoryDestroyView(UserCategoryQuerysetMixin, generics.DestroyAPIView):
    """DELETE /api/categories/{id}/ - delete a category with no transactions."""

    serializer_class = CategorySerializer

    def destroy(self, request, *args, **kwargs):
        category = self.get_object()
        if category.transactions.exists():
            return Response(
                {'detail': 'This category has transactions and cannot be deleted. '
                           'Reassign or delete those transactions first.'},
                status=status.HTTP_409_CONFLICT,
            )
        category.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
