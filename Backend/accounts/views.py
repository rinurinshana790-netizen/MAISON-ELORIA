import secrets
from google.auth.transport import requests as google_requests
from google.auth.exceptions import TransportError
from google.oauth2 import id_token
from smtplib import SMTPException
from datetime import timedelta
from PIL import Image

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import check_password, make_password
from django.core.mail import send_mail
from django.db import transaction
from django.utils.text import slugify
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAdminUser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import Address, EmailOTP, UserProfile, TabAuthToken
from .authentication import create_tab_token
from .serializers import AddressSerializer, LoginSerializer, ProfileSerializer, ProfileUpdateSerializer, RegistrationSerializer, UserListSerializer

User = get_user_model()
OTP_TTL = timedelta(minutes=10)


def otp_delivery_hint():
    if settings.DEBUG and settings.EMAIL_BACKEND.endswith('console.EmailBackend'):
        return 'Development email is enabled: copy the latest 6-digit code from the Django backend terminal. No email is being sent to your inbox.'
    return 'Check your email for the 6-digit verification code. If it is missing, check your spam folder or request another code.'


def api_error(detail, errors=None, http_status=status.HTTP_400_BAD_REQUEST):
    return Response({'detail': detail, 'errors': errors or {}}, status=http_status)



@transaction.atomic
def issue_otp(user, purpose, new_email=''):
    locked_user = User.objects.select_for_update().get(pk=user.pk)

    code = f'{secrets.randbelow(1_000_000):06d}'

    EmailOTP.objects.filter(
        user=locked_user,
        purpose=purpose
    ).delete()

    EmailOTP.objects.create(
        user=locked_user,
        purpose=purpose,
        otp_hash=make_password(code),
        new_email=new_email,
        expires_at=timezone.now() + OTP_TTL
    )

    send_mail(
        'Your account verification code',
        f'Your code is {code}. It expires in 10 minutes.',
        None,
        [new_email or locked_user.email],
        fail_silently=False
    )



def verify_otp(user, purpose, code):
    code = str(code).strip()
    with transaction.atomic():
        otp = EmailOTP.objects.select_for_update().filter(
            user=user,
            purpose=purpose
        ).order_by('-created_at').first()

        if not otp:
            return None

        if otp.expires_at <= timezone.now() or otp.attempts >= 5:
            return None

        if not check_password(code, otp.otp_hash):
            otp.attempts += 1
            otp.save(update_fields=['attempts'])
            return None

        otp.delete()
        return otp

class RegistrationView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle] if not settings.DEBUG else []
    throttle_scope = 'registration'
    
    @transaction.atomic
    def post(self, request):
        serializer = RegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        full_name = data.get('full_name', '').strip()
        name_parts = full_name.split(maxsplit=1)
        first_name = name_parts[0] if name_parts else ''
        last_name = name_parts[1] if len(name_parts) > 1 else ''
        username = data.get('username')
        if not username:
            base = slugify(full_name)[:140] or data['email'].split('@')[0][:140] or 'customer'
            username, suffix = base, 1
            while User.objects.filter(username__iexact=username).exists():
                username = f'{base[:140 - len(str(suffix)) - 1]}-{suffix}'
                suffix += 1
        user = User.objects.create_user(username=username, email=data['email'], password=data['password'], first_name=first_name, last_name=last_name, is_active=False)
        UserProfile.objects.create(
            user=user,
            phone_number=data.get('phone_number', ''),
            marketing_opt_in=data.get('marketing_opt_in', False),
        )
        try:
            issue_otp(user, 'registration')
        except (SMTPException, OSError):
            transaction.set_rollback(True)
            return api_error('We could not send the verification email. Check the SMTP settings in Backend/.env and restart Django.', http_status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({'message': 'A verification code was created.', 'email': user.email, 'expires_in': int(OTP_TTL.total_seconds()), 'delivery_hint': otp_delivery_hint()}, status=status.HTTP_201_CREATED)


class VerifyRegistrationView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle] if not settings.DEBUG else []
    throttle_scope = 'otp'

    def post(self, request):
        email, code = request.data.get('email', '').strip().lower(), str(request.data.get('code', ''))
        user = User.objects.filter(email__iexact=email, is_active=False).first()
        if not user or not verify_otp(user, 'registration', code):
            return api_error('The code is invalid or expired.')
        user.is_active = True
        user.save(update_fields=['is_active'])
        token = create_tab_token(user)

        return Response({
            'message': 'Email verified.',
            'user': user_payload(user),
            'token': token,
        })


