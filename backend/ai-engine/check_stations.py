import os
import requests

def load_env():
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
    for env_path in (
        os.path.join(root, 'frontend', 'driver', '.env'),
        os.path.join(root, '.env'),
    ):
        if os.path.exists(env_path):
            with open(env_path, 'r', encoding='utf-8') as f:
                for line in f:
                    if line.strip() and not line.startswith('#') and '=' in line:
                        key, val = line.strip().split('=', 1)
                        os.environ[key.strip()] = val.strip().strip('"').strip("'")
load_env()

supa_url = os.environ.get('VITE_SUPABASE_URL')
supa_key = os.environ.get('VITE_SUPABASE_ANON_KEY')

url = f"{supa_url}/rest/v1/charging_stations?select=*"
headers = {
    'apikey': supa_key,
    'Authorization': f'Bearer {supa_key}'
}

try:
    resp = requests.get(url, headers=headers)
    data = resp.json()
    print(f"Found {len(data)} stations!")
    if len(data) > 0:
        print("Sample:", data[0])
except Exception as e:
    print("Error:", e)
