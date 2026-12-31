import {
  createContext,
  Fragment,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { emptyPhotoMatch, normalizePhotoMatch, permanentFdi, type PhotoMatchState } from "./photoMatch";
import UiSelect from "./UiSelect";
import NumberInput from "./NumberInput";
import { cephAngles, cephLandmarks, type CephPoint, type CephQualityReview, type CephTrace } from "./cephGeometry";
import {
  accountLink,
  createBracketMotionCase,
  downloadBracketMotionAvatar,
  finishAccountLink,
  uploadBracketMotionAvatar,
  removeBracketMotionAvatar,
  invokeBracketMotionClinicalReview,
  listBracketMotionCases,
  loadBracketMotionCase,
  saveBracketMotionCase,
  supabase,
  type AccountOutcome,
  type BracketMotionCaseSummary,
  type BracketMotionSession,
} from "./supabase";
import type { ViewerLayer } from "./ClinicalViewer";
import ViewerLoadBoundary from "./ViewerLoadBoundary";
import type { ArchwireSelection } from "./archwire";
import type { LigatureAssignments } from "./oTies";
import type { PowerChainAssignments } from "./powerChains";
import type { CoilSpringAssignments } from "./coilSprings";
import type { InterarchElasticAssignments } from "./interarchElastics";
import type { Bite } from "./biteRaisers";
import { missingCaseDetails, stepChecks, stepState, type CaseFacts, type StepCheck } from "./caseProgress";
import { createCaseSaver } from "./caseSaving";
import { prefersStill } from "./viewerMotion";
import { APP_WINDOW, installRoute, isAppWindow, opensInstallPrompt, type AccountLink, type InstallRoute } from "./appEntry";
import { FilmDialog, OpeningLoop } from "./ProductFilm";
import SiteDialog from "./SiteDialog";

const PhotoMatchWorkspace = lazy(() => import("./PhotoMatchWorkspace"));
const ClinicalViewer = lazy(() => import("./ClinicalViewer"));
const CephAnalysis = lazy(() => import("./CephAnalysis"));
const ResearchLandmarkPicker = lazy(() => import("./ResearchLandmarkPicker"));

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
};

type NavigatorWithInstall = Navigator & {
  install?: () => Promise<unknown>;
};

type InstallContextValue = {
  installed: boolean;
  busy: "" | "preparing" | "installing";
  installAvailable: boolean;
  requestInstall: () => Promise<void>;
};

const InstallContext = createContext<InstallContextValue | null>(null);

// Once the workspace is open it stays open: going full screen or moving the
// window into a tab must not discard the work in it.
function useAppWindow() {
  const [appWindow, setAppWindow] = useState(isAppWindow);
  useEffect(() => {
    const displayMode = window.matchMedia(APP_WINDOW);
    const onChange = () => { if (isAppWindow()) setAppWindow(true); };
    displayMode.addEventListener("change", onChange);
    return () => displayMode.removeEventListener("change", onChange);
  }, []);
  return appWindow;
}

const thisRoute = () => installRoute(navigator.userAgent, navigator.maxTouchPoints);

function supportsWebInstall() {
  return opensInstallPrompt(thisRoute()) &&
    typeof (navigator as NavigatorWithInstall).install === "function";
}

// Chrome and Edge offer their prompt shortly after the page has loaded.
const PROMPT_WAIT_MS = 2_500;
const PROMPT_EXPECTED_MS = 10_000;

function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const promptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const [installAvailable, setInstallAvailable] = useState(supportsWebInstall);
  // What this tab has seen. It changes the button, never what the tab may open.
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState<InstallContextValue["busy"]>("");
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    const handlePrompt = (event: Event) => {
      event.preventDefault();
      if (!opensInstallPrompt(thisRoute())) return;
      promptRef.current = event as BeforeInstallPromptEvent;
      setInstallAvailable(true);
      setInstalled(false);
    };

    const handleInstalled = () => {
      promptRef.current = null;
      setInstallAvailable(supportsWebInstall());
      setInstalled(true);
      setGuideOpen(false);
    };

    window.addEventListener("beforeinstallprompt", handlePrompt);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handlePrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const requestInstall = useCallback(async () => {
    if (busy) return;
    if (installed || !opensInstallPrompt(thisRoute())) {
      setGuideOpen(true);
      return;
    }

    try {
      if (!supportsWebInstall() && !promptRef.current && performance.now() < PROMPT_EXPECTED_MS) {
        setBusy("preparing");
        const until = performance.now() + PROMPT_WAIT_MS;
        while (!promptRef.current && performance.now() < until) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      }

      if (supportsWebInstall()) {
        setBusy("installing");
        await (navigator as NavigatorWithInstall).install?.();
        setInstalled(true);
        setGuideOpen(false);
      } else if (promptRef.current) {
        // A prompt can be used once. The browser sends another when it is ready.
        const promptEvent = promptRef.current;
        promptRef.current = null;
        setInstallAvailable(false);
        setBusy("installing");
        setGuideOpen(false);
        await promptEvent.prompt();
        await promptEvent.userChoice;
      } else {
        setGuideOpen(true);
      }
    } catch (cause) {
      // Cancelled: the button is simply there again.
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      console.error("BracketMotion install prompt failed:", cause);
      setGuideOpen(true);
    } finally {
      setBusy("");
    }
  }, [busy, installed]);

  const value = useMemo(
    () => ({ installed, busy, installAvailable, requestInstall }),
    [installed, busy, installAvailable, requestInstall],
  );

  return (
    <InstallContext.Provider value={value}>
      {children}
      {guideOpen && <InstallGuide onClose={() => setGuideOpen(false)} />}
    </InstallContext.Provider>
  );
}

function usePwaInstall() {
  const context = useContext(InstallContext);
  if (!context) {
    throw new Error("usePwaInstall must be used inside PwaInstallProvider.");
  }
  return context;
}

const reopenPlace = () => /Macintosh/.test(navigator.userAgent) ? "Launchpad or your Applications folder"
  : /Windows/.test(navigator.userAgent) ? "the Start menu" : "your apps";

const installSteps: Record<InstallRoute, string[]> = {
  chrome: [
    "Choose the install icon at the right of the address bar.",
    "No icon? Open the ⋮ menu, choose Cast, save and share, then Install page as app.",
  ],
  edge: [
    "Choose the install icon at the right of the address bar.",
    "No icon? Open the … menu, find Apps (it may be under More tools), then choose to install this site as an app.",
  ],
  safari: ["Open the File menu and choose Add to Dock."],
  "other-browser": ["This browser cannot install BracketMotion.", "Open bracketmotion.com in Chrome or Edge."],
  "other-device": [
    "BracketMotion installs on a Windows or Mac computer.",
    "Open bracketmotion.com there, in Chrome or Edge.",
  ],
};

function InstallGuide({ onClose }: { onClose: () => void }) {
  const { installed, installAvailable, busy, requestInstall } = usePwaInstall();
  const route = thisRoute();
  const canInstall = route !== "other-browser" && route !== "other-device";

  return (
    <SiteDialog className="install-guide" labelledBy="install-guide-title" onClose={onClose}>
      <h2 id="install-guide-title">{installed ? "BracketMotion is installed" : "Install BracketMotion"}</h2>
      {installed ? (
        <p>Open it from {reopenPlace()}.</p>
      ) : (
        <>
          {canInstall && installSteps[route].length > 1
            ? <ol>{installSteps[route].map((step) => <li key={step}>{step}</li>)}</ol>
            : installSteps[route].map((step) => <p key={step}>{step}</p>)}
          {canInstall && (
            <p>
              Already installed? Open BracketMotion from {reopenPlace()}.
              {route !== "safari" && " Private windows cannot install apps."}
            </p>
          )}
          {installAvailable && (
            <button className="site-button" type="button" aria-disabled={Boolean(busy)}
              onClick={() => void requestInstall()}>
              Install BracketMotion
            </button>
          )}
        </>
      )}
    </SiteDialog>
  );
}
function useOnlineStatus() {
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);

    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return online;
}

function InstallButton() {
  const { installed, busy, requestInstall } = usePwaInstall();

  return (
    <>
      <button className="site-button" type="button" aria-disabled={Boolean(busy)}
        onClick={() => void requestInstall()}>
        {busy === "preparing" ? "Preparing install…"
          : busy === "installing" ? "Installing…"
            : installed ? "How to open BracketMotion" : "Install BracketMotion"}
      </button>
      <span className="visually-hidden" role="status">{installed ? "BracketMotion is installed." : ""}</span>
    </>
  );
}

function Header() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <a className="wordmark" href="/" aria-label="BracketMotion home">
          <span className="wordmark__text">bracket<strong>motion</strong></span>
        </a>
      </div>
    </header>
  );
}

const socialAccounts = [
  { name: "LinkedIn", href: "https://www.linkedin.com/company/bracketmotion/",
    mark: "M3.2 9h3.9v12H3.2zM5.15 3a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zM9.6 9h3.7v1.7h.1c.5-1 1.8-2 3.7-2 3.9 0 4.7 2.5 4.7 5.8V21h-3.9v-5.8c0-1.4 0-3.2-1.9-3.2s-2.3 1.5-2.3 3.1V21H9.6z" },
  { name: "X", href: "https://x.com/BracketMotion",
    mark: "M17.7 3h3.2l-7 8 8.2 10h-6.4l-5-6.1L4.9 21H1.7l7.5-8.5L1.3 3h6.6l4.5 5.6zm-1.1 16.2h1.8L6.9 4.7H5z" },
  { name: "Facebook", href: "https://www.facebook.com/people/BracketMotion/61597614335653/",
    mark: "M13.9 22v-8.7h2.9l.5-3.6h-3.4V7.5c0-1 .4-1.8 1.8-1.8h1.8V2.4C17.1 2.3 16.2 2 15 2c-2.9 0-4.9 1.8-4.9 5v2.7H7v3.6h3.1V22z" },
  { name: "Instagram", href: "https://www.instagram.com/bracket_motion/",
    mark: "M7.5 2h9A5.5 5.5 0 0 1 22 7.5v9a5.5 5.5 0 0 1-5.5 5.5h-9A5.5 5.5 0 0 1 2 16.5v-9A5.5 5.5 0 0 1 7.5 2zm0 2A3.5 3.5 0 0 0 4 7.5v9A3.5 3.5 0 0 0 7.5 20h9a3.5 3.5 0 0 0 3.5-3.5v-9A3.5 3.5 0 0 0 16.5 4zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm5.3-3.5a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4z" },
];

const legalPages = [
  { name: "Privacy", href: "/privacy" },
  { name: "Terms", href: "/terms" },
  { name: "Clinical Disclaimer", href: "/clinical-disclaimer" },
];

// The four accounts sit on one wire across the page, as brackets do.
function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-top">
        <a className="wordmark footer-wordmark" href="/" aria-label="BracketMotion home">
          <span className="wordmark__text">bracket<strong>motion</strong></span>
        </a>
        <nav className="footer-nav" aria-label="Support and legal">
          <div>
            <h2>Support</h2>
            <a href="mailto:support@bracketmotion.com">support@bracketmotion.com</a>
          </div>
          <div>
            <h2>Legal</h2>
            <ul>
              {legalPages.map(({ name, href }) => (
                <li key={href}>
                  <a href={href} aria-current={window.location.pathname.replace(/\/+$/, "") === href ? "page" : undefined}>{name}</a>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>
      <div className="footer-wire">
        <ul className="container" aria-label="BracketMotion on social media">
          {socialAccounts.map(({ name, href, mark }) => (
            <li key={name}>
              <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`BracketMotion on ${name}, opens in a new tab`}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path fillRule="evenodd" d={mark} /></svg>
              </a>
            </li>
          ))}
        </ul>
      </div>
      <div className="container footer-base">
        <p>© 2026 BracketMotion</p>
        <p>Photo-guided approximation&nbsp;· clinician review required.</p>
      </div>
    </footer>
  );
}

function HomePage() {
  const [filmOpen, setFilmOpen] = useState(false);

  return (
    <>
      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="container hero-copy">
            <h1 id="hero-title">See how the wire sits.</h1>
            <p>A clinical workspace for conventional fixed-appliance orthodontics.</p>
            <div className="hero-actions">
              <InstallButton />
              <button className="site-link" type="button" onClick={() => setFilmOpen(true)}>
                Watch the film
              </button>
            </div>
          </div>
          <OpeningLoop />
        </section>

        <section className="container workflow" aria-labelledby="workflow-title">
          <h2 id="workflow-title">From records to treatment planning.</h2>
          <div>
            <p>
              Record the case, trace the cephalogram, write the diagnosis and compare treatment plans.
              Each step waits for your approval.
            </p>
            <p>
              Fitting 3D teeth to a patient’s photographs is still in development.
              BracketMotion does not predict tooth movement.
            </p>
          </div>
        </section>

        <section className="install" aria-labelledby="install-title">
          <div className="install__copy">
            <h2 id="install-title">Install it once.</h2>
            <p>Then open it like any other app, on Windows or Mac.</p>
            <InstallButton />
          </div>
          <img src="/film/arch.webp" width={1920} height={1080} loading="lazy"
            alt="A whole upper fixed appliance with a purple continuous chain, seen from the front." />
        </section>
      </main>
      <Footer />
      {filmOpen && <FilmDialog onClose={() => setFilmOpen(false)} />}
    </>
  );
}

