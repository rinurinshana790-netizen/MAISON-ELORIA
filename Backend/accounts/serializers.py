from django.contrib.auth import authenticate, get_user_model, password_validation
from rest_framework import serializers
from .models import Address, UserProfile
from django.core.exceptions import ValidationError as DjangoValidationError

User = get_user_model()



class RegistrationSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, required=False)
    full_name = serializers.CharField(max_length=150, required=False, allow_blank=False)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True)
    marketing_opt_in = serializers.BooleanField(required=False, default=False)

    def validate_username(self, value):
        if value and User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError(
                'That username is already in use.'
            )
        return value

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                'An account with this email already exists.'
            )
        return value.lower()

    def validate(self, attrs):
        if not attrs.get('username') and not attrs.get('full_name'):
            raise serializers.ValidationError({
                'full_name': ['Enter your full name.']
            })

        if attrs['password'] != attrs['confirm_password']:
            raise serializers.ValidationError({
                'confirm_password': ['Passwords do not match.']
            })

        try:
            password_validation.validate_password(
                attrs['password'],
                user=User(
                    username=attrs.get('username') or attrs.get('full_name', ''),
                    email=attrs.get('email', ''),
                ),
            )
        except DjangoValidationError as error:
            raise serializers.ValidationError({
                'password': list(error.messages)
            })

        return attrs


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(
        write_only=True,
        trim_whitespace=False
    )

    def validate(self, attrs):
        identifier = attrs['username'].strip()
        password = attrs['password']

        User = get_user_model()

        if '@' in identifier:
            user = User.objects.filter(
                email__iexact=identifier
            ).first()
        else:
            user = User.objects.filter(
                username__iexact=identifier
            ).first()

        if user is None:
            raise serializers.ValidationError({
                'username': ['Email address not found.']
            })

        if not user.check_password(password):
            raise serializers.ValidationError({
                'password': ['Incorrect password.']
            })

        if not user.is_active:
            raise serializers.ValidationError({
                'detail': 'Verify your email before signing in.'
            })

        if getattr(getattr(user, 'profile', None), 'is_blocked', False):
            raise serializers.ValidationError({
                'detail': 'Your account has been blocked.'
            })

        attrs['user'] = user
        return attrs

class ProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)

    class Meta:
        model = UserProfile
        fields = ['username', 'email', 'phone_number', 'profile_image', 'salutation', 'birth_date', 'preferred_notes', 'scent_intensity', 'communication_preferences', 'marketing_opt_in', 'created_at']



class ProfileUpdateSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True)
    profile_image = serializers.ImageField(required=False, allow_null=True)
    salutation = serializers.ChoiceField(choices=UserProfile.SALUTATIONS, required=False, allow_blank=True)
    birth_date = serializers.DateField(required=False, allow_null=True)
    preferred_notes = serializers.ListField(
        child=serializers.CharField(max_length=40),
        required=False
    )
    scent_intensity = serializers.ChoiceField(
        choices=UserProfile.SCENT_INTENSITIES,
        required=False
    )
    communication_preferences = serializers.DictField(required=False)
    marketing_opt_in = serializers.BooleanField(required=False)

    def validate_preferred_notes(self, value):
        if len(value) < 3 or len(value) > 5:
            raise serializers.ValidationError(
                'Choose between 3 and 5 fragrance notes.'
            )

        if len(set(value)) != len(value):
            raise serializers.ValidationError(
                'Fragrance notes must be unique.'
            )

        return value

    def validate_communication_preferences(self, value):
        allowed_keys = {
            'exclusive_vault',
            'atelier_invitations',
            'newsletter',
        }

        if not set(value.keys()).issubset(allowed_keys):
            raise serializers.ValidationError(
                'Invalid communication preference.'
            )

        for key, preference in value.items():
            if not isinstance(preference, bool):
                raise serializers.ValidationError(
                    f'{key} must be true or false.'
                )

        return value

class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        exclude = ['user', 'created_at']
        read_only_fields = ['is_deleted']

class UserListSerializer(serializers.ModelSerializer):
    phone_number = serializers.CharField(source='profile.phone_number', read_only=True, default='')
    is_blocked = serializers.BooleanField(source='profile.is_blocked', read_only=True, default=False)
    date_joined = serializers.DateTimeField(read_only=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'phone_number', 'is_blocked', 'date_joined']
