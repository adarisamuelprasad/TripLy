"""End-to-end API checks for TripLy against a running backend (default http://localhost:8081)."""
import json, sys, threading, uuid, urllib.request, urllib.error, zlib, struct
from datetime import datetime, timedelta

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
    body = {"email": email, "password": "Passw0rd!x", "name": "E2E User", "phone": "9999999999", "role": role}
    if role == "DRIVER":
        body.update({"vehicleModel": "Maruti Swift", "licensePlate": "TS 07 ZZ 0001", "capacity": 4})
    s, c, _ = call("POST", "/api/auth/register", body=body)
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
check("bookings don't reveal the driver's wallet balance", b"walletBalance" not in c, c[:200])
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

# =====================================================================
# Every remaining endpoint, end to end, with fresh accounts.
# =====================================================================

# ------------------------------------------------------------- platform
s, c, _ = call("GET", "/actuator/health")
check("health endpoint reports UP", s == 200 and b"UP" in c, (s, c[:80]))
s, c, _ = call("GET", "/api/public/stats")
check("public stats", s == 200 and (js(c) or {}).get("ridesShared") is not None, (s, c[:120]))
s, _, _ = call("GET", "/api/bookings/my")
check("protected endpoint without a token is 401", s == 401, s)
s, _, _ = call("GET", "/api/no-such-endpoint", token=pt)
check("unknown API route is 404", s == 404, s)
tomorrow = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
s, c, _ = call("GET", f"/api/rides/search?source=Hyderabad&destination=Warangal&date={tomorrow}")
dated = (js(c) or {}).get("data") or []
check("search with a date returns only that day", s == 200 and all(r["departureTime"].startswith(tomorrow) for r in dated),
      (s, [r["departureTime"] for r in dated]))
s, c, _ = call("GET", "/api/rides/search?maxFare=300")
check("search by maximum fare", s == 200 and all(r["farePerSeat"] <= 300 for r in (js(c) or {}).get("data") or []), s)

# ------------------------------------------------------------ auth extras
s, c, _ = call("POST", "/api/auth/refresh-token", body={"refreshToken": prefresh})
fresh_access = ((js(c) or {}).get("data") or {}).get("token")
check("refresh token issues a new access token", s == 200 and bool(fresh_access), (s, c[:120]))
s, _, _ = call("GET", "/api/bookings/my", token=fresh_access)
check("the refreshed access token works", s == 200, s)
s, _, _ = call("POST", "/api/auth/refresh-token", body={"refreshToken": pt})
check("an access token can't be used as a refresh token", s == 401, s)
s, _, _ = call("POST", "/api/auth/forgot-password", body={"email": f"nobody.{uuid.uuid4().hex[:6]}@example.com"})
check("forgot-password doesn't reveal whether an email is registered", s == 200, s)
s, _, _ = call("POST", "/api/auth/forgot-password", body={"email": other_email})
check("forgot-password accepts a real account", s == 200, s)
s, _, _ = call("POST", "/api/auth/reset-password", body={"token": "bogus", "newPassword": "Whatever123!"})
check("reset-password with a bogus token is rejected", s == 400, s)
s, _, _ = call("GET", "/api/auth/verify-email?token=bogus")
check("verify-email with a bogus token is rejected", s == 400, s)
s, _, _ = call("POST", "/api/auth/login", body={"email": other_email.upper(), "password": "Passw0rd!x"})
check("login ignores email case", s == 200, s)
s, _, _ = call("POST", "/api/auth/register", body={"email": other_email, "password": "Passw0rd!x", "name": "Dup", "role": "PASSENGER"})
check("duplicate email rejected", s == 400, s)
s, _, _ = call("POST", "/api/auth/register", body={"email": "not-an-email", "password": "Passw0rd!x", "name": "X", "role": "PASSENGER"})
check("malformed email rejected", s == 400, s)

