"""Daily data backup: dumps the two Firestore documents to a gzip JSON file and uploads it to Google Drive.
The backup is never committed to this (public) repo and never stored as a public workflow artifact."""
import os, sys, json, gzip, time, datetime, urllib.request

API_KEY = os.environ.get("FIREBASE_API_KEY", "AIzaSyCEq-Trf1oFsvPF5tlMvqU83ea_J2DLZjs")  # public web key (also in the apps)
PROJECT = "finance-app-2026-3e318"
DOCS = ["finance_2026/user_ahmed_data", "finance_2026/catalog_data"]
SA_JSON = os.environ.get("GOOGLE_SERVICE_ACCOUNT_JSON", "").strip()
SA_SCOPES = ["https://www.googleapis.com/auth/datastore", "https://www.googleapis.com/auth/drive"]

def http(url, data=None, headers=None):
    req = urllib.request.Request(url, data=data, headers=headers or {})
    return json.load(urllib.request.urlopen(req, timeout=60))

def sa_credentials():
    """Service-account credentials (no refresh token, so nothing expires every 7 days)."""
    from google.oauth2 import service_account
    return service_account.Credentials.from_service_account_info(json.loads(SA_JSON), scopes=SA_SCOPES)

def sa_access_token(creds):
    from google.auth.transport.requests import Request
    creds.refresh(Request())
    return creds.token

def firestore_token(sa_creds):
    """Prefer the service account; fall back to the backup account login if it has no Firestore access."""
    if sa_creds is not None:
        try:
            tok = sa_access_token(sa_creds)
            print("Firestore auth: service account")
            return tok
        except Exception as e:  # noqa: BLE001 - any failure here just means "use the fallback"
            print("Service account token failed (%s); falling back to the backup account" % e)
    em, pw = os.environ.get("BACKUP_EMAIL", "").strip(), os.environ.get("BACKUP_PASSWORD", "")
    if em and pw:  # dedicated backup account (needed once the database rules are locked down)
        print("Firestore auth: backup account")
        return http(f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={API_KEY}",
                    json.dumps({"email": em, "password": pw, "returnSecureToken": True}).encode(), {"Content-Type": "application/json"})["idToken"]
    print("Firestore auth: anonymous")
    return http(f"https://identitytoolkit.googleapis.com/v1/accounts:signUp?key={API_KEY}",
                b'{"returnSecureToken":true}', {"Content-Type": "application/json"})["idToken"]

def drive_service(sa_creds):
    from googleapiclient.discovery import build
    if sa_creds is not None:
        print("Drive auth: service account")
        return build("drive", "v3", credentials=sa_creds)
    from google.oauth2.credentials import Credentials
    print("Drive auth: OAuth refresh token")
    creds = Credentials.from_authorized_user_info({
        "client_id": os.environ["CLIENT_ID"].strip(), "client_secret": os.environ["CLIENT_SECRET"].strip(),
        "refresh_token": os.environ["REFRESH_TOKEN"].strip(), "token_uri": "https://oauth2.googleapis.com/token"})
    return build("drive", "v3", credentials=creds)

def main():
    sa_creds = sa_credentials() if SA_JSON else None
    tok = firestore_token(sa_creds)
    out = {"takenAt": datetime.datetime.utcnow().isoformat() + "Z", "project": PROJECT, "docs": {}}
    for d in DOCS:
        out["docs"][d] = http(f"https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents/{d}",
                              headers={"Authorization": "Bearer " + tok})
    txs = out["docs"][DOCS[0]].get("fields", {}).get("transactions", {}).get("arrayValue", {}).get("values", [])
    if len(txs) < 50:
        print("Refusing to upload: only %d transactions found (looks wrong)" % len(txs)); sys.exit(1)
    name = "daftari_data_%s.json.gz" % datetime.date.today().isoformat()
    with gzip.open(name, "wt", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
    print("Dumped %d transactions to %s (%d bytes)" % (len(txs), name, os.path.getsize(name)))
    if os.environ.get("DUMP_ONLY"):
        return
    from googleapiclient.http import MediaFileUpload
    svc = drive_service(sa_creds)
    folder = os.environ.get("FOLDER_ID", "").strip()
    meta = {"name": name, "parents": [folder] if folder else []}
    f = svc.files().create(body=meta, media_body=MediaFileUpload(name, mimetype="application/gzip"), fields="id").execute()
    print("Uploaded, Drive file id:", f.get("id"))
    # keep the last 45 daily data backups, delete older ones
    q = "name contains 'daftari_data_' and trashed=false" + (f" and '{folder}' in parents" if folder else "")
    files = svc.files().list(q=q, orderBy="createdTime desc", fields="files(id,name)", pageSize=200).execute().get("files", [])
    for old in files[45:]:
        svc.files().delete(fileId=old["id"]).execute(); print("Deleted old backup", old["name"])

main()
