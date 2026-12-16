from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User


@admin.register(User)
class FlowPayUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (('Google sign-in', {'fields': ('google_sub',)}),)
    readonly_fields = ('google_sub',)
