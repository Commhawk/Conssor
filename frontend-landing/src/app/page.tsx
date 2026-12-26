"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import Link from "next/link";

const DOMAIN_TAGS = [
  "Aerospace & Defense", "Agriculture & FoodTech", "Automotive & Mobility",
  "Chemicals & Materials", "Smart Infrastructure", "Consumer & Retail",
  "Digital Economy & ICT", "Energy & Utilities", "Financial Services",
  "Healthcare & Life Sciences", "Industrial & Manufacturing", "Media & Entertainment",
  "Private Equity", "Public Sector", "Telecommunications", "Transportation & Logistics",
];

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS = [
  "What is Conssor?",
  "How does pricing work?",
  "What industries do you cover?",
  "How do I hire a consultant?",
];

const STEPS = [
  { label: "Identity" },
  { label: "Project" },
  { label: "Services" },
  { label: "Location" },
  { label: "Account Setup" },
];

const ENGAGEMENT_SCOPE = [
  "Strategy & Advisory", "Digital Transformation", "Financial Advisory",
  "Technical Architecture", "Market Research & Analysis", "Organizational Design",
  "M&A Due Diligence", "Product Development", "Operations Consulting",
];

const PROJECT_STATUSES = [
  "Ideation", "Prototype / MVP", "Growth Stage", "Scale Stage", "M&A / Transaction",
];

interface FormData {
  full_name: string; email: string; phone: string;
  organization_name: string; project_name: string; project_summary: string;
  task: string;
  project_stage: string;
  domain_tags: string[]; engagement_scope: string[];
  country: string;
  password: string; confirmPassword: string;
}

