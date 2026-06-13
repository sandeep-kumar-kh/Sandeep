import React, { useState, useMemo, useEffect } from "react";
import {
  Camera,
  Upload,
  Recycle,
  Leaf,
  AlertTriangle,
  Trash2,
  History as HistoryIcon,
  BookOpen,
  ScanLine,
  Loader2,
  X,
  Flame,
} from "lucide-react";

const INK = "#2B2925";
const PAPER = "#EDE6D6";
const PAPER_DARK = "#E2DACB";
const STAMP_RED = "#B8492F";

const CATEGORIES = {
  organic: {
    label: "Wet / Organic",
    bin: "Green Bin",
    color: "#6B7A3F",
    icon: Leaf,
  },
  recyclable: {
    label: "Dry Recyclable",
    bin: "Blue Bin",
    color: "#3A5A7D",
    icon: Recycle,
  },
  hazardous: {
    label: "Hazardous",
    bin: "Red Bin",
    color: "#C9722A",
    icon: AlertTriangle,
  },
  reject: {
    label: "Reject / Landfill",
    bin: "Grey Bin",
    color: "#6B6660",
    icon: Trash2,
  },
};

const TIPS = {
  organic: [
    "Keep wet waste in a separate lidded bin, away from paper and plastic.",
    "Drain liquids from food scraps before binning to cut down on smell and weight.",
    "Garden trimmings can go straight to a compost pile instead of the bin.",
  ],
  recyclable: [
    "Rinse containers so leftover food doesn't contaminate the rest of the load.",
    "Flatten cardboard and bottles to save space and make sorting faster.",
    "Keep paper dry — wet or greasy paper usually can't be recycled.",
  ],
  hazardous: [
    "Never put batteries, bulbs, or e-waste in the regular bin — they need a drop-off point.",
    "Store hazardous items in their original containers with labels intact until disposal.",
    "Check for a community e-waste or hazardous-waste collection day near you.",
  ],
  reject: [
    "Multi-layer packets (chips packets, sachets) usually belong here — they can't be recycled.",
    "Keep reject waste as small a pile as possible; it's the only category with no recovery path.",
    "If an item is heavily soiled, it's often reject even if the material is normally recyclable.",
  ],
};

