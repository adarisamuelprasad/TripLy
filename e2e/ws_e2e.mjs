// Live features over STOMP/SockJS: notifications, ride-scoped chat, typing, live location and share links.
// Run against a backend with fresh demo data:  node e2e/ws_e2e.mjs http://localhost:8081
// Uses the frontend's own socket libraries, so run `npm install` in triply-frontend first.
import { createRequire } from 'node:module';
const require = createRequire(new URL('../triply-frontend/package.json', import.meta.url));
const SockJS = require('sockjs-client');
const { Client } = require('@stomp/stompjs');

const API = process.argv[2] || 'http://localhost:8081';
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  -> ' + detail));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const req = async (method, path, body, token) => {
  const r = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const login = async (email, password = 'Demo@1234') => (await req('POST', '/api/auth/login', { email, password })).json.data;
const register = async (name, role = 'PASSENGER') =>
  (await req('POST', '/api/auth/register', {
    email: `ws.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@example.com`, password: 'Passw0rd!x', name, phone: '9', role,
    ...(role === 'DRIVER' ? { vehicleModel: 'Maruti Swift', licensePlate: 'TS 07 WS 0001', capacity: 4 } : {}),
  })).json.data;
const inDays = (d, h) => {
  const t = new Date(Date.now() + d * 86400000);
  t.setHours(h, 0, 0, 0);
  return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
};

/** Connects and records everything that arrives. `token` may be null for an anonymous share-link viewer. */
const connect = (token, inbox, extra = []) =>
  new Promise((resolve, reject) => {
    const c = new Client({
      webSocketFactory: () => new SockJS(API + '/ws'),
      connectHeaders: token ? { Authorization: 'Bearer ' + token } : {},
      reconnectDelay: 0,
      debug: () => {},
      onConnect: () => {
        for (const q of ['notifications', 'messages', 'typing']) {
          c.subscribe(`/user/queue/${q}`, (m) => inbox.push({ q, ...JSON.parse(m.body) }));
        }
        for (const topic of extra) c.subscribe(topic, (m) => inbox.push({ q: topic, ...JSON.parse(m.body) }));
        resolve(c);
      },
      onStompError: (f) => reject(new Error(f.headers.message)),
      onWebSocketError: (e) => reject(e),
    });
    c.activate();
  });
const has = (inbox, pred) => inbox.some(pred);

// Real (non-demo) accounts throughout: the shared demo driver may not take bookings from real users,
// and that is how real people use the app anyway. The demo driver only joins for the announcement check.
const driver = await register('Ws Driver', 'DRIVER');
const demoDriver = await login('demo.driver@triply.app');
const rider = await register('Ws Rider');
const stranger = await register('Stranger');
const driverBox = [], riderBox = [], strangerBox = [], refreshBox = [], demoDriverBox = [];
const driverWs = await connect(driver.token, driverBox);
const demoDriverWs = await connect(demoDriver.token, demoDriverBox);
const riderWs = await connect(rider.token, riderBox);
const strangerWs = await connect(stranger.token, strangerBox);
// A refresh token must not authenticate a socket: this connection should have no identity.
const refreshWs = await connect(rider.refreshToken, refreshBox);
await sleep(500);

// The test driver posts its own two rides.
const postRide = async (days) => (await req('POST', '/api/rides/post', {
  source: 'Hyderabad', destination: 'Vijayawada', departureTime: inDays(days, 7), availableSeats: 3, farePerSeat: 480,
  sourceLat: 17.385, sourceLng: 78.4867, destLat: 16.5062, destLng: 80.648,
}, driver.token)).json?.data;
const ride = await postRide(2);
const otherRide = await postRide(3);
check('test driver posted two rides', !!ride?.id && !!otherRide?.id, JSON.stringify(ride).slice(0, 150));

// ---------------------------------------------------------- notifications
const booking = (await req('POST', '/api/bookings/book', { rideId: ride.id, seatsBooked: 1 }, rider.token)).json;
await sleep(1200);
const note = driverBox.find((m) => m.q === 'notifications' && m.type === 'NEW_REQUEST');
check('driver gets NEW_REQUEST live', !!note, JSON.stringify(driverBox).slice(0, 200));
check('notification payload is a small summary, not user objects', note?.data?.bookingId && !('passenger' in note.data), JSON.stringify(note?.data));

