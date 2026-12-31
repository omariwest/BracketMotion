import { useEffect, useRef, useState } from "react";
import SiteDialog from "./SiteDialog";
import { prefersPoster } from "./appEntry";

// Our own appliances, wire, ligatures and chain, rendered for this page. How
// they were made: reconstruction/outputs/v1-04-landing-film/README.md
const FILM = import.meta.env.BASE_URL + "film/";
const PORTRAIT = "(max-aspect-ratio: 1/1)";
const LESS_MOTION = "(prefers-reduced-motion: reduce)";

const connection = () =>
  (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;

// The first frame is a picture from the start. The loop covers it only once it
// is really playing, so a refused, missing or slow video leaves the picture.
export function OpeningLoop() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [wanted, setWanted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [shown, setShown] = useState(false);
  const [missing, setMissing] = useState(false);
  const [portrait, setPortrait] = useState(() => window.matchMedia(PORTRAIT).matches);

  useEffect(() => {
    const shape = window.matchMedia(PORTRAIT);
    const turn = () => { setPortrait(shape.matches); setShown(false); };
    shape.addEventListener("change", turn);
    return () => shape.removeEventListener("change", turn);
  }, []);

  useEffect(() => {
    const still = window.matchMedia(LESS_MOTION);
    const stop = () => { if (still.matches) videoRef.current?.pause(); };
    still.addEventListener("change", stop);
    return () => still.removeEventListener("change", stop);
  }, []);

  // The loop is fetched only after the picture, never against it.
  const pictureSettled = () => {
    if (!prefersPoster(window.matchMedia(LESS_MOTION).matches, connection())) setWanted(true);
  };

  const shape = portrait ? "tall" : "wide";

  return (
    <div className="opening">
      <picture>
        <source media={PORTRAIT} srcSet={`${FILM}opening-tall.webp`} width={900} height={900} />
        <img
          src={`${FILM}opening-wide.webp`} width={1920} height={1080} fetchPriority="high"
          alt="A polished round archwire running through the slot of a metal twin bracket, with the rest of the arch behind it."
          onLoad={pictureSettled} onError={pictureSettled}
        />
      </picture>
      {wanted && !missing && (
        <video
          key={shape}
          ref={videoRef}
          className={shown ? "is-shown" : undefined}
          src={`${FILM}opening-${shape}.mp4`}
          autoPlay muted loop playsInline disablePictureInPicture
          aria-hidden="true" tabIndex={-1}
          onPlaying={() => { setPlaying(true); setShown(true); }}
          onPause={() => setPlaying(false)}
          onError={() => { setMissing(true); setPlaying(false); }}
        />
      )}
      {!missing && (
        <button
          className="opening__toggle"
          type="button"
          aria-label={playing ? "Pause the moving picture" : "Play the moving picture"}
          onClick={() => {
            if (playing) videoRef.current?.pause();
            else if (videoRef.current) void videoRef.current.play().catch(() => setPlaying(false));
            else setWanted(true);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {playing ? <path d="M8 5v14M16 5v14" /> : <path className="is-solid" d="M8 5.5v13l10.5-6.5z" />}
          </svg>
        </button>
      )}
    </div>
  );
}

// Fetched only when it is asked for.
export function FilmDialog({ onClose }: { onClose: () => void }) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  return (
    <SiteDialog className="film-dialog" labelledBy="film-title" onClose={onClose}>
      <h2 id="film-title">The BracketMotion film</h2>
      {failed ? (
        <div className="film-dialog__failed" role="alert">
          <p>The film did not load. Check the connection and try again.</p>
          <button
            className="site-button" type="button"
            onClick={() => { setFailed(false); setAttempt((count) => count + 1); }}
          >
            Try again
          </button>
        </div>
      ) : (
        <video
          key={attempt}
          src={`${FILM}bracketmotion-film.mp4${attempt ? `?again=${attempt}` : ""}`}
          poster={`${FILM}opening-wide.webp`}
          width={1920} height={1080}
          controls autoPlay muted playsInline
          aria-label="BracketMotion film, silent"
          aria-describedby="film-text"
          onError={() => setFailed(true)}
        />
      )}
      <details>
        <summary>Read what the film shows</summary>
        <p id="film-text">
          The film has no sound. A reflection runs along a polished round archwire into the slot of a
          metal bracket, and the view draws back along the arch. The empty slot is shown from the side.
          The archwire moves in and seats in the slots. Elastomeric ligatures, in pearl and then purple,
          and a steel ligature hold it there. A purple continuous chain runs from bracket to bracket, and
          the view draws back to the whole upper appliance under the BracketMotion name. The appliances
          are BracketMotion’s own models. No teeth, patient or tooth movement are shown.
        </p>
      </details>
    </SiteDialog>
  );
}