// What a browser tab shows in place of the workspace, and where an email or
// sign-in link lands when it opens in one.
function AppEntryPage({ account, onContinue }: {
  account: AccountLink | null;
  onContinue?: () => void;
}) {
  const [outcome, setOutcome] = useState<AccountOutcome | "waiting" | null>(account && "waiting");

  useEffect(() => {
    if (!account) return;
    let active = true;
    void finishAccountLink().then((result) => { if (active) setOutcome(result); });
    return () => { active = false; };
  }, [account]);

  const [title, text] = outcome === "waiting" ? ["Checking your link…", ""]
    : outcome === "ready" ? ["Your account is confirmed.", "Open BracketMotion and sign in if it asks you to."]
      : outcome === "unreachable" ? [
        "The account service could not be reached.",
        "Your account may already be confirmed. Check the connection, open BracketMotion and sign in.",
      ] : outcome === "failed" ? [
        "This link did not work.",
        "It may have expired or been used already. Open BracketMotion and sign in, or create the account again for a new link.",
      ] : ["BracketMotion opens in its own window.", `Already installed? Open it from ${reopenPlace()}.`];

  return (
    <div className="site-shell">
      <Header />
      <main className="container app-entry">
        <div aria-live="polite">
          <h1>{title}</h1>
          {text && <p>{text}</p>}
        </div>
        {outcome !== "waiting" && (
          <div className="hero-actions">
            {onContinue
              ? <button className="site-button" type="button" onClick={onContinue}>Open BracketMotion</button>
              : <InstallButton />}
            {!onContinue && <a className="site-link" href="/">See what it does</a>}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}

// The installed app opens the workspace. An ordinary tab never mounts it.
function AppEntry() {
  const appWindow = useAppWindow();
  const [noticeRead, setNoticeRead] = useState(false);

  if (!appWindow) return <AppEntryPage account={accountLink} />;
  if (accountLink === "failed" && !noticeRead) {
    return <AppEntryPage account={accountLink} onContinue={() => setNoticeRead(true)} />;
  }
  return <ClinicalAppPage />;
}

// The app's own window has no use for the public page.
function HomeEntry() {
  const appWindow = useAppWindow();
  useEffect(() => { if (appWindow) window.location.replace("/app"); }, [appWindow]);
  if (appWindow) return null;
  if (accountLink) return <AppEntryPage account={accountLink} />;
  return <div className="site-shell"><Header /><HomePage /></div>;
}
const clinicalFlow = [
  {
    label: "Case", title: "Clinical Records",
    icon: <path d="M9 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3M9 2h6v4H9zM8 11h8M8 15h8" />,
  },
  {
    label: "Findings", title: "Diagnosis",
    icon: <><circle cx="10" cy="10" r="6.5" /><path d="m15 15 5 5M7 10l2 2 4-4" /></>,
  },
  {
    label: "Plan", title: "Treatment Plans",
    icon: <path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5" />,
  },
  {
    label: "Setup", title: "3D Setup",
    icon: <path d="m12 2 9 5v10l-9 5-9-5V7l9-5ZM3 7l9 5 9-5M12 12v10" />,
  },
  {
    label: "Stages", title: "Mechanics",
    icon: <><path d="M3 7h18M3 17h18" /><circle cx="9" cy="7" r="2.5" /><circle cx="16" cy="17" r="2.5" /></>,
  },
] as const;

type ClinicalSection = (typeof clinicalFlow)[number]["label"];

type PhotoKey = "frontal" | "upperOcclusal" | "lowerOcclusal" | "rightBuccal" | "leftBuccal" | "faceFront" | "smile" | "profile" | "pano" | "ceph";
type CasePhoto = { name: string; file: File; previewUrl: string };

const intraoralPhotoSlots: Array<{ key: PhotoKey; title: string }> = [
  { key: "frontal", title: "Frontal" },
  { key: "upperOcclusal", title: "Upper occlusal" },
  { key: "lowerOcclusal", title: "Lower occlusal" },
  { key: "rightBuccal", title: "Right buccal" },
  { key: "leftBuccal", title: "Left buccal" },
];
// Images remain in the tab and are converted only for an explicit AI draft request.
// Canvas strips file metadata and keeps the five-image request small.
async function prepareDiagnosisPhoto(file: File) {
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 960 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("IMAGE_PROCESSING_UNAVAILABLE");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const encoded = canvas.toDataURL("image/jpeg", 0.7).split(",")[1] || "";
    if (!encoded || encoded.length > 440_000) throw new Error("IMAGE_TOO_LARGE");
    return { mime_type: "image/jpeg", data: encoded };
  } finally {
    image.close();
  }
}

type CephRadiographView = "lateral_cephalogram" | "panoramic_radiograph" | "other" | "uncertain";

async function checkCephRadiographView(file: File): Promise<CephRadiographView> {
  const image = await prepareDiagnosisPhoto(file);
  const result = await invokeBracketMotionClinicalReview({
    mode: "ceph_modality_check",
    image,
  });
  const view = result?.view;
  return view === "lateral_cephalogram" || view === "panoramic_radiograph" ||
    view === "other" ? view : "uncertain";
}

const reviewedCephLandmarks = ["S", "N", "A", "B", "Po", "Or", "Go", "Me"] as const;

// Mark the actual CephViT predictions on a resized image. The AI reviews the
// visible dot/anatomy correspondence; it never returns editable coordinates.
async function prepareCephLandmarkReviewImage(
  file: File, points: CephPoint[], width: number, height: number,
) {
  if (points.length !== cephLandmarks.length || width <= 0 || height <= 0) {
    throw new Error("CEPH_REVIEW_POINTS_INVALID");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("IMAGE_PROCESSING_UNAVAILABLE");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    ctx.textBaseline = "alphabetic";
    ctx.font = "700 14px sans-serif";
    for (const landmark of reviewedCephLandmarks) {
      const point = points[cephLandmarks.indexOf(landmark)];
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
          point.x < 0 || point.x > width || point.y < 0 || point.y > height) {
        throw new Error("CEPH_REVIEW_POINTS_INVALID");
      }
      const x = point.x * canvas.width / width;
      const y = point.y * canvas.height / height;
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#dc3348";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
      const labelX = Math.max(3, Math.min(canvas.width - 28, x + 8));
      const labelY = Math.max(17, Math.min(canvas.height - 4, y - 8));
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#161923";
      ctx.strokeText(landmark, labelX, labelY);
      ctx.fillStyle = "#fff18b";
      ctx.fillText(landmark, labelX, labelY);
    }
    const data = canvas.toDataURL("image/jpeg", 0.68).split(",")[1] || "";
    if (!data || data.length > 440_000) throw new Error("CEPH_REVIEW_IMAGE_TOO_LARGE");
    return { mime_type: "image/jpeg", data };
  } finally {
    bitmap.close();
  }
}

async function reviewCephLandmarks(
  file: File, points: CephPoint[], width: number, height: number,
): Promise<CephQualityReview> {
  const image = await prepareCephLandmarkReviewImage(file, points, width, height);
  const result = await invokeBracketMotionClinicalReview({
    mode: "ceph_landmark_review",
    image,
  });
  const rawReview = result?.review;
  const flags: CephQualityReview["flags"] = [];
  for (const flag of Array.isArray(rawReview?.flags) ? rawReview.flags : []) {
    if (!reviewedCephLandmarks.includes(flag?.landmark) ||
        typeof flag?.reason !== "string" || !flag.reason.trim() ||
        flags.some((item) => item.landmark === flag.landmark)) continue;
    flags.push({ landmark: flag.landmark, reason: flag.reason.trim().slice(0, 180) });
    if (flags.length >= reviewedCephLandmarks.length) break;
  }
  return {
    assessment: flags.length ? "review_required" :
      rawReview?.assessment === "no_obvious_issue" ? "no_obvious_issue" : "uncertain",
    flags,
  };
}

const facialPhotoSlots: Array<{ key: PhotoKey; title: string }> = [
  { key: "faceFront", title: "Frontal face" },
  { key: "smile", title: "Smile" },
  { key: "profile", title: "Right profile" },
];
const radiographSlots: Array<{ key: PhotoKey; title: string }> = [
  { key: "pano", title: "Panoramic radiograph" },
  { key: "ceph", title: "Lateral cephalogram" },
];

type CaseDetailsState = {
  age: string;
  sex: string;
  patientStage: string;
  growthStatus: string;
  chiefComplaint: string;
  medicalHistory: string;
  dentalHistory: string;
  notes: string;
};

type FindingsState = {
  oralHygiene: string;
  periodontalStatus: string;
  activeCaries: string;
  restorativeConsiderations: string;
  missingTeeth: string;
  impactedTeeth: string;
  unsuitableTeeth: string;
  profile: string;
  lipCompetence: string;
  facialVerticalPattern: string;
  facialAsymmetry: string;
  smileConcern: string;
  molarRight: string;
  molarLeft: string;
  canineRight: string;
  canineLeft: string;
  overjet: string;
  overbite: string;
  maxillaryCrowding: string;
  mandibularCrowding: string;
  upperMidline: string;
  lowerMidline: string;
  midlineDiscrepancy: string;
  curveOfSpee: string;
  crossbite: string;
  scissorBite: string;
  rotations: string;
  skeletalAp: string;
  skeletalVertical: string;
  maxillaryIncisors: string;
  mandibularIncisors: string;
  cephConcern: string;
};

const emptyCaseDetails: CaseDetailsState = {
  age: "",
  sex: "Not specified",
  patientStage: "Not specified",
  growthStatus: "Uncertain",
  chiefComplaint: "Improve my smile.",
  medicalHistory: "Not provided",
  dentalHistory: "Not provided",
  notes: "Not provided",
};

const emptyFindings: FindingsState = {
  oralHygiene: "",
  periodontalStatus: "",
  activeCaries: "",
  restorativeConsiderations: "",
  missingTeeth: "",
  impactedTeeth: "",
  unsuitableTeeth: "",
  profile: "",
  lipCompetence: "",
  facialVerticalPattern: "",
  facialAsymmetry: "",
  smileConcern: "",
  molarRight: "",
  molarLeft: "",
  canineRight: "",
  canineLeft: "",
  overjet: "",
  overbite: "",
  maxillaryCrowding: "",
  mandibularCrowding: "",
  upperMidline: "",
  lowerMidline: "",
  midlineDiscrepancy: "",
  curveOfSpee: "",
  crossbite: "",
  scissorBite: "",
  rotations: "",
  skeletalAp: "",
  skeletalVertical: "",
  maxillaryIncisors: "",
  mandibularIncisors: "",
  cephConcern: "",
};

type TreatmentOption = {
  title: string;
  aims: string;
  mechanics: string;
  checks: string;
};

// The clinical AI reports source IDs separately. Never show machine references
// inside clinician-editable narrative text.
function cleanAiSourceMarkers(value: string) {
  return value.replace(/\s*\[\s*PROFFIT_2025_[A-Z0-9_]+(?:\s*[,;]\s*PROFFIT_2025_[A-Z0-9_]+)*\s*\]/g, "")
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

const emptyTreatmentOptions = (): TreatmentOption[] =>
  Array.from({ length: 3 }, () => ({ title: "", aims: "", mechanics: "", checks: "" }));

const emptyPlan: TreatmentPlanState = {
  problemList: "",
  goals: "",
  primaryStrategy: "",
  alternativeStrategy: "",
  options: emptyTreatmentOptions(),
  selectedOption: null,
  informationGaps: "",
};

type DiagnosisState = {
  summary: string;
  interpretation: string;
  informationGaps: string;
  approved: boolean;
};

const emptyDiagnosis: DiagnosisState = {
  summary: "",
  interpretation: "",
  informationGaps: "",
  approved: false,
};

type DiagnosisReviewResult = {
  case_summary?: string;
  clinical_assessment?: string;
  missing_information?: string[];
  structured_findings?: Partial<FindingsState>;
};

type StoredRecordsState = {
  details?: Partial<CaseDetailsState>;
  findings?: Partial<FindingsState>;
  diagnosis?: Partial<DiagnosisState>;
};

// The step beside its page: what it still needs, and one next thing to do.
function CaseInspector({
  checks,
  scopeIssue,
  canAdvance,
  advanceLabel,
  onAdvance,
  onShow,
}: {
  checks: StepCheck[];
  scopeIssue: string;
  canAdvance: boolean;
  advanceLabel: string;
  onAdvance: () => void;
  onShow: (part: string) => void;
}) {
  const [open, setOpen] = useState(false); // only where the list has no room of its own
  const next = checks.find((check) => !check.done);
  const count = `${checks.filter((check) => check.done).length} of ${checks.length} done`;

  return (
    <aside className="app-inspector" aria-label="This step">
      <div className="app-inspector__header">
        <h2>This step</h2>
        <span>{count}</span>
        <button type="button" aria-expanded={open} aria-controls="step-checks"
          onClick={() => setOpen((current) => !current)}>
          {scopeIssue ? "Planning restricted" : count}
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 12.5 5-5 5 5" /></svg>
        </button>
      </div>
      <div id="step-checks" className={`app-inspector__checks${open ? " is-open" : ""}`}>
        {scopeIssue && (
          <p className="app-inspector__blocked">
            <strong>Planning restricted</strong>
            {scopeIssue}. Treatment planning stays closed for this saved case.
          </p>
        )}
        <ul>
          {checks.map((check) => (
            <li key={check.label}>
              <button type="button"
                className={check.done ? "is-done" : check === next ? "is-next" : ""}
                onClick={() => { setOpen(false); onShow(check.part); }}>
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <circle cx="10" cy="10" r="7.5" />
                  {check.done && <path d="m6.8 10.2 2.3 2.3 4.2-4.8" />}
                </svg>
                <span>
                  <strong>{check.label}</strong>
                  {check.note && <span>{check.note}</span>}
                </span>
                <span className="visually-hidden">{check.done ? "done" : "to do"}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="app-inspector__footer">
        {canAdvance ? (
          <button className="app-primary-action" type="button" onClick={onAdvance}>
            {advanceLabel}
          </button>
        ) : next && !scopeIssue && (
          <button className="app-next-action" type="button" onClick={() => onShow(next.part)}>
            {next.action}
          </button>
        )}
      </div>
    </aside>
  );
}

function CasePhotoSlot({
  slot,
  photo,
  onPhotoChange,
}: {
  slot: { key: PhotoKey; title: string };
  photo?: CasePhoto;
  onPhotoChange: (key: PhotoKey, file: File | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="case-photo-slot" data-needed={photo ? undefined : ""}>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp"
        aria-label={slot.title}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) onPhotoChange(slot.key, file);
          event.currentTarget.value = "";
        }}
      />
      <button
        className="case-photo-slot__preview"
        type="button"
        aria-label={(photo ? "Replace " : "Add ") + slot.title}
        onClick={() => inputRef.current?.click()}
      >
        {photo ? (
          <img src={photo.previewUrl} alt={slot.title + " local preview"} />
        ) : (
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
        )}
      </button>
      <div className="case-photo-slot__caption">
        <strong>{slot.title}</strong>
        {photo && (
          <button
            className="case-photo-slot__remove"
            type="button"
            onClick={() => onPhotoChange(slot.key, null)}
            aria-label={"Remove " + slot.title}
            title="Remove"
          >
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.5 5.5 9 9M14.5 5.5l-9 9" /></svg>
          </button>
        )}
      </div>
    </div>
  );
}

function CaseRecordsView({
  caseLabel,
  onCaseLabel,
  caseDetails,
  onCaseDetail,
  photos,
  onPhotoChange,
  photoError,
}: {
  caseLabel: string;
  onCaseLabel: (value: string) => void;
  caseDetails: CaseDetailsState;
  onCaseDetail: (field: keyof CaseDetailsState, value: string) => void;
  photos: Partial<Record<PhotoKey, CasePhoto>>;
  onPhotoChange: (key: PhotoKey, file: File | null) => void;
  photoError: string;
}) {
  const missing = missingCaseDetails(caseLabel, caseDetails);
  const needs = (name: string) => missing.some((item) => item.startsWith(name)) ? "" : undefined;

  return (
    <div className="case-workflow-page">
      <div className="case-workflow-page__header">
        <h1>Clinical Records</h1>
      </div>

      <div className="case-content-grid case-content-grid--records">
      <section className="case-section" aria-labelledby="case-details-title">
        <div className="case-section__heading">
          <div><h2 id="case-details-title">Patient and clinical history</h2></div>
        </div>
        <div className="case-form-grid">
          <label data-needed={needs("patient label")}>
            <span>Patient label / case ID</span>
            <input value={caseLabel} onChange={(event) => onCaseLabel(event.target.value)} placeholder="Patient name or case ID" type="text" />
          </label>
          <div className="number-field" data-needed={needs("age")}>
            <label htmlFor="case-record-age">Age at records</label>
            <NumberInput
              id="case-record-age"
              label="age at records"
              value={caseDetails.age}
              min="12"
              onChange={(value) => onCaseDetail("age", value)}
            />
          </div>
          <label>
            <span>Sex (optional)</span>
            <UiSelect
              value={caseDetails.sex}
              onChange={(value) => onCaseDetail("sex", value)}
              options={["Not specified", "Female", "Male"]}
              ariaLabel="Sex (optional)"
            />
          </label>
          <label data-needed={needs("patient stage")}>
            <span>Patient stage</span>
            <UiSelect
              value={caseDetails.patientStage}
              onChange={(value) => onCaseDetail("patientStage", value)}
              options={["Not specified", "Adult", "Adolescent"]}
              ariaLabel="Patient stage"
            />
          </label>
          <label>
            <span>Growth status</span>
            <UiSelect
              value={caseDetails.growthStatus}
              onChange={(value) => onCaseDetail("growthStatus", value)}
              options={["Adult", "Prepubertal", "Pubertal", "Postpubertal", "Uncertain"]}
              ariaLabel="Growth status"
            />
          </label>
          <label className="case-form-grid__wide" data-needed={needs("chief complaint")}>
            <span>Chief complaint / treatment goal</span>
            <input
              value={caseDetails.chiefComplaint}
              type="text"
              onChange={(event) => onCaseDetail("chiefComplaint", event.target.value)}
            />
          </label>
          <label className="case-form-grid__wide">
            <span>Medical history</span>
            <input
              value={caseDetails.medicalHistory}
              type="text"
              onChange={(event) => onCaseDetail("medicalHistory", event.target.value)}
            />
          </label>
          <label className="case-form-grid__wide">
            <span>Dental / orthodontic history</span>
            <input
              value={caseDetails.dentalHistory}
              type="text"
              onChange={(event) => onCaseDetail("dentalHistory", event.target.value)}
            />
          </label>
          <label className="case-form-grid__wide">
            <span>Allergies / habits / clinical notes</span>
            <input
              value={caseDetails.notes}
              type="text"
              onChange={(event) => onCaseDetail("notes", event.target.value)}
            />
          </label>
        </div>
      </section>
      <section className="case-section" aria-labelledby="intraoral-photos-title">
        <div className="case-section__heading">
          <div><h2 id="intraoral-photos-title">Five intraoral photographs</h2></div>
        </div>
        <div className="case-photo-grid">
          {intraoralPhotoSlots.map((slot) => (
            <CasePhotoSlot
              key={slot.key}
              slot={slot}
              photo={photos[slot.key]}
              onPhotoChange={onPhotoChange}
            />
          ))}
        </div>
        {photoError && <p className="case-photo-error" role="alert">{photoError}</p>}
        <p className="case-photo-note">JPG, PNG or WebP, up to 12 MB. Images stay in this tab and are not saved.</p>
      </section>
      <section className="case-section" aria-labelledby="facial-photos-title">
        <div className="case-section__heading">
          <div><h2 id="facial-photos-title">Facial photographs</h2></div>
        </div>
        <div className="case-photo-grid case-photo-grid--additional">
          {facialPhotoSlots.map((slot) => (
            <CasePhotoSlot key={slot.key} slot={slot} photo={photos[slot.key]} onPhotoChange={onPhotoChange} />
          ))}
        </div>
      </section>
      <section className="case-section" aria-labelledby="radiographs-title">
        <div className="case-section__heading">
          <div><h2 id="radiographs-title">Radiographic records</h2></div>
        </div>
        <div className="case-photo-grid case-photo-grid--radiographs">
          {radiographSlots.map((slot) => (
            <CasePhotoSlot key={slot.key} slot={slot} photo={photos[slot.key]} onPhotoChange={onPhotoChange} />
          ))}
        </div>
      </section>
      </div>
    </div>
  );
}


function FindingsView({
  findings,
  onFindingChange,
  diagnosis,
  onDiagnosisChange,
  onApproveDiagnosis,
  onGenerateDiagnosis,
  onSignIn,
  sessionActive,
  diagnosisLoading,
  diagnosisError,
  planningReady,
  cephPhoto,
  cephTrace,
  onCephTraceChange,
  onApproveCeph,
  onOpenRecords,
}: {
  findings: FindingsState;
  onFindingChange: (field: keyof FindingsState, value: string) => void;
  diagnosis: DiagnosisState;
  onDiagnosisChange: (field: "summary" | "interpretation" | "informationGaps", value: string) => void;
  onApproveDiagnosis: () => void;
  onGenerateDiagnosis: () => void;
  onSignIn: () => void;
  sessionActive: boolean;
  diagnosisLoading: boolean;
  diagnosisError: string;
  planningReady: boolean;
  cephPhoto?: CasePhoto;
  cephTrace: CephTrace | null;
  onCephTraceChange: (next: CephTrace | null) => void;
  onApproveCeph: (next: CephTrace) => void;
  onOpenRecords: () => void;
}) {
  return (
    <div className="case-workflow-page">
      <div className="case-workflow-page__header">
        <h1>Diagnosis</h1>
      </div>

      <section className="ai-review-card" aria-label="Diagnosis draft">
        <div className="ai-review-gate" aria-busy={diagnosisLoading}>
          <div>
            <strong>Diagnosis draft</strong>
            <p>Sends the case record and ten images for AI review.</p>
          </div>
          <button
            className="ai-review-button"
            type="button"
            disabled={diagnosisLoading || (sessionActive && !planningReady)}
            aria-busy={diagnosisLoading}
            onClick={sessionActive ? onGenerateDiagnosis : onSignIn}
          >
            {!sessionActive ? "Sign in to prepare" : diagnosisLoading ? "Reviewing photographs…" : "Prepare diagnosis"}
          </button>
        </div>
        {diagnosisError && <div className="ai-review-error" role="alert">{diagnosisError}</div>}

      </section>

      <div className="case-content-grid case-content-grid--diagnosis">
        <div className="case-content-column">
      <section className="case-section" aria-labelledby="diagnosis-draft-title" aria-busy={diagnosisLoading}>
        <div className="case-section__heading">
          <div>
            <h2 id="diagnosis-draft-title">Clinical diagnosis</h2>
          </div>
          <span className={diagnosis.approved ? "ai-review-status is-ready" : "ai-review-status"}>
            {diagnosis.approved ? "Approved" : "Draft"}
          </span>
        </div>

        <div className="finding-grid">
          <label className="finding-grid__wide" data-needed={diagnosis.summary.trim() ? undefined : ""}>
            <span>Diagnostic summary</span>
            <textarea
              className="plan-textarea"
              rows={4}
              value={diagnosis.summary}
              onChange={(event) => onDiagnosisChange("summary", event.target.value)}
              aria-label="Diagnostic summary"
            />
          </label>
          <label className="finding-grid__wide" data-needed={diagnosis.interpretation.trim() ? undefined : ""}>
            <span>Clinical interpretation</span>
            <textarea
              className="plan-textarea"
              rows={4}
              value={diagnosis.interpretation}
              onChange={(event) => onDiagnosisChange("interpretation", event.target.value)}
              aria-label="Clinical interpretation"
            />
          </label>
          <label className="finding-grid__wide">
            <span>Information to confirm</span>
            <textarea
              className="plan-textarea"
              rows={3}
              value={diagnosis.informationGaps}
              onChange={(event) => onDiagnosisChange("informationGaps", event.target.value)}
              aria-label="Information to confirm"
            />
          </label>
        </div>

        <div id="diagnosis-approval" tabIndex={-1}
          className={`plan-approval-panel${diagnosis.approved ? " is-approved" : ""}`}>
          <div>
            <strong>{diagnosis.approved ? "Diagnosis approved" : "Clinician confirmation"}</strong>
          </div>
          {!diagnosis.approved && (
            <button
              className="app-primary-action plan-approve-button"
              type="button"
              disabled={!planningReady || !diagnosis.summary.trim() || !diagnosis.interpretation.trim()}
              onClick={(event) => { keepPlace(event); onApproveDiagnosis(); }}
            >
              Approve diagnosis
            </button>
          )}
        </div>
      </section>
      <section className="case-section" aria-labelledby="oral-title" aria-busy={diagnosisLoading}>
        <div className="case-section__heading">
          <div>
            <h2 id="oral-title">Oral + periodontal</h2>
          </div>
        </div>

        <div className="finding-grid">
          <label>
            <span>Oral hygiene</span>
            <UiSelect value={findings.oralHygiene} onChange={(value) => onFindingChange("oralHygiene", value)} options={["Not assessed", "Acceptable","Concern"]} ariaLabel="Oral hygiene" />
          </label>
          <label>
            <span>Gingival / periodontal status</span>
            <UiSelect value={findings.periodontalStatus} onChange={(value) => onFindingChange("periodontalStatus", value)} options={["Not assessed", "Healthy","Concern"]} ariaLabel="Gingival / periodontal status" />
          </label>
          <label>
            <span>Active caries / untreated pathology</span>
            <UiSelect value={findings.activeCaries} onChange={(value) => onFindingChange("activeCaries", value)} options={["Not assessed", "No","Yes"]} ariaLabel="Active caries / untreated pathology" />
          </label>
          <label>
            <span>Restorative / prosthetic considerations</span>
            <UiSelect value={findings.restorativeConsiderations} onChange={(value) => onFindingChange("restorativeConsiderations", value)} options={["Not assessed", "None","Present"]} ariaLabel="Restorative / prosthetic considerations" />
          </label>
          <label>
            <span>Missing permanent teeth</span>
            <input value={findings.missingTeeth} onChange={(event) => onFindingChange("missingTeeth", event.target.value)} type="text" />
          </label>
          <label>
            <span>Impacted / unerupted teeth</span>
            <input value={findings.impactedTeeth} onChange={(event) => onFindingChange("impactedTeeth", event.target.value)} type="text" />
          </label>
          <label className="finding-grid__wide">
            <span>Teeth unsuitable for routine orthodontic movement</span>
            <input value={findings.unsuitableTeeth} onChange={(event) => onFindingChange("unsuitableTeeth", event.target.value)} type="text" />
          </label>
        </div>
      </section>


        </div>
        <div className="case-content-column">
      <section className="case-section" aria-labelledby="occlusion-title" aria-busy={diagnosisLoading}>
        <div className="case-section__heading">
          <div>
            <h2 id="occlusion-title">Occlusion</h2>
          </div>
        </div>

        <div className="finding-grid">
          <label>
            <span>Molar relationship — right</span>
            <UiSelect value={findings.molarRight} onChange={(value) => onFindingChange("molarRight", value)} options={["Not assessed", "Class I","Class II","Class III"]} ariaLabel="Molar relationship — right" />
          </label>
          <label>
            <span>Molar relationship — left</span>
            <UiSelect value={findings.molarLeft} onChange={(value) => onFindingChange("molarLeft", value)} options={["Not assessed", "Class I","Class II","Class III"]} ariaLabel="Molar relationship — left" />
          </label>
          <label>
            <span>Canine relationship — right</span>
            <UiSelect value={findings.canineRight} onChange={(value) => onFindingChange("canineRight", value)} options={["Not assessed", "Class I","Class II","Class III"]} ariaLabel="Canine relationship — right" />
          </label>
          <label>
            <span>Canine relationship — left</span>
            <UiSelect value={findings.canineLeft} onChange={(value) => onFindingChange("canineLeft", value)} options={["Not assessed", "Class I","Class II","Class III"]} ariaLabel="Canine relationship — left" />
          </label>
          <label>
            <span>Overjet</span>
            <div className="field-with-unit"><NumberInput id="finding-overjet" label="overjet" value={findings.overjet} onChange={(value) => onFindingChange("overjet", value)} /><small>mm</small></div>
          </label>
          <label>
            <span>Overbite</span>
            <div className="field-with-unit"><NumberInput id="finding-overbite" label="overbite" value={findings.overbite} onChange={(value) => onFindingChange("overbite", value)} /><small>%</small></div>
          </label>
          <label>
            <span>Maxillary crowding / spacing</span>
            <div className="field-with-unit"><NumberInput id="finding-maxillaryCrowding" label="maxillaryCrowding" value={findings.maxillaryCrowding} onChange={(value) => onFindingChange("maxillaryCrowding", value)} /><small>mm</small></div>
          </label>
          <label>
            <span>Mandibular crowding / spacing</span>
            <div className="field-with-unit"><NumberInput id="finding-mandibularCrowding" label="mandibularCrowding" value={findings.mandibularCrowding} onChange={(value) => onFindingChange("mandibularCrowding", value)} /><small>mm</small></div>
          </label>
          <label>
            <span>Upper dental midline to face</span>
            <input value={findings.upperMidline} onChange={(event) => onFindingChange("upperMidline", event.target.value)} type="text" />
          </label>
          <label>
            <span>Lower dental midline to face</span>
            <input value={findings.lowerMidline} onChange={(event) => onFindingChange("lowerMidline", event.target.value)} type="text" />
          </label>
          <label>
            <span>Upper-to-lower midline discrepancy</span>
            <div className="field-with-unit"><NumberInput id="finding-midlineDiscrepancy" label="midlineDiscrepancy" value={findings.midlineDiscrepancy} onChange={(value) => onFindingChange("midlineDiscrepancy", value)} /><small>mm</small></div>
          </label>
          <label>
            <span>Curve of Spee</span>
            <UiSelect value={findings.curveOfSpee} onChange={(value) => onFindingChange("curveOfSpee", value)} options={["Not assessed", "Flat","Mild","Moderate","Deep"]} ariaLabel="Curve of Spee" />
          </label>
          <label>
            <span>Anterior / posterior crossbite</span>
            <input value={findings.crossbite} onChange={(event) => onFindingChange("crossbite", event.target.value)} type="text" />
          </label>
          <label>
            <span>Scissor bite</span>
            <input value={findings.scissorBite} onChange={(event) => onFindingChange("scissorBite", event.target.value)} type="text" />
          </label>
          <label className="finding-grid__wide">
            <span>Important rotations / displacements</span>
            <input value={findings.rotations} onChange={(event) => onFindingChange("rotations", event.target.value)} type="text" />
          </label>
        </div>
      </section>
      <section className="case-section" aria-labelledby="facial-title" aria-busy={diagnosisLoading}>
        <div className="case-section__heading">
          <div>
            <h2 id="facial-title">Facial + soft tissue</h2>
          </div>
        </div>

        <div className="finding-grid">
          <label>
            <span>Profile</span>
            <UiSelect value={findings.profile} onChange={(value) => onFindingChange("profile", value)} options={["Not assessed", "Convex","Straight","Concave"]} ariaLabel="Profile" />
          </label>
          <label>
            <span>Lip competence</span>
            <UiSelect value={findings.lipCompetence} onChange={(value) => onFindingChange("lipCompetence", value)} options={["Not assessed", "Competent","Incompetent"]} ariaLabel="Lip competence" />
          </label>
          <label>
            <span>Facial vertical pattern</span>
            <UiSelect value={findings.facialVerticalPattern} onChange={(value) => onFindingChange("facialVerticalPattern", value)} options={["Not assessed", "Low","Average","High"]} ariaLabel="Facial vertical pattern" />
          </label>
          <label>
            <span>Facial asymmetry</span>
            <UiSelect value={findings.facialAsymmetry} onChange={(value) => onFindingChange("facialAsymmetry", value)} options={["Not assessed", "None","Present"]} ariaLabel="Facial asymmetry" />
          </label>
          <label className="finding-grid__wide">
            <span>Smile / incisor display concern</span>
            <input value={findings.smileConcern} onChange={(event) => onFindingChange("smileConcern", event.target.value)} type="text" />
          </label>
        </div>
      </section>
        </div>
      <section className="case-section case-ceph-section" aria-labelledby="ceph-title">
        <div className="case-section__heading">
          <div><h2 id="ceph-title">Cephalometric analysis</h2></div>
        </div>
        <Suspense fallback={<p role="status">Opening cephalometric analysis…</p>}>
          <CephAnalysis
            photo={cephPhoto}
            trace={cephTrace}
            onTraceChange={onCephTraceChange}
            onApprove={onApproveCeph}
            onOpenRecords={onOpenRecords}
            sessionActive={sessionActive}
            onSignIn={onSignIn}
            onCheckModality={checkCephRadiographView}
            onReviewLandmarks={reviewCephLandmarks}
          />
        </Suspense>
      </section>
      </div>
    </div>
  );
}


type TreatmentPlanState = {
  problemList: string;
  goals: string;
  primaryStrategy: string;
  alternativeStrategy: string;
  options: TreatmentOption[];
  selectedOption: number | null;
  informationGaps: string;
};

// An approval takes its own button away, so the keyboard stays with the panel.
const keepPlace = (event: React.MouseEvent<HTMLElement>) =>
  event.currentTarget.closest<HTMLElement>("[tabindex]")?.focus({ preventScroll: true });

type AiReviewMode = "diagnosis_draft" | "treatment_suggestions" | "stage_review";

function TreatmentPlanView({
  planningReady,
  scopeIssue,
  plan,
  planApproved,
  sessionActive,
  suggestionsLoading,
  suggestionsError,
  onGenerate,
  onSignIn,
  onPlanChange,
  onOptionChange,
  onSelectOption,
  onApprove,
}: {
  planningReady: boolean;
  scopeIssue: string;
  plan: TreatmentPlanState;
  planApproved: boolean;
  sessionActive: boolean;
  suggestionsLoading: boolean;
  suggestionsError: string;
  onGenerate: () => void;
  onSignIn: () => void;
  onPlanChange: (field: "problemList" | "goals" | "informationGaps", value: string) => void;
  onOptionChange: (index: number, field: keyof TreatmentOption, value: string) => void;
  onSelectOption: (index: number) => void;
  onApprove: () => void;
}) {
  const selected = plan.selectedOption === null ? null : plan.options[plan.selectedOption];
  const [manualOptions, setManualOptions] = useState(false);
  const [confirmRegeneration, setConfirmRegeneration] = useState(false);
  const hasDraftOptions = plan.options.some((option) =>
    Object.values(option).some((value) => value.trim()),
  );
  const canApprove = Boolean(
    planningReady && plan.problemList.trim() && plan.goals.trim() &&
    selected && Object.values(selected).every((value) => value.trim()),
  );

  if (!planningReady) {
    return (
      <div className="case-workflow-page">
        <div className="case-workflow-page__header">
          <h1>Treatment Plans</h1>
        </div>
        <div className="plan-blocked-card" role="status">
          <strong>{scopeIssue ? "Planning restricted" : "Case not planning-ready"}</strong>
          <p>
            {scopeIssue
              ? scopeIssue + " remains restricted for this saved case."
              : "Complete the required clinical records in Clinical Records and Diagnosis."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="case-workflow-page case-workflow-page--plan">
      <div className="case-workflow-page__header">
        <h1>Treatment Plans</h1>
      </div>

      <section className="ai-review-card" aria-labelledby="ai-treatment-suggestions">
        <div className="ai-review-gate" aria-busy={suggestionsLoading}>
          <div>
            <h2 id="ai-treatment-suggestions">Treatment suggestions</h2>
            <p>Sends the case record, facial photographs and radiographs for AI review.</p>
          </div>
          <button
            type="button"
            className={"ai-review-button" + (hasDraftOptions ? " is-quiet" : "")}
            disabled={suggestionsLoading || confirmRegeneration}
            aria-busy={suggestionsLoading}
            onClick={!sessionActive ? onSignIn : hasDraftOptions ? () => setConfirmRegeneration(true) : onGenerate}
          >
            {!sessionActive ? "Sign in to prepare" : suggestionsLoading ? "Preparing options…" : hasDraftOptions ? "Regenerate options" : "Prepare options"}
          </button>
        </div>
        {confirmRegeneration && (
          <div className="ai-review-gate" role="group" aria-label="Confirm treatment option regeneration">
            <div>
              <strong>Replace these options?</strong>
              <p>Your edits are replaced and the plan approval is withdrawn.</p>
            </div>
            <button type="button" className="app-quiet-button" onClick={() => setConfirmRegeneration(false)}>
              Cancel
            </button>
            <button type="button" className="ai-review-button" disabled={suggestionsLoading}
              onClick={() => { setConfirmRegeneration(false); onGenerate(); }}>
              Replace options
            </button>
          </div>
        )}
        {suggestionsError && <div className="ai-review-error" role="alert">{suggestionsError}</div>}
      </section>

      <section className="case-section" aria-labelledby="problem-list-title" aria-busy={suggestionsLoading}>
        <div className="case-section__heading"><div><h2 id="problem-list-title">Problem list and treatment goals</h2></div></div>
        <div className="plan-objectives-grid">
          <label data-needed={plan.problemList.trim() ? undefined : ""}>
            <span>Clinical problem list</span>
            <textarea
              className="plan-textarea"
              aria-label="Clinical problem list"
              rows={3}
              value={cleanAiSourceMarkers(plan.problemList)}
              onChange={(event) => onPlanChange("problemList", event.target.value)}
            />
          </label>
          <label data-needed={plan.goals.trim() ? undefined : ""}>
            <span>Treatment objectives</span>
            <textarea
              className="plan-textarea"
              aria-label="Treatment objectives"
              rows={3}
              value={cleanAiSourceMarkers(plan.goals)}
              onChange={(event) => onPlanChange("goals", event.target.value)}
            />
          </label>
        </div>
      </section>

      {!hasDraftOptions && !manualOptions && (
        <div id="treatment-options" className="case-section plan-options-empty">
          <strong>No treatment options yet</strong>
          <button className="app-quiet-button" type="button" onClick={() => setManualOptions(true)}>
            Enter manually
          </button>
        </div>
      )}

      {(hasDraftOptions || manualOptions) && (
      <div id="treatment-options" className="plan-strategy-grid" role="group" aria-label="Treatment suggestion options">
        {plan.options.map((option, index) => {
          if (!manualOptions && !Object.values(option).some((value) => value.trim())) return null;
          const isSelected = plan.selectedOption === index;
          const label = String.fromCharCode(65 + index);
          return (
            <section
              className={"case-section plan-strategy-card" + (isSelected ? " is-primary" : "")}
              aria-label={"Plan " + label}
              key={index}
            >
              <div className="case-section__heading">
                <div><h2>{"Plan " + label}</h2></div>
                <button
                  className="app-quiet-button"
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectOption(index)}
                >
                  {isSelected ? "Selected" : "Select"}
                </button>
              </div>

              <label className="plan-option-field" data-needed={isSelected && !option.title.trim() ? "" : undefined}>
                <span>Approach</span>
                <input
                  type="text"
                  value={cleanAiSourceMarkers(option.title)}
                  aria-label={"Plan " + label + " approach"}
                  placeholder="Enter approach"
                  onChange={(event) => onOptionChange(index, "title", event.target.value)}
                />
              </label>
              <label className="plan-option-field" data-needed={isSelected && !option.aims.trim() ? "" : undefined}>
                <span>Primary aims</span>
                <textarea
                  className="plan-textarea"
                  rows={3}
                  value={cleanAiSourceMarkers(option.aims)}
                  aria-label={"Plan " + label + " aims"}
                  onChange={(event) => onOptionChange(index, "aims", event.target.value)}
                />
              </label>
              <label className="plan-option-field" data-needed={isSelected && !option.mechanics.trim() ? "" : undefined}>
                <span>Proposed mechanics</span>
                <textarea
                  className="plan-textarea"
                  rows={4}
                  value={cleanAiSourceMarkers(option.mechanics)}
                  aria-label={"Plan " + label + " mechanics"}
                  onChange={(event) => onOptionChange(index, "mechanics", event.target.value)}
                />
              </label>
              <label className="plan-option-field" data-needed={isSelected && !option.checks.trim() ? "" : undefined}>
                <span>Considerations and checks</span>
                <textarea
                  className="plan-textarea"
                  rows={3}
                  value={cleanAiSourceMarkers(option.checks)}
                  aria-label={"Plan " + label + " considerations"}
                  onChange={(event) => onOptionChange(index, "checks", event.target.value)}
                />
              </label>
            </section>
          );
        })}
      </div>
      )}

      {hasDraftOptions && !manualOptions && plan.options.some((option) => !option.title.trim()) && (
        <div className="case-section">
          <button type="button" className="app-quiet-button" onClick={() => setManualOptions(true)}>
            Add an alternative manually
          </button>
        </div>
      )}

      {plan.informationGaps && (
        <section className="case-section" aria-labelledby="treatment-evidence-title">
          <div className="case-section__heading"><div><h2 id="treatment-evidence-title">Information to confirm</h2></div></div>
          <textarea
            className="plan-textarea"
            rows={3}
            value={cleanAiSourceMarkers(plan.informationGaps)}
            aria-label="Treatment information to confirm"
            onChange={(event) => onPlanChange("informationGaps", event.target.value)}
          />
        </section>
      )}

      <section id="plan-approval" tabIndex={-1} aria-label="Clinical Plan Approval"
        className={"plan-approval-panel" + (planApproved ? " is-approved" : "")}>
        <div>
          <strong>{planApproved
            ? "Plan " + String.fromCharCode(65 + (plan.selectedOption ?? 0)) + " approved"
            : plan.selectedOption === null
              ? "Select a treatment option"
              : "Review Plan " + String.fromCharCode(65 + plan.selectedOption) + " before approval"}
          </strong>
        </div>
        {!planApproved && (
          <button
            className="app-primary-action plan-approve-button"
            type="button"
            disabled={!canApprove}
            onClick={(event) => { keepPlace(event); onApprove(); }}
          >
            Approve selected plan
          </button>
        )}
      </section>
    </div>
  );
}

function AuthDialog({
  open,
  session,
  unsaved,
  onSave,
  onClose,
}: {
  open: boolean;
  session: BracketMotionSession | null;
  unsaved: boolean;
  onSave: () => Promise<boolean>;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [saveFailed, setSaveFailed] = useState(false);
  const signOutRequestRef = useRef(0);

  const dialogRef = useRef<HTMLElement>(null);

  // Into the dialog, and back to the control that opened it.
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    dialogRef.current?.querySelector("button")?.focus();
    return () => { if (opener instanceof HTMLElement) opener.focus({ preventScroll: true }); };
  }, [open]);

  useEffect(() => {
    signOutRequestRef.current += 1;
    if (!open) return;
    setSaveFailed(false);
    setMessage("");
    setPassword("");
    setShowPassword(false);
    const onDialogKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(
        document.querySelectorAll<HTMLElement>(
          ".auth-dialog button:not(:disabled), .auth-dialog input:not(:disabled)",
        ),
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onDialogKeyDown);
    return () => window.removeEventListener("keydown", onDialogKeyDown);
  }, [open]);

  if (!open) return null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;
        onClose();
        return;
      }

      if (!fullName.trim()) {
        setMessage("Enter your name to create the account.");
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: new URL("/app", window.location.origin).toString(),
          data: {
            full_name: fullName.trim(),
            default_level: "undergraduate",
            favorite_subjects: ["operative", "endodontics", "orthodontics"],
            preferred_output_styles: [
              "bullet_points",
              "osce_checklists",
              "short_notes",
            ],
          },
        },
      });

      if (error) throw error;

      if (data.session) {
        onClose();
      } else {
        setMessage("Account created. Check your email to confirm it, then sign in.");
        setPassword("");
        setMode("login");
      }
    } catch (cause) {
      const raw = cause instanceof Error ? cause.message.toLowerCase() : "";
      setMessage(
        !navigator.onLine
          ? "You are offline. Reconnect to continue."
          : raw.includes("invalid login credentials")
            ? "These details do not match a DentAIstudy account."
            : raw.includes("email not confirmed")
              ? "Confirm your email first, using the link we sent you."
              : raw.includes("user already registered")
                ? "An account already exists with this email. Sign in instead."
                : "Authentication failed. Check your details and try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const signInWithGoogle = async () => {
    setMessage("");
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: new URL("/app", window.location.origin).toString() },
      });
      if (error) throw error;
    } catch {
      setMessage("Could not start Google sign-in. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    if (!email.trim()) {
      setMessage("Enter your email first to receive a reset link.");
      return;
    }
    setMessage("");
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: "https://dentaistudy.com/settings.html",
      });
      if (error) throw error;
      setMessage("Check your inbox for the password reset link. Passwords are shared with DentAIstudy during preview.");
    } catch {
      setMessage("Could not send the password reset email. Try again.");
    } finally {
      setLoading(false);
    }
  };

  // The last edit is saved first. Closing the dialog meanwhile keeps the session.
  const signOut = async () => {
    const request = signOutRequestRef.current;
    setLoading(true);
    setMessage("");

    try {
      if (!saveFailed && !(await onSave())) {
        setSaveFailed(true);
        setMessage("The last changes could not be saved.");
        return;
      }
      if (request !== signOutRequestRef.current) return;
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      onClose();
    } catch {
      setMessage("Could not sign out. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-dialog-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="auth-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-dialog-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="auth-dialog__header">
          <button type="button" aria-label="Close account dialog" onClick={onClose}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
          <div className="auth-dialog__logo" aria-hidden="true" />
          <h2 id="auth-dialog-title">
            {session ? "Your account" : mode === "login" ? "Log in to BracketMotion" : "Create your account"}
          </h2>
          {!session && <p>Use your DentAIstudy sign-in during preview.</p>}
        </div>

        {session ? (
          <div className="auth-dialog__account">
            <div>
              <span>Signed in as</span>
              <strong>{session.user.email || "Account"}</strong>
            </div>
            {unsaved && <p>Signing out closes the open case and removes what is not saved, including its images.</p>}
            {message && <div className="auth-dialog__message is-error" role="alert">{message}</div>}
            <button
              className="app-primary-action"
              type="button"
              disabled={loading}
              onClick={signOut}
            >
              {loading ? "Signing out…" : saveFailed ? "Sign out without saving" : "Sign out"}
            </button>
          </div>
        ) : (
          <form className="auth-dialog__form" onSubmit={submit}>
            <button
              className="auth-dialog__google"
              type="button"
              aria-label="Continue with Google"
              disabled={loading}
              onClick={() => void signInWithGoogle()}
            >
              <img src="/icons/google-icon.svg" alt="" />
            </button>
            <div className="auth-dialog__divider"><span>Or continue with email</span></div>

            {mode === "signup" && (
              <label>
                <span>Full name</span>
                <input
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  autoComplete="name"
                  placeholder="Your name"
                  required
                  type="text"
                />
              </label>
            )}

            <label>
              <span>Email</span>
              <input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                required
                type="email"
              />
            </label>

            <div className="auth-dialog__password-field">
              <label htmlFor="bracketmotion-auth-password">Password</label>
              <span className="auth-dialog__password">
                <input
                  id="bracketmotion-auth-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder="••••••••"
                  minLength={6}
                  required
                  type={showPassword ? "text" : "password"}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  {showPassword ? (
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 3l18 18M10.58 10.58a2 2 0 0 0 2.84 2.84M9.88 5.08A10.89 10.89 0 0 1 12 5c5 0 9 5 9 7a11.74 11.74 0 0 1-3.23 3.94M6.61 6.61C4.42 8.04 3 10.14 3 12c0 2 4 7 9 7a10.7 10.7 0 0 0 4.37-.93" />
                    </svg>
                  )}
                </button>
              </span>
            </div>

            {mode === "login" && (
              <button
                className="auth-dialog__forgot"
                type="button"
                onClick={() => void resetPassword()}
                disabled={loading}
              >
                Forgot your password?
              </button>
            )}

            <button className="app-primary-action" type="submit" disabled={loading}>
              {loading
                ? mode === "login" ? "Logging in…" : "Creating account…"
                : mode === "login" ? "Log in" : "Create account"}
            </button>
            {message && <div className="auth-dialog__message" role="status">{message}</div>}
            {mode === "signup" && (
              <p className="auth-dialog__terms">
                By creating an account, you agree to our{" "}
                <a href="/terms" target="_blank" rel="noreferrer">Terms &amp; Conditions</a>
                {" "}and{" "}
                <a href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>.
              </p>
            )}
            <p className="auth-dialog__switch">
              {mode === "login" ? "Don’t have an account yet?" : "Already have an account?"}{" "}
              <button type="button" onClick={() => {
                setMode((current) => current === "login" ? "signup" : "login");
                setMessage("");
                setPassword("");
                setShowPassword(false);
              }}>
                {mode === "login" ? "Sign up" : "Log in"}
              </button>
            </p>
          </form>
        )}
      </section>
    </div>
  );
}

function SetupWorkspace({
  onSetupApprovalChange, clinicalSection, photoFit, photos, photoMatchLoading,
  photoMatchError, onPreparePhotoMatch, onStartReference, onPhotoFitChange, onContinue,
}: {
  onSetupApprovalChange: (approved: boolean) => void;
  clinicalSection: "Setup" | "Stages";
  photoFit: PhotoMatchState | null;
  photos: Partial<Record<PhotoKey, CasePhoto>>;
  photoMatchLoading: boolean;
  photoMatchError: string;
  onPreparePhotoMatch: () => void;
  onStartReference: () => void;
  onPhotoFitChange: (next: PhotoMatchState) => void;
  onContinue: () => void;
}) {
  const references = intraoralPhotoSlots.flatMap((slot) => {
    const photo = photos[slot.key];
    return photo ? [{ key: slot.key, title: slot.title, previewUrl: photo.previewUrl }] : [];
  });
  return (
    <div className="setup-workspace">
      <div className="setup-workspace__surface is-visible">
        <Suspense fallback={<div className="clinical-viewer__message" role="status">
          <span className="clinical-loader" aria-hidden="true" />
          <strong>Opening photographs</strong>
        </div>}>
          <PhotoMatchWorkspace
            fit={photoFit} photos={references} loading={photoMatchLoading}
            error={photoMatchError} mode={clinicalSection === "Stages" ? "stages" : "setup"}
            onPrepare={onPreparePhotoMatch} onStartReference={onStartReference}
            onFitChange={onPhotoFitChange} onApprovalChange={onSetupApprovalChange}
            onContinue={onContinue}
          />
        </Suspense>
      </div>
    </div>
  );
}

type BracketMotionDoctorProfile = {
  firstName?: string;
  lastName?: string;
  clinic?: string;
};

function SettingsView({
  session,
  avatarUrl,
  onAvatarChanged,
  onSignIn,
}: {
  session: BracketMotionSession | null;
  avatarUrl: string | null;
  onAvatarChanged: () => void;
  onSignIn: () => void;
}) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [clinic, setClinic] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [photoMessage, setPhotoMessage] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const profile = session?.user.user_metadata?.bracketmotion_profile as
    | BracketMotionDoctorProfile | undefined;
  useEffect(() => {
    if (!session) {
      setFirstName("");
      setLastName("");
      setClinic("");
      return;
    }
    const originalName = String(session.user.user_metadata?.full_name || "").trim();
    const [fallbackFirst, ...fallbackLast] = originalName.split(/\s+/);
    setFirstName(profile?.firstName ?? fallbackFirst ?? "");
    setLastName(profile?.lastName ?? fallbackLast.join(" "));
    setClinic(profile?.clinic ?? "");
  }, [session?.user.id, profile?.firstName, profile?.lastName, profile?.clinic]);

  // Another account starts clean; saving a profile keeps its own message.
  useEffect(() => {
    setProfileMessage("");
    setPhotoMessage("");
    setPasswordMessage("");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  }, [session?.user.id]);

  const displayName = [firstName, lastName].map((name) => name.trim()).filter(Boolean).join(" ") ||
    session?.user.email || "Clinician";
  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!session) return;
    if (!firstName.trim() || firstName.trim().length > 80 || lastName.trim().length > 80 || clinic.trim().length > 120) {
      setProfileMessage("Enter a first name and keep the profile fields within their limits.");
      return;
    }
    setProfileBusy(true);
    setProfileMessage("");
    try {
      const { error } = await supabase.auth.updateUser({
        data: {
          bracketmotion_profile: {
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            clinic: clinic.trim(),
          },
        },
      });
      if (error) throw error;
      setProfileMessage("Profile saved.");
    } catch {
      setProfileMessage("Profile could not be saved. Try again.");
    } finally {
      setProfileBusy(false);
    }
  };

  const onPhotoSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!session) return;
    const file = event.target.files?.[0] || null;
    event.target.value = "";
    if (!file) return;
    setPhotoMessage("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size === 0 || file.size > 2 * 1024 * 1024) {
      setPhotoMessage("Choose a JPG, PNG or WebP photo smaller than 2 MB.");
      return;
    }
    try {
      if (typeof createImageBitmap === "function") {
        const image = await createImageBitmap(file);
        image.close();
      }
    } catch {
      setPhotoMessage("This file is not a readable image.");
      return;
    }
    setAvatarBusy(true);
    try {
      await uploadBracketMotionAvatar(session.user.id, file);
      onAvatarChanged();
      setPhotoMessage("Profile photo updated.");
    } catch {
      setPhotoMessage("Photo upload failed. Try again.");
    } finally {
      setAvatarBusy(false);
    }
  };

  const deletePhoto = async () => {
    if (!session) return;
    setAvatarBusy(true);
    setPhotoMessage("");
    try {
      await removeBracketMotionAvatar(session.user.id);
      onAvatarChanged();
      setPhotoMessage("Profile photo removed.");
    } catch {
      setPhotoMessage("Photo could not be removed. Try again.");
    } finally {
      setAvatarBusy(false);
    }
  };

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!session) return;
    setPasswordMessage("");
    if (!session.user.email) {
      setPasswordMessage("This account has no email address for password verification.");
      return;
    }
    if (newPassword.length < 8 || newPassword !== confirmPassword || newPassword === currentPassword) {
      setPasswordMessage("Choose a different password of at least 8 characters and confirm it exactly.");
      return;
    }
    setPasswordBusy(true);
    try {
      const { data, error: loginError } = await supabase.auth.signInWithPassword({
        email: session.user.email,
        password: currentPassword,
      });
      if (loginError || data.user?.id !== session.user.id) {
        throw new Error("Current password not verified");
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("Password updated for your shared DentAIstudy account.");
    } catch {
      setPasswordMessage("Password change failed. Check your current password or use your identity provider.");
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <div className="settings-workspace">
      <h1>Settings</h1>
      {!session ? (
        <div className="settings-guest-state">
          <span>Sign in to edit your profile and password.</span>
          <button className="app-primary-action" type="button" onClick={onSignIn}>Sign in</button>
        </div>
      ) : (
      <>
      <form className="settings-card" onSubmit={saveProfile}>
        <h2>Profile</h2>
        <div className="settings-profile-layout">
          <div className="settings-photo-panel">
            <div className="settings-avatar" aria-label="Clinician profile photo">
              {avatarUrl
                ? <img src={avatarUrl} alt={displayName + " profile photo"} />
                : <span aria-hidden="true">{displayName.charAt(0).toUpperCase()}</span>}
            </div>
            <strong>{displayName}</strong>
            <div className="settings-photo-actions">
              <input ref={avatarInputRef} className="settings-file-input" type="file"
                accept="image/png,image/jpeg,image/webp" aria-label="Choose clinician profile photo"
                onChange={(event) => void onPhotoSelected(event)} />
              <button type="button" className="app-quiet-button"
                onClick={() => avatarInputRef.current?.click()} disabled={avatarBusy}>
                {avatarBusy ? "Updating…" : "Change photo"}
              </button>
              {avatarUrl && (
                <button type="button" className="app-quiet-button"
                  onClick={() => void deletePhoto()} disabled={avatarBusy}>Remove photo</button>
              )}
            </div>
            {photoMessage && <p role="status" className="settings-feedback">{photoMessage}</p>}
          </div>
          <div className="settings-profile-fields">
            <label><span>First name</span>
              <input type="text" value={firstName} autoComplete="given-name"
                onChange={(event) => setFirstName(event.target.value)} maxLength={80} required />
            </label>
            <label><span>Last name</span>
              <input type="text" value={lastName} autoComplete="family-name"
                onChange={(event) => setLastName(event.target.value)} maxLength={80} />
            </label>
            <label><span>Email</span>
              <input type="email" value={session.user.email || ""} readOnly />
            </label>
            <label><span>Clinic or practice</span>
              <input type="text" value={clinic} maxLength={120}
                onChange={(event) => setClinic(event.target.value)} />
            </label>
          </div>
        </div>
        <div className="settings-form-footer">
          {profileMessage && <p role="status" className="settings-feedback">{profileMessage}</p>}
          <button type="submit" className="app-primary-action" disabled={profileBusy}>
            {profileBusy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
      <form className="settings-card" onSubmit={(event) => void changePassword(event)}>
        <h2>Password</h2>
        <p className="settings-card-note">Shared with DentAIstudy: a change here changes both.</p>
        <div className="settings-security-fields">
          <label><span>Current password</span>
            <input type="password" autoComplete="current-password" value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)} required />
          </label>
          <label><span>New password</span>
            <input type="password" autoComplete="new-password" value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)} minLength={8} required />
          </label>
          <label><span>Confirm new password</span>
            <input type="password" autoComplete="new-password" value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)} minLength={8} required />
          </label>
        </div>
        <div className="settings-form-footer">
          {passwordMessage && <p role="status" className="settings-feedback">{passwordMessage}</p>}
          <button className="app-quiet-button" type="submit" disabled={passwordBusy}>
            {passwordBusy ? "Updating…" : "Change password"}
          </button>
        </div>
      </form>
      <section className="settings-danger">
        <h2>Account deletion</h2>
        <p>
          Not available yet. This sign-in is shared, so deleting it would also delete your DentAIstudy account.
        </p>
      </section>
      </>
      )}
      <p className="settings-card-note">
        {[["/privacy", "Privacy"], ["/terms", "Terms"], ["/clinical-disclaimer", "Clinical disclaimer"]].map(([href, text], index) => (
          <Fragment key={href}>{index > 0 && " · "}<a href={href} target="_blank" rel="noreferrer">{text}</a></Fragment>
        ))}
        {(import.meta.env.DEV || import.meta.env.VITE_BM_RESEARCH_PREVIEW === "1") && (
          <> · <a href="/appliance-preview?case=1" target="_blank" rel="noreferrer">Open prepared example</a></>
        )}
      </p>
    </div>
  );
}

