from django.http import JsonResponse


class BlockedUserMiddleware:
    """Reject customer API requests immediately after an administrator blocks an account."""
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        user = getattr(request, 'user', None)
        if request.path.startswith('/api/') and user and user.is_authenticated:
            if request.path.endswith('/auth/logout/'):
                return self.get_response(request)
            profile = getattr(user, 'profile', None)
            if profile and profile.is_blocked:
                return JsonResponse({'detail': 'Your account has been blocked.', 'errors': {}}, status=403)
        return self.get_response(request)
