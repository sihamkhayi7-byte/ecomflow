"""Run against a disposable local DB. Never changes a remote environment."""
import json, secrets, urllib.request, urllib.error, os
base = 'http://127.0.0.1:' + os.getenv('SERVER_PORT','8080')
def call(path, data=None, token=None, expected=200, *, method=None, extra=None):
    headers = {'Content-Type':'application/json'}
    headers.update(extra or {})
    if token:
        headers['Authorization'] = 'Bearer ' + token
    payload = data if isinstance(data, bytes) else json.dumps(data).encode() if data else None
    req = urllib.request.Request(base+path, payload, headers, method=method)
    try:
        response = urllib.request.urlopen(req,timeout=10)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        assert response.status == expected, (path,response.status,expected)
        print('PASS', response.status, path)
        return response.read()
assert json.loads(call('/actuator/health/readiness'))['status']=='UP'
assert 'content' in json.loads(call('/api/v1/products'))
call('/api/v1/users/me',expected=401)
user = 'test'+secrets.token_hex(6)
credentials = dict(username=user, password=secrets.token_urlsafe(18))
call('/api/v1/auth/register',dict(credentials,email=user+'@example.org'),expected=201)
# Public authentication accepts JSON but refuses form submissions and foreign origins.
for content_type, body in (
        ('text/plain', credentials),
        ('application/x-www-form-urlencoded', b'username=test'),
        ('multipart/form-data; boundary=ef', b'--ef\r\nContent-Disposition: form-data; name="username"\r\n\r\ntest\r\n--ef--\r\n')):
    call('/api/v1/auth/login', body, expected=403, extra={'Content-Type':content_type})
call('/api/v1/auth/register', credentials, expected=403, extra={'Content-Type':'text/plain'})
call('/api/v1/auth/login', credentials, expected=403, extra={'Origin':'https://foreign.invalid'})
login=json.loads(call('/api/v1/auth/login',credentials,extra={'Content-Type':'application/json; charset=UTF-8'}))
assert json.loads(call('/api/v1/users/me',token=login['token']))['username']==user
call('/api/v1/products/admin',token=login['token'],expected=403)
assert b'http_server_requests_seconds_bucket' in call('/actuator/prometheus')

# Verify authorization separately from the CSRF checks using a disposable user.
profile = '/api/v1/users/me'
token = login['token']
updated = {'fullName':'Test EcomFlow'}
assert json.loads(call(profile, updated, token, method='PUT'))['fullName'] == updated['fullName']
denied = {'fullName':'Must not persist'}
call(profile, denied, method='PUT', expected=403)
call(profile, denied, method='PUT', expected=403, extra={'Cookie':'token='+token})
call(profile, denied, 'invalid', method='PUT', expected=401)
call(profile, denied, token, method='PUT', expected=403, extra={'Origin':'https://foreign.invalid'})
call('/api/v1/categories', {'name':'Forbidden'}, token, expected=403)
assert json.loads(call(profile, token=token))['fullName'] == updated['fullName']
