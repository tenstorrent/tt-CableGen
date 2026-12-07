"""Check return URLs against an isolated OAuth2 Proxy (no sign-in required).

Set OAUTH_TEST_URL to a proxy configured with the GitHub provider, dummy
credentials, skip-provider-button=true, and whitelist-domain=cablegen.example.test.
"""
import os
import unittest
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


@unittest.skipUnless(os.environ.get('OAUTH_TEST_URL'), 'requires isolated OAuth2 Proxy')
class OAuthRedirectTests(unittest.TestCase):
    def destination(self, return_url):
        request = Request(os.environ['OAUTH_TEST_URL'] + '/oauth2/sign_in', headers={
            'X-Auth-Request-Redirect': return_url,
        })
        try:
            response = build_opener(NoRedirect).open(request, timeout=10)
        except HTTPError as error:
            response = error
        self.assertEqual(response.code, 302)
        state = parse_qs(urlsplit(response.headers['Location']).query)['state'][0]
        return state.split(':', 1)[1]

    def test_absolute_file_url_preserves_all_arguments(self):
        url = ('http://cablegen.example.test/?file=https://raw.githubusercontent.com/'
               'example/file.textproto&view=hierarchy&label=a%20b')
        self.assertEqual(self.destination(url), url)

    def test_relative_url_reproduces_original_failure(self):
        self.assertEqual(self.destination('/?file=https://example.com/file.textproto'), '/')

    def test_unapproved_destination_is_rejected(self):
        self.assertEqual(self.destination('https://unapproved.example/?file=test'), '/')


if __name__ == '__main__':
    unittest.main()