await req('PUT', `/api/bookings/${booking.id}/respond?status=APPROVED`, undefined, driver.token);
await sleep(1200);
check('passenger gets REQUEST_APPROVED live', has(riderBox, (m) => m.type === 'REQUEST_APPROVED'), JSON.stringify(riderBox).slice(0, 200));

await req('POST', `/api/bookings/${booking.id}/pay`, { paymentMethod: 'CARD' }, rider.token);
await req('POST', '/api/payments/confirm', { bookingId: booking.id }, rider.token);
await sleep(1200);
check('driver gets PAYMENT_SUCCESS live', has(driverBox, (m) => m.type === 'PAYMENT_SUCCESS'), JSON.stringify(driverBox.map((m) => m.type)));

// ------------------------------------------------------------------ chat
riderWs.publish({ destination: '/app/chat.sendMessage', body: JSON.stringify({ recipientEmail: driver.email, rideId: ride.id, content: 'Where do we meet?' }) });
await sleep(1200);
check('driver receives the passenger\'s message', has(driverBox, (m) => m.q === 'messages' && m.content === 'Where do we meet?'));
check('sender gets the echo', has(riderBox, (m) => m.q === 'messages' && m.content === 'Where do we meet?'));
const fromField = driverBox.find((m) => m.q === 'messages')?.senderEmail;
check('sender is taken from the login, not the message', fromField === rider.email, fromField);

riderWs.publish({ destination: '/app/chat.typing', body: JSON.stringify({ recipientEmail: driver.email, rideId: ride.id, isTyping: true }) });
await sleep(1000);
check('driver sees the typing indicator', has(driverBox, (m) => m.q === 'typing' && m.isTyping === true));

strangerWs.publish({ destination: '/app/chat.sendMessage', body: JSON.stringify({ recipientEmail: driver.email, rideId: ride.id, content: 'spam via app' }) });
strangerWs.publish({ destination: `/user/${driver.email}/queue/messages`, body: JSON.stringify({ type: 'CHAT_MESSAGE', rideId: ride.id, senderEmail: 'demo.passenger@triply.app', content: 'spoofed straight to the inbox' }) });
strangerWs.publish({ destination: `/user/${driver.email}/queue/notifications`, body: JSON.stringify({ type: 'PAYMENT_SUCCESS', message: 'fake' }) });
refreshWs.publish({ destination: '/app/chat.sendMessage', body: JSON.stringify({ recipientEmail: driver.email, rideId: ride.id, content: 'via refresh token' }) });
await sleep(1500);
check('a stranger can\'t message the driver', !has(driverBox, (m) => m.content === 'spam via app'));
check('nobody can write straight into another user\'s inbox', !has(driverBox, (m) => m.content === 'spoofed straight to the inbox'));
check('nobody can push fake notifications', !has(driverBox, (m) => m.message === 'fake'));
check('a refresh token doesn\'t authenticate a socket', !has(driverBox, (m) => m.content === 'via refresh token'));

const hist = (await req('GET', `/api/chat/history?rideId=${ride.id}&otherUserEmail=${encodeURIComponent(driver.email)}`, undefined, rider.token)).json;
check('chat history is stored', Array.isArray(hist) && hist.some((m) => m.content === 'Where do we meet?'), JSON.stringify(hist).slice(0, 200));
const peek = (await req('GET', `/api/chat/history?rideId=${ride.id}&otherUserEmail=${encodeURIComponent(rider.email)}`, undefined, stranger.token)).json;
check('a stranger can\'t read someone else\'s chat', Array.isArray(peek) ? peek.length === 0 : true, JSON.stringify(peek).slice(0, 120));

// ------------------------------------------------- live location + share link
const snap = (await req('GET', `/api/tracking/rides/${ride.id}`, undefined, driver.token)).json;
const viewerBox = [];
const viewer = await connect(null, viewerBox, [`/topic/track/${snap.shareToken}`]);
await sleep(500);
await req('POST', `/api/tracking/rides/${ride.id}/start`, undefined, driver.token);
await sleep(1200);
check('passenger gets TRIP_STARTED live', has(riderBox, (m) => m.type === 'TRIP_STARTED'), JSON.stringify(riderBox.map((m) => m.type)));
check('share-link viewer sees the trip start', has(viewerBox, (m) => m.type === 'STATUS' && m.status === 'IN_PROGRESS'), JSON.stringify(viewerBox).slice(0, 200));

