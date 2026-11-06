"""End-to-end API checks for TripLy against a running backend (default http://localhost:8081)."""
import json, sys, threading, uuid, urllib.request, urllib.error, zlib, struct

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8081"
PW = "Demo@1234"
results = []


def call(method, path, token=None, body=None, raw=None, ctype=None):
    data = None
    headers = {}
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    if raw is not None:
        data, headers["Content-Type"] = raw, ctype
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            content = r.read()
            return r.status, content, r.headers.get("Content-Type", "")
    except urllib.error.HTTPError as e:
        return e.code, e.read(), e.headers.get("Content-Type", "")


def js(content):
    try:
        return json.loads(content)
    except Exception:
        return None


def check(name, ok, detail=""):
    results.append((ok, name))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  -> {detail}"))


def login(email, pw=PW):
    s, c, _ = call("POST", "/api/auth/login", body={"email": email, "password": pw})
    d = js(c) or {}
    return (d.get("data") or {}).get("token"), (d.get("data") or {}).get("refreshToken"), s


def register(role="PASSENGER"):
    email = f"e2e.{uuid.uuid4().hex[:8]}@example.com"
    s, c, _ = call("POST", "/api/auth/register", body={"email": email, "password": "Passw0rd!x", "name": "E2E User",
                                                        "phone": "9999999999", "role": role})
    return email, ((js(c) or {}).get("data") or {}).get("token"), s


def png_bytes():
    raw = b"\x00\xff\x00\x00"
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def multipart(filename, content, ctype):
    b = "----e2e" + uuid.uuid4().hex
    body = (f"--{b}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
            f"Content-Type: {ctype}\r\n\r\n").encode() + content + f"\r\n--{b}--\r\n".encode()
    return body, "multipart/form-data; boundary=" + b


# ---------------------------------------------------------------- auth
pt, prefresh, s = login("demo.passenger@triply.app")
check("demo passenger can log in", bool(pt), s)
dt, _, s = login("demo.driver@triply.app")
check("demo driver can log in", bool(dt), s)
at, _, s = login("demo.admin@triply.app")
check("demo admin can log in", bool(at), s)
_, _, s = login("demo.passenger@triply.app", "wrong-password")
check("wrong password is rejected (401)", s == 401, s)
s, _, _ = call("GET", "/api/bookings/my", token=prefresh)
check("refresh token is not accepted as an access token", s in (401, 403), s)
s, c, _ = call("POST", "/api/auth/register", body={"email": "x@y.z", "password": "short", "name": "X", "role": "PASSENGER"})
check("weak password rejected at registration", s == 400, (s, c[:120]))

# ------------------------------------------------------------- public data
s, c, _ = call("GET", "/api/rides")
rides = (js(c) or {}).get("data") or []
check("public ride list has upcoming rides", s == 200 and len(rides) >= 10, (s, len(rides)))
check("anonymous ride list hides driver email/phone",
      all(r["driver"].get("email") is None and r["driver"].get("phone") is None for r in rides), rides[:1])
s, c, _ = call("GET", "/api/rides/search?source=Hyderabad&destination=Bengaluru")
found = (js(c) or {}).get("data") or []
check("search Hyderabad -> Bengaluru finds rides", s == 200 and len(found) >= 1, (s, len(found)))

# ------------------------------------------------------- password leakage
s, c, _ = call("GET", "/api/bookings/my", token=pt)
my = js(c) or []
check("passenger bookings load", s == 200 and len(my) >= 2, (s, len(my)))
check("no password hashes in booking JSON", b"password" not in c.lower() and b"$2a$" not in c, c[:200])
s, c, _ = call("GET", "/api/admin/users", token=at)
check("no password hashes in admin user list", s == 200 and b"$2a$" not in c, s)

# ------------------------------------------------------ authorization holes
s, _, _ = call("GET", "/api/admin/users", token=pt)
check("passenger cannot use admin API", s == 403, s)
s, _, _ = call("POST", "/api/payments/process", token=pt, body={"bookingId": 1, "amount": 99999})
check("old forgeable /payments/process endpoint is gone", s in (404, 405), s)
s, c, _ = call("GET", "/api/payments/report?userId=1&role=ROLE_ADMIN", token=pt)
rep = js(c) or {}
check("report ignores role=ROLE_ADMIN from query string", s == 200 and rep.get("totalRevenue") is None, rep.keys())