class ResendRegistrationOTPView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle] if not settings.DEBUG else []
    throttle_scope = 'otp'

    def post(self, request):
        email = request.data.get('email', '').strip().lower()
        user = User.objects.filter(
            email__iexact=email,
            is_active=False
        ).first()

        if user:
            try:
                issue_otp(user, 'registration')
            except (SMTPException, OSError):
                return api_error(
                    'Unable to send verification email. Please try again later.',
                    status.HTTP_503_SERVICE_UNAVAILABLE
                )

        return Response({
            'message': 'If a pending registration exists, a new code was created.',
            'delivery_hint': otp_delivery_hint()
        })
    
def user_payload(user):
    return {
        'id': user.id,
        'username': user.username,
        'email': user.email,
        'first_name': user.first_name,
        'last_name': user.last_name,
        'is_staff': user.is_staff
    }

     



class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle] if not settings.DEBUG else []
    throttle_scope = 'login'

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']
        if request.data.get('admin_login') is True and not user.is_staff:
            return api_error('This account does not have administrator access.', http_status=status.HTTP_403_FORBIDDEN)
        token = create_tab_token(user)
        

        return Response({
            'message': 'Signed in.',
            'user': user_payload(user),
           'token': token,
        })


class GoogleLoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle] if not settings.DEBUG else []
    throttle_scope = 'login'

    @transaction.atomic
    def post(self, request):
        credential = request.data.get('credential')
        if not credential:
            return api_error('Google did not return a sign-in credential.')
        if not settings.GOOGLE_CLIENT_ID:
            return api_error('Google sign-in is not configured on the server.', http_status=status.HTTP_503_SERVICE_UNAVAILABLE)
        try:
            identity = id_token.verify_oauth2_token(credential, google_requests.Request(), settings.GOOGLE_CLIENT_ID)
        except TransportError:
            return api_error('Google sign-in is temporarily unavailable. Please try again.', http_status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except ValueError:
            return api_error('Google sign-in could not be verified. Please try again.', http_status=status.HTTP_401_UNAUTHORIZED)

        email = str(identity.get('email', '')).strip().lower()
        subject = identity.get('sub')
        if not email or not subject or identity.get('email_verified') is not True:
            return api_error('Use a Google account with a verified email address.', http_status=status.HTTP_401_UNAUTHORIZED)

        profile = UserProfile.objects.select_related('user').filter(google_sub=subject).first()
        if profile:
            user = profile.user
        else:
            user = User.objects.filter(email__iexact=email).first()
            if user:
                # Only auto-link when Google is authoritative for this address.
                hosted_domain = identity.get('hd', '')
                email_domain = email.rsplit('@', 1)[-1]

                is_gmail = email_domain == 'gmail.com'
                is_workspace = bool(hosted_domain) and email_domain == hosted_domain.lower()
                if not (is_gmail or is_workspace):
                    return api_error('An account already uses this email. Sign in with its password before linking Google.', http_status=status.HTTP_409_CONFLICT)
                profile, _ = UserProfile.objects.get_or_create(user=user)
                if profile.google_sub and profile.google_sub != subject:
                    return api_error('This account is already linked to a different Google account.', http_status=status.HTTP_409_CONFLICT)
                profile.google_sub = subject
                profile.save(update_fields=['google_sub', 'updated_at'])
                if not user.is_active:
                    user.is_active = True
                    user.save(update_fields=['is_active'])
            else:
                base = slugify(email.split('@', 1)[0])[:140] or 'customer'
                username, suffix = base, 1
                while User.objects.filter(username__iexact=username).exists():
                    username = f'{base[:140 - len(str(suffix)) - 1]}-{suffix}'
                    suffix += 1
                user = User.objects.create_user(
                    username=username,
                    email=email,
                    password=secrets.token_urlsafe(48),
                    first_name=str(identity.get('given_name', ''))[:150],
                    last_name=str(identity.get('family_name', ''))[:150],
                    is_active=True,
                )
                UserProfile.objects.create(user=user, google_sub=subject)

        if not user.is_active:
            return api_error('This account is inactive. Contact support for help.', http_status=status.HTTP_403_FORBIDDEN)
        if getattr(getattr(user, 'profile', None), 'is_blocked', False):
            return api_error('Your account has been blocked.', http_status=status.HTTP_403_FORBIDDEN)
        token = create_tab_token(user)

        return Response({
    'message': 'Signed in with Google.',
    'user': user_payload(user),
    'token': token,
})


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        token_record = request.auth

        if token_record:
            token_record.revoked_at = timezone.now()
            token_record.save(update_fields=['revoked_at'])

        return Response({'message': 'Signed out.'})



class MeView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        if not request.user.is_authenticated:
            return Response({
                'user': None,
                'profile': None,
                'addresses': []
            })

        profile, _ = UserProfile.objects.get_or_create(
            user=request.user
        )

        if profile.is_blocked:
            return api_error(
                'Your account has been blocked.',
                http_status=403
            )

        return Response({
            'user': user_payload(request.user),
            'profile': ProfileSerializer(
                profile,
                context={'request': request}
            ).data,
            'addresses': AddressSerializer(
                request.user.addresses.filter(is_deleted=False),
                many=True
            ).data
        })





class ProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile, _ = UserProfile.objects.get_or_create(
            user=request.user
        )
        return Response(
            ProfileSerializer(
                profile,
                context={'request': request}
            ).data
        )

    def patch(self, request):
        photo = request.FILES.get('profile_image')

        if photo:
            if photo.size > 5 * 1024 * 1024:
                return api_error(
                    'The image must be 5 MB or smaller.',
                    {'profile_image': ['Maximum file size is 5 MB.']}
                )

            if not (photo.content_type or '').startswith('image/'):
                return api_error(
                    'Choose a valid image file.',
                    {'profile_image': ['The file must be an image.']}
                )

        serializer = ProfileUpdateSerializer(
            data=request.data,
            partial=True
        )
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        profile, _ = UserProfile.objects.get_or_create(
            user=request.user
        )

        communication = dict(
            profile.communication_preferences or {}
        )

        if 'communication_preferences' in data:
            communication.update(
                data['communication_preferences']
            )

        if 'newsletter' in data.get('communication_preferences', {}):
            data['marketing_opt_in'] = communication['newsletter']
        elif 'marketing_opt_in' in data:
            communication['newsletter'] = data['marketing_opt_in']

        if 'communication_preferences' in data or 'marketing_opt_in' in data:
            data['communication_preferences'] = communication

        for field in ('first_name', 'last_name'):
            if field in data:
                setattr(request.user, field, data[field])

        if 'first_name' in data or 'last_name' in data:
            request.user.save(
                update_fields=['first_name', 'last_name']
            )

        for field in (
            'phone_number',
            'profile_image',
            'salutation',
            'birth_date',
            'preferred_notes',
            'scent_intensity',
            'communication_preferences',
            'marketing_opt_in'
        ):
            if field in data:
                setattr(profile, field, data[field])

        profile.save()

        return Response(
            ProfileSerializer(
                profile,
                context={'request': request}
            ).data
        )



class ProfilePortraitView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        upload = request.FILES.get('image')
        if not upload:
            return api_error('Choose an image to upload.', {'image': ['This field is required.']})
        if upload.size > 5 * 1024 * 1024:
            return api_error('The image must be 5 MB or smaller.', {'image': ['Maximum file size is 5 MB.']})
        if not (upload.content_type or '').startswith('image/'):
            return api_error('Choose a valid image file.', {'image': ['The file must be an image.']})
        image_check = ProfileUpdateSerializer(data={'profile_image': upload}, partial=True)
        image_check.is_valid(raise_exception=True)
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if profile.profile_image:
            profile.profile_image.delete(save=False)
        profile.profile_image = upload
        profile.save(update_fields=['profile_image', 'updated_at'])
        return Response(ProfileSerializer(profile, context={'request': request}).data)



class EmailChangeView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle] if not settings.DEBUG else []
    throttle_scope = 'otp'

    def post(self, request):
        email = str(request.data.get('email', '')).strip().lower()

        from django.core.validators import validate_email
        from django.core.exceptions import ValidationError

        try:
            validate_email(email)
        except ValidationError:
            return api_error(
                'Enter a valid email address.',
                {'email': ['Enter a valid email address.']}
            )

        if User.objects.filter(email__iexact=email).exclude(
            pk=request.user.pk
        ).exists():
            return api_error(
                'This email is already in use.',
                {'email': ['This email is already in use.']}
            )

        try:
            issue_otp(request.user, 'email_change', email)
        except (SMTPException, OSError):
            return api_error(
                'We could not send the verification email. Check the SMTP settings in Backend/.env and restart Django.',
                http_status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        return Response({
            'message': 'A verification code was sent to the new email.',
            'expires_in': int(OTP_TTL.total_seconds())
        })

    def put(self, request):
        email = str(request.data.get('email', '')).strip().lower()

        otp = verify_otp(
            request.user,
            'email_change',
            str(request.data.get('code', ''))
        )

        if not otp or otp.new_email.lower() != email:
            return api_error('The code is invalid or expired.')

        if User.objects.filter(email__iexact=email).exclude(
            pk=request.user.pk
        ).exists():
            return api_error('This email is already in use.')

        request.user.email = email
        request.user.save(update_fields=['email'])

        return Response({
            'message': 'Email updated.',
            'email': email
        })



class PasswordResetView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle] if not settings.DEBUG else []
    throttle_scope = 'otp'

    
    def post(self, request):
        email = str(request.data.get('email', '')).strip().lower()
        user = User.objects.filter(
            email__iexact=email,
            is_active=True
        ).first()

        if user:
            try:
                issue_otp(user, 'password_reset')
            except (SMTPException, OSError):
                return api_error(
                    'Unable to send reset email. Please try again later.',
                    status.HTTP_503_SERVICE_UNAVAILABLE
                )

        return Response({
            'message': 'If an account exists for this email, a reset code was sent.'
        })

    def put(self, request):
        email = str(request.data.get('email', '')).strip().lower()
        user = User.objects.filter(
            email__iexact=email,
            is_active=True
        ).first()

        code = str(request.data.get('code', ''))
        password = request.data.get('password', '')

        if not user or not verify_otp(user, 'password_reset', code):
            return api_error('The code is invalid or expired.')

        from django.contrib.auth.password_validation import validate_password
        from django.core.exceptions import ValidationError

        try:
            validate_password(password, user)
        except ValidationError as exc:
            return api_error(
                'Choose a stronger password.',
                {'password': list(exc.messages)}
            )

        user.set_password(password)
        user.save(update_fields=['password'])

        # Revoke all existing tab tokens after password reset.
        TabAuthToken.objects.filter(
            user=user,
            revoked_at__isnull=True
        ).update(
            revoked_at=timezone.now()
        )

        return Response({
            'message': 'Password reset. You can now sign in.'
        })


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not request.user.check_password(
            request.data.get('current_password', '')
        ):
            return api_error(
                'Current password is incorrect.',
                {'current_password': ['Current password is incorrect.']}
            )

        from django.contrib.auth.password_validation import validate_password
        from django.core.exceptions import ValidationError

        password = request.data.get('new_password', '')

        try:
            validate_password(password, request.user)
        except ValidationError as exc:
            return api_error(
                'Choose a stronger password.',
                {'new_password': list(exc.messages)}
            )

        request.user.set_password(password)
        request.user.save(update_fields=['password'])

        # Revoke other active tokens but keep the current tab signed in.
        if request.auth:
            TabAuthToken.objects.filter(
                user=request.user,
                revoked_at__isnull=True
            ).exclude(
                pk=request.auth.pk
            ).update(
                revoked_at=timezone.now()
            )

        return Response({'message': 'Password changed.'})



