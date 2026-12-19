import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function hmacHex(secret: string, data: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Constant-time-ish comparison so a bad signature can't be probed character by character.
function signaturesEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (b: unknown, s = 200) =>
    new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

  try {
    const body = await req.json();
    const paymentId = String(body.razorpay_payment_id ?? "").trim();
    const orderId = String(body.razorpay_order_id ?? "").trim();
    const signature = String(body.razorpay_signature ?? "").trim();

    if (!paymentId || !orderId || !signature)
      return json({ error: "Missing razorpay_payment_id, razorpay_order_id or razorpay_signature." }, 400);

    const secret = Deno.env.get("RAZORPAY_KEY_SECRET")!;
    const expected = await hmacHex(secret, `${orderId}|${paymentId}`);
    if (!signaturesEqual(signature, expected))
      return json({ error: "Invalid payment signature." }, 400);

    // Signature is valid: make the paid state consistent even if the webhook is delayed.
    // Idempotent — the webhook performs the same pending -> paid transition.
    const db = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    await db.from("messages")
      .update({ status: "paid" })
      .eq("razorpay_order_id", orderId)
      .eq("status", "pending");

    return json({ verified: true, order_id: orderId, payment_id: paymentId });
  } catch (e) {
    console.error(e);
    return json({ error: "Could not verify the payment." }, 500);
  }
});