# ------------------------------------------------------ profile & password
s, _, _ = call("PUT", "/api/user/profile", token=other_token, body={"name": "Renamed User", "phone": "9876543210"})
check("profile update", s == 200, s)
s, c, _ = call("POST", "/api/auth/login", body={"email": other_email, "password": "Passw0rd!x"})
check("profile change is saved", ((js(c) or {}).get("data") or {}).get("name") == "Renamed User", c[:160])
s, _, _ = call("PUT", "/api/user/password", token=other_token, body={"oldPassword": "wrong-old", "newPassword": "NewPassw0rd!"})
check("password change needs the right old password", s == 400, s)
s, _, _ = call("PUT", "/api/user/password", token=other_token, body={"oldPassword": "Passw0rd!x", "newPassword": "short"})
check("new password must be 8+ characters", s == 400, s)
s, _, _ = call("PUT", "/api/user/password", token=other_token, body={"oldPassword": "Passw0rd!x", "newPassword": "NewPassw0rd!"})
check("password change works", s == 200, s)
_, _, s_old = login(other_email, "Passw0rd!x")
_, _, s_new = login(other_email, "NewPassw0rd!")
check("old password stops working, new one works", s_old == 401 and s_new == 200, (s_old, s_new))

# ------------------------------------------------- vehicles and posting rides
s, _, _ = call("POST", "/api/auth/register", body={"email": f"nocar.{uuid.uuid4().hex[:6]}@example.com",
                                                   "password": "Passw0rd!x", "name": "No Car", "role": "DRIVER"})
check("driver sign-up without a car is a clear 400, not a crash", s == 400, s)
drv_email, drv_token, s = register("DRIVER")
check("register as a driver", s == 200 and bool(drv_token), s)
s, c, _ = call("GET", "/api/user/vehicles", token=drv_token)
signup_car = js(c) or []
check("the car from sign-up is saved as a vehicle", len(signup_car) == 1, c[:160])
for v in signup_car:
    call("DELETE", f"/api/user/vehicles/{v['id']}", token=drv_token)
vehicle = {"model": "Honda Amaze", "plateNumber": "TS 08 AB 1111", "capacity": 4, "acAvailable": True, "sunroofAvailable": False}
s, _, _ = call("POST", "/api/user/vehicles", token=drv_token, body=vehicle)
check("driver adds a vehicle", s == 200, s)
s, c, _ = call("GET", "/api/user/vehicles", token=drv_token)
vehicles = js(c) or []
check("vehicle is listed", s == 200 and len(vehicles) == 1 and vehicles[0]["model"] == "Honda Amaze", (s, c[:160]))
vid = vehicles[0]["id"] if vehicles else 0
s, _, _ = call("PUT", f"/api/user/vehicles/{vid}", token=drv_token, body={**vehicle, "model": "Honda Amaze VX"})
check("driver edits the vehicle", s == 200, s)
s, _, _ = call("PUT", f"/api/user/vehicles/{vid}", token=other_token, body={**vehicle, "model": "Stolen"})
check("someone else can't edit the vehicle", s == 403, s)
s, _, _ = call("DELETE", f"/api/user/vehicles/{vid}", token=other_token)
check("someone else can't delete the vehicle", s == 403, s)

dep = (datetime.now() + timedelta(days=2)).replace(hour=9, minute=0, second=0, microsecond=0)
ride_body = {"source": "Hyderabad", "destination": "Warangal", "departureTime": dep.isoformat(), "availableSeats": 3,
             "farePerSeat": 250, "vehicleId": vid, "sourceLat": 17.385, "sourceLng": 78.4867, "destLat": 17.9689, "destLng": 79.5941}
s, c, _ = call("POST", "/api/rides/post", token=drv_token, body=ride_body)
posted = (js(c) or {}).get("data") or {}
check("driver posts a ride", s == 200 and bool(posted.get("id")), (s, c[:200]))
check("ride copies the vehicle and works out the distance",
      posted.get("vehicleModel") == "Honda Amaze VX" and (posted.get("distanceKm") or 0) > 100, posted)
check("posted ride appears in the public list",
      any(r["id"] == posted.get("id") for r in (js(call("GET", "/api/rides")[1]) or {}).get("data") or []))
check("posted ride appears in the driver's rides",
      any(r["id"] == posted.get("id") for r in (js(call("GET", "/api/rides/my-rides", token=drv_token)[1]) or {}).get("data") or []))
