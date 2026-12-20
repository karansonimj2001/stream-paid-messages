import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { supabase } from "./supabase";

export default function Admin() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [rows, setRows] = useState([]);
  const [minAmt, setMinAmt] = useState(10);
  const [minMsg, setMinMsg] = useState("");

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function load() {
    const { data } = await supabase.from("messages").select("*")
      .neq("status", "pending").order("created_at", { ascending: false }).limit(100);
    setRows(data || []);
  }
  useEffect(() => {
    if (!session) return;
    load();
    supabase.from("app_settings").select("min_amount").eq("id", 1).maybeSingle()
      .then(({ data }) => { if (data?.min_amount >= 1) setMinAmt(data.min_amount); });
    const ch = supabase.channel("admin")
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, load).subscribe();
    return () => supabase.removeChannel(ch);
  }, [session]);

  async function login(e) {
    e.preventDefault();
    if (!supabase) return setErr("Supabase env vars missing on this deployment (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY). Set them in Vercel and redeploy.");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setErr(error ? `Login failed: ${error.message}` : "");
  }
  const setStatus = (id, status) => supabase.from("messages").update({ status }).eq("id", id).then(load);

  async function saveMin(e) {
    e.preventDefault();
    const v = Math.floor(Number(minAmt)) || 0;
    if (v < 1 || v > 50000) return setMinMsg("Minimum 1 se 50000 ke beech rakho.");
    const { error } = await supabase.from("app_settings")
      .update({ min_amount: v, updated_at: new Date().toISOString() }).eq("id", 1);
    setMinMsg(error ? `Save nahi hua: ${error.message}` : `Saved. Ab minimum Rs ${v} hai.`);
  }

  if (!supabase)
    return (
      <main className="wrap">
        <h1>Admin login</h1>
        <p className="err">Supabase is not configured on this deployment. VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY env vars set karke Vercel par redeploy karo.</p>
      </main>
    );

  if (!session)
    return (
      <main className="wrap">
        <h1>Admin login</h1>
        <form onSubmit={login}>
          <label>Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
          {err && <p className="err">{err}</p>}
          <button className="btn">Log in</button>
        </form>
      </main>
    );

  const payUrl = window.location.origin + "/";
  return (
    <main className="wrap wide">
      <div className="bar">
        <h1>Messages</h1>
        <button className="link" onClick={() => supabase.auth.signOut()}>Log out</button>
      </div>
      <section className="qr">
        <QRCodeSVG value={payUrl} size={140} />
        <p>Scan to pay and send a message.<br />Link: {payUrl}</p>
      </section>
      <section style={{ display: "grid", gap: ".6rem", margin: "1rem 0", padding: "1rem", border: "1px solid #c4cad9", borderRadius: "12px", background: "#fff" }}>
        <form onSubmit={saveMin} style={{ display: "contents" }}>
          <label>Minimum amount (Rs)
            <input type="number" inputMode="numeric" min={1} max={50000} value={minAmt}
              onChange={(e) => setMinAmt(e.target.value)} />
          </label>
          <button className="btn" type="submit">Save minimum amount</button>
        </form>
        {minMsg && <p className="tag">{minMsg}</p>}
        <p className="tag">Test ke liye 1 rakho, phir wapas 10 kar dena.</p>
      </section>
      {rows.length === 0 && <p className="sub">No paid messages yet.</p>}
      <ul className="list">
        {rows.map((r) => (
          <li key={r.id} className={r.status}>
            <div>
              <b>{r.name}</b> paid Rs {r.amount}
              <p>{r.text}</p>
            </div>
            {r.status === "paid"
              ? <button onClick={() => setStatus(r.id, "hidden")}>Hide</button>
              : <span className="tag">Hidden</span>}
          </li>
        ))}
      </ul>
    </main>
  );
}
