
import hashlib
import secrets
from datetime import timedelta

from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied

from .models import TabAuthToken


TOKEN_LIFETIME = timedelta(hours=8)



def create_tab_token(user, lifetime=TOKEN_LIFETIME):
    if lifetime.total_seconds() <= 0:
        raise ValueError('Token lifetime must be positive.')

    raw_token = secrets.token_urlsafe(48)
    token_hash = hashlib.sha256(raw_token.encode()).hexdigest()

    TabAuthToken.objects.create(
        user=user,
        token_hash=token_hash,
        expires_at=timezone.now() + lifetime,
    )

    return raw_token



def revoke_tab_token(token):
    token_hash = hashlib.sha256(token.encode()).hexdigest()

    TabAuthToken.objects.filter(
        token_hash=token_hash,
        revoked_at__isnull=True,
    ).update(revoked_at=timezone.now())


class TabTokenAuthentication(BaseAuthentication):

    def authenticate(self, request):
        auth = get_authorization_header(request).split()

        if not auth:
            return None

        if auth[0].lower() != b'bearer':
            return None

        if len(auth) != 2:
            raise AuthenticationFailed('Invalid authentication header.')

        try:
            raw_token = auth[1].decode('utf-8')
        except UnicodeError:
            raise AuthenticationFailed('Invalid authentication token.')

        token_hash = hashlib.sha256(raw_token.encode()).hexdigest()

        token_record = (
            TabAuthToken.objects
            .select_related('user')
            .filter(
                token_hash=token_hash,
                revoked_at__isnull=True,
                expires_at__gt=timezone.now(),
                user__is_active=True,
            )
            .first()
        )

        if not token_record:
            raise AuthenticationFailed('Your session has expired. Please sign in again.')

        user = token_record.user

        profile = getattr(user, 'profile', None)
        if profile and profile.is_blocked:
            token_record.revoked_at = timezone.now()
            token_record.save(update_fields=['revoked_at'])
            raise PermissionDenied('Your account has been blocked.')

        if not token_record.last_used_at or (
            timezone.now() - token_record.last_used_at
        ).total_seconds() >= 300:
            token_record.last_used_at = timezone.now()
            token_record.save(update_fields=['last_used_at'])

        return (user, token_record)

    def authenticate_header(self, request):
        return 'Bearer'