past = (datetime.now() - timedelta(days=1)).replace(microsecond=0).isoformat()
s, _, _ = call("POST", "/api/rides/post", token=drv_token, body={**ride_body, "departureTime": past})
check("a ride departing in the past is rejected", s == 400, s)
s, _, _ = call("POST", "/api/rides/post", token=drv_token, body={**ride_body, "availableSeats": 0})
check("a ride with no seats is rejected", s == 400, s)
s, _, _ = call("POST", "/api/rides/post", token=drv_token, body={**ride_body, "source": ""})
check("a ride without a start point is rejected", s == 400, s)
s, _, _ = call("POST", "/api/rides/post", token=drv_token, body={**ride_body, "farePerSeat": -50})
check("a negative fare is rejected", s == 400, s)
s, _, _ = call("POST", "/api/rides/post", token=other_token, body=ride_body)
check("a passenger can't post a ride", s == 403, s)
s, c, _ = call("PUT", f"/api/rides/{posted.get('id')}", token=drv_token, body={**ride_body, "farePerSeat": 300})
check("driver edits their ride's fare", s == 200 and ((js(c) or {}).get("data") or {}).get("farePerSeat") == 300, (s, c[:160]))
s, _, _ = call("PUT", f"/api/rides/{posted.get('id')}", token=dt, body={**ride_body, "farePerSeat": 1})
check("another driver can't edit it", s == 403, s)

# ------------------------------------------------- booking rules and reject
rid2 = posted.get("id")
p2_email, p2, _ = register()
s, _, _ = call("POST", "/api/bookings/book", token=drv_token, body={"rideId": rid2, "seatsBooked": 1})
check("a driver can't book their own ride", s in (400, 403, 409), s)
s, _, _ = call("POST", "/api/bookings/book", token=dt, body={"rideId": rid2, "seatsBooked": 1})
check("a driver can't book seats as a passenger", s == 403, s)
s, _, _ = call("POST", "/api/bookings/book", token=p2, body={"rideId": rid2, "seatsBooked": 7})
check("more than 6 seats in one booking is rejected", s == 400, s)
s, _, _ = call("POST", "/api/bookings/book", token=p2, body={"rideId": rid2, "seatsBooked": 4})
check("booking more seats than are free is rejected", s in (400, 409), s)
s, c, _ = call("POST", "/api/bookings/book", token=p2, body={"rideId": rid2, "seatsBooked": 2})
b2 = js(c) or {}
check("2-seat booking costs 2 x the fare", s == 200 and abs(b2.get("fareAmount", 0) - 600) < 0.01, (s, b2.get("fareAmount")))
s, _, _ = call("PUT", f"/api/bookings/{b2.get('id')}/respond?status=APPROVED", token=dt)
check("a different driver can't answer the request", s == 403, s)
s, _, _ = call("PUT", f"/api/bookings/{b2.get('id')}/respond?status=APPROVED", token=p2)
check("the passenger can't approve their own request", s == 403, s)
s, c, _ = call("PUT", f"/api/bookings/{b2.get('id')}/respond?status=REJECTED", token=drv_token)
check("driver declines the request", s == 200 and (js(c) or {}).get("status") == "REJECTED", (s, c[:120]))
seats = next(r for r in (js(call("GET", "/api/rides/my-rides", token=drv_token)[1]) or {})["data"] if r["id"] == rid2)["availableSeats"]
check("declining gives the seats back", seats == 3, seats)
s, _, _ = call("POST", f"/api/bookings/{b2.get('id')}/pay", token=p2, body={"paymentMethod": "CARD"})
check("a declined booking can't be paid", s in (400, 409), s)

