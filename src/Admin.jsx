import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { supabase } from "./supabase";

export default function Admin() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [rows, setRows] = useState([]);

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
