from rest_framework.authentication import SessionAuthentication


class CsrfSessionAuthentication(SessionAuthentication):
    """Django session cookie (HttpOnly) + mandatory CSRF token on unsafe methods.

    Returning a WWW-Authenticate value makes DRF answer 401 (not 403) when the
    visitor is not logged in, so the React app can tell "logged out" apart from
    "logged in but not allowed".
    """

    def authenticate_header(self, request):
        return 'Session realm="api"'
