"""Fast checks that do not need Azure, Docker or a running cluster."""
import json
from pathlib import Path
import subprocess
import yaml

def run(*cmd):
    return subprocess.check_output(cmd,text=True)

for folder in ['ansible','k8s','monitoring','jenkins-local','.github/workflows','.','src/main/resources']:
    for path in Path(folder).glob('*.y*ml'):
        list(yaml.safe_load_all(path.read_text()))
for shell in [*Path('ci').glob('*.sh'),Path('ansible/setup.sh')]:
    run('bash','-n',str(shell))
for ns in ['dev','recette','prod']:
    for app in ['backend','frontend']:
        ref=f'ghcr.io/sihamkhayi7-byte/ecomflow-{app}@sha256:'+'a'*64
        raw=run('bash','ci/render.sh',app,ref,ns,'192.0.2.10')
        assert '__' not in raw
        items={d['kind']:d for d in yaml.safe_load_all(raw)}
        pod=items['Deployment']['spec']['template']['spec']
        c=pod['containers'][0]
        assert c['image']==ref and pod['securityContext']['runAsNonRoot']
        assert not pod['automountServiceAccountToken'] and not c['securityContext']['allowPrivilegeEscalation']
        assert c['readinessProbe']['httpGet']['scheme']=='HTTPS'
        assert items['HorizontalPodAutoscaler']['spec']['minReplicas']==(2 if ns=='prod' else 1)
        if app=='backend':
            data=items['ConfigMap']['data']
            assert data['SPRING_PROFILES_ACTIVE']==ns+',cloud'
            assert data['SEED_DEMO_DATA']==str(ns=='dev').lower()
            assert not {'JWT_SECRET','DB_PASSWORD'} & data.keys()
            assert all(isinstance(v,str) for v in data.values())
        else:
            assert items['Ingress']['spec']['tls'][0]['hosts']==[ns+'.192.0.2.10.nip.io']
        print('PASS',ns,app)
for bad in ['stage','prod;exit','']:
    assert subprocess.run(['bash','ci/render.sh',app,ref,bad,'192.0.2.10'],capture_output=True).returncode
policies=list(yaml.safe_load_all(Path('k8s/policies.yaml').read_text()))
role=next(d for d in policies if d['kind']=='Role')
assert all(not set(r['resources']) & {'*','secrets','roles','rolebindings'} for r in role['rules'])
dash=json.loads(yaml.safe_load(Path('monitoring/dashboard.yaml').read_text())['data']['ecomflow.json'])
assert len(dash['panels'])>=5
print('PASS YAML, Bash, paramètres, RBAC et tableau de bord')

local_services = yaml.safe_load(Path('docker-compose.yml').read_text())['services']
assert all('container_name' not in service for service in local_services.values())
assert local_services['app']['environment']['DB_HOST'] == 'postgres'
assert local_services['app']['environment']['REDIS_HOST'] == 'redis'
print('PASS Compose : noms de conteneurs automatiques et DNS interne')
