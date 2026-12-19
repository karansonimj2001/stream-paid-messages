import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

// URL options: /overlay?side=right  /overlay?sound=0  /overlay?demo=1 (test without payments)
const q = new URLSearchParams(window.location.search);
const SIDE = q.get("side") === "right" ? "right" : "left";
const SOUND = q.get("sound") !== "0";
const DEMO = q.get("demo") === "1";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const holdMs = (a) => Math.min(16000, 4000 + Math.floor(a / 50) * 1000);
const stampOf = (a) => (a >= 500 ? "URGENT" : a >= 100 ? "PRIORITY" : "");
const fontSize = (t) => (t.length <= 50 ? 26 : t.length <= 110 ? 22 : 19);

let ac;
function sfx(dur) {
  if (!SOUND) return;
  try {
    ac = ac || new AudioContext();
    ac.resume();
    const t = ac.currentTime;
    const m = ac.createOscillator(), mg = ac.createGain();
    m.type = "sine"; mg.gain.value = 0.05; m.connect(mg); mg.connect(ac.destination);
    for (let i = 0; i < 8; i++) m.frequency.setValueAtTime(i % 2 ? 2100 : 1300, t + i * 0.11);
    m.start(t); m.stop(t + 0.9); // fax handshake
    const o = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain();
    o.type = "sawtooth"; o.frequency.value = 130; l.type = "square"; l.frequency.value = 9;
    g.gain.value = 0.04; lg.gain.value = 0.035;
    l.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(ac.destination);
    o.start(t + 0.9); l.start(t + 0.9); o.stop(t + 0.9 + dur / 1000); l.stop(t + 0.9 + dur / 1000);
  } catch {}
}

const SAMPLES = [
  { name: "Rahul", amount: 20, text: "Bhai great stream! Hello from Jaipur" },
  { name: "Priya", amount: 150, text: "Please play the horror game next, we want to see you scream. Love from the whole hostel!" },
  { name: "Aman", amount: 600, text: "Biggest fan here. Keep building, one day you will be huge. Do not ever stop, bhai." },
];

export default function Overlay() {
  const queue = useRef([]);
  const seen = useRef(new Set());
  const busy = useRef(false);
  const paper = useRef(null);
  const [cur, setCur] = useState(null);
  const [phase, setPhase] = useState("idle");
  const [lcd, setLcd] = useState("INCOMING");

  useEffect(() => {
    const fit = () => document.documentElement.style.setProperty("--s", Math.min(1, (innerHeight - 50) / 700));
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, []);

  async function next() {
    if (busy.current || !queue.current.length) return;
    busy.current = true;
    const m = queue.current.shift();
    setCur(m); setLcd("INCOMING"); setPhase("in");
    await wait(60);
    const el = paper.current;
    const H = el.offsetHeight, n = Math.ceil(H / 16), dur = n * 110;
    el.style.setProperty("--h", H + "px");
    el.style.setProperty("--n", n);
    el.style.setProperty("--d", dur + "ms");
    await wait(690);
    setLcd("PRINTING"); setPhase("print"); sfx(dur);
    await wait(900 + dur + 400);
    setLcd("COMPLETE"); setPhase("hold");
    await wait(holdMs(m.amount));
    setPhase("out");
    await wait(1300);
    setCur(null); setPhase("idle");
    busy.current = false;
    next();
  }
  const push = (m) => {
    if (seen.current.has(m.id)) return;
    seen.current.add(m.id);
    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    queue.current.push({ ...m, time });
    next();
  };

  useEffect(() => {
    if (DEMO || !supabase) {
      let i = 0;
      const go = () => { push({ ...SAMPLES[i % 3], id: "demo" + i }); i++; };
      go();
      const t = setInterval(go, 24000);
      return () => clearInterval(t);
    }
    const ch = supabase.channel("paid-messages")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, (p) => {
        if (p.new.status === "paid") push(p.new);
      }).subscribe();
    return () => supabase.removeChannel(ch);
  }, []);

  const stamp = cur ? stampOf(cur.amount) : "";
  return (
    <div className={"stage " + SIDE} data-phase={phase}>
      <div className="rig">
        {cur && (
          <>
            <div className={"paper" + (cur.amount >= 500 ? " big" : "")} ref={paper} key={cur.id}>
              <h2>*** FAX RECEIVED ***</h2>
              <div className="meta"><span>FROM: {cur.name.toUpperCase()}</span><span>Rs {cur.amount}</span></div>
              <div className="meta"><span>{cur.time}</span><span>PAGE 1/1</span></div>
              {stamp && <div className="stamp">{stamp}</div>}
              <div className="body" style={{ fontSize: fontSize(cur.text) }}>{cur.text}</div>
              <div className="foot">THANK YOU FOR YOUR SUPPORT</div>
            </div>
            <div className="fax">
              <i className="lip" /><b className="lcd">{lcd}</b>
              <div className="keys">{Array.from({ length: 12 }, (_, i) => <i key={i} />)}</div>
              <i className="led" /><b className="brand">FAX-2000</b>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
