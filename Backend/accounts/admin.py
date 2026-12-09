from django.contrib import admin
from .models import UserProfile

@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display=(
        'id',
        'user',
        'phone_number',
        'is_blocked',
        'created_at',
    )
    list_filter=('is_blocked',)
    search_fields=('user__username','user__email','phone_number')