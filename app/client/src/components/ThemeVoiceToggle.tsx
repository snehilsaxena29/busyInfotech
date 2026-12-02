import { useEffect, useState, type FormEvent } from 'react';
import { Mic, MicOff, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Theme = 'light' | 'dark';

interface SpeechRecognitionResultEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function mapSpeechError(code: string): { msg: string; fatal: boolean } {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        msg: 'Microphone access blocked. Allow mic permission or use the command box below.',
        fatal: true,
      };
    case 'network':
      return {
        msg: 'Browser speech service unreachable (network/browser blocked). Use the command box below.',
        fatal: true,
      };
    case 'audio-capture':
      return {
        msg: 'No microphone detected. Use the command box below.',
        fatal: true,
      };
    case 'no-speech':
      return {
        msg: 'No speech detected. Try again or type "dark" / "light" below.',
        fatal: false,
      };
    case 'aborted':
      return { msg: 'Voice listening stopped.', fatal: false };
    default:
      return {
        msg: `Voice error (${code}). Use the command box below.`,
        fatal: true,
      };
  }
}

export function ThemeVoiceToggle() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('billing_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  });
  const [listening, setListening] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [showFallback, setShowFallback] = useState(false);
  const [fallbackText, setFallbackText] = useState('');

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('billing_theme', theme);
  }, [theme]);

  // Keyboard fallback shortcut: Alt+T toggles theme
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function applyCommand(raw: string): boolean {
    const cmd = raw.toLowerCase().trim();
    if (cmd.includes('dark') || cmd.includes('night')) {
      setTheme('dark');
      setStatusMsg('Switched to dark mode');
      return true;
    }
    if (cmd.includes('light') || cmd.includes('day')) {
      setTheme('light');
      setStatusMsg('Switched to light mode');
      return true;
    }
    if (cmd.includes('toggle') || cmd.includes('switch')) {
      setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
      setStatusMsg('Toggled theme');
      return true;
    }
    return false;
  }

  useEffect(() => {
    if (!listening) return;

    const SpeechRec = getSpeechRecognition();
    if (!SpeechRec) {
      setStatusMsg(
        'Speech recognition is not supported in this browser. Use the command box below (or Alt+T).'
      );
      setShowFallback(true);
      setListening(false);
      return;
    }

    if (!window.isSecureContext) {
      setStatusMsg(
        'Voice recognition requires HTTPS or localhost. Use the command box below (or Alt+T).'
      );
      setShowFallback(true);
      setListening(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (!applyCommand(transcript)) {
        setStatusMsg(`Heard "${transcript}" - say "dark" or "light"`);
      }
    };

    recognition.onerror = (event) => {
      const { msg, fatal } = mapSpeechError(event?.error || 'unknown');
      setStatusMsg(msg);
      if (fatal) {
        setShowFallback(true);
      }
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
    };

    try {
      recognition.start();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to start microphone';
      setStatusMsg(`Voice failed to start (${message}). Use the command box below.`);
      setShowFallback(true);
      setListening(false);
    }

    return () => {
      try {
        recognition.stop();
      } catch {
        // ignore if already stopped
      }
    };
  }, [listening]);

  function handleFallbackSubmit(e: FormEvent) {
    e.preventDefault();
    if (!fallbackText.trim()) return;
    if (applyCommand(fallbackText)) {
      setFallbackText('');
    } else {
      setStatusMsg('Unknown command - type "dark", "light", or "toggle"');
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1 justify-start gap-2"
          onClick={() =>
            setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
          }
          title="Toggle light/dark mode (Alt+T)"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="h-4 w-4" />
              Light Mode
            </>
          ) : (
            <>
              <Moon className="h-4 w-4" />
              Dark Mode
            </>
          )}
        </Button>

        <Button
          type="button"
          variant={listening ? 'default' : 'outline'}
          size="sm"
          onClick={() => {
            if (!listening) {
              setStatusMsg('Listening... say "dark" or "light"');
            } else {
              setStatusMsg(null);
            }
            setListening((prev) => !prev);
          }}
          title='Voice theme toggle (say "dark" or "light")'
        >
          {listening ? (
            <MicOff className="h-4 w-4" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
        </Button>
      </div>

      {statusMsg && (
        <p className="text-[11px] text-muted-foreground leading-snug">
          {statusMsg}
        </p>
      )}

      {showFallback && (
        <form onSubmit={handleFallbackSubmit} className="flex gap-1.5">
          <Input
            value={fallbackText}
            onChange={(e) => setFallbackText(e.target.value)}
            placeholder='Type "dark" or "light"...'
            className="h-7 text-xs px-2"
          />
          <Button type="submit" size="sm" variant="secondary" className="h-7 px-2 text-xs">
            Go
          </Button>
        </form>
      )}
    </div>
  );
}