# --------------------------------------------- card payment, then cancel = refund
p4_email, p4, _ = register()
b4 = js(call("POST", "/api/bookings/book", token=p4, body={"rideId": rid2, "seatsBooked": 1})[1]) or {}
s, _, _ = call("POST", f"/api/bookings/{b4.get('id')}/pay", token=p4, body={"paymentMethod": "CARD"})
check("can't pay before the driver accepts", s in (400, 409), s)
call("PUT", f"/api/bookings/{b4.get('id')}/respond?status=APPROVED", token=drv_token)
call("POST", f"/api/bookings/{b4.get('id')}/pay", token=p4, body={"paymentMethod": "CARD"})
s, c, _ = call("POST", "/api/payments/confirm", token=p4, body={"bookingId": b4.get("id")})
check("card payment confirms the booking", s == 200, (s, c[:120]))
wallet = lambda: (js(call("GET", "/api/payments/report", token=drv_token)[1]) or {}).get("walletBalance")
check("driver's wallet shows the card fare", abs((wallet() or 0) - 300) < 0.01, wallet())
s, c, _ = call("GET", "/api/payments/history", token=p4)
hist = js(c) or []
check("passenger's payment history has the payment", s == 200 and any(h.get("status") == "COMPLETED" for h in hist), (s, c[:160]))
check("payment history has no password hashes", b"$2a$" not in c, "")
s, _, _ = call("PUT", f"/api/bookings/{b4.get('id')}/cancel", token=p2)
check("someone else can't cancel the booking", s == 403, s)
s, _, _ = call("PUT", f"/api/bookings/{b4.get('id')}/cancel", token=p4)
check("passenger cancels a paid booking", s == 200, s)
hist = js(call("GET", "/api/payments/history", token=p4)[1]) or []
check("cancelling refunds the card payment", any(h.get("status") == "REFUNDED" for h in hist), [h.get("status") for h in hist])
check("refund comes back out of the driver's wallet", abs(wallet() or 0) < 0.01, wallet())

# ------------------------------------- cash payment, trip tracking, share links
p3_email, p3, _ = register()
b3 = js(call("POST", "/api/bookings/book", token=p3, body={"rideId": rid2, "seatsBooked": 1})[1]) or {}
call("PUT", f"/api/bookings/{b3.get('id')}/respond?status=APPROVED", token=drv_token)
s, c, _ = call("POST", f"/api/bookings/{b3.get('id')}/pay", token=p3, body={"paymentMethod": "CASH"})
check("choosing cash confirms the seat", s == 200 and b"CONFIRMED" in c, (s, c[:160]))
hist = js(call("GET", "/api/payments/history", token=p3)[1]) or []
check("cash is recorded as unpaid until the trip ends", any(h.get("status") == "UNPAID" for h in hist), [h.get("status") for h in hist])

s, c, _ = call("GET", f"/api/tracking/rides/{rid2}", token=drv_token)
snap = js(c) or {}
check("driver sees the trip page", s == 200 and snap.get("viewer") == "DRIVER" and snap.get("status") == "SCHEDULED", (s, c[:160]))
token1 = snap.get("shareToken")
s, c, _ = call("GET", f"/api/tracking/rides/{rid2}", token=p3)
check("a confirmed passenger sees the trip", s == 200 and (js(c) or {}).get("viewer") == "PASSENGER", (s, c[:120]))
s, _, _ = call("GET", f"/api/tracking/rides/{rid2}", token=p2)
check("someone with a declined request can't track it", s == 403, s)
s, c, _ = call("GET", f"/api/tracking/status?rideIds={rid2}", token=drv_token)
check("trip status lookup", s == 200 and (js(c) or {}).get(str(rid2)) == "SCHEDULED", (s, c[:120]))
s, _, _ = call("POST", f"/api/tracking/rides/{rid2}/start", token=p3)
check("a passenger can't start the trip", s == 403, s)
s, _, _ = call("POST", f"/api/tracking/rides/{rid2}/location", token=drv_token, body={"lat": 17.5, "lng": 78.7})
check("can't share location before starting", s == 409, s)
s, _, _ = call("POST", f"/api/tracking/rides/{rid2}/start", token=drv_token)
check("driver starts the trip", s == 200, s)
s, _, _ = call("POST", f"/api/tracking/rides/{rid2}/location", token=drv_token, body={"lat": 999, "lng": 78.7})
check("impossible coordinates rejected", s == 400, s)
s, _, _ = call("POST", f"/api/tracking/rides/{rid2}/location", token=drv_token, body={"lat": 17.6, "lng": 78.9, "heading": 45, "speed": 20})
check("driver shares a location", s == 200, s)
s, c, _ = call("GET", f"/api/public/track/{token1}")
pub = js(c) or {}
check("share link works without signing in", s == 200 and pub.get("viewer") == "PUBLIC" and pub.get("currentLat") is not None, (s, c[:160]))
check("share link hides passengers and phone numbers",
      not pub.get("passengers") and not (pub.get("driver") or {}).get("phone"), pub.get("passengers"))
