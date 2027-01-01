"""Run against a disposable local DB. Never changes a remote environment."""
import http.cookiejar
import json, secrets, urllib.request, urllib.error, os

jar = http.cookiejar.CookieJar()
client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
base = 'http://127.0.0.1:' + os.getenv('SERVER_PORT','8080')
def call(path, data=None, token=None, expected=200, *, method=None, extra=None):
    headers = {'Content-Type':'application/json'}
    headers.update(extra or {})
    if token:
        headers['Authorization'] = 'Bearer ' + token
    payload = data if isinstance(data, bytes) else json.dumps(data).encode() if data else None
    req = urllib.request.Request(base+path, payload, headers, method=method)
    try:
        response = client.open(req,timeout=10)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        assert response.status == expected, (path,response.status,expected)
        print('PASS', response.status, path)
        if path == '/api/v1/auth/csrf':
            assert 'no-store' in response.headers.get('Cache-Control', '')
        return response.read()

def csrf():
    value = json.loads(call('/api/v1/auth/csrf'))['token']
    cookie = next(c for c in jar if c.name == 'ECOMFLOW-CSRF')
    assert value and cookie.has_nonstandard_attr('HttpOnly')
    assert cookie.get_nonstandard_attr('SameSite') == 'Strict'
    return {'X-XSRF-TOKEN': value}

assert json.loads(call('/actuator/health/readiness'))['status']=='UP'
assert 'content' in json.loads(call('/api/v1/products'))
call('/api/v1/users/me',expected=401)
user = 'test'+secrets.token_hex(6)
credentials = dict(username=user, password=secrets.token_urlsafe(18))
registration = dict(credentials, email=user+'@example.org')
call('/api/v1/auth/register', registration, expected=403)
call('/api/v1/auth/register', registration, expected=201, extra=csrf())
# Public authentication accepts JSON but refuses form submissions and foreign origins.
for content_type, body in (
        ('text/plain', credentials),
        ('application/x-www-form-urlencoded', b'username=test'),
        ('multipart/form-data; boundary=ef', b'--ef\r\nContent-Disposition: form-data; name="username"\r\n\r\ntest\r\n--ef--\r\n')):
    call('/api/v1/auth/login', body, expected=403, extra={'Content-Type':content_type})
call('/api/v1/auth/register', credentials, expected=403, extra={'Content-Type':'text/plain'})
call('/api/v1/auth/login', credentials, expected=403)
call('/api/v1/auth/login', credentials, expected=403, extra={**csrf(), 'Origin':'https://foreign.invalid'})
login=json.loads(call('/api/v1/auth/login',credentials,extra={**csrf(), 'Content-Type':'application/json; charset=UTF-8'}))
assert json.loads(call('/api/v1/users/me',token=login['token']))['username']==user
call('/api/v1/products/admin',token=login['token'],expected=403)
assert b'http_server_requests_seconds_bucket' in call('/actuator/prometheus')

# Verify authorization separately from the CSRF checks using a disposable user.
profile = '/api/v1/users/me'
token = login['token']
updated = {'fullName':'Test EcomFlow'}
assert json.loads(call(profile, updated, token, method='PUT', extra=csrf()))['fullName'] == updated['fullName']
denied = {'fullName':'Must not persist'}
call(profile, denied, token, method='PUT', expected=403)
call(profile, denied, token, method='PUT', expected=403, extra={'X-XSRF-TOKEN':'invalid'})
call(profile, denied, token, method='PUT', expected=403, extra={**csrf(), 'Origin':'https://foreign.invalid'})
call(profile, denied, method='PUT', expected=401, extra=csrf())
call(profile, denied, 'invalid', method='PUT', expected=401, extra=csrf())
call('/api/v1/categories', {'name':'Forbidden'}, token, expected=403, extra=csrf())
call('/api/v1/wishlist/1', token=token, method='DELETE', expected=403)
previous = csrf()
jar.clear()
call(profile, denied, token, method='PUT', expected=403, extra=previous)
assert json.loads(call(profile, token=token))['fullName'] == updated['fullName']