from django.db import transaction
from rest_framework import generics
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView


class AddressListCreateView(generics.ListCreateAPIView):
    serializer_class = AddressSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Address.objects.filter(
            user=self.request.user,
            is_deleted=False
        ).order_by('-is_default', '-created_at')

    def perform_create(self, serializer):
        with transaction.atomic():
            user = self.request.user
            Address.objects.select_for_update().filter(user=user).exists()

            has_default = Address.objects.filter(
                user=user,
                is_deleted=False,
                is_default=True
            ).exists()

            make_default = (
                serializer.validated_data.get('is_default', False)
                or not has_default
            )

            serializer.save(
                user=user,
                is_default=make_default
            )


class AddressDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = AddressSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Address.objects.filter(
            user=self.request.user,
            is_deleted=False
        )

    def perform_destroy(self, instance):
        with transaction.atomic():
            user = self.request.user
            Address.objects.select_for_update().filter(user=user).exists()

            was_default = instance.is_default

            Address.objects.filter(pk=instance.pk).update(
                is_deleted=True,
                is_default=False
            )

            if was_default:
                next_address = Address.objects.filter(
                    user=user,
                    is_deleted=False
                ).order_by('-created_at', '-pk').first()

                if next_address:
                    Address.objects.filter(pk=next_address.pk).update(
                        is_default=True
                    )