# -------------------------------------------------------------- payments
approved = next((b for b in my if b["status"] == "APPROVED"), None)
check("demo passenger has a booking awaiting payment", approved is not None)
other_email, other_token, _ = register()
if approved:
    s, _, _ = call("POST", "/api/payments/confirm", token=other_token, body={"bookingId": approved["id"]})
    check("another user cannot pay/confirm someone else's booking", s == 403, s)
    def wallet_of(driver_id):
        us = js(call("GET", "/api/admin/users", token=at)[1]) or []
        return next((u.get("walletBalance") for u in us if u["id"] == driver_id), None)
    driver_before = wallet_of(approved["ride"]["driver"]["id"])
    s, c, _ = call("POST", f"/api/bookings/{approved['id']}/pay", token=pt, body={"paymentMethod": "CARD"})
    start = js(c) or {}
    check("card payment starts (demo mode without Stripe keys)", s == 200 and start.get("mode") in ("demo", "stripe"), (s, start))
    check("server decides the amount", abs(start.get("amount", -1) - approved["fareAmount"]) < 0.01, start)
    s, c, _ = call("POST", "/api/payments/confirm", token=pt, body={"bookingId": approved["id"]})
    pay = js(c) or {}
    check("demo card payment confirms", s == 200 and pay.get("status") == "COMPLETED", (s, c[:200]))
    s, c, _ = call("POST", "/api/payments/confirm", token=pt, body={"bookingId": approved["id"]})
    check("confirming twice is idempotent", s == 200, s)
    driver_after = wallet_of(approved["ride"]["driver"]["id"])
    check("driver wallet credited exactly once",
          driver_before is not None and abs((driver_after - driver_before) - approved["fareAmount"]) < 0.01,
          (driver_before, driver_after, approved["fareAmount"]))

# ------------------------------------------------- driver approves request
s, c, _ = call("GET", "/api/bookings/driver-requests", token=dt)
reqs = js(c) or []
pending = next((b for b in reqs if b["status"] == "PENDING"), None)
check("demo driver has a pending request", pending is not None, [b["status"] for b in reqs])
if pending:
    s, c, _ = call("PUT", f"/api/bookings/{pending['id']}/respond?status=APPROVED", token=dt)
    check("driver approves the request", s == 200 and (js(c) or {}).get("status") == "APPROVED", (s, c[:150]))
    s, _, _ = call("PUT", f"/api/bookings/{pending['id']}/respond?status=REJECTED", token=dt)
    check("cannot respond twice", s == 409, s)

# ---------------------------------------------------- book + cancel seats
target = next(r for r in rides if r["availableSeats"] >= 2 and r["driver"]["name"] != "Rahul Verma")
seats_before = target["availableSeats"]
s, c, _ = call("POST", "/api/bookings/book", token=other_token, body={"rideId": target["id"], "seatsBooked": 1})
newb = js(c) or {}
check("passenger books a seat (PENDING)", s == 200 and newb.get("status") == "PENDING", (s, c[:200]))
check("fare = driver's price per seat", abs(newb.get("fareAmount", 0) - target["farePerSeat"]) < 0.01,
      (newb.get("fareAmount"), target["farePerSeat"]))
seats_mid = next(r for r in (js(call("GET", "/api/rides")[1]) or {})["data"] if r["id"] == target["id"])["availableSeats"]
check("booking holds a seat", seats_mid == seats_before - 1, (seats_before, seats_mid))
s, _, _ = call("POST", "/api/bookings/book", token=other_token, body={"rideId": target["id"], "seatsBooked": 1})
check("cannot book the same ride twice", s == 409, s)
s, _, _ = call("PUT", f"/api/bookings/{newb.get('id')}/cancel", token=other_token)
check("cancel works (PUT /{id}/cancel)", s == 200, s)
seats_after = next(r for r in (js(call("GET", "/api/rides")[1]) or {})["data"] if r["id"] == target["id"])["availableSeats"]
check("cancel releases the seat", seats_after == seats_before, (seats_before, seats_after))

# ------------------------------------------------ race for the last seat
one = next((r for r in (js(call("GET", "/api/rides")[1]) or {})["data"] if r["availableSeats"] == 1), None)
if one:
    tokens = [register()[1] for _ in range(5)]
    codes = []
    def grab(t):
        codes.append(call("POST", "/api/bookings/book", token=t, body={"rideId": one["id"], "seatsBooked": 1})[0])
    threads = [threading.Thread(target=grab, args=(t,)) for t in tokens]
    [t.start() for t in threads]
    [t.join() for t in threads]
    check("5 users racing for the last seat: exactly one wins", codes.count(200) == 1, codes)
else:
    check("found a ride with exactly one seat for the race test", False)

# ------------------------------------------- tracking, completion, reviews
s, c, _ = call("GET", "/api/rides/my-rides", token=dt)
drides = (js(c) or {}).get("data") or []
soon = sorted([r for r in drides if r["source"] == "Hyderabad" and r["destination"] == "Warangal"],
              key=lambda r: r["departureTime"])
