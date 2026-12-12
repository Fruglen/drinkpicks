# Stands in for TABC's open data endpoint in local tests (test machines may not reach data.texas.gov). Test data only.
import json, http.server, urllib.parse
ROWS = {
  "900001": [{"license_id": "900001", "license_type": "P", "primary_status": "Active", "expiration_date": "2028-03-01T00:00:00.000",
              "trade_name": "TEST PACKAGE STORE A", "owner": "TEST OWNER A LLC", "address": "100 TEST ST", "city": "PLANO", "state": "TX", "zip": "75093-1111"}],
  "900002": [{"license_id": "900002", "license_type": "BQ", "primary_status": "Active", "expiration_date": "2028-03-01T00:00:00.000",
              "trade_name": "TEST STORE B", "owner": "TEST OWNER B", "address": "200 TEST AVE", "city": "RICHARDSON", "state": "TX", "zip": "75080"}],
  "900003": [{"license_id": "900003", "license_type": "MB", "primary_status": "Active", "expiration_date": "2028-03-01T00:00:00.000",
              "trade_name": "TEST BAR", "owner": "X", "address": "1 BAR RD", "city": "PLANO", "state": "TX", "zip": "75093"}],
  "900004": [{"license_id": "900004", "license_type": "P", "primary_status": "Expired - Original Required", "expiration_date": "2023-03-01T00:00:00.000",
              "trade_name": "OLD STORE", "owner": "X", "address": "1 OLD RD", "city": "PLANO", "state": "TX", "zip": "75093"}],
  "900005": [{"license_id": "900005", "license_type": "P", "primary_status": "Active", "expiration_date": "2028-03-01T00:00:00.000",
              "trade_name": "FAR STORE", "owner": "X", "address": "1 FAR RD", "city": "AUSTIN", "state": "TX", "zip": "78701"}],
}
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        body = json.dumps(ROWS.get(q.get("license_id", [""])[0], [])).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("0.0.0.0", 8787), H).serve_forever()
