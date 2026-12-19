import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

async function hmacHex(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const raw = await req.text(); // must use the raw body for the signature
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  const expected = await hmacHex(Deno.env.get("RAZORPAY_WEBHOOK_SECRET")!, raw);
  if (signature !== expected) return new Response("invalid signature", { status: 401 });

  const event = JSON.parse(raw);
  if (event.event !== "payment.captured") return new Response("ignored", { status: 200 });

  const pay = event.payload.payment.entity;
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Only flip pending -> paid, and only if the paid amount matches. Safe if Razorpay retries.
  const { data: row } = await db.from("messages")
    .select("id, amount").eq("razorpay_order_id", pay.order_id).eq("status", "pending").maybeSingle();
  if (!row || row.amount * 100 !== pay.amount) return new Response("no match", { status: 200 });

  await db.from("messages").update({ status: "paid" }).eq("id", row.id).eq("status", "pending");
  return new Response("ok", { status: 200 });
});
