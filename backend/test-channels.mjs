// Local harness for the SMS + USSD webhooks.
//
// Usage:
//   1. Start the backend:  npm run dev
//   2. In another terminal: node test-channels.mjs
//      (optionally: BASE=http://localhost:5000 node test-channels.mjs)
//
// This POSTs form-encoded bodies exactly like Africa's Talking does. It writes
// test rows to the connected MongoDB using phones +233000000001 / +233000000002,
// so point MONGODB_URI at a dev database if you don't want test data in prod.

const BASE = process.env.BASE || "http://localhost:5000";

async function post(path, data) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(data),
  });
  return { status: res.status, body: await res.text() };
}

function show(label, result) {
  console.log(`\n### ${label}  [${result.status}]`);
  console.log(result.body);
}

async function run() {
  const farmer = "+233000000001";
  const buyer = "+233000000002";

  console.log(`Testing webhooks against ${BASE}`);

  // --- USSD: happy-path SELL flow (text is the cumulative session string) ---
  const ussdSteps = [
    "",
    "1",
    "1*maize",
    "1*maize*500",
    "1*maize*500*2",
    "1*maize*500*2*3.60",
    "1*maize*500*2*3.60*Kumasi",
    "1*maize*500*2*3.60*Kumasi*1",
  ];
  for (const text of ussdSteps) {
    const r = await post("/api/channels/ussd", {
      phoneNumber: farmer,
      text,
      sessionId: "test-session",
      serviceCode: "*123#",
    });
    show(`USSD text="${text}"`, r);
  }

  // --- SMS: farmer lists, buyer requests, then both confirm with YES ---
  show(
    "SMS SELL",
    await post("/api/channels/sms/inbound", {
      from: farmer,
      text: "SELL MAIZE 500KG 3.60 KUMASI",
    })
  );

  show(
    "SMS BUY (should match the listing)",
    await post("/api/channels/sms/inbound", {
      from: buyer,
      text: "BUY MAIZE 500KG 4.00 KUMASI",
    })
  );

  show(
    "SMS YES (buyer connects)",
    await post("/api/channels/sms/inbound", { from: buyer, text: "YES" })
  );

  show(
    "SMS YES (farmer, already connected)",
    await post("/api/channels/sms/inbound", { from: farmer, text: "YES" })
  );

  show(
    "SMS invalid format",
    await post("/api/channels/sms/inbound", {
      from: farmer,
      text: "hello",
    })
  );
}

run().catch((err) => {
  console.error("\nTest run failed:", err.message);
  console.error("Is the backend running on " + BASE + "?");
  process.exit(1);
});
