import { useState } from "react";
import { supabase } from "./supabase";

export default function Pay() {
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [amount, setAmount] = useState(50);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setMsg("");
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("create-order", {
      body: { name, text, amount },
    });
    if (error || data?.error) {
      setBusy(false);
      return setMsg(data?.error || "Could not start the payment. Please try again.");
    }
    const rzp = new window.Razorpay({
      key: data.key_id,
      amount: data.amount,
      currency: "INR",
      order_id: data.order_id,
      name: "Live stream message",
      description: "Your message appears on stream after payment",
      theme: { color: "#14213d" },
      handler: async (response) => {
        // Verify the client-side signature on the server before trusting the payment.
        // The webhook remains the source of truth for publishing the message.
        const { data, error } = await supabase.functions.invoke("verify-payment", {
          body: {
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_signature: response.razorpay_signature,
          },
        });
        if (error || !data?.verified) {
          setBusy(false);
          return setMsg("Payment received but could not be verified. Please contact support.");
        }
        setDone(true);
      },
      modal: { ondismiss: () => setBusy(false) },
    });
    rzp.on("payment.failed", () => {
      setBusy(false);
      setMsg("Payment failed. You were not charged. Please try again.");
    });
    rzp.open();
  }

  if (done)
    return (
      <main className="wrap">
        <h1>Payment received</h1>
        <p className="sub">Your message will show on the live stream in a few seconds.</p>
        <button className="btn" onClick={() => window.location.reload()}>Send another message</button>
      </main>
    );

  return (
    <main className="wrap">
      <h1>Put your message on the stream</h1>
      <p className="sub">Pay, and your words appear live on screen. Bigger amounts stay longer.</p>
      <form onSubmit={submit}>
        <label>Your name
          <input value={name} maxLength={40} required onChange={(e) => setName(e.target.value)} />
        </label>
        <label>Message <span className="count">{text.length}/200</span>
          <textarea value={text} maxLength={200} rows={4} required onChange={(e) => setText(e.target.value)} />
        </label>
        <label>Amount in rupees (minimum 10)
          <input type="number" min={10} max={50000} value={amount} required
            onChange={(e) => setAmount(e.target.value)} />
        </label>
        <div className="quick">
          {[20, 50, 100, 500].map((v) => (
            <button type="button" key={v} onClick={() => setAmount(v)}>Rs {v}</button>
          ))}
        </div>
        {msg && <p className="err" role="alert">{msg}</p>}
        <button className="btn" disabled={busy}>{busy ? "Opening payment..." : `Pay Rs ${amount || 0}`}</button>
      </form>
    </main>
  );
}
