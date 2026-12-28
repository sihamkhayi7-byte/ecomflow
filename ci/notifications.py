"""Exercise the real Alertmanager Slack receiver entirely on the loopback interface."""
from http.server import HTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from tempfile import TemporaryDirectory
import json, os, shutil, socket, subprocess, threading, time, urllib.request, yaml

received=[]
class Capture(BaseHTTPRequestHandler):
    def do_POST(self):
        data=self.rfile.read(int(self.headers['Content-Length']))
        received.append(data.decode())
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'ok')

root=Path(__file__).resolve().parents[1]
binary=shutil.which('alertmanager') or shutil.which('prometheus-alertmanager')
if not binary:
    raise SystemExit('Installer alertmanager pour ce test local')
config=yaml.safe_load((root/'monitoring/values.yaml').read_text())['alertmanager']['config']
rules=yaml.safe_load((root/'monitoring/alerts.yaml').read_text())['spec']['groups'][0]['rules']
alerts=[{'labels':dict(alertname=r['alert'],namespace='dev',**r['labels'])} for r in rules]
with TemporaryDirectory() as tmp, HTTPServer(('127.0.0.1',0),Capture) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with socket.socket() as s:
        s.bind(('127.0.0.1',0))
        addr='127.0.0.1:'+str(s.getsockname()[1])
    # The real webhook is never read, copied or called.
    url=Path(tmp,'url')
    url.write_text('http://127.0.0.1:'+str(server.server_port)+'/test')
    receiver=next(r for r in config['receivers'] if r['name']=='slack')
    receiver['slack_configs'][0]['api_url_file']=str(url)
    config['route']['group_wait']='1s'
    path=Path(tmp,'config.yml')
    path.write_text(yaml.safe_dump(config))
    proc=subprocess.Popen([binary,'--config.file='+str(path),'--storage.path='+tmp,
        '--web.listen-address='+addr,'--cluster.listen-address='],env={'PATH':os.environ['PATH']})
    try:
        http=urllib.request.build_opener(urllib.request.ProxyHandler({}))
        for _ in range(100):
            if proc.poll() is not None: raise SystemExit('Alertmanager arrêté')
            try:
                http.open('http://'+addr+'/-/ready',timeout=1).close()
                break
            except OSError: time.sleep(.1)
        req=urllib.request.Request('http://'+addr+'/api/v2/alerts',json.dumps(alerts).encode(),{'Content-Type':'application/json'})
        http.open(req,timeout=5).close()
        for _ in range(100):
            if len(received)>=len(alerts):break
            time.sleep(.1)
        for r in rules:
            assert any(r['alert'] in s for s in received),r['alert']
            print('PASS notification locale',r['alert'])
    finally:
        proc.terminate()
        proc.wait(timeout=10)
        server.shutdown()
