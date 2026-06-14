import urllib.request
import json

req = urllib.request.Request('http://localhost:8001/openapi.json')
resp = urllib.request.urlopen(req)
spec = json.loads(resp.read().decode('utf-8'))

print("=== OD paths ===")
for path, methods in spec.get('paths', {}).items():
    if 'od' in path.lower():
        print(f"  {path}: {list(methods.keys())}")
