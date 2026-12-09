from django.urls import path
from .views import (
    AddressDetailView, AddressListCreateView, AdminUserBlockView, AdminUsersView,
    ChangePasswordView, DefaultAddressView, EmailChangeView, GoogleLoginView, LoginView, LogoutView,
    MeView, PasswordResetView, ProfilePortraitView, ProfileView,
    AdminProfilePhotoView, RegistrationView,
    ResendRegistrationOTPView, VerifyRegistrationView,
)

urlpatterns = [
    path('auth/register/', RegistrationView.as_view(), name='register'),
    path('auth/register/verify/', VerifyRegistrationView.as_view(), name='verify-registration'),
    path('auth/register/resend/', ResendRegistrationOTPView.as_view(), name='resend-registration-otp'),
    path('auth/login/', LoginView.as_view(), name='login'),
    path('auth/google/', GoogleLoginView.as_view(), name='google-login'),
    path('auth/logout/', LogoutView.as_view(), name='logout'),
    path('auth/me/', MeView.as_view(), name='me'),
    path('auth/password-reset/', PasswordResetView.as_view(), name='password-reset'),
    path('auth/password/', ChangePasswordView.as_view(), name='change-password'),
    path('profile/', ProfileView.as_view(), name='profile'),
    path('profile/portrait/', ProfilePortraitView.as_view(), name='profile-portrait'),
    path('profile/email/', EmailChangeView.as_view(), name='change-email'),
    path('addresses/', AddressListCreateView.as_view(), name='addresses'),
    path('addresses/<int:pk>/', AddressDetailView.as_view(), name='address-detail'),
    path('addresses/<int:pk>/default/', DefaultAddressView.as_view(), name='address-default'),
    path('admin/users/', AdminUsersView.as_view(), name='admin-users'),
    path('admin/users/<int:pk>/block/', AdminUserBlockView.as_view(), name='admin-user-block'),
    path(
    'admin/profile-photo/',
    AdminProfilePhotoView.as_view(),
    name='admin_profile_photo',
),
]
