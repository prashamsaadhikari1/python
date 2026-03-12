import { useState, useEffect, useRef } from "react";

const SCREENS = {
  WELCOME: "welcome",
  LOGIN: "login",
  REGISTER: "register",
  DASHBOARD: "dashboard",
  CAMERA: "camera",
  UPLOAD: "upload",
  ANALYZING: "analyzing",
  RESULTS: "results",
  SPECIALISTS: "specialists",
  HISTORY: "history",
  EDUCATION: "education",
  PROFILE: "profile",
};

const mockScans = [
  { id: 1, date: "Mar 10, 2026", risk: "low", confidence: 94, region: "Left Arm", thumb: "🟢" },
  { id: 2, date: "Feb 22, 2026", risk: "medium", confidence: 71, region: "Upper Back", thumb: "🟡" },
  { id: 3, date: "Jan 15, 2026", risk: "low", confidence: 88, region: "Right Shoulder", thumb: "🟢" },
];

const mockSpecialists = [
  { id: 1, name: "Dr. Sarah Chen", specialty: "Dermatology & Oncology", rating: 4.9, distance: "0.8 mi", available: true, insurance: ["Blue Cross", "Aetna"] },
  { id: 2, name: "Dr. Marcus Webb", specialty: "Dermatologic Surgery", rating: 4.7, distance: "1.4 mi", available: false, insurance: ["United", "Cigna"] },
  { id: 3, name: "Dr. Priya Nair", specialty: "Melanoma Specialist", rating: 4.8, distance: "2.1 mi", available: true, insurance: ["Medicare", "Blue Cross"] },
];

const articles = [
  { id: 1, title: "ABCDE Rule for Melanoma Detection", category: "Detection", read: "5 min", icon: "🔍" },
  { id: 2, title: "UV Protection: What SPF Really Means", category: "Prevention", read: "4 min", icon: "☀️" },
  { id: 3, title: "When to See a Dermatologist", category: "Care", read: "3 min", icon: "👨‍⚕️" },
  { id: 4, title: "Skin Self-Examination Guide", category: "Detection", read: "7 min", icon: "🪞" },
];

const ANTHROPIC_API_KEY = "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";