function computeStreak(history) {
  if (!history.length) return 0;
  const days = new Set(history.map((h) => new Date(h.timestamp).toDateString()));
  let cursor = new Date();
  if (!days.has(cursor.toDateString())) {
    cursor.setDate(cursor.getDate() - 1);
    if (!days.has(cursor.toDateString())) return 0;
  }
  let streak = 0;
  while (days.has(cursor.toDateString())) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function ticketNumber(n) {
  return String(n).padStart(4, "0");
}

export default function SortItApp() {
  const [tab, setTab] = useState("scan");
  const [image, setImage] = useState(null); // { dataUrl, base64, mediaType, label }
  const [description, setDescription] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [history, setHistory] = useState([]);

  const points = useMemo(() => history.reduce((sum, h) => sum + h.points, 0), [history]);
  const streak = useMemo(() => computeStreak(history), [history]);

  const counts = useMemo(() => {
    const c = { organic: 0, recyclable: 0, hazardous: 0, reject: 0 };
    history.forEach((h) => {
      if (c[h.category] !== undefined) c[h.category] += 1;
    });
    return c;
  }, [history]);

  const total = history.length;
  const diverted = total ? Math.round(((total - counts.reject) / total) * 100) : 0;

  function handleFile(file) {
    if (!file) return;
    setError(null);
    setResult(null);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      const base64 = dataUrl.split(",")[1];
      setImage({ dataUrl, base64, mediaType: file.type, label: file.name });
    };
    reader.onerror = () => setError("Couldn't read that file — try a different photo.");
    reader.readAsDataURL(file);
  }

  function reset() {
    setImage(null);
    setResult(null);
    setError(null);
    setDescription("");
  }

  async function analyze() {
    setLoading(true);
    setError(null);

    const instructions = `You are a waste-sorting assistant for households. Classify a single waste item into exactly one category.

Respond with ONLY a raw JSON object (no markdown fences, no preamble) in this exact shape:
{"item_name": "short name of the item", "category": "organic" | "recyclable" | "hazardous" | "reject", "instructions": "one short sentence on how to prepare it for the bin", "tip": "one short practical segregation tip specific to this item", "confidence": "high" | "medium" | "low"}

Category definitions:
- organic: food scraps, garden waste, anything biodegradable
- recyclable: clean, dry paper, cardboard, plastic, glass, or metal that recycling facilities accept
- hazardous: batteries, e-waste, chemicals, medicines, sharp objects, bulbs, paint
- reject: soiled or mixed material, multi-layer packaging, or anything with no recovery path`;

    try {
      let content;
      if (image) {
        content = [
          { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.base64 } },
          { type: "text", text: instructions },
        ];
      } else {
        content = [
          {
            type: "text",
            text: `${instructions}\n\nThe item is described as: "${description.trim()}"`,
          },
        ];
      }

      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-6",
          max_tokens: 1000,
          messages: [{ role: "user", content }],
        }),
      });

      const data = await response.json();
      const text = data.content.map((b) => b.text || "").join("");
      const clean = text.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(clean);

      if (!CATEGORIES[parsed.category]) throw new Error("bad category");

      const bonus = parsed.category === "reject" ? 0 : 5;
      const entry = {
        id: Date.now(),
        ticket: history.length + 1,
        timestamp: Date.now(),
        itemName: parsed.item_name,
        category: parsed.category,
        instructions: parsed.instructions,
        tip: parsed.tip,
        confidence: parsed.confidence,
        points: 10 + bonus,
        thumb: image ? image.dataUrl : null,
      };

      setResult(entry);
      setHistory((prev) => [entry, ...prev]);
    } catch (e) {
      setError("Couldn't sort that one — try a clearer photo or describe the item in a few words.");
    } finally {
      setLoading(false);
    }
  }

  const canAnalyze = (image || description.trim().length > 0) && !loading && !result;

  useEffect(() => {
    function onPaste(e) {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) handleFile(file);
          break;
        }
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  return (
    <div
      className="min-h-screen w-full"
      style={{ background: PAPER, color: INK, fontFamily: "Inter, sans-serif" }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Space+Mono:wght@400;700&family=Inter:wght@400;500;600&display=swap');
        .display { font-family: 'Space Grotesk', sans-serif; }
        .mono { font-family: 'Space Mono', monospace; }
        .scallop-bottom {
          background-image: radial-gradient(circle at 9px 0, transparent 9px, ${PAPER} 9.5px);
          background-size: 18px 14px;
          background-position: top center;
          height: 10px;
          width: 100%;
        }
        .scallop-bottom-dark {
          background-image: radial-gradient(circle at 9px 0, transparent 9px, ${PAPER_DARK} 9.5px);
          background-size: 18px 14px;
          background-position: top center;
          height: 10px;
          width: 100%;
        }
        .stamp {
          border: 3px dashed currentColor;
          border-radius: 9999px;
          transform: rotate(-9deg);
        }
        .tab-btn { font-family: 'Space Grotesk', sans-serif; }
      `}</style>

      {/* Header */}
      <header className="px-5 pt-6 pb-4 flex items-center justify-between max-w-md mx-auto">
        <div>
          <h1 className="display text-2xl font-bold tracking-tight" style={{ letterSpacing: "-0.02em" }}>
            SORT<span style={{ color: STAMP_RED }}>/</span>IT
          </h1>
          <p className="text-xs mt-0.5" style={{ color: "#7A756C" }}>
            Segregate right, every time.
          </p>
        </div>
        <div
          className="stamp flex flex-col items-center justify-center"
          style={{ width: 64, height: 64, color: STAMP_RED }}
        >
          <span className="mono text-base font-bold leading-none" style={{ transform: "rotate(9deg)" }}>
            {points}
          </span>
          <span className="text-[9px] mono leading-none mt-0.5" style={{ transform: "rotate(9deg)" }}>
            PTS
          </span>
        </div>
      </header>

      {/* Tabs */}
      <nav className="px-5 max-w-md mx-auto flex gap-1 border-b" style={{ borderColor: "#D7CFBE" }}>
        {[
          { id: "scan", label: "Scan", icon: ScanLine },
          { id: "history", label: "History", icon: HistoryIcon },
          { id: "stats", label: "Stats", icon: Flame },
          { id: "learn", label: "Learn", icon: BookOpen },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className="tab-btn flex-1 flex flex-col items-center gap-1 py-2 text-xs font-medium"
              style={{
                color: active ? INK : "#A39C8E",
                borderBottom: active ? `3px solid ${STAMP_RED}` : "3px solid transparent",
              }}
            >
              <Icon size={16} />
              {t.label}
            </button>
          );
        })}
      </nav>

      <main className="px-5 py-5 max-w-md mx-auto">
        {tab === "scan" && (
          <ScanTab
            image={image}
            description={description}
            setDescription={setDescription}
            handleFile={handleFile}
            loading={loading}
            error={error}
            result={result}
            canAnalyze={canAnalyze}
            analyze={analyze}
            reset={reset}
          />
        )}
        {tab === "history" && <HistoryTab history={history} />}
        {tab === "stats" && (
          <StatsTab counts={counts} total={total} points={points} streak={streak} diverted={diverted} />
        )}
        {tab === "learn" && <LearnTab />}
      </main>
    </div>
  );
}

function Dropzone({ image, handleFile }) {
  const [dragOver, setDragOver] = useState(false);

  if (image) {
    return (
      <div
        className="rounded-xl border-2 overflow-hidden"
        style={{ borderColor: "#C7BFAE", height: 220 }}
      >
        <img src={image.dataUrl} alt="Uploaded waste item" className="w-full h-full object-cover" />
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        handleFile(e.dataTransfer.files?.[0]);
      }}
      className="flex flex-col items-center justify-center text-center rounded-xl border-2 border-dashed transition-colors gap-3 px-6"
      style={{
        borderColor: dragOver ? STAMP_RED : "#C7BFAE",
        background: dragOver ? PAPER_DARK : "transparent",
        height: 220,
      }}
    >
      <Camera size={28} style={{ color: "#A39C8E" }} />
      <p className="display text-sm font-semibold">Add a photo of the item</p>
      <p className="text-xs leading-relaxed" style={{ color: "#7A756C" }}>
        Copy a photo, then press <span className="mono font-bold">Ctrl/Cmd + V</span> here to paste it.
      </p>

      <div className="flex gap-2 w-full max-w-xs">
        <label
          className="display flex-1 flex items-center justify-center gap-1.5 text-xs font-bold py-2 rounded-lg cursor-pointer"
          style={{ background: INK, color: PAPER }}
        >
          <Camera size={14} /> Take photo
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </label>
        <label
          className="display flex-1 flex items-center justify-center gap-1.5 text-xs font-bold py-2 rounded-lg cursor-pointer border-2"
          style={{ borderColor: INK, color: INK }}
        >
          <Upload size={14} /> Upload
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </label>
      </div>
      <p className="text-xs" style={{ color: "#A39C8E" }}>
        or describe the item below instead
      </p>
    </div>
  );
}

function ScanTab({
  image,
  description,
  setDescription,
  handleFile,
  loading,
  error,
  result,
  canAnalyze,
  analyze,
  reset,
}) {
  if (result) {
    return (
      <div>
        <SortTicket entry={result} />
        <button
          onClick={reset}
          className="mono mt-4 w-full py-3 rounded-lg text-sm font-bold border-2"
          style={{ borderColor: INK, color: INK, background: "transparent" }}
        >
          Scan another item
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Dropzone image={image} handleFile={handleFile} />

      {image && (
        <button
          onClick={() => handleFile(null)}
          className="text-xs flex items-center gap-1 -mt-2 self-start"
          style={{ color: "#A39C8E" }}
        >
          <X size={12} /> remove photo
        </button>
      )}

      <div className="flex items-center gap-2">
        <div className="flex-1 h-px" style={{ background: "#D7CFBE" }} />
        <span className="text-xs mono" style={{ color: "#A39C8E" }}>
          OR
        </span>
        <div className="flex-1 h-px" style={{ background: "#D7CFBE" }} />
      </div>

      <div>
        <label className="text-xs mono" style={{ color: "#A39C8E" }}>
          DESCRIBE THE ITEM
        </label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={!!image}
          placeholder="e.g. used yoghurt cup with foil lid"
          className="mt-1 w-full px-3 py-2 rounded-lg border text-sm"
          style={{ borderColor: "#C7BFAE", background: image ? "#E2DACB" : "white", color: INK }}
        />
      </div>

      {error && (
        <p className="text-sm" style={{ color: STAMP_RED }}>
          {error}
        </p>
      )}

      <button
        onClick={analyze}
        disabled={!canAnalyze}
        className="display flex items-center justify-center gap-2 w-full py-3 rounded-lg text-sm font-bold"
        style={{
          background: canAnalyze ? INK : "#C7BFAE",
          color: PAPER,
          cursor: canAnalyze ? "pointer" : "not-allowed",
        }}
      >
        {loading ? (
          <>
            <Loader2 size={16} className="animate-spin" /> Sorting…
          </>
        ) : (
          <>
            <ScanLine size={16} /> Identify this item
          </>
        )}
      </button>
    </div>
  );
}

function SortTicket({ entry }) {
  const cat = CATEGORIES[entry.category];
  const Icon = cat.icon;
  return (
    <div
      className="relative rounded-t-lg overflow-hidden shadow-sm"
      style={{ background: PAPER_DARK, transform: "rotate(-0.6deg)", border: "1px solid #D7CFBE" }}
    >
      <div className="p-4 pb-3 flex items-start justify-between">
        <div>
          <p className="mono text-[10px]" style={{ color: "#A39C8E" }}>
            SORT/IT TICKET NO.
          </p>
          <p className="mono text-lg font-bold">#{ticketNumber(entry.ticket)}</p>
        </div>
        <div
          className="stamp flex flex-col items-center justify-center text-center"
          style={{ width: 84, height: 84, color: cat.color, flexShrink: 0 }}
        >
          <Icon size={18} style={{ transform: "rotate(9deg)" }} />
          <span className="mono text-[9px] font-bold mt-1 px-1 leading-tight" style={{ transform: "rotate(9deg)" }}>
            {cat.bin.toUpperCase()}
          </span>
        </div>
      </div>

      {entry.thumb && (
        <div className="px-4 pb-3">
          <img src={entry.thumb} alt={entry.itemName} className="w-full rounded-md object-cover" style={{ maxHeight: 140 }} />
        </div>
      )}

      <div className="px-4 pb-4">
        <h2 className="display text-xl font-bold leading-tight">{entry.itemName}</h2>
        <p className="text-sm font-semibold mt-1" style={{ color: cat.color }}>
          {cat.label}
        </p>
        <p className="text-sm mt-2 leading-relaxed">{entry.instructions}</p>
        <p className="text-xs mt-2 italic leading-relaxed" style={{ color: "#7A756C" }}>
          Tip: {entry.tip}
        </p>

        <div className="flex items-center justify-between mt-3 pt-3 border-t" style={{ borderColor: "#D7CFBE" }}>
          <span className="mono text-xs" style={{ color: "#A39C8E" }}>
            confidence: {entry.confidence}
          </span>
          <span className="mono text-sm font-bold" style={{ color: STAMP_RED }}>
            +{entry.points} pts
          </span>
        </div>
      </div>

      <div className="scallop-bottom-dark" />
    </div>
  );
}

function HistoryTab({ history }) {
  if (!history.length) {
    return (
      <div className="text-center py-16">
        <HistoryIcon size={28} className="mx-auto mb-3" style={{ color: "#C7BFAE" }} />
        <p className="display font-semibold">No tickets yet</p>
        <p className="text-sm mt-1" style={{ color: "#A39C8E" }}>
          Scan your first item to start your segregation record.
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {history.map((h) => {
        const cat = CATEGORIES[h.category];
        const Icon = cat.icon;
        return (
          <div
            key={h.id}
            className="flex items-center gap-3 p-3 rounded-lg border"
            style={{ background: PAPER_DARK, borderColor: "#D7CFBE" }}
          >
            <div
              className="flex items-center justify-center rounded-full flex-shrink-0"
              style={{ width: 36, height: 36, background: cat.color, color: PAPER }}
            >
              <Icon size={16} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate">{h.itemName}</p>
              <p className="text-xs" style={{ color: "#A39C8E" }}>
                {cat.label} · {new Date(h.timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </p>
            </div>
            <span className="mono text-xs font-bold flex-shrink-0" style={{ color: STAMP_RED }}>
              +{h.points}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function StatsTab({ counts, total, points, streak, diverted }) {
  const max = Math.max(1, ...Object.values(counts));
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-3 gap-2">
        <StatCard label="Items sorted" value={total} />
        <StatCard label="Day streak" value={streak} />
        <StatCard label="Diverted" value={total ? `${diverted}%` : "—"} />
      </div>

      <div>
        <p className="mono text-xs mb-2" style={{ color: "#A39C8E" }}>
          BY CATEGORY
        </p>
        <div className="flex flex-col gap-3">
          {Object.entries(CATEGORIES).map(([key, cat]) => {
            const count = counts[key];
            const pct = total ? Math.max(4, (count / max) * 100) : 0;
            return (
              <div key={key}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold">{cat.label}</span>
                  <span className="mono" style={{ color: "#A39C8E" }}>
                    {count}
                  </span>
                </div>
                <div className="h-2.5 rounded-full" style={{ background: "#E2DACB" }}>
                  <div
                    className="h-2.5 rounded-full"
                    style={{ width: total ? `${pct}%` : "0%", background: cat.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {total === 0 && (
        <p className="text-sm text-center mt-4" style={{ color: "#A39C8E" }}>
          Scan a few items to see your sorting breakdown here.
        </p>
      )}
    </div>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="rounded-lg border p-3 text-center" style={{ background: PAPER_DARK, borderColor: "#D7CFBE" }}>
      <p className="display text-2xl font-bold">{value}</p>
      <p className="text-[10px] mt-1 mono" style={{ color: "#A39C8E" }}>
        {label.toUpperCase()}
      </p>
    </div>
  );
}

function LearnTab() {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-relaxed" style={{ color: "#5A554C" }}>
        Most household waste falls into four bins. Get these right at the source and almost everything downstream — recycling, composting, safe disposal — gets easier.
      </p>
      {Object.entries(CATEGORIES).map(([key, cat]) => {
        const Icon = cat.icon;
        return (
          <div key={key} className="rounded-lg border overflow-hidden" style={{ borderColor: "#D7CFBE" }}>
            <div className="flex items-center gap-2 px-4 py-2.5" style={{ background: cat.color, color: PAPER }}>
              <Icon size={16} />
              <span className="display font-bold text-sm">{cat.label}</span>
              <span className="mono text-xs ml-auto opacity-80">{cat.bin}</span>
            </div>
            <ul className="p-4 pl-8 text-sm leading-relaxed list-disc" style={{ background: PAPER_DARK }}>
              {TIPS[key].map((tip, i) => (
                <li key={i} className="mb-1.5 last:mb-0">
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
