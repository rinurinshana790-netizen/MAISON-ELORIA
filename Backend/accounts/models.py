from django.conf import settings
from django.db import models
from django.utils import timezone





 
class UserProfile(models.Model):
    SALUTATIONS = [('Mr.', 'Mr.'), ('Ms.', 'Ms.'), ('Dr.', 'Dr.'), ('None', 'None')]
    SCENT_INTENSITIES = [('Subtle', 'Subtle'), ('Moderate', 'Moderate'), ('Persistent', 'Persistent'), ('Statement', 'Statement')]
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='profile')
    phone_number = models.CharField(max_length=20, blank=True)
    is_blocked = models.BooleanField(default=False)
    google_sub = models.CharField(max_length=255, unique=True, null=True, blank=True)
    profile_image = models.ImageField(upload_to='profile_portraits/', blank=True)
    salutation = models.CharField(max_length=10, choices=SALUTATIONS, blank=True)
    birth_date = models.DateField(null=True, blank=True)
    preferred_notes = models.JSONField(default=list, blank=True)
    scent_intensity = models.CharField(max_length=20, choices=SCENT_INTENSITIES, default='Moderate')
    communication_preferences = models.JSONField(default=dict, blank=True)
    marketing_opt_in = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.user.username


class EmailOTP(models.Model):
    PURPOSES = [('registration', 'Registration'), ('password_reset', 'Password reset'), ('email_change', 'Email change')]
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='email_otps')
    purpose = models.CharField(max_length=20, choices=PURPOSES, default='registration')
    otp_hash = models.CharField(max_length=128, default='')
    new_email = models.EmailField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(default=timezone.now)
    attempts = models.PositiveSmallIntegerField(default=0)

    def __str__(self):
        return f'{self.user.email} ({self.purpose})'


class Address(models.Model):
    ADDRESS_LABELS = [('Home', 'Home'), ('Work', 'Work'), ('Atelier', 'Atelier')]
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='addresses')
    label = models.CharField(max_length=20, choices=ADDRESS_LABELS, default='Home')
    full_name = models.CharField(max_length=120)
    phone_number = models.CharField(max_length=20)
    line1 = models.CharField(max_length=200)
    line2 = models.CharField(max_length=200, blank=True)
    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100)
    postal_code = models.CharField(max_length=20)
    country = models.CharField(max_length=100, default='India')
    is_default = models.BooleanField(default=False)
    is_deleted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        if self.is_default:
            Address.objects.filter(user=self.user, is_default=True).exclude(pk=self.pk).update(is_default=False)
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.full_name} — {self.city}'
# CUSTOMER INVOICE PDF DOWNLOAD


class TabAuthToken(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='tab_auth_tokens'
    )
    token_hash = models.CharField(max_length=64, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)
    last_used_at = models.DateTimeField(null=True, blank=True)
    
    def __str__(self):
        return f'{self.user.username} - Tab Token'
