import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
// Minimum amount (rupees) comes from public.app_settings (id=1), changed from /admin.
// Falls back to 10 if the settings row is missing.

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (b: unknown, s = 200) =>
    new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim().slice(0, 40);
    const text = String(body.text ?? "").trim().slice(0, 200);
    const amount = Math.floor(Number(body.amount));
    if (!name || !text) return json({ error: "Name and message are required." }, 400);

    const keyId = Deno.env.get("RAZORPAY_KEY_ID")!;
    const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET")!;
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: settings } = await db
      .from("app_settings").select("min_amount").eq("id", 1).maybeSingle();
    const MIN_AMOUNT = Number.isInteger(settings?.min_amount) && settings.min_amount >= 1 ? settings.min_amount : 10;

    if (!Number.isFinite(amount) || amount < MIN_AMOUNT || amount > 50000)
      return json({ error: `Amount must be between Rs ${MIN_AMOUNT} and Rs 50000.` }, 400);

    const { data: row, error: insErr } = await db
      .from("messages").insert({ name, text, amount }).select("id").single();
    if (insErr) throw insErr;

    const rzp = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Basic " + btoa(`${keyId}:${keySecret}`) },
      body: JSON.stringify({ amount: amount * 100, currency: "INR", receipt: row.id, notes: { message_id: row.id } }),
    });
    const order = await rzp.json();
    if (!rzp.ok) {
      // Razorpay rejected the credentials: surface a 401, any other API error a 500.
      if (rzp.status === 401) return json({ error: "Payment gateway authentication failed." }, 401);
      throw new Error(order?.error?.description ?? "Razorpay order failed");
    }

    await db.from("messages").update({ razorpay_order_id: order.id }).eq("id", row.id);
    return json({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency ?? "INR",
      key_id: keyId,
    });
  } catch (e) {
    console.error(e);
    return json({ error: "Could not start the payment. Please try again." }, 500);
  }
});