s, c, _ = call("POST", f"/api/tracking/rides/{rid2}/share/reset", token=drv_token)
token2 = (js(c) or {}).get("shareToken")
check("driver resets the share link", s == 200 and token2 and token2 != token1, (s, c[:120]))
s, _, _ = call("GET", f"/api/public/track/{token1}")
check("the old share link stops working", s == 404, s)
s, _, _ = call("GET", f"/api/public/track/{token2}")
check("the new share link works", s == 200, s)
s, _, _ = call("POST", f"/api/tracking/rides/{rid2}/complete", token=drv_token)
check("driver completes the trip", s == 200, s)
hist = js(call("GET", "/api/payments/history", token=p3)[1]) or []
check("finishing the trip marks the cash as collected", any(h.get("status") == "COMPLETED" for h in hist), [h.get("status") for h in hist])
rep = js(call("GET", "/api/payments/report", token=drv_token)[1]) or {}
check("driver's report counts the cash fare", abs((rep.get("totalEarnings") or 0) - 300) < 0.01, rep.get("totalEarnings"))
s, _, _ = call("POST", f"/api/tracking/rides/{rid2}/start", token=drv_token)
check("a finished trip can't be restarted", s == 409, s)

# ------------------------------------------------------------- reviews
driver_id = posted.get("driver", {}).get("id")
s, c, _ = call("GET", f"/api/reviews/user/{demo_p['id']}", token=pt)
check("reviews of a user load", s == 200 and isinstance(js(c), list), (s, c[:120]))
kiran = sample["id"]
s, c, _ = call("GET", f"/api/reviews/user/{kiran}", token=other_token)
check("reviews don't expose reviewers' email, phone or wallet",
      s == 200 and b"@" not in c and b"walletBalance" not in c and b"phone" not in c, c[:300])

# ---------------------------------------------------------------- admin
for path in ("/api/admin/rides", "/api/admin/bookings", "/api/admin/payments"):
    s, c, _ = call("GET", path, token=at)
    check(f"admin lists {path.rsplit('/', 1)[1]}", s == 200 and isinstance(js(c), list) and len(js(c)) > 0, (s, c[:100]))
    s, _, _ = call("GET", path, token=dt)
    check(f"a driver can't list {path.rsplit('/', 1)[1]}", s == 403, s)
s, c, _ = call("PUT", f"/api/admin/users/{sample['id']}", token=at, body={"phone": "9000000099"})
check("demo admin edits a sample user", s == 200 and (js(c) or {}).get("phone") == "9000000099", (s, c[:120]))
call("PUT", f"/api/admin/users/{sample['id']}", token=at, body={"phone": sample.get("phone")})
s, _, _ = call("PUT", f"/api/admin/users/{real['id']}", token=at, body={"name": "Hijacked"})
check("demo admin can't edit a real user", s == 403, s)
s, _, _ = call("PUT", f"/api/admin/users/{sample['id']}", token=at, body={"role": "ROLE_GOD"})
check("unknown role rejected", s == 400, s)
admin_self = next(u for u in users if u["email"] == "demo.admin@triply.app")
s, _, _ = call("PUT", f"/api/admin/users/{admin_self['id']}", token=at, body={"name": "Me"})
check("admin can't edit their own account here", s in (400, 403), s)
s, _, _ = call("POST", f"/api/admin/users/{sample['id']}/verify-driver", token=at)
check("demo admin verifies a sample driver", s == 200, s)
s, _, _ = call("DELETE", f"/api/admin/users/{sample['id']}", token=at)
check("a user with rides can't be deleted (block instead)", s == 409, s)
rep = js(call("GET", "/api/payments/report", token=at)[1]) or {}
check("admin report shows total revenue", rep.get("totalRevenue") is not None, list(rep.keys()))

# ------------------------------------------------------------- uploads
big, ctype = multipart("big.png", png_bytes() + b"\x00" * (6 * 1024 * 1024), "image/png")
s, _, _ = call("POST", "/api/upload", raw=big, ctype=ctype)
check("uploads over 5 MB are refused", s == 413, s)

passed = sum(1 for ok, _ in results if ok)
print(f"\n{passed}/{len(results)} checks passed")
sys.exit(0 if passed == len(results) else 1)
