import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

// Longer on screen for bigger amounts: 6s base, +1s per Rs 50, max 20s
const showMs = (amt) => Math.min(20000, 6000 + Math.floor(amt / 50) * 1000);

export default function Overlay() {
  const queue = useRef([]);
  const seen = useRef(new Set());
  const busy = useRef(false);
  const [current, setCurrent] = useState(null);

  function next() {
    if (busy.current) return;
    const m = queue.current.shift();
    if (!m) return;
    busy.current = true;
    setCurrent(m);
    setTimeout(() => {
      setCurrent(null);
      setTimeout(() => { busy.current = false; next(); }, 600);
    }, showMs(m.amount));
  }

  useEffect(() => {
    const ch = supabase
      .channel("paid-messages")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, (p) => {
        const m = p.new;
        if (m.status === "paid" && !seen.current.has(m.id)) {
          seen.current.add(m.id);
          queue.current.push(m);
          next();
        }
      })
      .subscribe();
    return () => supabase.removeChannel(ch);
  }, []);

  return (
    <div className="overlay">
      {current && (
        <div className={"bubble" + (current.amount >= 500 ? " big" : "")} key={current.id}>
          <div className="who">{current.name} <span>Rs {current.amount}</span></div>
          <div className="said">{current.text}</div>
        </div>
      )}
    </div>
  );
}