class DefaultAddressView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        with transaction.atomic():
            user = request.user
            Address.objects.select_for_update().filter(user=user).exists()

            address = generics.get_object_or_404(
                Address,
                pk=pk,
                user=user,
                is_deleted=False
            )

            Address.objects.filter(
                user=user,
                is_deleted=False
            ).update(is_default=False)

            Address.objects.filter(pk=address.pk).update(
                is_default=True
            )

            address.refresh_from_db()

        return Response(AddressSerializer(address).data)


class AdminUserPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = 'page_size'
    max_page_size = 100


class AdminUsersView(generics.ListAPIView):
    serializer_class = UserListSerializer
    permission_classes = [IsAdminUser]
    pagination_class = AdminUserPagination

    def get_queryset(self):
        queryset = User.objects.filter(is_superuser=False, is_staff=False).select_related('profile').order_by('-date_joined')
        query = self.request.query_params.get('search', '').strip()
        if query:
            from django.db.models import Q
            queryset = queryset.filter(Q(username__icontains=query) | Q(email__icontains=query) | Q(first_name__icontains=query) | Q(last_name__icontains=query))
        return queryset


class AdminUserBlockView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        user = generics.get_object_or_404(User.objects.select_related('profile'), pk=pk, is_superuser=False, is_staff=False)
        blocked = request.data.get('blocked')
        if not isinstance(blocked, bool):
            return api_error('Blocked must be true or false.', {'blocked': ['Must be true or false.']})
        profile, _ = UserProfile.objects.get_or_create(user=user)
        profile.is_blocked = blocked
        profile.save(update_fields=['is_blocked', 'updated_at'])
        return Response({'id': user.id, 'is_blocked': blocked})

