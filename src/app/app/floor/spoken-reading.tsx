"use client";

import { useState } from "react";
import { parseReading } from "@/core/floor/model";

type SpeechCtor = new () => { lang: string; interimResults: boolean; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; start: () => void };

/** Reading fields with a line you can type or speak: "fermenter 3, gravity 1.010, 82 degrees". */
export function SpokenReading({ fermenters, fieldClass }: { fermenters: { id: string; name: string }[]; fieldClass: string }) {
  const [vessel, setVessel] = useState(fermenters[0]?.id ?? "");
  const [gravity, setGravity] = useState("");
  const [temp, setTemp] = useState("");
  const [ph, setPh] = useState("");
  const [line, setLine] = useState("");
  const [listening, setListening] = useState(false);

  const apply = (text: string) => {
    setLine(text);
    const r = parseReading(text);
    if (r.vessel) {
      const digits = r.vessel.replace(/\D/g, "");
      const match = fermenters.find((f) => f.name.toLowerCase().replace(/\s|-/g, "").endsWith(digits) && digits) ?? fermenters.find((f) => f.name.toLowerCase().includes(r.vessel ?? ""));
      if (match) setVessel(match.id);
    }
    if (r.gravity !== null) setGravity(String(r.gravity));
    if (r.tempF !== null) setTemp(String(r.tempF));
    if (r.ph !== null) setPh(String(r.ph));
  };

  const listen = () => {
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.onresult = (e) => apply(e.results[0][0].transcript);
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  };

  const lbl = "mb-1.5 block text-sm font-medium text-paper/75";
  return (
    <>
      <label className="block sm:col-span-2">
        <span className={lbl}>Say or type it</span>
        <span className="flex gap-2">
          <input value={line} onChange={(e) => apply(e.target.value)} placeholder="FV-2, gravity 1.010, 82 degrees" className={fieldClass} />
          <button type="button" onClick={listen} aria-pressed={listening} className="btn min-h-12 shrink-0 bg-white/10 px-4 text-paper hover:bg-white/15 aria-pressed:bg-accent">
            {listening ? "Listening…" : "Speak"}
          </button>
        </span>
      </label>
      <label className="block">
        <span className={lbl}>Fermenter</span>
        <select name="vesselId" value={vessel} onChange={(e) => setVessel(e.target.value)} className={fieldClass}>
          {fermenters.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className={lbl}>Gravity</span>
        <input name="gravity" value={gravity} onChange={(e) => setGravity(e.target.value)} type="number" step="0.001" inputMode="decimal" className={`${fieldClass} num`} />
      </label>
      <label className="block">
        <span className={lbl}>Temperature °F</span>
        <input name="temp" value={temp} onChange={(e) => setTemp(e.target.value)} type="number" step="0.1" inputMode="decimal" className={`${fieldClass} num`} />
      </label>
      <label className="block">
        <span className={lbl}>pH</span>
        <input name="ph" value={ph} onChange={(e) => setPh(e.target.value)} type="number" step="0.01" inputMode="decimal" className={`${fieldClass} num`} />
      </label>
      <label className="block sm:col-span-2">
        <span className={lbl}>Note</span>
        <input name="note" className={fieldClass} />
      </label>
    </>
  );
}
