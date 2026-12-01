import { useEffect, useRef, useState } from "react";
import { API_URL, checkHealth, predictVideo } from "./api.js";

const ACCEPT = ["video/mp4", "video/webm", "video/quicktime"];

function fmtPct(v) {
  return v === undefined ? "—" : `${(v * 100).toFixed(1)}%`;
}

function Status({ online }) {
  const label = online === null ? "Checking" : online ? "Backend online" : "Backend offline";
  const cls = online === null ? "pending" : online ? "on" : "off";
  return (
    <span className={`status ${cls}`}>
      <i /> {label}
    </span>
  );
}

function Metric({ label, value, sub, tone }) {
  return (
    <div className={`metric ${tone || ""}`}>
      <span className="metric-label">{label}</span>
      <strong>{value}</strong>
      <small>{sub}</small>
    </div>
  );
}

export default function App() {
  const [online, setOnline] = useState(null);
  const [file, setFile] = useState(null);
  const [srcUrl, setSrcUrl] = useState(null);
  const [phase, setPhase] = useState("idle"); // idle | uploading | analysing | done | error
  const [upload, setUpload] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    let alive = true;
    const ping = async () => {
      const h = await checkHealth();
      if (alive) setOnline(!!h);
    };
    ping();
    const t = setInterval(ping, 8000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  useEffect(() => {
    if (phase !== "analysing") return;
    const start = Date.now();
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 500);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => () => srcUrl && URL.revokeObjectURL(srcUrl), [srcUrl]);

  function pick(f) {
    if (!f) return;
    if (!ACCEPT.includes(f.type)) {
      setError("Unsupported file. Use MP4, MOV or WebM.");
      setPhase("error");
      return;
    }
    setFile(f);
    setSrcUrl(URL.createObjectURL(f));
    setResult(null);
    setError("");
    setPhase("idle");
    setUpload(0);
    setElapsed(0);
  }

  async function run() {
    if (!file) return;
    setError("");
    setResult(null);
    setUpload(0);
    setElapsed(0);
    setPhase("uploading");
    try {
      const data = await predictVideo(file, (p) => {
        setUpload(p);
        if (p >= 1) setPhase("analysing");
      });
      setResult(data);
      setPhase("done");
    } catch (e) {
      setError(e.message);
      setPhase("error");
    }
  }

  const busy = phase === "uploading" || phase === "analysing";
  const conf = result?.average_confidence || {};
  const counts = result?.detection_counts || {};
  const total = (counts.fire || 0) + (counts.smoke || 0);
  const alert = result?.alert_status || "SAFE";
  const tone = alert.startsWith("FIRE") ? "fire" : alert.startsWith("SMOKE") ? "smoke" : "safe";
  const outUrl = result?.output_video ? `${API_URL}${result.output_video}` : null;

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="mark" />
          <span className="name">
            FireGuard<em>AI</em>
          </span>
        </div>
        <div className="top-right">
          <Status online={online} />
          <a className="link" href={`${API_URL}/docs`} target="_blank" rel="noreferrer">
            API docs ↗
          </a>
        </div>
      </header>

      <main className="grid">
        {/* ---------- input column ---------- */}
        <section className="col">
          <div className="card">
            <div className="card-head">
              <h2>Source</h2>
              <span className="hint">MP4 · MOV · WebM</span>
            </div>

            {!srcUrl ? (
              <div
                className={`drop ${drag ? "over" : ""}`}
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(false);
                  pick(e.dataTransfer.files[0]);
                }}
              >
                <div className="drop-icon">↑</div>
                <p className="drop-title">Drop a video here</p>
                <p className="drop-sub">or click to browse</p>
              </div>
            ) : (
              <div className="preview">
                <video src={srcUrl} controls />
                <div className="file-row">
                  <span className="file-name">{file.name}</span>
                  <span className="file-size">{(file.size / 1048576).toFixed(1)} MB</span>
                  <button className="ghost" disabled={busy} onClick={() => inputRef.current?.click()}>
                    Replace
                  </button>
                </div>
              </div>
            )}
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT.join(",")}
              hidden
              onChange={(e) => {
                pick(e.target.files[0]);
                e.target.value = "";
              }}
            />
          </div>

          <div className="card">
            <div className="card-head">
              <h2>Detection</h2>
              <span className="hint mono">conf ≥ 0.25</span>
            </div>

            <button className="run" disabled={!file || busy || online === false} onClick={run}>
              {busy ? <span className="spin" /> : null}
              {phase === "uploading"
                ? "Uploading"
                : phase === "analysing"
                ? "Analysing"
                : "Run detection"}
            </button>

            {(busy || phase === "done") && (
              <div className="progress">
                <div className="progress-row">
                  <span>
                    {phase === "uploading" && "Uploading video"}
                    {phase === "analysing" && `Model running on CPU · ${elapsed}s`}
                    {phase === "done" && "Complete"}
                  </span>
                  <span className="mono">
                    {phase === "uploading" && `${Math.round(upload * 100)}%`}
                    {phase === "done" && "100%"}
                  </span>
                </div>
                <div className={`bar ${phase === "analysing" ? "indeterminate" : ""}`}>
                  <div style={{ width: phase === "done" ? "100%" : `${upload * 100}%` }} />
                </div>
              </div>
            )}

            {phase === "error" && <div className="error">{error}</div>}
            {online === false && (
              <div className="error">
                Backend offline. Start it with <code>python -m uvicorn main:app --port 8000</code>
              </div>
            )}
          </div>
        </section>

        {/* ---------- output column ---------- */}
        <section className="col">
          <div className="card out">
            {phase !== "done" ? (
              <div className="empty">
                <div className="ring">
                  <span />
                </div>
                <h2>{busy ? "Analysing footage" : "No analysis yet"}</h2>
                <p>
                  {busy
                    ? "Frames are being scanned for smoke and fire. Long clips take a while on CPU."
                    : "Upload a clip and run detection to see annotated output with bounding boxes."}
                </p>
              </div>
            ) : (
              <>
                <div className="card-head">
                  <h2>Output</h2>
                  <span className={`badge ${tone}`}>{alert}</span>
                </div>
                {outUrl && (
                  <div className="player">
                    <video key={outUrl} src={outUrl} controls autoPlay muted loop />
                  </div>
                )}
                <a className="download" href={outUrl} download={`detected_${file?.name || "output.mp4"}`}>
                  Download annotated video
                </a>
              </>
            )}
          </div>

          <div className="metrics">
            <Metric
              label="Fire"
              tone="fire"
              value={phase === "done" ? fmtPct(conf.fire) : "—"}
              sub={`${counts.fire || 0} detections`}
            />
            <Metric
              label="Smoke"
              tone="smoke"
              value={phase === "done" ? fmtPct(conf.smoke) : "—"}
              sub={`${counts.smoke || 0} detections`}
            />
            <Metric label="Total" value={phase === "done" ? total : "—"} sub="boxes across frames" />
          </div>
        </section>
      </main>

      <footer>FireGuard AI · YOLO smoke &amp; fire detection</footer>
    </div>
  );
}
