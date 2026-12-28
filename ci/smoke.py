"""Run against a disposable local DB. Never changes a remote environment."""
import json, secrets, urllib.request, urllib.error, os
base = 'http://127.0.0.1:' + os.getenv('SERVER_PORT','8080')
def call(path, data=None, token=None, expected=200):
    headers = {'Content-Type':'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request(base+path, json.dumps(data).encode() if data else None, headers)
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
login=json.loads(call('/api/v1/auth/login',credentials))
assert json.loads(call('/api/v1/users/me',token=login['token']))['username']==user
call('/api/v1/products/admin',token=login['token'],expected=403)
assert b'http_server_requests_seconds_bucket' in call('/actuator/prometheus')