function ClinicalAppPage() {
  const [activeSection, setActiveSection] = useState<ClinicalSection>("Case");
  const [showCaseHub, setShowCaseHub] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [doctorAvatar, setDoctorAvatar] = useState<string | null>(null);
  const [avatarRevision, setAvatarRevision] = useState(0);
  const [session, setSession] = useState<BracketMotionSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [savedCases, setSavedCases] = useState<BracketMotionCaseSummary[]>([]);
  const [casesLoading, setCasesLoading] = useState(false);
  const [caseError, setCaseError] = useState("");
  const [patientSearch, setPatientSearch] = useState("");
  const [patientStatusFilter, setPatientStatusFilter] = useState("All statuses");
  const [patientSort, setPatientSort] = useState("Last active");
  const [patientPage, setPatientPage] = useState(1);
  const casesRequestRef = useRef(0);
  const [caseId, setCaseId] = useState<string | null>(null);
  const [caseLabel, setCaseLabel] = useState("");
  const [caseDetails, setCaseDetails] = useState<CaseDetailsState>(emptyCaseDetails);
  const [findings, setFindings] = useState<FindingsState>(emptyFindings);
  const [diagnosis, setDiagnosis] = useState<DiagnosisState>(emptyDiagnosis);
  const [diagnosisLoading, setDiagnosisLoading] = useState(false);
  const [diagnosisError, setDiagnosisError] = useState("");
  const diagnosisRequestRef = useRef(0);
  const [scopeIssue, setScopeIssue] = useState("");
  const [planApproved, setPlanApproved] = useState(false);
  const [setupApproved, setSetupApproved] = useState(false);
  const [plan, setPlan] = useState<TreatmentPlanState>(emptyPlan);
  const [photos, setPhotos] = useState<Partial<Record<PhotoKey, CasePhoto>>>({});
  const [cephTrace, setCephTrace] = useState<CephTrace | null>(null);
  const [photoError, setPhotoError] = useState("");
  const photoUrlsRef = useRef<Partial<Record<PhotoKey, string>>>({});
  const photoGenerationRef = useRef(0);
  const photoRequestRef = useRef<Partial<Record<PhotoKey, number>>>({});
  const [photoFit, setPhotoFit] = useState<PhotoMatchState | null>(null);
  const [photoMatchLoading, setPhotoMatchLoading] = useState(false);
  const [photoMatchError, setPhotoMatchError] = useState("");
  const photoMatchRequestRef = useRef(0);
  const [saver] = useState(() => createCaseSaver({
    write: saveBracketMotionCase,
    onSaved: (_owner, id, content) => {
      const updated_at = new Date().toISOString();
      setSavedCases((current) => current
        .map((item) => item.id === id ? { ...item, ...content, updated_at } : item)
        .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)));
    },
  }));
  const saveState = useSyncExternalStore(saver.subscribe, saver.status);
  // The case just opened: what it shows first is what is stored.
  const loadedCaseRef = useRef<string | null>(null);
  // Counts changes of case. Going back to the open case cancels one under way.
  const switchRequestRef = useRef(0);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState("");
  const suggestionRequestRef = useRef(0);
  const [gateNote, setGateNote] = useState("");
  // Set while the clinician decides whether to leave work that is not saved.
  const [leaving, setLeaving] = useState<{ run: () => void } | null>(null);
  const previousUserIdRef = useRef<string | null>(null);
  const online = useOnlineStatus();

  // Any upstream clinical-plan edit withdraws photo-fit approval and cancels
  // an in-flight match, without discarding clinician tooth corrections.
  useEffect(() => {
    if (planApproved) return;
    photoMatchRequestRef.current += 1;
    setPhotoMatchLoading(false);
    setPhotoFit((current) =>
      current?.approved ? { ...current, approved: false } : current);
  }, [planApproved]);

  const missingCount = intraoralPhotoSlots.filter((slot) => !photos[slot.key]).length;
  const facialMissing = facialPhotoSlots.filter((slot) => !photos[slot.key]).length;
  const radiographsMissing = radiographSlots.filter((slot) => !photos[slot.key]).length;
  const missingDetails = missingCaseDetails(caseLabel, caseDetails);
  const caseDetailsReady = missingDetails.length === 0;
  const planningReady = missingCount === 0 && facialMissing === 0 &&
    radiographsMissing === 0 && caseDetailsReady && !scopeIssue;
  const cephVerified = Boolean(
    photos.ceph && cephTrace?.approved && cephTrace.modalityVerified === true &&
    cephTrace.imageUrl === photos.ceph.previewUrl && cephAngles(cephTrace.points),
  );
  const canOpenTreatment = planningReady && diagnosis.approved && cephVerified;
  const selectedOption = plan.selectedOption === null ? null : plan.options[plan.selectedOption];
  const caseFacts: CaseFacts = {
    recordsReady: planningReady,
    treatmentOpen: canOpenTreatment,
    planApproved,
    setupApproved,
    scopeIssue,
    missingDetails,
    intraoral: intraoralPhotoSlots.length - missingCount,
    facial: facialPhotoSlots.length - facialMissing,
    radiographs: radiographSlots.length - radiographsMissing,
    diagnosisWritten: Boolean(diagnosis.summary.trim() && diagnosis.interpretation.trim()),
    diagnosisApproved: diagnosis.approved,
    cephTraced: Boolean(photos.ceph && cephTrace),
    cephVerified,
    objectivesWritten: Boolean(plan.problemList.trim() && plan.goals.trim()),
    optionWritten: plan.options.some((option) => Object.values(option).some((value) => value.trim())),
    optionSelected: Boolean(selectedOption),
    optionComplete: Boolean(selectedOption && Object.values(selectedOption).every((value) => value.trim())),
    fitStarted: Boolean(photoFit),
  };
  // Images are never saved, and a case without an account row lives in this tab.
  const imageCount = Object.values(photos).filter(Boolean).length;
  const localWork = !caseId && Boolean(
    caseLabel.trim() || caseDetails !== emptyCaseDetails || findings !== emptyFindings ||
    diagnosis !== emptyDiagnosis || plan !== emptyPlan,
  );
  const tabWork = imageCount > 0 || localWork;
  const userId = session?.user.id ?? null;
  const doctorProfile = session?.user.user_metadata?.bracketmotion_profile as
    | BracketMotionDoctorProfile | undefined;
  const accountName = [doctorProfile?.firstName, doctorProfile?.lastName]
    .filter(Boolean).join(" ").trim() ||
    String(session?.user.user_metadata?.full_name || session?.user.email || "A");
  const accountInitial = (accountName.trim().charAt(0) || "A").toUpperCase();

  useEffect(() => {
    let active = true;
    let photoUrl: string | null = null;
    setDoctorAvatar(null);
    if (userId && online) {
      void downloadBracketMotionAvatar(userId).then((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        photoUrl = url;
        setDoctorAvatar(url);
      }).catch(() => {
        if (active) setDoctorAvatar(null);
      });
    }
    return () => {
      active = false;
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [userId, avatarRevision, online]);

  const patientCases = useMemo(() => savedCases.map((savedCase) => {
    const stored = savedCase.records && typeof savedCase.records === "object"
      ? (savedCase.records as StoredRecordsState)
      : {};
    const diagnosisText = stored.diagnosis?.summary?.trim() ||
      stored.diagnosis?.interpretation?.trim();
    const status = savedCase.scope_issue
      ? "Planning blocked"
      : savedCase.plan_approved
        ? "Plan approved"
        : diagnosisText
          ? "Diagnosis drafted"
          : "Case presentation";
    const savedAge = stored.details?.age;
    const age = typeof savedAge === "string" && /^\d{1,3}$/.test(savedAge.trim())
      ? savedAge.trim() : "—";
    const updated = Date.parse(savedCase.updated_at);
    const opened = Date.parse(savedCase.last_opened_at);
    const lastActive = Math.max(
      Number.isFinite(updated) ? updated : 0,
      Number.isFinite(opened) ? opened : 0,
    );
    return { ...savedCase, status, age, lastActive };
  }), [savedCases]);

  const patientStatuses = [
    "Case presentation",
    "Diagnosis drafted",
    "Plan approved",
    "Planning blocked",
  ];
  const filteredPatients = useMemo(() => {
    const query = patientSearch.trim().toLocaleLowerCase();
    return patientCases.filter((item) =>
      (patientStatusFilter === "All statuses" || item.status === patientStatusFilter) &&
      (!query || [item.label, item.id, item.status, item.age].some((value) =>
        value.toLocaleLowerCase().includes(query),
      )),
    ).sort((a, b) =>
      patientSort === "Name A–Z"
        ? a.label.localeCompare(b.label)
        : patientSort === "Recently updated"
          ? Date.parse(b.updated_at) - Date.parse(a.updated_at)
          : b.lastActive - a.lastActive,
    );
  }, [patientCases, patientSearch, patientSort, patientStatusFilter]);
  const patientsPerPage = 8;
  const patientPageCount = Math.max(1, Math.ceil(filteredPatients.length / patientsPerPage));
  const visiblePatientPage = Math.min(patientPage, patientPageCount);
  const visiblePatients = filteredPatients.slice(
    (visiblePatientPage - 1) * patientsPerPage,
    visiblePatientPage * patientsPerPage,
  );

  useEffect(() => {
    setPatientPage(1);
  }, [patientSearch, patientSort, patientStatusFilter]);

  const cancelSuggestions = useCallback(() => {
    suggestionRequestRef.current += 1;
    setSuggestionsLoading(false);
  }, []);

  const invalidateTreatmentSelection = () => {
    cancelSuggestions();
    setPlan((current) => ({
      ...current,
      selectedOption: null,
      primaryStrategy: "",
      alternativeStrategy: "",
    }));
  };

  const clearLocalPhotos = useCallback(() => {
    cancelSuggestions();
    diagnosisRequestRef.current += 1;
    setDiagnosisLoading(false);
    photoGenerationRef.current += 1;
    photoRequestRef.current = {};
    photoMatchRequestRef.current += 1;
    setPhotoMatchLoading(false);
    setPhotoMatchError("");
    setPhotoFit(null);
    Object.values(photoUrlsRef.current).forEach((url) => {
      if (url) URL.revokeObjectURL(url);
    });
    photoUrlsRef.current = {};
    setPhotos({});
    setCephTrace(null);
    setPhotoError("");
  }, [cancelSuggestions]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (tabWork || saver.status() !== "saved") event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saver, tabWork]);

  // A step that has opened needs no explanation any more.
  useEffect(() => setGateNote(""), [planningReady, canOpenTreatment, planApproved, setupApproved]);

  const refreshCases = useCallback(async () => {
    const request = ++casesRequestRef.current;
    if (!userId) {
      setSavedCases([]);
      setCasesLoading(false);
      return;
    }

    if (!online) {
      setCaseError("You are offline. Reconnect to load saved cases.");
      return;
    }

    setCasesLoading(true);
    setCaseError("");

    try {
      const cases = await listBracketMotionCases(userId);
      if (casesRequestRef.current === request) setSavedCases(cases);
    } catch {
      if (casesRequestRef.current === request) {
        setCaseError("Saved cases could not be loaded.");
      }
    } finally {
      if (casesRequestRef.current === request) setCasesLoading(false);
    }
  }, [online, userId]);

  useEffect(() => {
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setAuthReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const previousUserId = previousUserIdRef.current;
    previousUserIdRef.current = userId;

    if (previousUserId !== userId) {
      casesRequestRef.current += 1;
      setSavedCases([]);
      setPatientPage(1);
    }

    // The case of one account never stays open for the next.
    if (previousUserId && previousUserId !== userId) {
      saver.close();
      loadedCaseRef.current = null;
      switchRequestRef.current += 1;
      setLeaving(null);
      setCaseId(null);
      setCaseLabel("");
      setCaseDetails(emptyCaseDetails);
      setFindings(emptyFindings);
      setDiagnosis(emptyDiagnosis);
      diagnosisRequestRef.current += 1;
      setDiagnosisLoading(false);
      setDiagnosisError("");
      setScopeIssue("");
      setPlan(emptyPlan);
      setPlanApproved(false);
      setSetupApproved(false);
      cancelSuggestions();
      setSuggestionsError("");
      clearLocalPhotos();
      setShowCaseHub(false);
      setShowSettings(false);
      setActiveSection("Case");
    }

    if (userId) void refreshCases();
  }, [cancelSuggestions, clearLocalPhotos, refreshCases, saver, userId]);

  useEffect(() => {
    return () => {
      Object.values(photoUrlsRef.current).forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
      photoUrlsRef.current = {};
    };
  }, []);

  const changePhoto = async (key: PhotoKey, file: File | null) => {
    const generation = photoGenerationRef.current;
    const request = (photoRequestRef.current[key] || 0) + 1;
    photoRequestRef.current[key] = request;
    const isCurrent = () => generation === photoGenerationRef.current && request === photoRequestRef.current[key];

    if (file && !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoError("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file && (file.size === 0 || file.size > 12 * 1024 * 1024)) {
      setPhotoError("Choose an image between 1 byte and 12 MB.");
      return;
    }
    if (file && typeof createImageBitmap === "function") {
      try {
        const decoded = await createImageBitmap(file);
        decoded.close();
      } catch {
        if (isCurrent()) setPhotoError("This image cannot be opened. Choose another JPG, PNG or WebP.");
        return;
      }
    }
    if (!isCurrent()) return;

    const previousUrl = photoUrlsRef.current[key];
    if (previousUrl) URL.revokeObjectURL(previousUrl);
    const previewUrl = file ? URL.createObjectURL(file) : null;
    if (previewUrl) photoUrlsRef.current[key] = previewUrl;
    else delete photoUrlsRef.current[key];

    setPhotos((current) => {
      const next = { ...current };
      if (file && previewUrl) next[key] = { file, name: file.name, previewUrl };
      else delete next[key];
      return next;
    });
    if (key === "ceph") setCephTrace(null);
    if (!file && [...intraoralPhotoSlots, ...facialPhotoSlots, ...radiographSlots].some((slot) => slot.key === key)) {
      setActiveSection("Case");
    }
    if (intraoralPhotoSlots.some((slot) => slot.key === key)) {
      photoMatchRequestRef.current += 1;
      setPhotoMatchLoading(false);
      setPhotoMatchError("");
      setPhotoFit(null);
    }
    setPhotoError("");
    // First cephalogram upload does not invalidate an already-approved dental diagnosis.
    if (key !== "ceph" || photos.ceph) {
      setDiagnosis((current) => ({ ...current, approved: false }));
    }
    diagnosisRequestRef.current += 1;
    setDiagnosisLoading(false);
    setPlanApproved(false);
    setSetupApproved(false);
    invalidateTreatmentSelection();
  };

  const updateCaseDetail = (field: keyof CaseDetailsState, value: string) => {
    setCaseDetails((current) => ({ ...current, [field]: value }));
    setDiagnosis((current) => ({ ...current, approved: false }));
    diagnosisRequestRef.current += 1;
    setDiagnosisLoading(false);
    setPlanApproved(false);
    setSetupApproved(false);
    invalidateTreatmentSelection();
  };

  const updateFinding = (field: keyof FindingsState, value: string) => {
    setFindings((current) => ({ ...current, [field]: value }));
    setDiagnosis((current) => ({ ...current, approved: false }));
    diagnosisRequestRef.current += 1;
    setDiagnosisLoading(false);
    setPlanApproved(false);
    setSetupApproved(false);
    invalidateTreatmentSelection();
  };

  const updateDiagnosis = (field: "summary" | "interpretation" | "informationGaps", value: string) => {
    setDiagnosis((current) => ({ ...current, [field]: value, approved: false }));
    diagnosisRequestRef.current += 1;
    setDiagnosisLoading(false);
    setPlanApproved(false);
    setSetupApproved(false);
    invalidateTreatmentSelection();
  };

  const updatePlan = (field: "problemList" | "goals" | "informationGaps", value: string) => {
    setPlan((current) => ({ ...current, [field]: cleanAiSourceMarkers(value) }));
    setPlanApproved(false);
    setSetupApproved(false);
    cancelSuggestions();
  };

  const updateTreatmentOption = (index: number, field: keyof TreatmentOption, value: string) => {
    setPlan((current) => ({
      ...current,
      options: current.options.map((option, position) =>
        position === index ? { ...option, [field]: cleanAiSourceMarkers(value) } : option,
      ),
    }));
    setPlanApproved(false);
    setSetupApproved(false);
    cancelSuggestions();
  };

  const selectTreatmentOption = (index: number) => {
    if (!plan.options[index]) return;
    setPlan((current) => ({ ...current, selectedOption: index }));
    setPlanApproved(false);
    setSetupApproved(false);
    cancelSuggestions();
  };

  const approveTreatmentPlan = () => {
    if (!canOpenTreatment || !plan.problemList.trim() || !plan.goals.trim()) return;
    const option = plan.selectedOption === null ? null : plan.options[plan.selectedOption];
    if (!option || !Object.values(option).every((value) => value.trim())) return;
    setPlan((current) => ({
      ...current,
      primaryStrategy: option.title + ": " + option.mechanics,
      alternativeStrategy: current.options
        .filter((_, index) => index !== current.selectedOption)
        .filter((candidate) => candidate.title.trim() && candidate.mechanics.trim())
        .map((candidate) => candidate.title + ": " + candidate.mechanics)
        .join("\n"),
    }));
    setPlanApproved(true);
    setSetupApproved(false);
  };

  const openSection = (section: ClinicalSection) => {
    setShowCaseHub(false);
    setShowSettings(false);
    setLeaving(null);
    switchRequestRef.current += 1;
    const title = clinicalFlow.find((item) => item.label === section)?.title;
    // Mechanics waits for a model of this patient, whatever else is complete.
    const closed = (until: string) => setGateNote(section === "Stages"
      ? `${title} needs patient 3D, which is unavailable.`
      : `${title} opens when ${until}.`);

    if (section !== "Case" && !planningReady) {
      if (scopeIssue) setGateNote(`${title} stays closed for this saved case: ${scopeIssue}.`);
      else closed("Clinical Records is complete");
      setActiveSection("Case");
      return;
    }

    if ((section === "Plan" || section === "Setup" || section === "Stages") && !canOpenTreatment) {
      closed("the diagnosis and the cephalometric measurements are approved");
      setActiveSection("Findings");
      return;
    }

    if ((section === "Setup" || section === "Stages") && !planApproved) {
      closed("a treatment plan is approved");
      setActiveSection("Plan");
      return;
    }

    if (section === "Stages" && !setupApproved) {
      closed("the 3D setup is approved");
      setActiveSection("Setup");
      return;
    }

    setGateNote("");
    setActiveSection(section);
  };

  // To a part of the page, with the first control that still needs something.
  const showPart = (part: string) => {
    const target = document.getElementById(part);
    if (!target) return;
    const card = target.closest<HTMLElement>("section, .plan-approval-panel") ?? target;
    const usable = "button:not(:disabled), input:not([type=file], :disabled), textarea";
    const control = card.querySelector("[data-needed]")?.querySelector<HTMLElement>(usable) ??
      card.querySelector<HTMLElement>(usable);
    (control ?? card).scrollIntoView({
      block: control ? "center" : "start", behavior: prefersStill() ? "auto" : "smooth",
    });
    control?.focus({ preventScroll: true });
  };

  // Leaving a case first saves the last edit, then asks if anything would go.
  const leaveCase = async (run: () => void) => {
    const request = ++switchRequestRef.current;
    setLeaving(null);
    setCasesLoading(true);
    const saved = await saver.flush();
    setCasesLoading(false);
    if (request !== switchRequestRef.current) return;
    if (saved && !tabWork) run();
    else setLeaving({ run });
  };

  const openLocalCase = () => {
    saver.close();
    setGateNote("");
    clearLocalPhotos();
    setCaseId(null);
    setCaseLabel("");
    setCaseDetails(emptyCaseDetails);
    setFindings(emptyFindings);
    setDiagnosis(emptyDiagnosis);
    setDiagnosisLoading(false);
    setDiagnosisError("");
    setScopeIssue("");
    setPlanApproved(false);
    setSetupApproved(false);
    setPlan(emptyPlan);
    cancelSuggestions();
    setSuggestionsError("");
    setShowCaseHub(false);
    setShowSettings(false);
    setActiveSection("Case");
  };

  const applySavedCase = useCallback((row: Awaited<ReturnType<typeof loadBracketMotionCase>>) => {
    clearLocalPhotos();
    const storedRecords =
      row.records && typeof row.records === "object"
        ? (row.records as StoredRecordsState)
        : {};
    const storedPlan =
      row.plan && typeof row.plan === "object"
        ? (row.plan as Partial<TreatmentPlanState>)
        : {};
    saver.close();
    loadedCaseRef.current = row.id;
    setGateNote("");
    setCaseId(row.id);
    setCaseLabel(row.label || "Untitled Case");
    // The suggested chief complaint is for new cases: a stored record without one shows none.
    setCaseDetails({
      ...emptyCaseDetails,
      ...(storedRecords.details && { chiefComplaint: "" }),
      ...storedRecords.details,
    });
    setFindings({ ...emptyFindings, ...(storedRecords.findings || {}) });
    setDiagnosis({ ...emptyDiagnosis, ...(storedRecords.diagnosis || {}), approved: false });
    setDiagnosisLoading(false);
    setDiagnosisError("");
    setScopeIssue(row.scope_issue || "");
    setPlan({
      ...emptyPlan,
      ...storedPlan,
      problemList: cleanAiSourceMarkers(String(storedPlan.problemList || "")),
      goals: cleanAiSourceMarkers(String(storedPlan.goals || "")),
      informationGaps: cleanAiSourceMarkers(String(storedPlan.informationGaps || "")),
      primaryStrategy: cleanAiSourceMarkers(String(storedPlan.primaryStrategy || "")),
      alternativeStrategy: cleanAiSourceMarkers(String(storedPlan.alternativeStrategy || "")),
      options: Array.from({ length: 3 }, (_, index) => {
        const old = Array.isArray(storedPlan.options) ? storedPlan.options[index] : null;
        return {
          title: typeof old?.title === "string" ? cleanAiSourceMarkers(old.title) : "",
          aims: typeof old?.aims === "string" ? cleanAiSourceMarkers(old.aims) : "",
          mechanics: typeof old?.mechanics === "string" ? cleanAiSourceMarkers(old.mechanics) : "",
          checks: typeof old?.checks === "string" ? cleanAiSourceMarkers(old.checks) : "",
        };
      }),
      selectedOption: null,
    });
    setPlanApproved(false);
    setSetupApproved(false);
    cancelSuggestions();
    setSuggestionsError("");
    setShowCaseHub(false);
    setShowSettings(false);
    setActiveSection("Case");
  }, [cancelSuggestions, clearLocalPhotos, saver]);

  const openSavedCase = async (savedCaseId: string) => {
    if (!online) {
      setCaseError("You are offline. Reconnect to open a saved case.");
      setShowCaseHub(true);
      return;
    }

    const request = ++switchRequestRef.current;
    setCasesLoading(true);
    setCaseError("");

    try {
      await saver.settled(savedCaseId);
      const row = await loadBracketMotionCase(savedCaseId);
      if (request !== switchRequestRef.current || row.user_id !== userId) return;
      applySavedCase(row);
      setSavedCases((current) => current.map((item) =>
        item.id === savedCaseId
          ? { ...item, last_opened_at: new Date().toISOString() }
          : item,
      ));
    } catch {
      if (request === switchRequestRef.current) setCaseError("This case could not be opened.");
    } finally {
      setCasesLoading(false);
    }
  };

  const startNewCase = async () => {
    if (!session) {
      setAccountOpen(true);
      return;
    }

    if (!online) {
      setCaseError("You are offline. Reconnect to create a saved case.");
      setShowCaseHub(true);
      return;
    }

    const request = ++switchRequestRef.current;
    setCasesLoading(true);
    setCaseError("");

    try {
      const row = await createBracketMotionCase(session.user.id, "Untitled Case");
      if (request === switchRequestRef.current) applySavedCase(row);
      await refreshCases();
    } catch {
      if (request !== switchRequestRef.current) return;
      setCaseError("A new case could not be created.");
      setShowCaseHub(true);
    } finally {
      setCasesLoading(false);
    }
  };

  useEffect(() => saver.setOnline(online), [online, saver]);

  useEffect(() => {
    if (!userId || !caseId) return;
    const content = {
      label: caseLabel.trim() || "Untitled Case",
      records: { details: caseDetails, findings, diagnosis },
      scope_issue: scopeIssue,
      plan,
      plan_approved: planApproved,
      setup_approved: setupApproved,
    };
    if (loadedCaseRef.current === caseId) {
      loadedCaseRef.current = null;
      saver.adopt(userId, caseId, content);
    } else {
      saver.edit(userId, caseId, content);
    }
  }, [
    caseDetails, caseId, caseLabel, diagnosis, findings, plan, planApproved,
    saver, scopeIssue, setupApproved, userId,
  ]);

  const preparePhotoMatch = async () => {
    if (!session) { setAccountOpen(true); return; }
    if (!planningReady || !planApproved) {
      setPhotoMatchError("Approve the clinical plan and provide all five intraoral views first.");
      return;
    }
    if (!online) {
      setPhotoMatchError("Reconnect to prepare a 3D match.");
      return;
    }
    const request = ++photoMatchRequestRef.current;
    setPhotoMatchLoading(true);
    setPhotoMatchError("");
    try {
      const images = await Promise.all(intraoralPhotoSlots.map(async (slot) => {
        const photo = photos[slot.key];
        if (!photo) throw new Error("PHOTO_MISSING");
        return { slot: slot.key, ...await prepareDiagnosisPhoto(photo.file) };
      }));
      const result = await invokeBracketMotionClinicalReview({
        mode: "photo_3d_match",
        photos: images,
        gates: { planning_ready: planningReady, clinical_plan_approved: planApproved },
      });
      if (request !== photoMatchRequestRef.current) return;
      if (!result?.match || typeof result.match !== "object") throw new Error("PHOTO_MATCH_INVALID");
      setPhotoFit(normalizePhotoMatch(result.match));
      setSetupApproved(false);
      } catch {
      if (request === photoMatchRequestRef.current) {
        setPhotoMatchError("Could not prepare the photo draft. Try again.");
      }
    } finally {
      if (request === photoMatchRequestRef.current) setPhotoMatchLoading(false);
    }
  };

  const updatePhotoFit = (next: PhotoMatchState) => {
    setPhotoFit({ ...next, approved: false });
    setSetupApproved(false);
  };

  const buildAiPayload = (mode: AiReviewMode) => {
    const movedTeeth = photoFit ? Object.entries(photoFit.offsets)
      .filter(([, edit]) => Math.hypot(...edit.position) > 0.01 ||
        Math.abs(edit.rotation[0]) + Math.abs(edit.rotation[1]) + Math.abs(edit.rotation[2]) > 0.005)
      .map(([fdi]) => fdi) : [];

    return {
      mode,
      case_details: {
        age: caseDetails.age,
        sex: caseDetails.sex,
        patient_stage: caseDetails.patientStage,
        growth_status: caseDetails.growthStatus,
        // Until a clinician approves the diagnosis, the untouched suggestion is
        // never passed on as something the patient said.
        chief_complaint: caseDetails.chiefComplaint === emptyCaseDetails.chiefComplaint && !diagnosis.approved
          ? `${caseDetails.chiefComplaint} (suggested draft entry, not confirmed as the patient's own words)`
          : caseDetails.chiefComplaint,
        medical_history: caseDetails.medicalHistory,
        dental_history: caseDetails.dentalHistory,
        clinical_notes: caseDetails.notes,
      },
      gates: {
        planning_ready: planningReady,
        clinical_plan_approved: planApproved,
        setup_approved: setupApproved,
      },
      findings: {
        oral_periodontal: [
          `Oral hygiene: ${findings.oralHygiene}`,
          `Periodontal status: ${findings.periodontalStatus}`,
          `Active caries/pathology: ${findings.activeCaries}`,
          `Restorative considerations: ${findings.restorativeConsiderations}`,
          `Missing teeth: ${findings.missingTeeth}`,
          `Impacted/unerupted teeth: ${findings.impactedTeeth}`,
          `Movement exclusions: ${findings.unsuitableTeeth}`,
        ].join("; "),
        facial: [
          `Profile: ${findings.profile}`,
          `Lip competence: ${findings.lipCompetence}`,
          `Vertical pattern: ${findings.facialVerticalPattern}`,
          `Asymmetry: ${findings.facialAsymmetry}`,
          `Smile/incisor display: ${findings.smileConcern}`,
        ].join("; "),
        occlusal: [
          `Molar R/L: ${findings.molarRight}/${findings.molarLeft}`,
          `Canine R/L: ${findings.canineRight}/${findings.canineLeft}`,
          findings.overjet.trim() ? `Overjet: ${findings.overjet} mm` : "Overjet: not measured",
          findings.overbite.trim() ? `Overbite: ${findings.overbite}%` : "Overbite: not measured",
          findings.maxillaryCrowding.trim() ? `Maxillary crowding/spacing: ${findings.maxillaryCrowding} mm` : "Maxillary crowding/spacing: not measured",
          findings.mandibularCrowding.trim() ? `Mandibular crowding/spacing: ${findings.mandibularCrowding} mm` : "Mandibular crowding/spacing: not measured",
          `Upper midline: ${findings.upperMidline}`,
          `Lower midline: ${findings.lowerMidline}`,
          findings.midlineDiscrepancy.trim() ? `Interarch midline discrepancy: ${findings.midlineDiscrepancy} mm` : "Interarch midline discrepancy: not measured",
          `Curve of Spee: ${findings.curveOfSpee}`,
          `Crossbite: ${findings.crossbite}`,
          `Scissor bite: ${findings.scissorBite}`,
          `Rotations/displacements: ${findings.rotations}`,
        ].join("; "),
        cephalometric: [
          ...(cephTrace?.approved && cephAngles(cephTrace.points)
            ? [`Clinician-verified numeric measurements: ${Object.entries(cephAngles(cephTrace.points)!)
                .filter((entry): entry is [string, number] => typeof entry[1] === "number")
                .map(([name, value]) => `${name.replaceAll("_", "–")} ${value.toFixed(1)}°`)
                .join(", ")}`]
            : []),
        ].join("; "),
      },
      plan: {
        problem_list: plan.problemList,
        goals: plan.goals,
        primary_strategy: plan.primaryStrategy,
        alternative_strategy: plan.alternativeStrategy,
      },
      setup: {
        overjet_mm: null,
        overbite_mm: null,
        midline_mm: null,
        moved_teeth: movedTeeth,
        collision_warning: false,
      },
      mechanics: {
        power_chain: false, closed_coil: false, interarch_elastics: false,
        closing_loop: false, stage_summaries: [],
      },
    };
  };

  const runDiagnosisDraft = async () => {
    if (!session) {
      setAccountOpen(true);
      return;
    }
    if (!online) {
      setDiagnosisError("Reconnect to generate a draft.");
      return;
    }
    if (!planningReady) {
      setDiagnosisError("Complete Clinical Records, including all ten photographs and radiographs, before preparing a diagnosis.");
      return;
    }
    const request = ++diagnosisRequestRef.current;
    setDiagnosisLoading(true);
    setDiagnosisError("");

    try {
      const [photoInputs, additionalPhotoInputs] = await Promise.all([
        Promise.all(intraoralPhotoSlots.map(async (slot) => {
          const photo = photos[slot.key];
          if (!photo) throw new Error("MISSING_INTRAORAL_PHOTO");
          return { slot: slot.key, ...await prepareDiagnosisPhoto(photo.file) };
        })),
        Promise.all([...facialPhotoSlots, ...radiographSlots].map(async (slot) => {
          const photo = photos[slot.key];
          if (!photo) throw new Error("MISSING_CLINICAL_PHOTO");
          return { slot: slot.key, ...await prepareDiagnosisPhoto(photo.file) };
        })),
      ]);
      if (request !== diagnosisRequestRef.current) return;
      const result = await invokeBracketMotionClinicalReview({
        ...buildAiPayload("diagnosis_draft"),
        photos: photoInputs,
        additional_photos: additionalPhotoInputs,
        plan: {},
        setup: {},
        mechanics: {},
      });
      if (request !== diagnosisRequestRef.current) return;
      const review = result?.review as DiagnosisReviewResult | undefined;
      const summary = typeof review?.case_summary === "string" ? review.case_summary.trim() : "";
      const interpretation = typeof review?.clinical_assessment === "string" ? review.clinical_assessment.trim() : "";
      if (!summary || !interpretation) throw new Error("AI_EMPTY_DIAGNOSIS");

      invalidateTreatmentSelection();
      const structured = review?.structured_findings;
      if (structured && typeof structured === "object") {
        setFindings((current) => {
          const next = { ...current };
          for (const field of Object.keys(emptyFindings) as Array<keyof FindingsState>) {
            const value = structured[field];
            // Preserve all already-entered clinician values when a draft is generated again.
            if (typeof value === "string" && value.trim() &&
                (!next[field].trim() || next[field] === "Not assessed")) {
              next[field] = value.trim();
            }
          }
          return next;
        });
      }
      setDiagnosis({
        summary,
        interpretation,
        informationGaps: Array.isArray(review?.missing_information)
          ? review.missing_information.filter((value): value is string => typeof value === "string").join("\n")
          : "",
        approved: false,
      });
      setPlanApproved(false);
      setSetupApproved(false);
    } catch {
      if (request === diagnosisRequestRef.current) {
        setDiagnosisError("Diagnosis could not be prepared. Please try again.");
      }
    } finally {
      if (request === diagnosisRequestRef.current) setDiagnosisLoading(false);
    }
  };

  const generateTreatmentSuggestions = async () => {
    if (!session) {
      setAccountOpen(true);
      return;
    }
    if (!online) {
      setSuggestionsError("Reconnect to generate treatment suggestions.");
      return;
    }
    if (!canOpenTreatment) {
      setSuggestionsError("Approve the diagnosis and verify cephalometric measurements first.");
      return;
    }

    const request = ++suggestionRequestRef.current;
    setSuggestionsLoading(true);
    setSuggestionsError("");

    try {
      const payload = buildAiPayload("treatment_suggestions");
      const additionalPhotoInputs = await Promise.all(
        [...facialPhotoSlots, ...radiographSlots].map(async (slot) => {
          const photo = photos[slot.key];
          if (!photo) throw new Error("MISSING_CLINICAL_PHOTO");
          return { slot: slot.key, ...await prepareDiagnosisPhoto(photo.file) };
        }),
      );
      if (request !== suggestionRequestRef.current) return;
      const result = await invokeBracketMotionClinicalReview({
        ...payload,
        additional_photos: additionalPhotoInputs,
        diagnosis: {
          summary: diagnosis.summary,
          interpretation: diagnosis.interpretation,
          information_gaps: diagnosis.informationGaps,
        },
        gates: { ...payload.gates, diagnosis_approved: diagnosis.approved },
        plan: {},
        setup: {},
        mechanics: {},
      });
      if (request !== suggestionRequestRef.current) return;

      const draft = result?.suggestions;
      if (!draft || !Array.isArray(draft.options)) throw new Error("INVALID_SUGGESTIONS");
      const options = Array.from({ length: 3 }, (_, index) => {
        const item = draft.options[index] || {};
        return {
          title: typeof item.title === "string" ? cleanAiSourceMarkers(item.title) : "",
          aims: typeof item.aims === "string" ? cleanAiSourceMarkers(item.aims) : "",
          mechanics: typeof item.mechanics === "string" ? cleanAiSourceMarkers(item.mechanics) : "",
          checks: typeof item.checks === "string" ? cleanAiSourceMarkers(item.checks) : "",
        };
      });
      const informationGaps = Array.isArray(draft.missing_information)
        ? draft.missing_information.filter((item: unknown): item is string => typeof item === "string").map(cleanAiSourceMarkers).join("\n")
        : "";
      setPlan((current) => ({
        ...current,
        problemList: typeof draft.problem_list === "string" && draft.problem_list.trim()
          ? cleanAiSourceMarkers(draft.problem_list)
          : current.problemList,
        goals: typeof draft.goals === "string" && draft.goals.trim()
          ? cleanAiSourceMarkers(draft.goals)
          : current.goals,
        options,
        selectedOption: null,
        informationGaps,
        primaryStrategy: "",
        alternativeStrategy: "",
      }));
      setPlanApproved(false);
      setSetupApproved(false);
      if (!options.some((option) => option.title && option.aims && option.mechanics && option.checks)) {
        setSuggestionsError("The available case data did not support a complete suggestion. Review missing information or enter a plan manually.");
      }
    } catch {
      if (request === suggestionRequestRef.current) {
        setSuggestionsError("Could not generate suggestions. Your existing plan remains unchanged.");
      }
    } finally {
      if (request === suggestionRequestRef.current) setSuggestionsLoading(false);
    }
  };

  const saveLabel =
    !session || !caseId
      ? "Not saved"
      : !online
        ? saveState === "saved" ? "Offline" : "Offline · not saved"
        : { pending: "Unsaved changes", saving: "Saving…", failed: "Save failed", saved: "Saved" }[saveState];

  const has3dWorkspace =
    !showCaseHub && !showSettings && (activeSection === "Setup" || activeSection === "Stages");
  const inspectorNextSection: ClinicalSection =
    activeSection === "Case" ? "Findings" : activeSection === "Findings" ? "Plan" : "Setup";
  const inspectorCanAdvance = planningReady && (
    activeSection === "Case" ||
    (activeSection === "Findings" ? canOpenTreatment : planApproved)
  );
  const inspectorActionLabel = `Continue to ${clinicalFlow.find((item) => item.label === inspectorNextSection)?.title}`;

  return (
    <main className="clinical-app">
      <header className="app-topbar">
        <button className="wordmark app-wordmark" type="button" onClick={() => openSection("Case")} aria-label="Open Clinical Records">
          <span className="wordmark__text">bracket<strong>motion</strong></span>
        </button>
        <div className="app-case-title">
          <strong>{caseLabel.trim() || "New case"}</strong>
          <div>
            {caseDetails.patientStage !== "Not specified" && <span>{caseDetails.patientStage}</span>}
            <span
              className={`app-save-state${saveState === "failed" || (caseId && !online) ? " is-error" : ""}`}
              role="status"
              aria-live="polite"
            >
              {saveLabel}
            </span>
            {!caseId && <span className="app-case-title__where">this tab only</span>}
            {saveState === "failed" && online && caseId && (
              <button type="button" onClick={() => void saver.flush()}>Try again</button>
            )}
          </div>
        </div>
        <div className="app-topbar__actions">
          <button
            className={`app-topbar__key${showCaseHub ? " is-active" : ""}`}
            type="button"
            aria-current={showCaseHub ? "page" : undefined}
            onClick={() => {
              setShowSettings(false);
              setShowCaseHub(true);
              if (session) void refreshCases();
            }}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="7.5" cy="7" r="3" /><path d="M2 16.5q0-4.5 5.5-4.5t5.5 4.5M12.5 4.2a3 3 0 0 1 0 5.6M14.8 12.4q3.2.8 3.2 4.1" />
            </svg>
            <span>Patients</span>
          </button>
          <button
            className={`app-topbar__key${showSettings ? " is-active" : ""}`}
            type="button"
            aria-current={showSettings ? "page" : undefined}
            onClick={() => {
              setShowCaseHub(false);
              setShowSettings(true);
            }}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M3 5.5h8M15 5.5h2M3 14.5h2M9 14.5h8" /><circle cx="13" cy="5.5" r="2" /><circle cx="7" cy="14.5" r="2" />
            </svg>
            <span>Settings</span>
          </button>
          <button
            className="app-account-button"
            type="button"
            aria-label={session ? `Account: ${accountName}` : "Sign in"}
            onClick={() => setAccountOpen(true)}
          >
            {session && <span className="app-account-avatar" aria-hidden="true">
              {doctorAvatar
                ? <img src={doctorAvatar} alt="" className="app-account-photo" />
                : accountInitial}
            </span>}
            <span className="app-account-name">{session ? accountName : "Sign in"}</span>
          </button>
        </div>
      </header>

      <div className="app-notice" role="status">
        {!online
          ? "Offline. Work stays in this tab; saved cases, uploads and AI drafts need a connection."
          : !showCaseHub && !showSettings && gateNote}
      </div>

      <nav className="app-flow-nav" aria-label="Case workflow">
        {clinicalFlow.map((item) => {
          const step = stepState(item.label, caseFacts);
          const current = activeSection === item.label && !showCaseHub && !showSettings;
          return (
            <button
              className={`app-flow-item is-${step.state}${current ? " is-active" : ""}`}
              type="button"
              key={item.label}
              aria-current={current ? "step" : undefined}
              onClick={() => openSection(item.label)}
            >
              <svg className="app-flow-item__icon" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"
                strokeLinejoin="round" aria-hidden="true">
                {item.icon}
              </svg>
              <span className="app-flow-item__copy">
                <strong>{item.title}</strong>
                <span>{step.note}</span>
              </span>
              {step.state === "done" && (
                <svg className="app-flow-item__done" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="m5 10.5 3.4 3.4L15.2 6.6" />
                </svg>
              )}
            </button>
          );
        })}
      </nav>

      <div className={`clinical-app__body${has3dWorkspace ? " is-3d-workspace" : showCaseHub || showSettings ? " is-patients" : ""}`}>
        <section className={`app-workspace${has3dWorkspace ? " is-3d-workspace" : ""}`}>

          {showSettings ? (
            <SettingsView
              session={session}
              avatarUrl={doctorAvatar}
              onAvatarChanged={() => setAvatarRevision((value) => value + 1)}
              onSignIn={() => setAccountOpen(true)}
            />
          ) : showCaseHub ? (
            <div className="case-hub">
              <header className="patients-header">
                <h1>Patients</h1>
                <button
                  className="app-primary-action case-page-primary"
                  type="button"
                  onClick={() => session ? void leaveCase(() => void startNewCase()) : setAccountOpen(true)}
                  disabled={casesLoading || (Boolean(session) && !online)}
                >
                  New patient
                </button>
              </header>

              {leaving && (
                <div className="case-leave" role="group" aria-label="Confirm leaving this case">
                  <div>
                    <strong>Leave {caseLabel.trim() || "this case"}?</strong>
                    <p>
                      {saveState !== "saved" && "Its last changes could not be saved. "}
                      {localWork && "This case is not saved. "}
                      {imageCount > 0 && `${imageCount === 1 ? "1 image" : `${imageCount} images`} in this tab will be removed.`}
                    </p>
                  </div>
                  <button type="button" className="app-quiet-button" autoFocus onClick={() => setLeaving(null)}>
                    Stay
                  </button>
                  <button type="button" className="app-primary-action"
                    onClick={() => { setLeaving(null); leaving.run(); }}>
                    {saveState === "saved" && !tabWork ? "Leave" : "Leave without saving"}
                  </button>
                </div>
              )}
              {caseError && (
                <div className="case-hub__message is-error" role="alert">
                  <span>{caseError}</span>
                  {session && online && (
                    <button type="button" className="app-quiet-button" onClick={() => void refreshCases()}>
                      Reload patients
                    </button>
                  )}
                </div>
              )}

              {!authReady && (
                <div className="case-hub__message">Checking your account…</div>
              )}
              {authReady && !session && (
                <div className="patients-empty">
                  <strong>Sign in to see your patients</strong>
                  <p>Without an account, one case stays in this tab and is not saved.</p>
                  <div>
                    <button type="button" className="app-primary-action" onClick={() => setAccountOpen(true)}>
                      Sign in
                    </button>
                    <button type="button" className="app-quiet-button" onClick={() => openSection("Case")}>
                      {tabWork ? "Return to this case" : "Work without an account"}
                    </button>
                    {tabWork && (
                      <button type="button" className="app-quiet-button" onClick={() => void leaveCase(openLocalCase)}>
                        Start again
                      </button>
                    )}
                  </div>
                </div>
              )}
              {session && casesLoading && savedCases.length === 0 && (
                <div className="case-hub__message">Loading saved patients…</div>
              )}
              {session && !casesLoading && !caseError && savedCases.length === 0 && (
                <div className="patients-empty">
                  <strong>No saved patients yet</strong>
                </div>
              )}
              {session && savedCases.length > 0 && (
                <>
                  <div className="patients-toolbar">
                    <label className="patients-search">
                      <input
                        type="search"
                        aria-label="Search patients"
                        placeholder="Search patient or case ID"
                        value={patientSearch}
                        onChange={(event) => setPatientSearch(event.target.value)}
                      />
                    </label>
                    <div className="patients-filter">
                      <UiSelect
                        value={patientSort}
                        ariaLabel="Sort patients"
                        options={["Last active", "Recently updated", "Name A–Z"]}
                        onChange={setPatientSort}
                      />
                    </div>
                    <div className="patients-statuses" role="group" aria-label="Filter patient status">
                      {["All statuses", ...patientStatuses].map((status) => {
                        const count = status === "All statuses" ? patientCases.length
                          : patientCases.filter((item) => item.status === status).length;
                        if (!count && status !== patientStatusFilter) return null;
                        return (
                          <button type="button" key={status} aria-pressed={status === patientStatusFilter}
                            onClick={() => setPatientStatusFilter(status)}>
                            {status === "All statuses" ? "All" : status} <span>{count}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <section className="patients-list" aria-label="Saved patient cases" aria-busy={casesLoading}>
                    <table className="patients-table">
                      <thead>
                        <tr>
                          <th scope="col">Patient</th>
                          <th scope="col">Age</th>
                          <th scope="col">Progress</th>
                          <th scope="col">Last active</th>
                          <th scope="col"><span className="visually-hidden">Open</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {visiblePatients.map((savedCase) => {
                          const isOpen = caseId === savedCase.id;
                          const facePhoto = isOpen ? photos.faceFront?.previewUrl : undefined;
                          return (
                            <tr className={isOpen ? "is-current" : ""} key={savedCase.id}>
                              <th className="patients-cell-patient" scope="row">
                                <div className="patients-identity">
                                  <span className="patients-avatar">
                                    {facePhoto
                                      ? <img src={facePhoto} alt={savedCase.label + " frontal face preview (this tab only)"} />
                                      : savedCase.label.trim().charAt(0).toUpperCase() || "P"}
                                  </span>
                                  <span>
                                    <strong>{savedCase.label}</strong>
                                    <small title={savedCase.id}>
                                      {savedCase.id.slice(0, 8)}
                                      {isOpen && ` · open${imageCount ? `, ${imageCount} ${imageCount === 1 ? "image" : "images"} in this tab` : ""}`}
                                    </small>
                                  </span>
                                </div>
                              </th>
                              <td className="patients-cell-age">
                                <span className="patients-cell-label">Age</span>
                                {savedCase.age}
                              </td>
                              <td className="patients-cell-status">
                                <span className={`patients-status${savedCase.status === "Planning blocked" ? " is-blocked" : savedCase.plan_approved ? " is-complete" : ""}`}>
                                  {savedCase.status}
                                </span>
                              </td>
                              <td className="patients-cell-date">
                                {savedCase.lastActive
                                  ? new Date(savedCase.lastActive).toLocaleDateString(undefined, {
                                      year: "numeric", month: "short", day: "numeric",
                                    })
                                  : "—"}
                              </td>
                              <td className="patients-cell-action">
                                <button
                                  className="app-quiet-button"
                                  type="button"
                                  onClick={() => isOpen ? openSection(activeSection)
                                    : void leaveCase(() => void openSavedCase(savedCase.id))}
                                  disabled={!isOpen && (!online || casesLoading)}
                                  aria-label={(isOpen ? "Return to case " : "Open case ") + savedCase.label}
                                >
                                  {isOpen ? "Return" : "Open"}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {filteredPatients.length === 0 && (
                      <div className="case-hub__message">No patients match.</div>
                    )}
                    {patientPageCount > 1 && (
                      <div className="patients-pagination">
                        <button type="button" onClick={() => setPatientPage((page) => Math.max(1, page - 1))}
                          disabled={visiblePatientPage === 1} aria-label="Previous patients page">‹</button>
                        <span>Page {visiblePatientPage} of {patientPageCount}</span>
                        <button type="button" onClick={() => setPatientPage((page) => Math.min(patientPageCount, page + 1))}
                          disabled={visiblePatientPage === patientPageCount} aria-label="Next patients page">›</button>
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          ) : activeSection === "Case" ? (
            <CaseRecordsView
              caseLabel={caseLabel}
              onCaseLabel={setCaseLabel}
              caseDetails={caseDetails}
              onCaseDetail={updateCaseDetail}
              photos={photos}
              onPhotoChange={changePhoto}
              photoError={photoError}
            />
          ) : activeSection === "Findings" ? (
            <FindingsView
              findings={findings}
              onFindingChange={updateFinding}
              cephPhoto={photos.ceph}
              cephTrace={cephTrace}
              onCephTraceChange={(next) => {
                if (cephTrace?.approved) {
                  setDiagnosis((current) => ({ ...current, approved: false }));
                  setPlanApproved(false);
                  setSetupApproved(false);
                  invalidateTreatmentSelection();
                }
                setCephTrace(next);
              }}
              onApproveCeph={(next) => {
                setCephTrace(next);
                setPlanApproved(false);
                setSetupApproved(false);
                invalidateTreatmentSelection();
              }}
              onOpenRecords={() => setActiveSection("Case")}
              diagnosis={diagnosis}
              onDiagnosisChange={updateDiagnosis}
              onApproveDiagnosis={() => setDiagnosis((current) => ({ ...current, approved: true }))}
              onGenerateDiagnosis={() => void runDiagnosisDraft()}
              onSignIn={() => setAccountOpen(true)}
              sessionActive={Boolean(session)}
              diagnosisLoading={diagnosisLoading}
              diagnosisError={diagnosisError}
              planningReady={planningReady}
            />
          ) : activeSection === "Plan" ? (
            <TreatmentPlanView
              planningReady={canOpenTreatment}
              scopeIssue={scopeIssue}
              plan={plan}
              planApproved={planApproved}
              sessionActive={Boolean(session)}
              suggestionsLoading={suggestionsLoading}
              suggestionsError={suggestionsError}
              onGenerate={() => void generateTreatmentSuggestions()}
              onSignIn={() => setAccountOpen(true)}
              onPlanChange={updatePlan}
              onOptionChange={updateTreatmentOption}
              onSelectOption={selectTreatmentOption}
              onApprove={approveTreatmentPlan}
            />
          ) : (
            <SetupWorkspace
              onSetupApprovalChange={(approved) => {
                if (approved && photoFit) setPhotoFit((current) => current ? { ...current, approved: true } : current);
                setSetupApproved(approved);
              }}
              clinicalSection={activeSection as "Setup" | "Stages"}
              photoFit={photoFit}
              photos={photos}
              photoMatchLoading={photoMatchLoading}
              photoMatchError={photoMatchError}
              onPreparePhotoMatch={() => void preparePhotoMatch()}
              onStartReference={() => {
                photoMatchRequestRef.current += 1;
                setPhotoMatchLoading(false);
                setPhotoMatchError("");
                setPhotoFit(emptyPhotoMatch());
                setSetupApproved(false);
              }}
              onPhotoFitChange={updatePhotoFit}
              onContinue={() => openSection("Stages")}
            />
          )}
        </section>

        {!has3dWorkspace && !showCaseHub && !showSettings && (
          <CaseInspector
            key={activeSection}
            checks={stepChecks(activeSection, caseFacts)}
            scopeIssue={scopeIssue}
            canAdvance={inspectorCanAdvance}
            advanceLabel={inspectorActionLabel}
            onAdvance={() => openSection(inspectorNextSection)}
            onShow={showPart}
          />
        )}
      </div>

      <AuthDialog
        open={accountOpen}
        session={session}
        unsaved={tabWork}
        onSave={saver.flush}
        onClose={() => setAccountOpen(false)}
      />
    </main>
  );
}

function LegalLayout({
  title,
  intro,
  updated,
  children,
}: {
  title: string;
  intro: string;
  updated: string;
  children: React.ReactNode;
}) {
  useEffect(() => { document.title = `${title} · BracketMotion`; }, [title]);

  return (
    <>
      <main className="legal-page">
        <div className="container legal-content">
          <div className="legal-header">
            <a className="site-link" href="/">Back to home</a>
            <h1>{title}</h1>
            <p className="legal-updated">Last updated: {updated}</p>
          </div>

          <article className="legal-article">
            <p className="legal-intro">{intro}</p>
            {children}
          </article>
        </div>
      </main>
      <Footer />
    </>
  );
}

function PrivacyPage() {
  return (
    <LegalLayout
      title="Privacy Policy"
      updated="31 December 2026"
      intro="This Privacy Policy explains how BracketMotion collects, uses, stores and shares information when clinicians use our website and orthodontic planning software."
    >
      <h2>1. Information we collect</h2>
      <p>Depending on how you use BracketMotion, we may process:</p>
      <ul>
        <li><strong>Account data:</strong> name, email address, login credentials and account preferences, and a practice name and profile photo if you add them.</li>
        <li><strong>Clinical case data:</strong> patient labels, age, orthodontic records, measurements, images, treatment notes and related case information you choose to provide. A saved case keeps the text you enter, the drafts and your approvals. Patient photographs and radiographs stay in the open window and are not saved with the case.</li>
        <li><strong>AI inputs and outputs:</strong> case information and clinical images submitted when you explicitly request an AI diagnosis or treatment draft, as well as the responses returned to the application. A diagnosis request sends resized copies of the five intraoral views, three facial views and two radiographs to the Google Gemini API. A treatment draft request sends the three facial views and two radiographs. They are not saved as part of your BracketMotion case. Cephalometric tracing sends a resized radiograph for image and landmark checks; the landmarks themselves are detected on your device.</li>
        <li><strong>Technical data:</strong> browser, device, IP address, error logs and basic service-usage information needed to operate and secure the platform.</li>
      </ul>

      <h2>2. Patient data and your responsibility</h2>
      <p>
        Clinical records may contain personal or sensitive health information. You must have a lawful basis, authorization or other required permission before uploading patient information. Upload only information reasonably necessary for the case and use de-identified or pseudonymized records whenever practical.
      </p>

      <h2>3. How we use information</h2>
      <ul>
        <li>Provide authentication, case storage and saved treatment-planning work.</li>
        <li>Display and process the records, photographs and radiographs you add.</li>
        <li>Generate clinician-reviewed AI-assisted summaries, alternatives and draft treatment plans.</li>
        <li>Maintain security, reliability, support and product performance.</li>
        <li>Comply with applicable legal obligations and investigate misuse when necessary.</li>
      </ul>

      <h2>4. Service providers</h2>
      <p>
        BracketMotion is designed to use <strong>Vercel</strong> for web delivery, <strong>Supabase</strong> for authentication, database and file storage, and the <strong>Google Gemini API</strong> for controlled AI features. These providers process information only as needed to provide their services and under their own contractual and privacy obligations.
      </p>
      <p>
        Before real patient data is sent to any AI service, BracketMotion will use an appropriate production configuration and review the provider's current privacy, retention and contractual terms. Patient clinical data must not be sent through an AI tier that permits submitted content to be used for product improvement.
      </p>

      <h2>5. Storage and security</h2>
      <p>
        We use reasonable technical and organizational safeguards appropriate to the service. Supabase states that customer data is encrypted in transit and at rest. No online system can guarantee absolute security, so users should avoid uploading unnecessary identifiers or unrelated sensitive information.
      </p>

      <h2>6. Sharing and sale of data</h2>
      <p>
        We do not sell patient or account data. Information may be disclosed to service providers that operate BracketMotion, when you direct us to do so, or when disclosure is required by law.
      </p>

      <h2>7. Retention and deletion</h2>
      <p>
        Case and account information is retained while needed to provide the service or meet legitimate security and legal requirements. Account and case deletion controls will remove data from active BracketMotion systems subject to backups, provider retention rules and legal obligations.
      </p>

      <h2>8. Cookies and local storage</h2>
      <p>
        BracketMotion may use essential browser storage or cookies for login sessions, security and PWA functionality. The V1 service is not designed around third-party advertising cookies or cross-site advertising profiles.
      </p>

      <h2>9. Your choices</h2>
      <p>
        You may request access, correction or deletion of your BracketMotion account information, subject to applicable law and any records we are required to retain.
      </p>

      <h2>10. Changes and contact</h2>
      <p>
        We may update this policy as the product and legal requirements evolve. Material changes will be reflected by a new “Last updated” date. Questions may be sent to <a href="mailto:support@bracketmotion.com">support@bracketmotion.com</a>.
      </p>
    </LegalLayout>
  );
}

function TermsPage() {
  return (
    <LegalLayout
      title="Terms of Use"
      updated="31 December 2026"
      intro="These Terms govern access to and use of BracketMotion. By creating an account, installing the PWA or using the service, you agree to these Terms."
    >
      <h2>1. What BracketMotion is</h2>
      <p>
        BracketMotion is orthodontic decision-support and visualization software for conventional fixed-appliance treatment. It may organize clinical information, support cephalometric tracing and generate diagnosis and treatment drafts for clinician review. Fitting 3D teeth to a patient’s photographs is still in development and is not available in this version.
      </p>

      <h2>2. Professional use</h2>
      <p>
        BracketMotion is intended for qualified orthodontic or dental professionals and appropriately supervised trainees. It does not replace professional education, examination of the patient, radiographic interpretation, diagnosis, informed consent or clinical judgment.
      </p>

      <h2>3. Accounts and security</h2>
      <ul>
        <li>Provide accurate account information and keep login credentials secure.</li>
        <li>Do not share accounts in a way that defeats security or access controls.</li>
        <li>Notify us if you believe your account or stored cases have been accessed without permission.</li>
      </ul>

      <h2>4. Patient records</h2>
      <p>
        You retain responsibility for the patient records and clinical files you upload. You confirm that you have the right and lawful authority to process and disclose that information through BracketMotion. You grant BracketMotion only the limited permission necessary to host, process, display, back up and transmit those files to provide the service.
      </p>

      <h2>5. AI-assisted features</h2>
      <p>
        AI-generated summaries, treatment alternatives, reasoning and other drafts are suggestions for clinician review. They may be incomplete, incorrect or inappropriate for a specific patient. You must verify AI output before relying on it, and the clinician—not BracketMotion or an AI model—makes the treatment decision.
      </p>

      <h2>6. 3D illustrations</h2>
      <p>
        Where BracketMotion shows teeth, appliances or mechanics in 3D, including in its film, they are illustrations for clinician review. They are not a guarantee that teeth, roots, periodontal tissues or bone will respond exactly as displayed, and they are not a promise of treatment time or clinical outcome.
      </p>

      <h2>7. Acceptable use</h2>
      <p>You may not use BracketMotion to:</p>
      <ul>
        <li>Upload patient information without appropriate authority or permission.</li>
        <li>Use the service for unlawful, fraudulent or harmful activity.</li>
        <li>Upload malware, attack the service, bypass security or access another user's data.</li>
        <li>Scrape, resell, copy or redistribute substantial portions of the software or proprietary content without permission.</li>
        <li>Misrepresent BracketMotion output as autonomous medical advice or a guaranteed biological prediction.</li>
      </ul>

      <h2>8. Intellectual property</h2>
      <p>
        BracketMotion owns or licenses the software, interface, branding, internally authored rules and original content that make up the service. You retain ownership of your uploaded case content. Third-party software, publications, trademarks and open-source components remain the property of their respective owners and are governed by their applicable licenses. Its optional cephalometric tracing feature includes the <a href="https://huggingface.co/nlm-dir/CephViT" target="_blank" rel="noreferrer">CephViT</a> research model by Hou and colleagues (NIH/NLM research), distributed under OpenMDW 1.1; attribution does not imply NIH endorsement.
      </p>

      <h2>9. Free service and changes</h2>
      <p>
        The initial BracketMotion version is provided free of charge. Features, storage limits, supported formats and availability may change as the product develops. We may modify, suspend or discontinue features when reasonably necessary for security, maintenance, clinical safety or product development.
      </p>

      <h2>10. Suspension or termination</h2>
      <p>
        We may suspend or terminate access for serious misuse, security threats, unlawful activity or material violation of these Terms. You may stop using BracketMotion and request deletion of your account subject to the Privacy Policy.
      </p>

      <h2>11. Availability and warranties</h2>
      <p>
        BracketMotion is provided on an “as is” and “as available” basis to the fullest extent permitted by law. We do not promise uninterrupted availability, error-free operation, complete clinical information or a particular treatment result.
      </p>

      <h2>12. Limitation of liability</h2>
      <p>
        To the fullest extent permitted by applicable law, BracketMotion and its operators are not liable for indirect, incidental, special or consequential losses arising from use of the service, treatment decisions, loss of data, interruption of service or reliance on unverified software or AI output. Nothing in these Terms excludes liability that cannot legally be excluded.
      </p>

      <h2>13. Privacy and updates</h2>
      <p>
        Use of BracketMotion is also governed by our <a href="/privacy">Privacy Policy</a> and <a href="/clinical-disclaimer">Clinical Disclaimer</a>. We may update these Terms as the service develops. Continued use after an updated version takes effect means you accept the revised Terms.
      </p>

      <h2>14. Contact</h2>
      <p>
        Questions about these Terms may be sent to <a href="mailto:support@bracketmotion.com">support@bracketmotion.com</a>.
      </p>
    </LegalLayout>
  );
}

function ClinicalDisclaimerPage() {
  return (
    <LegalLayout
      title="Clinical Disclaimer"
      updated="31 December 2026"
      intro="BracketMotion is designed to support orthodontic professionals. It is not an autonomous clinician, and its outputs must always be reviewed in the context of the actual patient."
    >
      <h2>1. Clinical decision support, not replacement</h2>
      <p>
        BracketMotion may help organize diagnostic information, compare treatment strategies and illustrate fixed appliances. The treating clinician remains responsible for diagnosis, treatment objectives, appliance selection, force systems, monitoring, modifications, patient communication and final clinical decisions.
      </p>

      <h2>2. Illustrations are not biological prediction</h2>
      <p>
        Fitting 3D teeth to a patient’s photographs is still in development and is not available in this version. Where BracketMotion shows teeth, appliances or mechanics in 3D, it does not claim to reproduce the complete periodontal ligament, alveolar bone, root morphology, friction, patient compliance or individual biologic response. A displayed position or movement must not be interpreted as a guarantee that the patient will move by that amount, in that direction, or within a particular time.
      </p>

      <h2>3. AI limitations</h2>
      <p>
        AI-assisted outputs can contain errors, omissions or unsuitable suggestions. BracketMotion restricts AI to a clinician-reviewed decision-support role, but no control system eliminates every error. Do not approve a treatment strategy solely because the software generated it. Automatic cephalometric points and calculated angles depend on image quality and detected landmarks. The treating clinician must correct the positions and review the measurements before accepting them; the research model is not independently cleared as an autonomous diagnostic device. AI checks of radiographs and landmarks are suggestions and never change a position or a measurement.
      </p>

      <h2>4. Clinical records remain essential</h2>
      <p>
        Treatment decisions should be based on an adequate clinical examination and appropriate records. BracketMotion cannot detect every pathology, periodontal limitation, root condition, growth issue, compliance factor or other circumstance that may change treatment.
      </p>

      <p>
        Suggested record entries, including the chief complaint, are editable drafts. Confirm the patient’s own account before approving the record. An approval covers the record as it stands, and any later edit withdraws it. Prepared examples are separate from patient records.
      </p>
      <p>
        Appliances and stages are visual examples. Illustration only. No force or movement prediction. Wire sizes are nominal inches at an illustrative scale. Tooth steps are proportions of the model, not measured distances, and imply no root movement. Ligatures, chains, springs and elastics imply no force, activation, wear or outcome.
      </p>
      <p>
        Contacts and overlaps are findings of the model, not of the patient, and follow the teeth, wires and bite as they stand. The bite-raiser preview turns the lower arch as one body about an average jaw axis, by the same amount in every case. It is not a prescribed height, and what is clear depends on that axis.
      </p>

      <h2>5. Sources and references</h2>
      <p>
        BracketMotion's internally authored clinical and mechanics rules are informed by established orthodontic references, including <em>Contemporary Orthodontics</em>, selected peer-reviewed literature and other appropriately reviewed sources. Reference to a textbook, author, publisher, product or company does not imply sponsorship, affiliation or endorsement, and BracketMotion does not redistribute copyrighted textbooks as part of its public knowledge base.
      </p>

      <h2>6. Generic appliances and third-party brands</h2>
      <p>
        Brackets, wires, chains, coils, elastics and other components shown by BracketMotion are generic unless explicitly identified otherwise. Third-party names and trademarks belong to their owners. A visual resemblance to a commercial product does not mean that company sponsors or approves BracketMotion.
      </p>

      <h2>7. Regulatory status</h2>
      <p>
        Unless BracketMotion explicitly states otherwise for a particular released version and jurisdiction, do not assume the service has received regulatory clearance or approval as an autonomous diagnostic system, autonomous treatment planner or substitute for professional orthodontic judgment.
      </p>

      <h2>8. Emergency or urgent care</h2>
      <p>
        BracketMotion is not an emergency service and must not be used to delay urgent examination or treatment. Clinical emergencies and unexpected patient findings require direct professional assessment.
      </p>

      <h2>9. Contact</h2>
      <p>
        Questions about the intended clinical role of BracketMotion may be sent to <a href="mailto:support@bracketmotion.com">support@bracketmotion.com</a>.
      </p>
    </LegalLayout>
  );
}

function NotFoundPage() {
  return (
    <>
      <main className="legal-page">
        <div className="container legal-content">
          <div className="legal-header">
            <a className="site-link" href="/">Back to home</a>
            <h1>Page not found.</h1>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}

function RoutedPage() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";

  if (path === "/privacy") return <PrivacyPage />;
  if (path === "/terms") return <TermsPage />;
  if (path === "/clinical-disclaimer") return <ClinicalDisclaimerPage />;
  return <NotFoundPage />;
}

function ResearchCorrectionReview() {
  const [modelUrl, setModelUrl] = useState<string | null>(null);
  const [modelName, setModelName] = useState("");
  const [fit, setFit] = useState<PhotoMatchState>(() => ({
    ...emptyPhotoMatch(), source: "five_intraoral_photos",
  }));
  const [review, setReview] = useState("Not reviewed");
  const [notes, setNotes] = useState("");
  const [restoreError, setRestoreError] = useState("");
  const [startedAt, setStartedAt] = useState(0);
  useEffect(() => () => { if (modelUrl) URL.revokeObjectURL(modelUrl); }, [modelUrl]);

  const restoreReview = async (file: File) => {
    try {
      const raw: unknown = JSON.parse(await file.text());
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        throw new Error("The selected file is not a correction review.");
      }
      const saved = raw as Record<string, unknown>;
      if (!modelUrl || saved.research_only !== true || saved.public_case !== 1 ||
        saved.model_file !== modelName || saved.clinical_validation !== "NOT_ESTABLISHED") {
        throw new Error("Select the original case-1 GLB that matches this review.");
      }
      const corrections = saved.corrections_native_units_unverified;
      if (!corrections || typeof corrections !== "object" || Array.isArray(corrections)) {
        throw new Error("No valid tooth corrections were found.");
      }
      const offsets: PhotoMatchState["offsets"] = {};
      for (const [fdi, value] of Object.entries(corrections as Record<string, unknown>)) {
        if (!permanentFdi.includes(fdi) || !value || typeof value !== "object" ||
          Array.isArray(value)) throw new Error("Unrecognized tooth correction.");
        const entry = value as Record<string, unknown>;
        const validTriplet = (items: unknown, limit: number): items is [number, number, number] =>
          Array.isArray(items) && items.length === 3 &&
          items.every((number) => typeof number === "number" &&
            Number.isFinite(number) && Math.abs(number) <= limit);
        if (!validTriplet(entry.position, 10) || !validTriplet(entry.rotation, 0.55)) {
          throw new Error("A tooth correction has invalid native-unit values.");
        }
        offsets[fdi] = { position: [...entry.position], rotation: [...entry.rotation] };
      }
      if (saved.corrected_teeth !== Object.keys(offsets).length) {
        throw new Error("The saved correction count does not match the tooth edits.");
      }
      setFit({ ...emptyPhotoMatch(), source: "five_intraoral_photos", offsets });
      setReview(typeof saved.clinician_assessment === "string" &&
        ["Not reviewed", "Usable after corrections", "Correction is too difficult",
          "Incorrect anatomy or orientation"].includes(saved.clinician_assessment)
        ? saved.clinician_assessment : "Not reviewed");
      setNotes(typeof saved.notes === "string" ? saved.notes.slice(0, 1000) : "");
      const previousSeconds = typeof saved.elapsed_seconds === "number" &&
        Number.isFinite(saved.elapsed_seconds)
        ? Math.max(0, Math.min(saved.elapsed_seconds, 86400)) : 0;
      setStartedAt(performance.now() - previousSeconds * 1000);
      setRestoreError("");
    } catch (error) {
      setRestoreError(error instanceof Error ? error.message : "Could not restore corrections.");
    }
  };

  const photos = useMemo(() => (
    ["upperOcclusal", "lowerOcclusal", "leftBuccal", "rightBuccal", "frontal"]
      .map((key, index) => ({
        key,
        title: key.replace(/([A-Z])/g, " $1"),
        previewUrl: "https://raw.githubusercontent.com/SJTUzhou/3D-Teeth-Reconstruction-from-Five-Intra-oral-Images/4754279119ae871579b31877b2b24a308c73fc6d/seg/valid/image/1-" + index + ".png",
      }))
  ), []);

  const exportReview = () => {
    if (!modelUrl) return;
    const report = {
      research_only: true, public_case: 1, model_file: modelName,
      elapsed_seconds: Math.round((performance.now() - startedAt) / 1000),
      corrected_teeth: Object.keys(fit.offsets).length,
      corrections_native_units_unverified: fit.offsets,
      clinician_assessment: review, notes,
      clinical_validation: "NOT_ESTABLISHED",
    };
    const objectUrl = URL.createObjectURL(new Blob(
      [JSON.stringify(report, null, 2)], { type: "application/json" },
    ));
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "bracketmotion-case1-correction-review.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  };

  return (
    <main className="case-workflow-page">
      <section className="case-section">
        <h1>Case 1 · clinician correction research</h1>
        <p>Public-case research review. Select the extracted GLB from v111.
          Corrections stay in your browser and are not uploaded to Supabase.</p>
        <label>Public research GLB{" "}
          <input type="file" accept=".glb,model/gltf-binary"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (!file || !file.name.toLowerCase().endsWith(".glb")) return;
              setModelUrl(URL.createObjectURL(file));
              setModelName(file.name);
              setFit({ ...emptyPhotoMatch(), source: "five_intraoral_photos" });
              setReview("Not reviewed");
              setNotes("");
              setRestoreError("");
              setStartedAt(performance.now());
            }}
          />
        </label>
        {modelUrl && (
          <div>
            <label>Restore saved correction review{" "}
              <input type="file" accept=".json,application/json"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) void restoreReview(file);
                  event.currentTarget.value = "";
                }}
              />
            </label>
            {restoreError && <p role="alert">{restoreError}</p>}
            <label>Clinician assessment{" "}
              <select value={review} onChange={(event) => setReview(event.target.value)}>
                <option>Not reviewed</option>
                <option>Usable after corrections</option>
                <option>Correction is too difficult</option>
                <option>Incorrect anatomy or orientation</option>
              </select>
            </label>
            <label>Correction notes{" "}
              <textarea value={notes} onChange={(event) => setNotes(event.target.value)}
                placeholder="Which teeth could or could not be corrected?" rows={2} />
            </label>
            <button type="button" className="app-quiet-button"
              onClick={() => setFit({ ...emptyPhotoMatch(), source: "five_intraoral_photos" })}>
              Reset all tooth edits
            </button>
            <button type="button" className="app-primary-action" onClick={exportReview}>
              Export correction review
            </button>
          </div>
        )}
      </section>
      {modelUrl && <Suspense fallback={<p>Loading correction workspace…</p>}>
        <PhotoMatchWorkspace fit={fit} photos={photos} loading={false} error=""
          mode="setup" modelUrl={modelUrl} researchReview
          onPrepare={() => {}} onStartReference={() => {}}
          onFitChange={setFit} onApprovalChange={() => {}}
        />
      </Suspense>}
    </main>
  );
}

function ApplianceQuickPreview() {
  const [fit, setFit] = useState<PhotoMatchState>(() => ({
    ...emptyPhotoMatch(),
    source: "five_intraoral_photos",
  }));
  const [layers, setLayers] = useState<Record<ViewerLayer, boolean>>({
    gingiva: true, brackets: true, archwire: true,
  });
  // Session-local clinician choice, one per arch; unset is the viewer's .016 NiTi default.
  const [archwires, setArchwires] = useState<ArchwireSelection>();
  // Session-local ligatures (an O-tie colour or stainless steel), one per
  // bracketed FDI of this page's case; none by default.
  const [ligatures, setLigatures] = useState<LigatureAssignments>({});
  // Session-local power chains, at most one segment per arch; none by
  // default. They cover, never change, the ligature choices above.
  const [powerChains, setPowerChains] = useState<PowerChainAssignments>({});
  // Session-local open-coil springs, at most one per arch between two
  // neighbouring brackets; none by default. Never on a chain's interval.
  const [coilSprings, setCoilSprings] = useState<CoilSpringAssignments>({});
  // Session-local interarch elastics, at most one per patient side; none by
  // default.
  const [elastics, setElastics] = useState<InterarchElasticAssignments>({});
  // Session-local bite: always the original first; the bite-raiser preview is
  // the clinician's choice and changes none of the choices above.
  const [bite, setBite] = useState<Bite>("original");
  const query = new URLSearchParams(window.location.search);
  const previewCase = query.get("case") === "0" ? "0" : "1";
  const previewBase = import.meta.env.BASE_URL + "appliance-preview/";
  const caseModel = previewBase + `case${previewCase}.glb`;
  const frameManifestUrl = previewBase + `case${previewCase}.appliance-frames.json`;
  // Stationary R2 tissue for this case only; the viewer verifies its binding.
  const gingiva = {
    caseId: previewCase,
    urls: {
      upper: previewBase + `case${previewCase}.gingiva-upper.glb`,
      lower: previewBase + `case${previewCase}.gingiva-lower.glb`,
    },
  };

  return (
    <main className="clinical-app is-preview">
      <ViewerLoadBoundary>
        <Suspense fallback={<div className="clinical-viewer__message" role="status">
          <span className="clinical-loader" aria-hidden="true" />
          <strong>Loading appliance preview</strong>
        </div>}>
          <ClinicalViewer
            modelUrl={caseModel}
            frameManifestUrl={frameManifestUrl}
            photoFit={fit}
            onPhotoToothEdit={(fdi, edit) => {
              setFit((current) => ({
                ...current,
                offsets: { ...current.offsets, [fdi]: edit },
              }));
            }}
            gingiva={gingiva}
            isolateArchViews
            naturalAppearance
            showGingiva={layers.gingiva}
            showBrackets={layers.brackets}
            showArchwire={layers.archwire}
            onToggleLayer={(layer) => setLayers((current) => ({ ...current, [layer]: !current[layer] }))}
            archwires={archwires}
            onArchwireChange={setArchwires}
            ligatures={ligatures}
            onLigaturesChange={setLigatures}
            powerChains={powerChains}
            onPowerChainsChange={setPowerChains}
            coilSprings={coilSprings}
            onCoilSpringsChange={setCoilSprings}
            elastics={elastics}
            onElasticsChange={setElastics}
            bite={bite}
            onBiteChange={setBite}
            caseLabel={`Prepared case ${previewCase}`}
          />
        </Suspense>
      </ViewerLoadBoundary>
    </main>
  );
}

function AppRoutes() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";

  if (import.meta.env.DEV || import.meta.env.VITE_BM_RESEARCH_PREVIEW === "1") {
    if (path === "/research-correction") return <ResearchCorrectionReview />;
    if (path === "/research-landmark-picker") {
      return <Suspense fallback={<p>Loading landmark picker…</p>}><ResearchLandmarkPicker /></Suspense>;
    }
    if (path === "/appliance-preview") return <ApplianceQuickPreview />;
  }
  if (path === "/app") return <AppEntry />;
  if (path === "/") return <HomeEntry />;

  return (
    <div className="site-shell">
      <Header />
      <RoutedPage />
    </div>
  );
}

export default function App() {
  return (
    <PwaInstallProvider>
      <AppRoutes />
    </PwaInstallProvider>
  );
}
