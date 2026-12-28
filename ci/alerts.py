"""Test the actual PrometheusRule without modifying Kubernetes or notifying Slack."""
from pathlib import Path
import subprocess, tempfile, yaml
root = Path(__file__).resolve().parents[1]
rules = yaml.safe_load((root / 'monitoring/alerts.yaml').read_text())['spec']
cases = {
    'BackendIndisponible': [('kube_deployment_status_replicas_available{deployment="backend"}', '0x16', '2x16')],
    'TauxErreursEleve': [
        ('http_server_requests_seconds_count{status="500"}', '0+10x16', '0+1x16'),
        ('http_server_requests_seconds_count{status="200"}', '0+90x16', '0+99x16')],
    'LatenceElevee': [
        ('http_server_requests_seconds_bucket{le="0.2"}', '0+20x16', '0+99x16'),
        ('http_server_requests_seconds_bucket{le="1"}', '0+100x16', '0+100x16'),
        ('http_server_requests_seconds_bucket{le="+Inf"}', '0+100x16', '0+100x16')],
    'MemoireElevee': [('container_memory_working_set_bytes{container="backend",pod="api"}','700000000x16','400000000x16')]
}
tests = []
for name, samples in cases.items():
    labels = dict(namespace='dev', severity='critical' if name in ('BackendIndisponible','TauxErreursEleve') else 'warning')
    if name == 'MemoireElevee':
        labels['pod'] = 'api'
    series = [dict(series=s.replace('{','{namespace="'+ns+'",'), values=v)
              for s,bad,ok in samples for ns,v in [('dev',bad+' '+ok),('prod',ok)]]
    checks = [dict(eval_time=t,alertname=name,exp_alerts=expected) for t,expected in
              [('45s',[]),('3m',[dict(exp_labels=labels)]),('7m',[])]]
    tests.append(dict(name=name,interval='15s',input_series=series,alert_rule_test=checks))
with tempfile.TemporaryDirectory() as d:
    Path(d,'rules.yml').write_text(yaml.safe_dump(rules))
    Path(d,'tests.yml').write_text(yaml.safe_dump(dict(rule_files=['rules.yml'],evaluation_interval='15s',tests=tests)))
    for args in [['check','rules','rules.yml'],['test','rules','tests.yml']]:
        subprocess.run(['promtool',*args],cwd=d,check=True)
    for name in cases:
        print('PASS', name, 'temporisation, déclenchement en dev, prod saine, retour inactif')