export default function DermCure() {
  const [screen, setScreen] = useState(SCREENS.WELCOME);
  const [activeTab, setActiveTab] = useState("home");
  const [analysisStep, setAnalysisStep] = useState(0);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [selectedScan, setSelectedScan] = useState(null);
  const [onboardStep, setOnboardStep] = useState(0);
  const [loginData, setLoginData] = useState({ email: "", password: "" });
  const [notification, setNotification] = useState(null);
  const [uploadedImage, setUploadedImage] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [analysisError, setAnalysisError] = useState(null);
  const fileInputRef = useRef(null);
  const intervalRef = useRef(null);

  const showNotif = (msg, type = "success") => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const runProgressAnimation = (onComplete) => {
    setAnalysisStep(0);
    setAnalysisProgress(0);
    let step = 0;
    let prog = 0;
    intervalRef.current = setInterval(() => {
      prog += 1.2;
      if (prog >= 30 && step === 0) step = 1;
      if (prog >= 65 && step === 1) step = 2;
      if (prog >= 95) {
        clearInterval(intervalRef.current);
        setAnalysisStep(2);
        setAnalysisProgress(95);
        // wait for API to finish
        return;
      }
      setAnalysisProgress(prog);
      setAnalysisStep(step);
    }, 60);
    return () => clearInterval(intervalRef.current);
  };

  const callClaudeVision = async (imageBase64) => {
    const base64Data = imageBase64.includes(",") ? imageBase64.split(",")[1] : imageBase64;
    const mimeType = imageBase64.startsWith("data:image/png") ? "image/png" : "image/jpeg";

    const systemPrompt = `You are a board-certified dermatologist AI assistant with expertise in dermoscopy and melanoma detection. Analyze the provided skin lesion image using the ABCDE criteria (Asymmetry, Border, Color, Diameter, Evolution indicators) and clinical dermoscopic features.

You MUST respond with ONLY a valid JSON object — no markdown, no explanation outside the JSON. Use this exact schema:
{
  "melanoma_risk_percent": <integer 0-100>,
  "benign_probability_percent": <integer 0-100>,
  "confidence_percent": <integer 50-99>,
  "risk_level": <"low" | "medium" | "high">,
  "risk_label": <"LOW RISK" | "MODERATE RISK" | "HIGH RISK">,
  "primary_diagnosis": <string, e.g. "Suspected Melanoma" or "Benign Melanocytic Nevus">,
  "abcde": {
    "asymmetry": <string, 1 sentence>,
    "border": <string, 1 sentence>,
    "color": <string, 1 sentence>,
    "diameter": <string, 1 sentence>,
    "evolution": <string, 1 sentence>
  },
  "key_findings": [<string>, <string>, <string>],
  "assessment": <string, 2-3 sentences clinical summary>,
  "urgency": <"routine" | "soon" | "urgent">,
  "urgency_text": <string, e.g. "See a dermatologist within 2 weeks">
}

Be accurate and clinically honest. If the image shows classic melanoma features (irregular border, multiple colors, asymmetry), melanoma_risk_percent must reflect that — it could be 70-95%. Never underestimate risk.`;

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1000,
        system: systemPrompt,
        messages: [{ role: "user", content: [
          { type: "image", source: { type: "base64", media_type: mimeType, data: base64Data } },
          { type: "text", text: "Analyze this skin lesion image and return your assessment as JSON only." }
        ]}]
      })
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err?.error?.message || `API error ${response.status}`);
    }
    const data = await response.json();
    const text = data.content?.map(b => b.text || "").join("") || "";
    return JSON.parse(text.replace(/```json|```/g, "").trim());
  };

  const startAnalysis = async () => {
    if (!uploadedImage) { showNotif("Please select an image first", "error"); return; }
    setAnalysisError(null);
    setAiResult(null);
    setScreen(SCREENS.ANALYZING);
    runProgressAnimation();
    try {
      const result = await callClaudeVision(uploadedImage);
      clearInterval(intervalRef.current);
      setAnalysisProgress(100);
      setAnalysisStep(3);
      setAiResult(result);
      setTimeout(() => setScreen(SCREENS.RESULTS), 600);
    } catch (err) {
      clearInterval(intervalRef.current);
      setAnalysisError(err.message);
      setScreen(SCREENS.UPLOAD);
      showNotif("Analysis failed: " + (err.message?.slice(0, 60) || "Unknown error"), "error");
    }
  };

  const goTo = (s) => {
    setScreen(s);
    if (s === SCREENS.DASHBOARD) setActiveTab("home");
    if (s === SCREENS.HISTORY) setActiveTab("history");
    if (s === SCREENS.EDUCATION) setActiveTab("learn");
    if (s === SCREENS.PROFILE) setActiveTab("profile");
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    if (tab === "home") setScreen(SCREENS.DASHBOARD);
    if (tab === "scan") setScreen(SCREENS.CAMERA);
    if (tab === "history") setScreen(SCREENS.HISTORY);
    if (tab === "learn") setScreen(SCREENS.EDUCATION);
    if (tab === "profile") setScreen(SCREENS.PROFILE);
  };

  const onboardSlides = [
    { icon: "🔬", title: "AI-Powered Detection", desc: "Advanced machine learning analyzes your skin for early signs of melanoma with clinical-grade accuracy." },
    { icon: "📸", title: "Quick & Easy Scan", desc: "Simply capture or upload a photo of any concerning skin area and receive results in seconds." },
    { icon: "🏥", title: "Connect with Experts", desc: "Find verified dermatologists near you and share your results directly with your care team." },
  ];

  const riskColor = (risk) => risk === "high" ? "#E91E63" : risk === "medium" ? "#FF9800" : "#4CAF50";
  const riskBg = (risk) => risk === "high" ? "#FCE4EC" : risk === "medium" ? "#FFF3E0" : "#E8F5E9";

  const analysisSteps = ["Preprocessing image", "Running AI model", "Generating insights", "Complete"];

  const showTabs = [SCREENS.DASHBOARD, SCREENS.CAMERA, SCREENS.HISTORY, SCREENS.EDUCATION, SCREENS.PROFILE, SCREENS.SPECIALISTS].includes(screen);
  const showHeader = ![SCREENS.WELCOME, SCREENS.LOGIN, SCREENS.REGISTER, SCREENS.ANALYZING].includes(screen);

  return (
    <div style={{ fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif", background: "#FDF6F9", minHeight: "100vh", maxWidth: 430, margin: "0 auto", position: "relative", overflow: "hidden", boxShadow: "0 0 60px rgba(233,30,99,0.08)" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400&family=Playfair+Display:wght@600;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { display: none; }
        @keyframes fadeUp { from { opacity:0; transform:translateY(20px); } to { opacity:1; transform:translateY(0); } }
        @keyframes pulse { 0%,100% { transform:scale(1); opacity:0.8; } 50% { transform:scale(1.12); opacity:1; } }
        @keyframes spin { from { transform:rotate(0deg); } to { transform:rotate(360deg); } }
        @keyframes slideIn { from { transform:translateX(30px); opacity:0; } to { transform:translateX(0); opacity:1; } }
        @keyframes shimmer { 0% { background-position: -200px 0; } 100% { background-position: 200px 0; } }
        @keyframes ripple { 0% { transform:scale(0.8); opacity:1; } 100% { transform:scale(2.4); opacity:0; } }
        .anim-fade { animation: fadeUp 0.5s ease forwards; }
        .anim-slide { animation: slideIn 0.4s ease forwards; }
        .btn-primary { background: linear-gradient(135deg, #E91E63, #C2185B); color: white; border: none; border-radius: 16px; padding: 16px 28px; font-size: 16px; font-weight: 600; cursor: pointer; width: 100%; letter-spacing: 0.3px; box-shadow: 0 4px 20px rgba(233,30,99,0.35); transition: all 0.2s; font-family: inherit; }
        .btn-primary:hover { transform: translateY(-2px); box-shadow: 0 8px 28px rgba(233,30,99,0.45); }
        .btn-primary:active { transform: translateY(0); }
        .btn-ghost { background: transparent; border: 1.5px solid #E91E63; color: #E91E63; border-radius: 16px; padding: 14px 28px; font-size: 15px; font-weight: 600; cursor: pointer; width: 100%; letter-spacing: 0.3px; transition: all 0.2s; font-family: inherit; }
        .btn-ghost:hover { background: #FCE4EC; }
        .input-field { width: 100%; padding: 14px 18px; border: 1.5px solid #F0D6E4; border-radius: 14px; font-size: 15px; background: white; color: #333; outline: none; transition: all 0.2s; font-family: inherit; }
        .input-field:focus { border-color: #E91E63; box-shadow: 0 0 0 3px rgba(233,30,99,0.1); }
        .card { background: white; border-radius: 20px; padding: 20px; box-shadow: 0 2px 16px rgba(233,30,99,0.06); }
        .tab-btn { background: none; border: none; display: flex; flex-direction: column; align-items: center; gap: 4px; cursor: pointer; padding: 8px 16px; transition: all 0.2s; font-family: inherit; }
        .notif { position: fixed; top: 20px; left: 50%; transform: translateX(-50%); background: #333; color: white; padding: 12px 24px; border-radius: 12px; font-size: 14px; font-weight: 500; z-index: 9999; white-space: nowrap; }
        .risk-badge { display: inline-flex; align-items: center; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase; }
        .specialist-card { background: white; border-radius: 18px; padding: 18px; box-shadow: 0 2px 16px rgba(0,0,0,0.06); margin-bottom: 12px; }
        .section-title { font-family: 'Playfair Display', serif; font-size: 22px; color: #1a1a2e; font-weight: 700; }
      `}</style>

      {/* Notification */}
      {notification && (
        <div className="notif" style={{ background: notification.type === "error" ? "#E91E63" : "#333" }}>
          {notification.msg}
        </div>
      )}

      {/* ── WELCOME ── */}
      {screen === SCREENS.WELCOME && (
        <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", padding: "0 0 40px" }}>
          <div style={{ background: "linear-gradient(160deg, #FCE4EC 0%, #F8BBD9 40%, #FDF6F9 100%)", padding: "60px 32px 40px", textAlign: "center", position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: -40, right: -40, width: 200, height: 200, borderRadius: "50%", background: "rgba(233,30,99,0.06)" }} />
            <div style={{ position: "absolute", bottom: 20, left: -30, width: 120, height: 120, borderRadius: "50%", background: "rgba(233,30,99,0.04)" }} />
            <div style={{ width: 80, height: 80, background: "linear-gradient(135deg, #E91E63, #C2185B)", borderRadius: 24, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px", fontSize: 36, boxShadow: "0 8px 32px rgba(233,30,99,0.4)" }}>
              🔬
            </div>
            <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 36, fontWeight: 700, color: "#1a1a2e", lineHeight: 1.2, marginBottom: 10 }}>
              Derm<span style={{ color: "#E91E63" }}>Cure</span>
            </h1>
            <p style={{ color: "#666", fontSize: 15, lineHeight: 1.6 }}>AI-powered early skin cancer<br />detection in your pocket</p>
          </div>

          <div style={{ padding: "32px 24px 0", flex: 1 }}>
            {/* Onboard cards */}
            <div style={{ overflow: "hidden", marginBottom: 24 }}>
              <div className="card anim-slide" style={{ background: "linear-gradient(135deg, white, #FFF5F8)", border: "1px solid #FCE4EC" }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>{onboardSlides[onboardStep].icon}</div>
                <h3 style={{ fontSize: 18, fontWeight: 700, color: "#1a1a2e", marginBottom: 8 }}>{onboardSlides[onboardStep].title}</h3>
                <p style={{ color: "#888", fontSize: 14, lineHeight: 1.6 }}>{onboardSlides[onboardStep].desc}</p>
              </div>
            </div>

            {/* Dots */}
            <div style={{ display: "flex", gap: 8, justifyContent: "center", marginBottom: 32 }}>
              {onboardSlides.map((_, i) => (
                <div key={i} onClick={() => setOnboardStep(i)} style={{ width: i === onboardStep ? 24 : 8, height: 8, borderRadius: 4, background: i === onboardStep ? "#E91E63" : "#F8BBD9", cursor: "pointer", transition: "all 0.3s" }} />
              ))}
            </div>

            {onboardStep < 2 ? (
              <div style={{ display: "flex", gap: 12 }}>
                <button className="btn-ghost" onClick={() => { setOnboardStep(2); }} style={{ flex: 1 }}>Skip</button>
                <button className="btn-primary" onClick={() => setOnboardStep(s => s + 1)} style={{ flex: 2 }}>Next →</button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <button className="btn-primary" onClick={() => goTo(SCREENS.REGISTER)}>Get Started Free</button>
                <button className="btn-ghost" onClick={() => goTo(SCREENS.LOGIN)}>I already have an account</button>
              </div>
            )}

            <p style={{ textAlign: "center", marginTop: 20, fontSize: 12, color: "#aaa", lineHeight: 1.5 }}>
              ⚕️ For screening purposes only. Not a medical diagnosis.<br />Always consult a licensed dermatologist.
            </p>
          </div>
        </div>
      )}

      {/* ── LOGIN ── */}
      {screen === SCREENS.LOGIN && (
        <div style={{ minHeight: "100vh", padding: "60px 24px 40px" }} className="anim-fade">
          <button onClick={() => goTo(SCREENS.WELCOME)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 24, marginBottom: 32 }}>←</button>
          <h2 className="section-title" style={{ marginBottom: 8 }}>Welcome back</h2>
          <p style={{ color: "#888", fontSize: 15, marginBottom: 32 }}>Sign in to your DermCure account</p>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <label style={{ fontSize: 13, fontWeight: 600, color: "#555", marginBottom: 6, display: "block" }}>Email address</label>
              <input className="input-field" type="email" placeholder="you@example.com" value={loginData.email} onChange={e => setLoginData(d => ({ ...d, email: e.target.value }))} />
            </div>
            <div>
              <label style={{ fontSize: 13, fontWeight: 600, color: "#555", marginBottom: 6, display: "block" }}>Password</label>
              <input className="input-field" type="password" placeholder="••••••••" value={loginData.password} onChange={e => setLoginData(d => ({ ...d, password: e.target.value }))} />
            </div>
            <p style={{ textAlign: "right", fontSize: 13, color: "#E91E63", cursor: "pointer", fontWeight: 600 }}>Forgot password?</p>
            <button className="btn-primary" style={{ marginTop: 8 }} onClick={() => { showNotif("Signed in successfully ✓"); goTo(SCREENS.DASHBOARD); }}>Sign In</button>
          </div>

          <div style={{ display: "flex", alignItems: "center", margin: "28px 0", gap: 12 }}>
            <div style={{ flex: 1, height: 1, background: "#F0D6E4" }} />
            <span style={{ fontSize: 13, color: "#bbb" }}>or continue with</span>
            <div style={{ flex: 1, height: 1, background: "#F0D6E4" }} />
          </div>

          <div style={{ display: "flex", gap: 12 }}>
            {["🟦 Google", "⬛ Apple"].map(s => (
              <button key={s} onClick={() => { showNotif("Signed in successfully ✓"); goTo(SCREENS.DASHBOARD); }} style={{ flex: 1, padding: "14px", border: "1.5px solid #F0D6E4", borderRadius: 14, background: "white", fontSize: 14, fontWeight: 600, cursor: "pointer", color: "#333", fontFamily: "inherit" }}>{s}</button>
            ))}
          </div>

          <p style={{ textAlign: "center", marginTop: 32, fontSize: 14, color: "#888" }}>
            Don't have an account? <span style={{ color: "#E91E63", fontWeight: 700, cursor: "pointer" }} onClick={() => goTo(SCREENS.REGISTER)}>Sign up</span>
          </p>
        </div>
      )}

      {/* ── REGISTER ── */}
      {screen === SCREENS.REGISTER && (
        <div style={{ minHeight: "100vh", padding: "60px 24px 40px" }} className="anim-fade">
          <button onClick={() => goTo(SCREENS.WELCOME)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 24, marginBottom: 32 }}>←</button>
          <h2 className="section-title" style={{ marginBottom: 8 }}>Create account</h2>
          <p style={{ color: "#888", fontSize: 15, marginBottom: 32 }}>Start protecting your skin health today</p>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {[["Full name", "Jane Smith", "text"], ["Email address", "you@example.com", "email"], ["Password", "Min 8 characters", "password"]].map(([label, ph, type]) => (
              <div key={label}>
                <label style={{ fontSize: 13, fontWeight: 600, color: "#555", marginBottom: 6, display: "block" }}>{label}</label>
                <input className="input-field" type={type} placeholder={ph} />
              </div>
            ))}
            <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginTop: 4 }}>
              <input type="checkbox" style={{ marginTop: 3, accentColor: "#E91E63" }} defaultChecked />
              <p style={{ fontSize: 13, color: "#888", lineHeight: 1.5 }}>I agree to the <span style={{ color: "#E91E63" }}>Terms of Service</span> and <span style={{ color: "#E91E63" }}>Privacy Policy</span></p>
            </div>
            <button className="btn-primary" style={{ marginTop: 8 }} onClick={() => { showNotif("Account created! Welcome 🎉"); goTo(SCREENS.DASHBOARD); }}>Create Account</button>
          </div>

          <p style={{ textAlign: "center", marginTop: 28, fontSize: 14, color: "#888" }}>
            Already have an account? <span style={{ color: "#E91E63", fontWeight: 700, cursor: "pointer" }} onClick={() => goTo(SCREENS.LOGIN)}>Sign in</span>
          </p>
        </div>
      )}

      {/* ── HEADER ── */}
      {showHeader && screen !== SCREENS.WELCOME && (
        <div style={{ background: "white", padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", boxShadow: "0 1px 12px rgba(233,30,99,0.08)", position: "sticky", top: 0, zIndex: 100 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {![SCREENS.DASHBOARD, SCREENS.HISTORY, SCREENS.EDUCATION, SCREENS.PROFILE, SCREENS.SPECIALISTS].includes(screen) && (
              <button onClick={() => setScreen(SCREENS.DASHBOARD)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 20, marginRight: 4 }}>←</button>
            )}
            <div style={{ width: 32, height: 32, background: "linear-gradient(135deg, #E91E63, #C2185B)", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>🔬</div>
            <span style={{ fontFamily: "'Playfair Display', serif", fontWeight: 700, fontSize: 18, color: "#1a1a2e" }}>Derm<span style={{ color: "#E91E63" }}>Cure</span></span>
          </div>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: "linear-gradient(135deg, #FCE4EC, #F8BBD9)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: 18 }} onClick={() => goTo(SCREENS.PROFILE)}>👤</div>
        </div>
      )}

      {/* ── DASHBOARD ── */}
      {screen === SCREENS.DASHBOARD && (
        <div style={{ padding: "24px 20px 100px" }} className="anim-fade">
          <div style={{ marginBottom: 24 }}>
            <h2 style={{ fontSize: 13, color: "#aaa", fontWeight: 500, marginBottom: 4 }}>GOOD MORNING</h2>
            <h1 className="section-title">Jane ✨</h1>
          </div>

          {/* Scan CTA */}
          <div style={{ background: "linear-gradient(135deg, #E91E63, #AD1457)", borderRadius: 24, padding: "28px 24px", marginBottom: 20, position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: -20, right: -20, width: 120, height: 120, borderRadius: "50%", background: "rgba(255,255,255,0.08)" }} />
            <div style={{ position: "absolute", bottom: -30, right: 20, width: 80, height: 80, borderRadius: "50%", background: "rgba(255,255,255,0.06)" }} />
            <p style={{ color: "rgba(255,255,255,0.8)", fontSize: 13, marginBottom: 6, fontWeight: 500 }}>Ready for your check?</p>
            <h3 style={{ color: "white", fontSize: 22, fontWeight: 700, marginBottom: 20 }}>Scan a skin area now</h3>
            <div style={{ display: "flex", gap: 10 }}>
              <button onClick={() => goTo(SCREENS.CAMERA)} style={{ background: "white", color: "#E91E63", border: "none", borderRadius: 14, padding: "12px 20px", fontWeight: 700, cursor: "pointer", fontSize: 14, display: "flex", alignItems: "center", gap: 6, fontFamily: "inherit" }}>📸 Camera</button>
              <button onClick={() => goTo(SCREENS.UPLOAD)} style={{ background: "rgba(255,255,255,0.2)", color: "white", border: "1.5px solid rgba(255,255,255,0.4)", borderRadius: 14, padding: "12px 20px", fontWeight: 700, cursor: "pointer", fontSize: 14, display: "flex", alignItems: "center", gap: 6, fontFamily: "inherit" }}>📁 Upload</button>
            </div>
          </div>

          {/* Stats */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
            {[["Total Scans", "12", "📊"], ["Last Check", "2 days ago", "📅"]].map(([label, val, icon]) => (
              <div key={label} className="card">
                <div style={{ fontSize: 24, marginBottom: 8 }}>{icon}</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: "#1a1a2e" }}>{val}</div>
                <div style={{ fontSize: 12, color: "#aaa", fontWeight: 500 }}>{label}</div>
              </div>
            ))}
          </div>

          {/* Recent Scans */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ fontWeight: 700, fontSize: 16, color: "#1a1a2e" }}>Recent Scans</h3>
              <span style={{ color: "#E91E63", fontSize: 13, fontWeight: 600, cursor: "pointer" }} onClick={() => goTo(SCREENS.HISTORY)}>View all →</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {mockScans.slice(0, 2).map(scan => (
                <div key={scan.id} className="card" style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 18px", cursor: "pointer" }} onClick={() => { setSelectedScan(scan); goTo(SCREENS.RESULTS); }}>
                  <div style={{ width: 48, height: 48, borderRadius: 14, background: riskBg(scan.risk), display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22 }}>{scan.thumb}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: "#1a1a2e" }}>{scan.region}</div>
                    <div style={{ fontSize: 12, color: "#aaa", marginTop: 2 }}>{scan.date}</div>
                  </div>
                  <span className="risk-badge" style={{ background: riskBg(scan.risk), color: riskColor(scan.risk) }}>{scan.risk}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Tip Card */}
          <div className="card" style={{ background: "linear-gradient(135deg, #FFF5F8, #FCE4EC)", border: "1px solid #F8BBD9" }}>
            <div style={{ display: "flex", gap: 12 }}>
              <span style={{ fontSize: 28 }}>💡</span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: "#1a1a2e", marginBottom: 4 }}>Did you know?</div>
                <p style={{ fontSize: 13, color: "#666", lineHeight: 1.5 }}>Melanoma detected early has a 99% survival rate. Monthly self-checks can make a real difference.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── CAMERA ── */}
      {screen === SCREENS.CAMERA && (
        <div style={{ minHeight: "calc(100vh - 60px)", display: "flex", flexDirection: "column", padding: "24px 20px 100px" }} className="anim-fade">
          {/* Hidden camera input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: "none" }}
            onChange={e => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = ev => { setUploadedImage(ev.target.result); startAnalysis(); };
              reader.readAsDataURL(file);
            }}
          />

          <h2 className="section-title" style={{ marginBottom: 6 }}>Capture Skin Area</h2>
          <p style={{ color: "#888", fontSize: 14, marginBottom: 24 }}>Position the lesion within the frame</p>

          {/* Camera viewfinder */}
          <div style={{ background: "#1a1a2e", borderRadius: 24, aspectRatio: "4/3", position: "relative", overflow: "hidden", marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ color: "rgba(255,255,255,0.15)", fontSize: 80 }}>📷</div>
            {/* Grid overlay */}
            {[33, 66].map(p => (
              <div key={p}>
                <div style={{ position: "absolute", top: 0, bottom: 0, left: `${p}%`, width: 1, background: "rgba(255,255,255,0.15)" }} />
                <div style={{ position: "absolute", left: 0, right: 0, top: `${p}%`, height: 1, background: "rgba(255,255,255,0.15)" }} />
              </div>
            ))}
            {/* Corner markers */}
            {[[0,0], [0,1], [1,0], [1,1]].map(([x,y], i) => (
              <div key={i} style={{ position: "absolute", [x?'bottom':'top']: 20, [y?'right':'left']: 20, width: 28, height: 28, borderTop: x ? "none" : "3px solid #E91E63", borderBottom: x ? "3px solid #E91E63" : "none", borderLeft: y ? "none" : "3px solid #E91E63", borderRight: y ? "3px solid #E91E63" : "none" }} />
            ))}
            {/* Controls */}
            <div style={{ position: "absolute", top: 16, right: 16, display: "flex", gap: 10 }}>
              {["⚡", "🔄"].map(icon => (
                <div key={icon} style={{ width: 40, height: 40, borderRadius: 12, background: "rgba(255,255,255,0.15)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: 18 }}>{icon}</div>
              ))}
            </div>
            <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, padding: "10px 16px", background: "rgba(0,0,0,0.4)", textAlign: "center" }}>
              <p style={{ color: "rgba(255,255,255,0.7)", fontSize: 12 }}>On mobile, this will open your camera directly</p>
            </div>
          </div>

          <p style={{ textAlign: "center", color: "#888", fontSize: 13, marginBottom: 24 }}>📏 Hold 4–6 inches away for best results</p>

          <button className="btn-primary" onClick={() => fileInputRef.current?.click()}>
            📸 Open Camera
          </button>
          <button onClick={() => goTo(SCREENS.UPLOAD)} style={{ background: "none", border: "none", color: "#E91E63", fontWeight: 600, fontSize: 14, cursor: "pointer", marginTop: 16, fontFamily: "inherit" }}>
            Or upload from gallery →
          </button>
        </div>
      )}

      {/* ── UPLOAD ── */}
      {screen === SCREENS.UPLOAD && (
        <div style={{ minHeight: "calc(100vh - 60px)", padding: "24px 20px 100px" }} className="anim-fade">
          <h2 className="section-title" style={{ marginBottom: 6 }}>Upload Photo</h2>
          <p style={{ color: "#888", fontSize: 14, marginBottom: 24 }}>Select an image of the skin area to analyze</p>

          {/* Hidden real file input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            style={{ display: "none" }}
            onChange={e => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > 10 * 1024 * 1024) { showNotif("File too large. Max 10MB.", "error"); return; }
              const reader = new FileReader();
              reader.onload = ev => setUploadedImage(ev.target.result);
              reader.readAsDataURL(file);
            }}
          />

          {/* Drop zone — shows preview when image is selected */}
          {!uploadedImage ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={e => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={e => {
                e.preventDefault(); setDragOver(false);
                const file = e.dataTransfer.files?.[0];
                if (!file || !file.type.startsWith("image/")) { showNotif("Please drop an image file.", "error"); return; }
                const reader = new FileReader();
                reader.onload = ev => setUploadedImage(ev.target.result);
                reader.readAsDataURL(file);
              }}
              style={{ border: `2px dashed ${dragOver ? "#E91E63" : "#F8BBD9"}`, borderRadius: 24, padding: "52px 24px", textAlign: "center", background: dragOver ? "#FCE4EC" : "#FFF5F8", marginBottom: 20, cursor: "pointer", transition: "all 0.2s" }}
            >
              <div style={{ fontSize: 56, marginBottom: 16 }}>🖼️</div>
              <h3 style={{ fontWeight: 700, fontSize: 16, color: "#1a1a2e", marginBottom: 8 }}>Tap to browse your photos</h3>
              <p style={{ fontSize: 13, color: "#aaa" }}>or drag & drop here</p>
              <p style={{ fontSize: 12, color: "#ccc", marginTop: 8 }}>JPEG, PNG, WebP • Max 10MB</p>
            </div>
          ) : (
            /* Image preview once selected */
            <div style={{ marginBottom: 20 }}>
              <div style={{ borderRadius: 24, overflow: "hidden", position: "relative", border: "2.5px solid #E91E63" }}>
                <img src={uploadedImage} alt="Selected skin area" style={{ width: "100%", display: "block", maxHeight: 300, objectFit: "cover" }} />
                <button
                  onClick={() => { setUploadedImage(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}
                  style={{ position: "absolute", top: 12, right: 12, width: 36, height: 36, borderRadius: "50%", background: "rgba(0,0,0,0.55)", border: "none", color: "white", fontSize: 18, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                >✕</button>
                <div style={{ position: "absolute", bottom: 12, left: 12, background: "#E91E63", color: "white", borderRadius: 12, padding: "4px 12px", fontSize: 12, fontWeight: 700 }}>✓ Image selected</div>
              </div>
              <p style={{ fontSize: 13, color: "#888", marginTop: 10, textAlign: "center" }}>Looking good! Tap below to analyze.</p>
            </div>
          )}

          {!uploadedImage && (
            <p style={{ textAlign: "center", fontSize: 13, color: "#bbb", marginBottom: 20 }}>— or choose a sample image below —</p>
          )}

          {/* Sample swatches (demo only when no image picked) */}
          {!uploadedImage && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 24 }}>
              {[
                { bg: "#C8A882", label: "Mole" },
                { bg: "#D4937A", label: "Spot" },
                { bg: "#8B6F5E", label: "Lesion" },
                { bg: "#E8C4A0", label: "Patch" },
                { bg: "#B8956A", label: "Mark" },
                { bg: "#A07850", label: "Growth" },
              ].map((swatch, i) => (
                <div
                  key={i}
                  onClick={() => {
                    // Generate a canvas-based placeholder that looks like a skin texture
                    const canvas = document.createElement("canvas");
                    canvas.width = 300; canvas.height = 300;
                    const ctx = canvas.getContext("2d");
                    const grad = ctx.createRadialGradient(150, 150, 20, 150, 150, 140);
                    grad.addColorStop(0, swatch.bg);
                    grad.addColorStop(0.6, swatch.bg + "cc");
                    grad.addColorStop(1, "#F5E0D0");
                    ctx.fillStyle = grad;
                    ctx.beginPath(); ctx.arc(150, 150, 140, 0, Math.PI * 2); ctx.fill();
                    // Add some texture dots
                    for (let j = 0; j < 30; j++) {
                      ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
                      ctx.beginPath();
                      ctx.arc(80 + Math.random() * 140, 80 + Math.random() * 140, Math.random() * 4 + 1, 0, Math.PI * 2);
                      ctx.fill();
                    }
                    setUploadedImage(canvas.toDataURL());
                  }}
                  style={{ aspectRatio: "1", borderRadius: 14, background: swatch.bg, cursor: "pointer", border: "2.5px solid transparent", display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 8, transition: "border-color 0.2s", boxShadow: "0 2px 8px rgba(0,0,0,0.1)" }}
                >
                  <span style={{ fontSize: 10, color: "rgba(255,255,255,0.85)", fontWeight: 700, background: "rgba(0,0,0,0.25)", borderRadius: 6, padding: "2px 7px" }}>{swatch.label}</span>
                </div>
              ))}
            </div>
          )}

          <button
            className="btn-primary"
            disabled={!uploadedImage}
            onClick={() => uploadedImage && startAnalysis()}
            style={{ opacity: uploadedImage ? 1 : 0.45, cursor: uploadedImage ? "pointer" : "not-allowed" }}
          >
            {uploadedImage ? "🔬 Analyze This Photo" : "Select a photo first"}
          </button>

          {uploadedImage && (
            <button onClick={() => { setUploadedImage(null); if (fileInputRef.current) fileInputRef.current.value = ""; }} style={{ background: "none", border: "none", color: "#aaa", fontSize: 13, cursor: "pointer", marginTop: 12, width: "100%", fontFamily: "inherit" }}>
              Choose a different photo
            </button>
          )}
        </div>
      )}

      {/* ── ANALYZING ── */}
      {screen === SCREENS.ANALYZING && (
        <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 32px", background: "linear-gradient(160deg, #FCE4EC 0%, #FDF6F9 60%)" }}>
          <div style={{ width: 100, height: 100, borderRadius: "50%", background: "white", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 32, boxShadow: "0 8px 40px rgba(233,30,99,0.2)", position: "relative" }}>
            <div style={{ position: "absolute", width: "100%", height: "100%", borderRadius: "50%", border: "3px solid transparent", borderTopColor: "#E91E63", animation: "spin 1s linear infinite" }} />
            <span style={{ fontSize: 40 }}>🔬</span>
          </div>

          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 24, fontWeight: 700, color: "#1a1a2e", marginBottom: 8, textAlign: "center" }}>Analyzing your scan</h2>
          <p style={{ color: "#888", fontSize: 15, marginBottom: 36, textAlign: "center" }}>Our AI is examining your image with clinical precision</p>

          {/* Progress bar */}
          <div style={{ width: "100%", background: "#F0D6E4", borderRadius: 12, height: 8, marginBottom: 24, overflow: "hidden" }}>
            <div style={{ height: "100%", background: "linear-gradient(90deg, #E91E63, #F06292)", borderRadius: 12, width: `${analysisProgress}%`, transition: "width 0.1s ease" }} />
          </div>

          {/* Steps */}
          <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 12 }}>
            {analysisSteps.map((step, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, opacity: i > analysisStep ? 0.3 : 1, transition: "opacity 0.3s" }}>
                <div style={{ width: 28, height: 28, borderRadius: "50%", background: i < analysisStep ? "#E91E63" : i === analysisStep ? "#F8BBD9" : "#F0D6E4", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, flexShrink: 0 }}>
                  {i < analysisStep ? "✓" : i + 1}
                </div>
                <span style={{ fontSize: 14, fontWeight: i === analysisStep ? 600 : 400, color: i === analysisStep ? "#E91E63" : "#666" }}>{step}</span>
                {i === analysisStep && <div style={{ marginLeft: "auto", fontSize: 12, color: "#E91E63" }}>●</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── RESULTS ── */}
      {screen === SCREENS.RESULTS && (() => {
        const r = aiResult;
        const riskColor_ = !r ? "#888" : r.risk_level === "high" ? "#E91E63" : r.risk_level === "medium" ? "#FF9800" : "#4CAF50";
        const riskBg_ = !r ? "#F5F5F5" : r.risk_level === "high" ? "#FCE4EC" : r.risk_level === "medium" ? "#FFF3E0" : "#E8F5E9";
        const riskBorder = !r ? "#E0E0E0" : r.risk_level === "high" ? "#F48FB1" : r.risk_level === "medium" ? "#FFCC80" : "#A5D6A7";
        const urgencyColor = !r ? "#888" : r.urgency === "urgent" ? "#E91E63" : r.urgency === "soon" ? "#FF9800" : "#4CAF50";
        const urgencyBg = !r ? "#F5F5F5" : r.urgency === "urgent" ? "#FCE4EC" : r.urgency === "soon" ? "#FFF3E0" : "#E8F5E9";
        return (
          <div style={{ padding: "24px 20px 120px" }} className="anim-fade">
            <h2 className="section-title" style={{ marginBottom: 4 }}>Scan Results</h2>
            <p style={{ color: "#aaa", fontSize: 13, marginBottom: 24 }}>
              {new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })} · AI Analysis
            </p>

            {/* Image */}
            <div style={{ borderRadius: 24, aspectRatio: "4/3", position: "relative", overflow: "hidden", marginBottom: 20, background: "#1a1a2e" }}>
              {uploadedImage
                ? <img src={uploadedImage} alt="Analyzed" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}><span style={{ fontSize: 80, opacity: 0.2 }}>🔬</span></div>
              }
              <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(0,0,0,0.4) 0%, transparent 35%, transparent 55%, rgba(0,0,0,0.5) 100%)" }} />
              <div style={{ position: "absolute", top: 16, left: 16 }}>
                <span style={{ background: riskColor_, color: "white", borderRadius: 20, padding: "7px 16px", fontSize: 13, fontWeight: 800, boxShadow: "0 2px 12px rgba(0,0,0,0.25)", letterSpacing: 0.5 }}>
                  {r?.risk_label || "—"}
                </span>
              </div>
              {r && (
                <div style={{ position: "absolute", bottom: 16, right: 16, background: "rgba(255,255,255,0.94)", borderRadius: 14, padding: "10px 16px", display: "flex", gap: 8, alignItems: "center", backdropFilter: "blur(10px)" }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#555" }}>Confidence</span>
                  <span style={{ fontSize: 20, fontWeight: 900, color: riskColor_ }}>{r.confidence_percent}%</span>
                </div>
              )}
            </div>

            {/* Primary diagnosis */}
            {r && (
              <div style={{ background: riskBg_, border: `1.5px solid ${riskBorder}`, borderRadius: 18, padding: "16px 20px", marginBottom: 16, display: "flex", alignItems: "center", gap: 14 }}>
                <span style={{ fontSize: 28 }}>{r.risk_level === "high" ? "⚠️" : r.risk_level === "medium" ? "🔶" : "✅"}</span>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 15, color: "#1a1a2e" }}>{r.primary_diagnosis}</div>
                  <div style={{ fontSize: 13, color: "#666", marginTop: 3 }}>{r.assessment?.split(".")[0]}.</div>
                </div>
              </div>
            )}

            {/* Metrics */}
            {r && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 16 }}>
                {[
                  ["Melanoma Risk", `${r.melanoma_risk_percent}%`, r.melanoma_risk_percent > 50 ? "#E91E63" : r.melanoma_risk_percent > 25 ? "#FF9800" : "#4CAF50"],
                  ["Benign Prob.", `${r.benign_probability_percent}%`, "#2196F3"],
                  ["Confidence", `${r.confidence_percent}%`, "#9C27B0"]
                ].map(([label, val, color]) => (
                  <div key={label} className="card" style={{ textAlign: "center", padding: "16px 10px" }}>
                    <div style={{ fontSize: 22, fontWeight: 900, color }}>{val}</div>
                    <div style={{ fontSize: 11, color: "#aaa", marginTop: 4, lineHeight: 1.3 }}>{label}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Urgency */}
            {r && (
              <div style={{ background: urgencyBg, borderRadius: 14, padding: "12px 18px", marginBottom: 16, display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 18 }}>{r.urgency === "urgent" ? "🚨" : r.urgency === "soon" ? "⏰" : "📅"}</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: urgencyColor }}>{r.urgency_text}</span>
              </div>
            )}

            {/* ABCDE */}
            {r?.abcde && (
              <div className="card" style={{ marginBottom: 16 }}>
                <h4 style={{ fontWeight: 800, fontSize: 14, color: "#1a1a2e", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ background: "#FCE4EC", borderRadius: 8, padding: "3px 10px", color: "#E91E63", fontSize: 13 }}>ABCDE</span> Criteria
                </h4>
                {Object.entries(r.abcde).map(([key, val]) => (
                  <div key={key} style={{ display: "flex", gap: 12, marginBottom: 10, alignItems: "flex-start" }}>
                    <span style={{ width: 28, height: 28, borderRadius: 8, background: "linear-gradient(135deg, #E91E63, #C2185B)", color: "white", fontWeight: 900, fontSize: 13, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{key[0].toUpperCase()}</span>
                    <span style={{ fontSize: 13, color: "#555", lineHeight: 1.6, paddingTop: 5 }}><strong style={{ color: "#333", textTransform: "capitalize" }}>{key}:</strong> {val}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Key findings */}
            {r?.key_findings?.length > 0 && (
              <div className="card" style={{ marginBottom: 16 }}>
                <h4 style={{ fontWeight: 800, fontSize: 14, color: "#1a1a2e", marginBottom: 12 }}>🔍 Key Findings</h4>
                {r.key_findings.map((f, i) => (
                  <div key={i} style={{ display: "flex", gap: 10, marginBottom: 8 }}>
                    <span style={{ color: riskColor_, fontWeight: 900 }}>•</span>
                    <span style={{ fontSize: 13, color: "#555", lineHeight: 1.5 }}>{f}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Full assessment */}
            {r?.assessment && (
              <div className="card" style={{ marginBottom: 16, background: r.risk_level === "high" ? "#FFF5F8" : "#F8FFF8", border: `1px solid ${riskBorder}` }}>
                <h4 style={{ fontWeight: 800, fontSize: 14, color: "#1a1a2e", marginBottom: 10 }}>🤖 AI Clinical Assessment</h4>
                <p style={{ fontSize: 14, color: "#555", lineHeight: 1.7 }}>{r.assessment}</p>
              </div>
            )}

            <div className="card" style={{ background: "#FFF8E1", border: "1px solid #FFE082", marginBottom: 20 }}>
              <p style={{ fontSize: 12, color: "#666", lineHeight: 1.5 }}>⚕️ <strong>Medical Disclaimer:</strong> This AI screening tool does not constitute a medical diagnosis. Always consult a licensed dermatologist for proper evaluation and treatment.</p>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button className="btn-primary" onClick={() => goTo(SCREENS.SPECIALISTS)}>🏥 Find Nearby Specialists</button>
              <div style={{ display: "flex", gap: 10 }}>
                <button className="btn-ghost" style={{ flex: 1 }} onClick={() => showNotif("Saved to history ✓")}>💾 Save</button>
                <button className="btn-ghost" style={{ flex: 1 }} onClick={() => showNotif("Copied share link ✓")}>📤 Share</button>
              </div>
              <button style={{ background: "none", border: "none", color: "#888", fontSize: 14, cursor: "pointer", padding: "12px", fontFamily: "inherit" }}
                onClick={() => { setUploadedImage(null); setAiResult(null); if (fileInputRef.current) fileInputRef.current.value = ""; goTo(SCREENS.UPLOAD); }}>
                Scan another area →
              </button>
            </div>
          </div>
        );
      })()}

      {/* ── SPECIALISTS ── */}
      {screen === SCREENS.SPECIALISTS && (
        <div style={{ padding: "24px 20px 100px" }} className="anim-fade">
          <h2 className="section-title" style={{ marginBottom: 4 }}>Nearby Specialists</h2>
          <p style={{ color: "#888", fontSize: 14, marginBottom: 20 }}>📍 Within 5 miles of your location</p>

          {/* Map placeholder */}
          <div style={{ background: "linear-gradient(135deg, #E8F5E9, #F3E5F5)", borderRadius: 20, height: 160, marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden" }}>
            <div style={{ fontSize: 48, opacity: 0.4 }}>🗺️</div>
            {mockSpecialists.map((s, i) => (
              <div key={s.id} style={{ position: "absolute", top: `${30 + i * 28}%`, left: `${20 + i * 25}%`, background: "#E91E63", borderRadius: "50% 50% 50% 0", width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, color: "white", boxShadow: "0 2px 8px rgba(0,0,0,0.2)", transform: "rotate(-45deg)" }}>
                <span style={{ transform: "rotate(45deg)" }}>🏥</span>
              </div>
            ))}
          </div>

          {/* Filter */}
          <div style={{ display: "flex", gap: 8, marginBottom: 20, overflowX: "auto", paddingBottom: 4 }}>
            {["All", "Available Now", "Top Rated", "Nearest"].map((f, i) => (
              <span key={f} style={{ whiteSpace: "nowrap", padding: "8px 16px", borderRadius: 20, background: i === 0 ? "#E91E63" : "white", color: i === 0 ? "white" : "#666", fontSize: 13, fontWeight: 600, cursor: "pointer", border: "1.5px solid", borderColor: i === 0 ? "#E91E63" : "#F0D6E4" }}>{f}</span>
            ))}
          </div>

          {mockSpecialists.map(spec => (
            <div key={spec.id} className="specialist-card">
              <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
                <div style={{ width: 52, height: 52, borderRadius: 16, background: "linear-gradient(135deg, #FCE4EC, #F8BBD9)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, flexShrink: 0 }}>👨‍⚕️</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <h4 style={{ fontWeight: 700, fontSize: 15, color: "#1a1a2e" }}>{spec.name}</h4>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "#FF9800" }}>⭐ {spec.rating}</span>
                  </div>
                  <p style={{ fontSize: 13, color: "#888", margin: "4px 0" }}>{spec.specialty}</p>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span style={{ fontSize: 12, color: "#aaa" }}>📍 {spec.distance}</span>
                    <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 10, background: spec.available ? "#E8F5E9" : "#FFF3E0", color: spec.available ? "#4CAF50" : "#FF9800", fontWeight: 700 }}>
                      {spec.available ? "● Available" : "○ By appt."}
                    </span>
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                <button style={{ flex: 1, padding: "10px", background: "#FCE4EC", border: "none", borderRadius: 10, color: "#E91E63", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }} onClick={() => showNotif("Opening phone dialer...")}>📞 Call</button>
                <button style={{ flex: 1, padding: "10px", background: "#E3F2FD", border: "none", borderRadius: 10, color: "#1976D2", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }} onClick={() => showNotif("Opening directions...")}>🗺️ Directions</button>
                <button style={{ flex: 1, padding: "10px", background: "linear-gradient(135deg, #E91E63, #C2185B)", border: "none", borderRadius: 10, color: "white", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }} onClick={() => showNotif("Opening booking...")}>📅 Book</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── HISTORY ── */}
      {screen === SCREENS.HISTORY && (
        <div style={{ padding: "24px 20px 100px" }} className="anim-fade">
          <h2 className="section-title" style={{ marginBottom: 4 }}>Scan History</h2>
          <p style={{ color: "#888", fontSize: 14, marginBottom: 20 }}>12 scans across 4 months</p>

          {/* Search */}
          <div style={{ position: "relative", marginBottom: 20 }}>
            <span style={{ position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)", fontSize: 16 }}>🔍</span>
            <input className="input-field" placeholder="Search by region or date" style={{ paddingLeft: 44 }} />
          </div>

          {/* Filter chips */}
          <div style={{ display: "flex", gap: 8, marginBottom: 20, overflowX: "auto" }}>
            {["All", "Low Risk", "Medium", "High Risk"].map((f, i) => (
              <span key={f} style={{ whiteSpace: "nowrap", padding: "6px 14px", borderRadius: 16, background: i === 0 ? "#E91E63" : "#F0D6E4", color: i === 0 ? "white" : "#888", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{f}</span>
            ))}
          </div>

          {mockScans.map(scan => (
            <div key={scan.id} className="card" style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 18px", marginBottom: 10, cursor: "pointer" }} onClick={() => { setSelectedScan(scan); goTo(SCREENS.RESULTS); }}>
              <div style={{ width: 56, height: 56, borderRadius: 16, background: riskBg(scan.risk), display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26 }}>{scan.thumb}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 15, color: "#1a1a2e" }}>{scan.region}</div>
                <div style={{ fontSize: 13, color: "#aaa", marginTop: 3 }}>{scan.date}</div>
                <div style={{ fontSize: 12, color: "#bbb", marginTop: 2 }}>Confidence: {scan.confidence}%</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
                <span className="risk-badge" style={{ background: riskBg(scan.risk), color: riskColor(scan.risk) }}>{scan.risk}</span>
                <span style={{ fontSize: 18, color: "#ccc" }}>›</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── EDUCATION ── */}
      {screen === SCREENS.EDUCATION && (
        <div style={{ padding: "24px 20px 100px" }} className="anim-fade">
          <h2 className="section-title" style={{ marginBottom: 4 }}>Learn</h2>
          <p style={{ color: "#888", fontSize: 14, marginBottom: 20 }}>Evidence-based skin health education</p>

          {/* Featured */}
          <div style={{ background: "linear-gradient(135deg, #1a1a2e, #2d1b3e)", borderRadius: 24, padding: "24px 20px", marginBottom: 24, position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: -20, right: -20, width: 120, height: 120, borderRadius: "50%", background: "rgba(233,30,99,0.15)" }} />
            <span style={{ fontSize: 11, fontWeight: 700, color: "#F06292", letterSpacing: 1, textTransform: "uppercase" }}>FEATURED</span>
            <h3 style={{ color: "white", fontSize: 18, fontWeight: 700, marginTop: 8, marginBottom: 12 }}>The ABCDE Rule:<br />Know What to Look For</h3>
            <button style={{ background: "#E91E63", color: "white", border: "none", borderRadius: 12, padding: "10px 18px", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }} onClick={() => showNotif("Opening article...")}>Read Article →</button>
          </div>

          {/* Categories */}
          <div style={{ display: "flex", gap: 8, marginBottom: 20, overflowX: "auto" }}>
            {["All", "Detection", "Prevention", "Care", "Research"].map((c, i) => (
              <span key={c} style={{ whiteSpace: "nowrap", padding: "8px 16px", borderRadius: 20, background: i === 0 ? "#FCE4EC" : "white", color: i === 0 ? "#E91E63" : "#666", fontSize: 13, fontWeight: 600, cursor: "pointer", border: "1.5px solid", borderColor: i === 0 ? "#F8BBD9" : "#F0D6E4" }}>{c}</span>
            ))}
          </div>

          {articles.map(art => (
            <div key={art.id} className="card" style={{ display: "flex", gap: 14, marginBottom: 10, cursor: "pointer", alignItems: "center", padding: "16px 18px" }} onClick={() => showNotif("Opening article...")}>
              <div style={{ width: 52, height: 52, borderRadius: 16, background: "#FCE4EC", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, flexShrink: 0 }}>{art.icon}</div>
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "#E91E63", textTransform: "uppercase", letterSpacing: 0.5 }}>{art.category}</span>
                <div style={{ fontWeight: 700, fontSize: 14, color: "#1a1a2e", marginTop: 2 }}>{art.title}</div>
                <div style={{ fontSize: 12, color: "#aaa", marginTop: 3 }}>⏱ {art.read} read</div>
              </div>
              <span style={{ fontSize: 20, color: "#F8BBD9" }}>›</span>
            </div>
          ))}
        </div>
      )}

      {/* ── PROFILE ── */}
      {screen === SCREENS.PROFILE && (
        <div style={{ padding: "24px 20px 100px" }} className="anim-fade">
          {/* Avatar */}
          <div style={{ textAlign: "center", marginBottom: 28 }}>
            <div style={{ width: 88, height: 88, borderRadius: "50%", background: "linear-gradient(135deg, #F8BBD9, #E91E63)", margin: "0 auto 14px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40, boxShadow: "0 4px 20px rgba(233,30,99,0.3)" }}>👤</div>
            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 22, fontWeight: 700, color: "#1a1a2e" }}>Jane Smith</h2>
            <p style={{ color: "#aaa", fontSize: 14 }}>jane@example.com</p>
          </div>

          {/* Stats row */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 24 }}>
            {[["12", "Scans"], ["4", "Months"], ["0", "High Risk"]].map(([v, l]) => (
              <div key={l} className="card" style={{ textAlign: "center", padding: "14px 8px" }}>
                <div style={{ fontSize: 20, fontWeight: 800, color: "#E91E63" }}>{v}</div>
                <div style={{ fontSize: 11, color: "#aaa", marginTop: 3 }}>{l}</div>
              </div>
            ))}
          </div>

          {/* Settings sections */}
          {[
            { title: "Account", items: [["👤", "Personal Information"], ["🔔", "Notifications"], ["🔒", "Privacy & Security"]] },
            { title: "Health", items: [["🩺", "Medical History"], ["👨‍👩‍👧", "Emergency Contacts"], ["📋", "Healthcare Providers"]] },
            { title: "App", items: [["📤", "Export My Data"], ["❓", "Help & Support"], ["⭐", "Rate DermCure"]] },
          ].map(section => (
            <div key={section.title} style={{ marginBottom: 20 }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, color: "#aaa", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 10 }}>{section.title}</h3>
              <div className="card" style={{ padding: 0, overflow: "hidden" }}>
                {section.items.map(([icon, label], i) => (
                  <div key={label} onClick={() => showNotif(`Opening ${label}...`)} style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 18px", cursor: "pointer", borderBottom: i < section.items.length - 1 ? "1px solid #F5F5F5" : "none" }}>
                    <span style={{ fontSize: 20, width: 28, textAlign: "center" }}>{icon}</span>
                    <span style={{ flex: 1, fontSize: 15, color: "#333", fontWeight: 500 }}>{label}</span>
                    <span style={{ color: "#ccc", fontSize: 18 }}>›</span>
                  </div>
                ))}
              </div>
            </div>
          ))}

          <button onClick={() => { showNotif("Signed out successfully"); goTo(SCREENS.WELCOME); }} style={{ width: "100%", padding: "16px", background: "#FCE4EC", border: "none", borderRadius: 16, color: "#E91E63", fontWeight: 700, fontSize: 15, cursor: "pointer", fontFamily: "inherit" }}>
            Sign Out
          </button>
        </div>
      )}

      {/* ── BOTTOM TABS ── */}
      {showTabs && (
        <div style={{ position: "fixed", bottom: 0, left: "50%", transform: "translateX(-50%)", width: "100%", maxWidth: 430, background: "white", borderTop: "1px solid #F0D6E4", display: "flex", justifyContent: "space-around", padding: "8px 0 20px", zIndex: 200, boxShadow: "0 -4px 24px rgba(233,30,99,0.08)" }}>
          {[
            { id: "home", icon: "🏠", label: "Home" },
            { id: "history", icon: "📋", label: "History" },
            { id: "scan", icon: "📸", label: "Scan", fab: true },
            { id: "learn", icon: "📖", label: "Learn" },
            { id: "profile", icon: "👤", label: "Profile" },
          ].map(tab => (
            <button key={tab.id} className="tab-btn" onClick={() => handleTabChange(tab.id)}>
              {tab.fab ? (
                <div style={{ width: 52, height: 52, background: "linear-gradient(135deg, #E91E63, #C2185B)", borderRadius: 18, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, boxShadow: "0 4px 18px rgba(233,30,99,0.45)", marginTop: -24 }}>
                  {tab.icon}
                </div>
              ) : (
                <>
                  <span style={{ fontSize: 22, filter: activeTab === tab.id ? "none" : "grayscale(1) opacity(0.5)" }}>{tab.icon}</span>
                  <span style={{ fontSize: 11, fontWeight: 600, color: activeTab === tab.id ? "#E91E63" : "#aaa" }}>{tab.label}</span>
                </>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
