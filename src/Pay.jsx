import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { CHANNEL_NAME } from "./config";

const QUICK = [20, 50, 100, 500];
const tierOf = (a) => (a >= 500 ? "big" : a >= 100 ? "mid" : "basic");
const stampOf = (a) => (a >= 500 ? "URGENT" : a >= 100 ? "PRIORITY" : "");

export default function Pay() {
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [amount, setAmount] = useState(50);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [minAmt, setMinAmt] = useState(10); // admin se set hota hai (app_settings)

  useEffect(() => {
    if (!supabase) return;
    supabase.from("app_settings").select("min_amount").eq("id", 1).maybeSingle()
      .then(({ data }) => { if (data?.min_amount >= 1) setMinAmt(data.min_amount); });
  }, []);

  const amt = Math.floor(Number(amount)) || 0;
  const tier = tierOf(amt);
  const stamp = stampOf(amt);

  async function submit(e) {
    e.preventDefault();
    let m = "";
    if (!name.trim()) m = "Enter your name.";
    else if (!text.trim()) m = "Write a message to print.";
    else if (amt < minAmt) m = `The minimum amount is Rs ${minAmt}.`;
    else if (!supabase) m = "Payments are not set up yet.";
    setErr(m);
    if (m) return;

    setBusy(true);
    const { data, error } = await supabase.functions.invoke("create-order", {
      body: { name: name.trim(), text: text.trim(), amount: amt },
    });
    if (error || data?.error) {
      setBusy(false);
      return setErr(data?.error || "Could not start the payment. Please try again.");
    }
    const rzp = new window.Razorpay({
      key: data.key_id,
      amount: data.amount,
      currency: "INR",
      order_id: data.order_id,
      name: CHANNEL_NAME,
      description: "Your message prints live on the stream",
      theme: { color: "#14213d" },
      handler: async (response) => {
        const { data, error } = await supabase.functions.invoke("verify-payment", {
          body: {
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_signature: response.razorpay_signature,
          },
        });
        if (error || !data?.verified) {
          setBusy(false);
          return setErr("Payment received but could not be verified. Please contact support.");
        }
        setDone(true);
      },
      modal: { ondismiss: () => setBusy(false) },
    });
    rzp.on("payment.failed", () => {
      setBusy(false);
      setErr("Payment failed. You were not charged. Please try again.");
    });
    rzp.open();
  }

  return (
    <div className="pay-page">
      <main className="pay-inner">
        {done ? (
          <section className="done">
            <svg viewBox="0 0 64 64" width="72" height="72" aria-hidden="true">
              <circle cx="32" cy="32" r="28" fill="#2a9d8f" />
              <path d="M19 33l9 9 17-19" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h2>Fax sent</h2>
            <p className="sub">Look at the stream. Your message prints in a few seconds.</p>
            <p>
              <button className="pay" style={{ padding: ".8rem 1.4rem" }}
                onClick={() => { setDone(false); setBusy(false); setText(""); }}>
                Send another fax
              </button>
            </p>
          </section>
        ) : (
          <>
            <header>
              <svg viewBox="0 0 64 64" width="60" height="60" aria-hidden="true">
                <rect x="14" y="6" width="36" height="28" fill="#f5f4ee" stroke="#9a968a" />
                <path d="M20 14h24M20 20h24M20 26h14" stroke="#555" strokeWidth="2" />
                <rect x="8" y="30" width="48" height="26" rx="5" fill="#d8d4c8" />
                <rect x="12" y="28" width="40" height="5" rx="2" fill="#15151a" />
                <rect x="14" y="42" width="18" height="8" rx="2" fill="#9fb89a" />
                <circle cx="46" cy="46" r="3" fill="#c1121f" />
              </svg>
              <h1>Send a fax to the stream</h1>
              <p className="sub">Pay, and your message prints live on screen.</p>
            </header>

            <section className={"sheet" + (tier === "big" ? " big" : "")} aria-live="polite">
              <h2>*** FAX COVER SHEET ***</h2>
              <div className="meta"><span>TO: {CHANNEL_NAME.toUpperCase()}</span><span>Rs {amt || "--"}</span></div>
              <div className="meta"><span>FROM: {(name.trim() || "YOUR NAME").toUpperCase()}</span><span>PAGE 1/1</span></div>
              {stamp && <div className="stamp">{stamp}</div>}
              <div className={"body" + (text.trim() ? "" : " empty")}>{text.trim() || "Your message will print here."}</div>
              <div className="foot">THANK YOU FOR YOUR SUPPORT</div>
            </section>
            <form onSubmit={submit} noValidate>
              <label>Your name
                <input value={name} maxLength={40} autoComplete="nickname" placeholder="Rahul"
                  onChange={(e) => setName(e.target.value)} />
              </label>
              <label>Message <span className="count">{text.length}/200</span>
                <textarea value={text} maxLength={200} rows={4} placeholder="Write what you want to say on stream"
                  onChange={(e) => setText(e.target.value)} />
              </label>
              <div className="lab">Amount in rupees
                <div className="quick">
                  {QUICK.map((v) => (
                    <button type="button" key={v} className={amt === v ? "on" : ""} onClick={() => setAmount(v)}>Rs {v}</button>
                  ))}
                </div>
                <input type="number" inputMode="numeric" min={minAmt} max={50000} value={amount}
                  aria-label="Custom amount" onChange={(e) => setAmount(e.target.value)} />
              </div>
              <ul className="tiers">
                <li className={amt >= minAmt && tier === "basic" ? "on" : ""}>Rs {minAmt} to 99: your message prints.</li>
                <li className={tier === "mid" ? "on" : ""}>Rs 100 to 499: PRIORITY stamp, stays on screen longer.</li>
                <li className={tier === "big" ? "on" : ""}>Rs 500 and above: URGENT stamp, gold paper, longest time on screen.</li>
              </ul>
              {err && <p className="err" role="alert">{err}</p>}
              <button className="pay" disabled={busy}>
                {busy ? "Opening payment..." : `Send fax for Rs ${amt >= minAmt ? amt : "--"}`}
              </button>
            </form>
          </>
        )}
        <footer>
          <a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="/refund">Refund policy</a><a href="/contact">Contact</a>
        </footer>
      </main>
    </div>
  );
}
