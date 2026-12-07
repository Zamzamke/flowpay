from django.urls import path

from .views import CategoryDestroyView, CategoryListCreateView

urlpatterns = [
    path('', CategoryListCreateView.as_view(), name='category-list'),
    path('<int:pk>/', CategoryDestroyView.as_view(), name='category-detail'),
]