class AdminProfilePhotoView(APIView):
    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        profile, _ = UserProfile.objects.get_or_create(
            user=request.user
        )

        photo_url = None

        if profile.profile_image:
            photo_url = request.build_absolute_uri(
                profile.profile_image.url
            )

        return Response({
            'profile_image': photo_url
        })

    def post(self, request):
        profile, _ = UserProfile.objects.get_or_create(
            user=request.user
        )

        photo = request.FILES.get('profile_image')

        if not photo:
            return Response(
                {'error': 'Please select a photo.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if photo.size > 5 * 1024 * 1024:
            return Response(
                {'error': 'Image size must not exceed 5 MB.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            image = Image.open(photo)
            image.verify()

            if image.format not in ['JPEG', 'PNG', 'WEBP']:
                return Response(
                    {'error': 'Only JPG, PNG and WEBP images are allowed.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        except Exception:
            return Response(
                {'error': 'Please upload a valid image.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        photo.seek(0)

        old_photo = profile.profile_image
        old_photo_name = old_photo.name if old_photo else None

        profile.profile_image = photo
        profile.save()

        if old_photo_name and old_photo_name != profile.profile_image.name:
            old_photo.storage.delete(old_photo_name)

        return Response({
            'message': 'Profile photo uploaded successfully.',
            'profile_image': request.build_absolute_uri(
                profile.profile_image.url
            )
        })