if soon:
    rid = soon[0]["id"]
    s, _, _ = call("POST", f"/api/tracking/rides/{rid}/start", token=dt)
    check("driver starts the trip", s == 200, s)
    s, _, _ = call("POST", f"/api/tracking/rides/{rid}/location", token=dt, body={"lat": 17.6, "lng": 78.9, "heading": 80, "speed": 15})
    check("driver shares live location", s == 200, s)
    s, _, _ = call("POST", f"/api/tracking/rides/{rid}/location", token=pt, body={"lat": 1, "lng": 1})
    check("a passenger cannot post the driver's location", s in (401, 403), s)
    s, _, _ = call("POST", f"/api/tracking/rides/{rid}/complete", token=dt)
    check("driver completes the trip", s == 200, s)
    s, c, _ = call("GET", "/api/bookings/driver-requests", token=dt)
    done = [b for b in (js(c) or []) if b["ride"]["id"] == rid]
    check("trip completion marks its bookings COMPLETED", done and all(b["status"] == "COMPLETED" for b in done),
          [b["status"] for b in done])
else:
    check("demo driver has the about-to-start trip", False)

past = next((b for b in (js(call("GET", "/api/bookings/my", token=pt)[1]) or []) if b["status"] == "COMPLETED"), None)
if past:
    body = {"rideId": past["ride"]["id"], "revieweeId": past["ride"]["driver"]["id"], "rating": 5, "comment": "Great trip"}
    s, c, _ = call("POST", "/api/reviews", token=pt, body=body)
    check("passenger reviews the driver of a completed trip", s == 200, (s, c[:200]))
    s, _, _ = call("POST", "/api/reviews", token=pt, body=body)
    check("cannot review the same trip twice", s == 409, s)
    s, _, _ = call("POST", "/api/reviews", token=other_token, body=body)
    check("someone who wasn't on the ride cannot review", s == 403, s)
    s, _, _ = call("POST", "/api/reviews", token=pt, body={**body, "rating": 9})
    check("rating outside 1-5 rejected", s == 400, s)

# ---------------------------------------------------------------- admin
s, c, _ = call("GET", "/api/admin/users", token=at)
users = js(c) or []
sample = next(u for u in users if u["email"] == "kiran.sample@triply.app")
real = next(u for u in users if u["email"] == other_email)
demo_p = next(u for u in users if u["email"] == "demo.passenger@triply.app")
s, _, _ = call("POST", f"/api/admin/users/{real['id']}/block?blocked=true", token=at)
check("demo admin cannot block a real user", s == 403, s)
s, _, _ = call("POST", f"/api/admin/users/{sample['id']}/block?blocked=true", token=at)
check("demo admin can block a sample user", s == 200, s)
call("POST", f"/api/admin/users/{sample['id']}/block?blocked=false", token=at)
s, _, _ = call("DELETE", f"/api/admin/users/{demo_p['id']}", token=at)
check("demo logins cannot be deleted", s == 403, s)
s, _, _ = call("PUT", "/api/user/password", token=pt, body={"oldPassword": PW, "newPassword": "Hacked123!"})
check("demo passenger password cannot be changed", s == 403, s)

# --------------------------------------------------------------- reports
s, c, ct = call("GET", "/api/bookings/download/pdf", token=dt)
check("PDFBox booking report downloads", s == 200 and c[:4] == b"%PDF" and "pdf" in ct, (s, ct, c[:20]))
s, c, ct = call("GET", "/api/bookings/download", token=pt)
check("CSV booking report downloads", s == 200 and "csv" in ct, (s, ct))

# --------------------------------------------------------------- uploads
body, ctype = multipart("x.png", png_bytes(), "image/png")
s, c, _ = call("POST", "/api/upload", raw=body, ctype=ctype)
up = js(c) or {}
check("PNG upload stored", s == 200 and up.get("fileUrl"), (s, c[:200]))
if up.get("fileUrl"):
    s, c, ct = call("GET", "/uploads/" + up["fileName"])
    check("uploaded image is served back from the database", s == 200 and c[:4] == b"\x89PNG" and ct == "image/png", (s, ct))
svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
body, ctype = multipart("x.svg", svg, "image/svg+xml")
s, _, _ = call("POST", "/api/upload", raw=body, ctype=ctype)
check("SVG (script) upload rejected", s == 400, s)
body, ctype = multipart("evil.png", b"<html><script>alert(1)</script></html>", "image/png")
s, _, _ = call("POST", "/api/upload", raw=body, ctype=ctype)
check("HTML disguised as PNG rejected", s == 400, s)

# ----------------------------------------------------------------- errors
s, c, _ = call("GET", "/api/rides/search?source=A&destination=B&date=not-a-date")
check("server errors don't leak exception details", b"Exception" not in c and b"DateTimeParse" not in c, c[:200])

passed = sum(1 for ok, _ in results if ok)
print(f"\n{passed}/{len(results)} checks passed")
sys.exit(0 if passed == len(results) else 1)