export default function LandingPage() {
  const [mode, setMode] = useState<"chat" | "onboarding">("chat");
  // Small screens have room for one panel at a time; from lg up both are always shown
  const [panelOpen, setPanelOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: "How can I assist you today?" },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Onboarding state
  const [step, setStep] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [showCpw, setShowCpw] = useState(false);
  const [isExistingEmail, setIsExistingEmail] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [form, setForm] = useState<FormData>({
    full_name: "", email: "", phone: "", organization_name: "", project_name: "", project_summary: "",
    task: "",
    project_stage: "", domain_tags: [], engagement_scope: [],
    country: "", password: "", confirmPassword: "",
  });
  const [suggestedDomainTags, setSuggestedDomainTags] = useState<string[]>([]);
  const [suggestedScope, setSuggestedScope] = useState<string[]>([]);
  const [isAnalyzingScope, setIsAnalyzingScope] = useState(false);

  const setField = (f: keyof FormData, v: string) => setForm(p => ({ ...p, [f]: v }));
  const toggleArr = (f: "domain_tags" | "engagement_scope", v: string) =>
    setForm(p => { const a = p[f] as string[]; return { ...p, [f]: a.includes(v) ? a.filter(x => x !== v) : [...a, v] }; });

  // The client login links here as /?start=1 to open the sign-up form
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("start")) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL can only be read after hydration
    setMode("onboarding");
    setPanelOpen(true);
    window.history.replaceState({}, "", "/");
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  useEffect(() => {
    const email = form.email.trim();
    setIsExistingEmail(false);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/auth/check-email/`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        setIsExistingEmail(data.exists === true);
      } catch { /* silent */ }
    }, 500);
  }, [form.email]);

  const fetchAIReply = async (msgs: ChatMessage[]) => {
    setIsTyping(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/advisory/chat/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: msgs }),
      });
      const data = await res.json();
      if (data.message) {
        setMessages([...msgs, { role: "assistant", content: data.message }]);
      }
    } catch {
      setMessages([...msgs, { role: "assistant", content: "I'm having trouble connecting. Please try again." }]);
    } finally {
      setIsTyping(false);
    }
  };

  const sendMessage = async (text?: string) => {
    const content = (text ?? chatInput).trim();
    if (!content || isTyping) return;
    const next: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(next);
    setChatInput("");
    await fetchAIReply(next);
  };

  const fetchScopeSuggestions = async () => {
    setIsAnalyzingScope(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/onboarding/suggest-scope/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_summary: form.project_summary,
          task: form.task,
          domain_candidates: DOMAIN_TAGS,
          scope_candidates: ENGAGEMENT_SCOPE,
        }),
      });
      const data = await res.json();
      setSuggestedDomainTags(Array.isArray(data.domain_tags) ? data.domain_tags : []);
      setSuggestedScope(Array.isArray(data.engagement_scope) ? data.engagement_scope : []);
    } catch {
      // AI suggestion is a convenience narrowing, not a gate - fall back to
      // showing the full lists on any failure.
      setSuggestedDomainTags([]);
      setSuggestedScope([]);
    } finally {
      setIsAnalyzingScope(false);
    }
  };

  const goToNextStep = async () => {
    if (step === 1) await fetchScopeSuggestions();
    setStep(s => s + 1);
  };

  const visibleDomainTags = suggestedDomainTags.length > 0 ? suggestedDomainTags : DOMAIN_TAGS;
  const visibleScope = suggestedScope.length > 0 ? suggestedScope : ENGAGEMENT_SCOPE;

  const progress = isCompleted ? 100 : Math.round((step / STEPS.length) * 100);

  const MIN_DESC_WORDS = 20;
  const descWordCount = form.project_summary.trim() === "" ? 0 : form.project_summary.trim().split(/\s+/).length;

  const canAdvance = () => {
    if (step === 0) return !!(form.full_name.trim() && form.email.trim() && form.phone.trim()) && !isExistingEmail;
    if (step === 1) return !!(form.project_name.trim() && form.project_summary.trim() && form.project_stage) && descWordCount >= MIN_DESC_WORDS;
    if (step === 2) return form.domain_tags.length > 0 && form.engagement_scope.length > 0;
    if (step === 3) return !!form.country.trim();
    if (step === 4) return form.password.length >= 8 && form.password === form.confirmPassword;
    return false;
  };

  const handleSubmit = async () => {
    setIsSubmitting(true); setSubmitError("");
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/quotes/generate/`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: form.full_name, email: form.email, phone: form.phone,
          organization_name: form.organization_name,
          project_name: form.project_name,
          project_summary: form.project_summary,
          task: form.task,
          project_stage: form.project_stage, domain_tags: form.domain_tags,
          engagement_scope: form.engagement_scope, country: form.country,
          password: form.password,
        }),
      });
      const result = await res.json();
      if (!res.ok) { setSubmitError(result.error || "Registration failed."); return; }
      setIsCompleted(true);
      setTimeout(() => {
        window.location.href = `${process.env.NEXT_PUBLIC_CLIENT_URL || 'http://localhost:3001'}/login?email=${encodeURIComponent(form.email)}`;
      }, 2000);
    } catch { setSubmitError("Something went wrong. Please try again."); }
    finally { setIsSubmitting(false); }
  };

  const inputCls = "w-full bg-white border border-border rounded-sm px-4 py-3 text-base lg:text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/60 transition-all font-sans";

  return (
    <main className="grid grid-cols-1 lg:grid-cols-2 h-dvh overflow-hidden bg-background text-foreground">

      {/* ── LEFT PANEL ── */}
      <div className={`${panelOpen ? "hidden lg:flex" : "flex"} flex-col h-full overflow-y-auto p-8 hide-scrollbar bg-background`}>
        <div className="mx-auto flex-1 flex flex-col justify-center">
          <header className="mb-16">
            <div className="mb-6">
              <img
                src="/assets/logo-combined-ink.png"
                alt="CONSSOR"
                className="h-8 w-auto"
              />
            </div>
            <h1 className="text-5xl lg:text-6xl font-heading mb-6 leading-tight tracking-tight font-medium">
              Collaborative Intelligence<br />
              <span className="text-primary-hover italic">for the Future.</span>
            </h1>
            <p className="text-muted-foreground text-lg leading-relaxed mb-10 font-sans tracking-wide">
              A premium, three-portal consulting marketplace connecting world-class
              organizations with vetted domain experts. Powered by our proprietary AI engagement pricing engine.
            </p>
            <div className="mb-4">
              <a href={`${process.env.NEXT_PUBLIC_CLIENT_URL || 'http://localhost:3001'}/login`}>
                <Button className="bg-primary text-primary-foreground hover:bg-primary/85 px-8 py-6 rounded-sm uppercase tracking-widest font-semibold transition-all shadow-lg border-none outline-none">
                  Find Your Consultant
                </Button>
              </a>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Link href="/consultant/login">
                <Button variant="outline" className="border-primary text-primary-hover hover:bg-primary/10 px-6 py-6 rounded-sm uppercase tracking-widest font-semibold transition-all">
                  Consultant Login
                </Button>
              </Link>
              <Link href="/consultant/register">
                <Button variant="outline" className="border-primary text-primary-hover hover:bg-primary/10 px-6 py-6 rounded-sm uppercase tracking-widest font-semibold transition-all">
                  Register
                </Button>
              </Link>
            </div>
          </header>

          <section className="mt-8 border-t border-border pt-8">
            <h3 className="font-heading text-2xl mb-6 tracking-tight font-medium">Expertise Driven by AI.</h3>
            <div className="grid grid-cols-2 gap-6 mb-8">
              {["Strategic Consulting", "Digital Transformation", "Financial Advisory", "Technical Consulting"].map(s => (
                <div key={s} className="p-6 bg-white border border-border hover:border-primary/30 transition-all rounded-sm group cursor-default">
                  <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground group-hover:text-primary-hover transition-colors">{s}</span>
                </div>
              ))}
            </div>
            <div className="mt-8 border-t border-border pt-8">
              <h4 className="font-heading text-xl mb-6 tracking-tight font-medium">16+ Global Industry Verticals</h4>
              <div className="flex flex-wrap gap-2">
                {DOMAIN_TAGS.map(v => (
                  <span key={v} className="text-[10px] uppercase tracking-[0.2em] bg-background border border-border text-muted-foreground px-3 py-1.5 rounded-sm hover:border-primary/50 hover:text-primary-hover transition-colors cursor-default">
                    {v}
                  </span>
                ))}
              </div>
            </div>
          </section>

          <section className="mt-16 space-y-8">
            <h3 className="font-heading text-2xl tracking-tight font-medium">World-Class Environments.</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="aspect-[4/3] relative overflow-hidden rounded-sm border border-border group">
                <img src="/assets/img-corporate.jpg" alt="Corporate" className="object-cover w-full h-full transition-transform duration-700 group-hover:scale-110" />
                <div className="absolute inset-0 bg-gradient-to-t from-deep to-transparent opacity-60" />
                <div className="absolute bottom-4 left-4 text-[10px] uppercase tracking-widest text-white/80">Global Infrastructure</div>
              </div>
              <div className="aspect-[4/3] relative overflow-hidden rounded-sm border border-border group">
                <img src="/assets/img-meeting.jpg" alt="Meeting" className="object-cover w-full h-full transition-transform duration-700 group-hover:scale-110" />
                <div className="absolute inset-0 bg-gradient-to-t from-deep to-transparent opacity-60" />
                <div className="absolute bottom-4 left-4 text-[10px] uppercase tracking-widest text-white/80">Strategic Advisory</div>
              </div>
            </div>
          </section>
        </div>

        <footer className="mt-16 pt-8 border-t border-border text-[10px] text-muted-foreground uppercase tracking-[0.2em] flex justify-between font-sans">
          <span>© 2026 CONSSOR</span>
          <span className="flex gap-4">
            <a href="#" className="hover:text-primary-hover transition-colors">Privacy</a>
            <a href="#" className="hover:text-primary-hover transition-colors">Terms</a>
          </span>
        </footer>
      </div>

      {/* ── RIGHT PANEL ── */}
      <div className={`relative ${panelOpen ? "flex" : "hidden lg:flex"} flex-col h-full min-w-0 bg-card lg:border-l border-border overflow-hidden`}>
        <div
          className="absolute inset-0 opacity-[0.04] pointer-events-none mix-blend-multiply grayscale"
          style={{
            backgroundImage: "url('/assets/bg-hero.jpg')",
            backgroundSize: "cover", backgroundPosition: "center",
          }}
        />

        {/* Vertical progress bar — onboarding only */}
        {mode === "onboarding" && (
          <div className="absolute left-0 top-0 bottom-0 w-[2px] bg-border z-40">
            <div
              className="absolute top-0 left-0 w-full bg-primary transition-all duration-700 shadow-[0_0_10px_rgba(180,151,93,0.3)]"
              style={{ height: `${progress}%` }}
            />
          </div>
        )}

        <div className="flex flex-col h-full px-6 sm:px-10 lg:px-14 py-6 lg:py-12 relative z-10">

          <button
            onClick={() => setPanelOpen(false)}
            className="lg:hidden flex-none self-start mb-5 py-1 text-[10px] uppercase tracking-widest font-bold text-primary-hover"
          >
            ← Home
          </button>

          {/* Top bar */}
          <div className="flex-none flex items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              <span className="text-[10px] uppercase tracking-[0.25em] text-primary-hover">
                {mode === "chat" ? "Conssor AI — Ask me anything" : `Onboarding — ${STEPS[step]?.label}`}
              </span>
            </div>
            {mode === "chat" ? (
              <button
                onClick={() => setMode("onboarding")}
                className="shrink-0 whitespace-nowrap text-[10px] uppercase tracking-widest font-bold px-4 py-2 bg-primary text-primary-foreground rounded-sm hover:bg-primary/85 transition-all"
              >
                Start Journey →
              </button>
            ) : (
              <button
                onClick={() => setMode("chat")}
                className="shrink-0 whitespace-nowrap text-[9px] uppercase tracking-widest text-muted-foreground hover:text-primary-hover border border-border px-3 py-1.5 rounded-sm hover:border-primary/30 transition-all"
              >
                ← Back to chat
              </button>
            )}
          </div>

          {/* ── CHAT MODE ── */}
          {mode === "chat" && (
            <>
              <div className="flex-1 overflow-y-auto space-y-4 mb-4 hide-scrollbar pr-1">
                {messages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[82%] px-4 py-3 rounded-sm text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-primary text-primary-foreground font-medium"
                        : "bg-white border border-border text-foreground"
                    }`}>
                      {msg.content}
                    </div>
                  </div>
                ))}
                {isTyping && (
                  <div className="flex justify-start">
                    <div className="bg-white border border-border px-4 py-3 rounded-sm flex gap-1 items-center">
                      {[0, 150, 300].map(d => (
                        <span key={d} className="w-1.5 h-1.5 bg-primary/60 rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />
                      ))}
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {messages.filter(m => m.role === "user").length === 0 && !isTyping && (
                <div className="flex-none flex flex-wrap gap-2 mb-3">
                  {QUICK_PROMPTS.map(q => (
                    <button key={q} onClick={() => sendMessage(q)}
                      className="text-[10px] uppercase tracking-[0.12em] px-3 py-1.5 rounded-sm border border-border text-muted-foreground hover:border-primary/40 hover:text-primary-hover transition-colors">
                      {q}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex-none flex gap-2">
                <input
                  id="chat-input"
                  className="flex-1 min-w-0 bg-white border border-border rounded-sm px-4 py-3 text-base lg:text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/60 transition-all disabled:opacity-40"
                  placeholder="Ask about Conssor…"
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") sendMessage(); }}
                  disabled={isTyping}
                />
                <button onClick={() => sendMessage()} disabled={isTyping || !chatInput.trim()}
                  className="px-4 py-3 bg-primary text-primary-foreground rounded-sm hover:bg-primary/85 transition-all disabled:opacity-40 disabled:cursor-not-allowed">
                  <SendIcon />
                </button>
              </div>
            </>
          )}

          {/* ── ONBOARDING MODE ── */}
          {mode === "onboarding" && (
            <div className="flex-1 flex flex-col overflow-y-auto hide-scrollbar">
              {isCompleted ? (
                <div className="flex-1 flex items-center justify-center">
                  <div className="bg-primary text-primary-foreground p-8 rounded-sm font-bold flex flex-col items-center gap-4 animate-in zoom-in-95 duration-500">
                    <div className="text-xl tracking-widest uppercase">Onboarding Complete</div>
                    <p className="text-[10px] opacity-70 tracking-widest">Redirecting to your portal...</p>
                    <div className="w-12 h-0.5 bg-primary-foreground animate-pulse" />
                  </div>
                </div>
              ) : (
                <>
                  {/* Step breadcrumb */}
                  <div className="flex-none flex items-center gap-2 mb-8">
                    {STEPS.map((_, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold transition-all duration-300 ${
                          i < step ? "bg-primary text-primary-foreground"
                          : i === step ? "bg-primary/20 border border-primary text-foreground"
                          : "bg-white border border-border text-muted-foreground"
                        }`}>
                          {i < step
                            ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                            : i + 1}
                        </div>
                        {i < STEPS.length - 1 && <div className={`h-[1px] w-5 ${i < step ? "bg-primary" : "bg-border"}`} />}
                      </div>
                    ))}
                  </div>

                  {/* Step content */}
                  <div className="flex-1 animate-in fade-in slide-in-from-bottom-2 duration-300 overflow-y-auto hide-scrollbar">

                    {step === 0 && (
                      <div className="space-y-5">
                        <div className="mb-6">
                          <h2 className="text-xl font-heading font-medium tracking-tight">Let's start with your details</h2>
                          <p className="text-muted-foreground text-xs tracking-wide mt-1">We'll use this to set up your advisory profile.</p>
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Full Name <span className="text-red-600">*</span></label>
                          <input className={inputCls} placeholder="Jane Smith" value={form.full_name} onChange={e => setField("full_name", e.target.value)} />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Email Address <span className="text-red-600">*</span></label>
                          <input className={inputCls} type="email" placeholder="jane@company.com" value={form.email} onChange={e => setField("email", e.target.value)} />
                        </div>
                        {isExistingEmail && (
                          <div className="flex items-start gap-4 bg-primary/10 border border-primary/30 rounded-sm p-4 animate-in fade-in duration-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0 animate-pulse" />
                            <div className="flex-1">
                              <p className="text-[10px] uppercase tracking-[0.25em] text-primary-hover font-bold mb-1">Account Found</p>
                              <p className="text-muted-foreground text-xs leading-relaxed">This email is already registered.</p>
                            </div>
                            <a href={`${process.env.NEXT_PUBLIC_CLIENT_URL || 'http://localhost:3001'}/login?email=${encodeURIComponent(form.email)}`}
                              className="shrink-0 px-4 py-2 bg-primary text-primary-foreground text-[10px] font-bold uppercase tracking-widest rounded-sm hover:bg-primary/85 transition-all">
                              Login →
                            </a>
                          </div>
                        )}
                        {!isExistingEmail && (
                          <div>
                            <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Phone Number <span className="text-red-600">*</span></label>
                            <input className={inputCls} type="tel" placeholder="9876543210" value={form.phone} onChange={e => setField("phone", e.target.value)} />
                          </div>
                        )}
                      </div>
                    )}

                    {step === 1 && (
                      <div className="space-y-5">
                        <div className="mb-6">
                          <h2 className="text-xl font-heading font-medium tracking-tight">Tell us about your project</h2>
                          <p className="text-muted-foreground text-xs tracking-wide mt-1">Give us context on what you're building or solving.</p>
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Organization Name <span className="text-muted-foreground normal-case">(optional)</span></label>
                          <input className={inputCls} placeholder="Acme Corp" value={form.organization_name} onChange={e => setField("organization_name", e.target.value)} />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Project Name <span className="text-red-600">*</span></label>
                          <input className={inputCls} placeholder="e.g. Phoenix Platform Relaunch" value={form.project_name} onChange={e => setField("project_name", e.target.value)} />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Project / Idea Description <span className="text-red-600">*</span></label>
                          <textarea
                            className={inputCls + " resize-none min-h-[130px]"}
                            placeholder="Describe your project in detail, the problem you're solving, what you've built so far, your target market, and what kind of expert help you need. (Minimum 20 words)"
                            value={form.project_summary}
                            onChange={e => setField("project_summary", e.target.value)}
                            rows={5}
                          />
                          <div className="flex justify-between items-center mt-1.5">
                            <span className={`text-[10px] tracking-wider transition-colors ${
                              descWordCount >= MIN_DESC_WORDS
                                ? "text-primary-hover"
                                : descWordCount > 0
                                  ? "text-muted-foreground"
                                  : "text-muted-foreground/80"
                            }`}>
                              {descWordCount >= MIN_DESC_WORDS
                                ? `✓ ${descWordCount} words`
                                : `${descWordCount} / ${MIN_DESC_WORDS} words minimum`}
                            </span>
                            {descWordCount > 0 && descWordCount < MIN_DESC_WORDS && (
                              <span className="text-[10px] text-muted-foreground tracking-wide">
                                {MIN_DESC_WORDS - descWordCount} more word{MIN_DESC_WORDS - descWordCount !== 1 ? "s" : ""} needed
                              </span>
                            )}
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Specific Task / Objective <span className="text-muted-foreground normal-case">(optional)</span></label>
                          <textarea
                            className={inputCls + " resize-none min-h-[80px]"}
                            placeholder="Is there a specific task or outcome you want the consultant to focus on?"
                            value={form.task}
                            onChange={e => setField("task", e.target.value)}
                            rows={3}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Current Stage <span className="text-red-600">*</span></label>
                          <select className={inputCls + " cursor-pointer"} value={form.project_stage} onChange={e => setField("project_stage", e.target.value)}>
                            <option value="" disabled>Select stage...</option>
                            {PROJECT_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </div>
                      </div>
                    )}

                    {step === 2 && (
                      <div className="space-y-7">
                        <div className="mb-2">
                          <h2 className="text-xl font-heading font-medium tracking-tight">Industry & Services</h2>
                          <p className="text-muted-foreground text-xs tracking-wide mt-1">
                            {suggestedDomainTags.length > 0 || suggestedScope.length > 0
                              ? "Narrowed down based on your project description - select what applies."
                              : "Select all that apply."}
                          </p>
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-3">Industry Verticals <span className="text-red-600">*</span></label>
                          <div className="flex flex-wrap gap-2">
                            {visibleDomainTags.map(tag => (
                              <button key={tag} type="button" onClick={() => toggleArr("domain_tags", tag)}
                                className={`text-[10px] uppercase tracking-[0.12em] px-3 py-1.5 rounded-sm border transition-all duration-150 ${
                                  form.domain_tags.includes(tag) ? "bg-primary border-primary text-primary-foreground font-bold" : "bg-transparent border-border text-muted-foreground hover:border-primary/40 hover:text-primary-hover"
                                }`}>{tag}</button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-3">Consulting Services Needed <span className="text-red-600">*</span></label>
                          <div className="flex flex-wrap gap-2">
                            {visibleScope.map(svc => (
                              <button key={svc} type="button" onClick={() => toggleArr("engagement_scope", svc)}
                                className={`text-[10px] uppercase tracking-[0.12em] px-3 py-1.5 rounded-sm border transition-all duration-150 ${
                                  form.engagement_scope.includes(svc) ? "bg-primary border-primary text-primary-foreground font-bold" : "bg-transparent border-border text-muted-foreground hover:border-primary/40 hover:text-primary-hover"
                                }`}>{svc}</button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {step === 3 && (
                      <div className="space-y-5">
                        <div className="mb-6">
                          <h2 className="text-xl font-heading font-medium tracking-tight">Location</h2>
                          <p className="text-muted-foreground text-xs tracking-wide mt-1">Helps us match the right consultant for the engagement.</p>
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Country / Region <span className="text-red-600">*</span></label>
                          <input className={inputCls} placeholder="United States" value={form.country} onChange={e => setField("country", e.target.value)} />
                        </div>
                      </div>
                    )}

                    {step === 4 && (
                      <div className="space-y-5">
                        <div className="mb-6">
                          <h2 className="text-xl font-heading font-medium tracking-tight">Create your account</h2>
                          <p className="text-muted-foreground text-xs tracking-wide mt-1">Set a password to access your client portal.</p>
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Password <span className="text-red-600">*</span></label>
                          <div className="relative">
                            <input type={showPw ? "text" : "password"} className={inputCls + " pr-10"} placeholder="Min. 8 characters" value={form.password} onChange={e => setField("password", e.target.value)} />
                            <button type="button" onClick={() => setShowPw(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary-hover transition-colors">
                              {showPw ? <EyeOff /> : <EyeOn />}
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Confirm Password <span className="text-red-600">*</span></label>
                          <div className="relative">
                            <input type={showCpw ? "text" : "password"} className={inputCls + " pr-10"} placeholder="Re-enter password" value={form.confirmPassword} onChange={e => setField("confirmPassword", e.target.value)} />
                            <button type="button" onClick={() => setShowCpw(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary-hover transition-colors">
                              {showCpw ? <EyeOff /> : <EyeOn />}
                            </button>
                          </div>
                        </div>
                        {form.confirmPassword && form.password !== form.confirmPassword && (
                          <p className="text-red-600 text-[10px] uppercase tracking-wider">Passwords do not match.</p>
                        )}
                        {submitError && <p className="text-red-600 text-[10px] uppercase tracking-wider">{submitError}</p>}
                      </div>
                    )}
                  </div>

                  {/* Navigation */}
                  <div className="flex-none flex justify-between items-center mt-8">
                    <button onClick={() => { setStep(s => s - 1); setSubmitError(""); }} disabled={step === 0}
                      className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground hover:text-primary-hover disabled:opacity-0 disabled:pointer-events-none transition-all">
                      ← Back
                    </button>
                    {step < STEPS.length - 1 ? (
                      <Button onClick={goToNextStep} disabled={!canAdvance() || isAnalyzingScope}
                        className="bg-primary text-primary-foreground hover:bg-primary/85 px-8 py-3 rounded-sm uppercase tracking-widest text-[10px] font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed">
                        {isAnalyzingScope ? "Analyzing…" : "Continue →"}
                      </Button>
                    ) : (
                      <Button onClick={handleSubmit} disabled={!canAdvance() || isSubmitting}
                        className="bg-primary text-primary-foreground hover:bg-primary/85 px-8 py-3 rounded-sm uppercase tracking-widest text-[10px] font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed">
                        {isSubmitting ? "Processing..." : "Complete Onboarding →"}
                      </Button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

        </div>
      </div>

    </main>
  );
}

function SendIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}

function EyeOn() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.062 12.348a1 1 0 010-.696 10.75 10.75 0 0119.876 0 1 1 0 010 .696 10.75 10.75 0 01-19.876 0z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOff() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.88 9.88L3 3m6.07 6.07a3.5 3.5 0 114.95 4.95M17.35 17.35L21 21M9.88 9.88A9.45 9.45 0 1014.12 14.12M17.35 17.35a9.38 9.38 0 002.83-5.35c0-4.42-3.58-8-8-8a9.41 9.41 0 00-5.23 1.62" />
    </svg>
  );
}