driverWs.publish({ destination: '/app/location.update', body: JSON.stringify({ rideId: ride.id, lat: 16.9, lng: 80.9, heading: 270, speed: 18 }) });
await sleep(1200);
check('location sent over the socket reaches the share-link viewer', has(viewerBox, (m) => m.type === 'LOCATION' && Math.abs(m.lat - 16.9) < 1e-6), JSON.stringify(viewerBox).slice(-200));
const after = (await req('GET', `/api/tracking/rides/${ride.id}`, undefined, rider.token)).json;
check('passenger sees the new position', Math.abs((after.currentLat ?? 0) - 16.9) < 1e-6, after.currentLat);

strangerWs.publish({ destination: '/app/location.update', body: JSON.stringify({ rideId: ride.id, lat: 10, lng: 10 }) });
strangerWs.publish({ destination: `/topic/track/${snap.shareToken}`, body: JSON.stringify({ type: 'LOCATION', rideId: ride.id, lat: 1, lng: 1 }) });
await sleep(1200);
check('a stranger can\'t move the driver\'s car', !has(viewerBox, (m) => m.lat === 10));
check('nobody can broadcast fake positions on a share link', !has(viewerBox, (m) => m.lat === 1));

await req('POST', `/api/tracking/rides/${ride.id}/complete`, undefined, driver.token);
await sleep(1200);
check('passenger gets TRIP_COMPLETED live', has(riderBox, (m) => m.type === 'TRIP_COMPLETED'), JSON.stringify(riderBox.map((m) => m.type)));
check('share-link viewer sees the trip end', has(viewerBox, (m) => m.type === 'STATUS' && m.status === 'COMPLETED'));

// ------------------------------------------------- decline and cancel notices
const other = otherRide;
const declined = (await req('POST', '/api/bookings/book', { rideId: other.id, seatsBooked: 1 }, stranger.token)).json;
await req('PUT', `/api/bookings/${declined.id}/respond?status=REJECTED`, undefined, driver.token);
await sleep(1200);
check('passenger gets REQUEST_REJECTED live', has(strangerBox, (m) => m.type === 'REQUEST_REJECTED'), JSON.stringify(strangerBox.map((m) => m.type)));
const later = (await req('POST', '/api/bookings/book', { rideId: other.id, seatsBooked: 1 }, rider.token)).json;
await req('PUT', `/api/bookings/${later.id}/cancel`, undefined, rider.token);
await sleep(1200);
check('driver gets RIDE_CANCELLED when a passenger cancels', has(driverBox, (m) => m.type === 'RIDE_CANCELLED'), JSON.stringify(driverBox.map((m) => m.type)));

// ------------------------------------------------------------ announcements
const admin = await login('demo.admin@triply.app');
// The demo admin reaches only the demo world: the shared demo driver hears it, a real driver never does.
const sent = (await req('POST', '/api/admin/announcements', { title: 'Heads up', message: 'Fog on the Hyderabad ring road tonight.', audience: 'DRIVERS' }, admin.token)).json;
await sleep(1500);
const heard = demoDriverBox.find((m) => m.type === 'ANNOUNCEMENT');
check("demo-world drivers get the demo admin's announcement live", heard?.data?.title === 'Heads up' && heard?.data?.announcementId === sent?.id, JSON.stringify(heard));
check('a passenger is left out of a drivers-only announcement', !has(riderBox, (m) => m.type === 'ANNOUNCEMENT'));
check("the demo admin's announcement never reaches a real driver", !has(driverBox, (m) => m.type === 'ANNOUNCEMENT'));
await req('POST', '/api/admin/announcements', { title: 'Everyone', message: 'New routes added this week.', audience: 'ALL' }, admin.token);
await sleep(1500);
check('the demo admin\'s announcement never reaches a real account', !has(riderBox, (m) => m.type === 'ANNOUNCEMENT') && !has(strangerBox, (m) => m.type === 'ANNOUNCEMENT'));

[driverWs, demoDriverWs, riderWs, strangerWs, refreshWs, viewer].forEach((c) => c.deactivate());
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} live checks passed`);
process.exit(passed === results.length ? 0 : 1);
