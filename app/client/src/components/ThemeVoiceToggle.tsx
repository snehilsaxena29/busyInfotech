import { useEffect, useState } from 'react';
import { Mic, MicOff, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Theme = 'light' | 'dark';

interface SpeechRecognitionResultEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: (() => void) | null;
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

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('billing_theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!listening) return;

    const SpeechRec = getSpeechRecognition();
    if (!SpeechRec) {
      setStatusMsg('Speech recognition is not supported in this browser.');
      setListening(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      const transcript =
        event.results?.[0]?.[0]?.transcript?.toLowerCase().trim() || '';

      if (transcript.includes('dark') || transcript.includes('night')) {
        setTheme('dark');
        setStatusMsg('Switched to dark mode');
      } else if (transcript.includes('light') || transcript.includes('day')) {
        setTheme('light');
        setStatusMsg('Switched to light mode');
      } else if (transcript.includes('toggle') || transcript.includes('switch')) {
        setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
        setStatusMsg('Toggled theme');
      } else {
        setStatusMsg(`Heard "${transcript}" — say "dark" or "light"`);
      }
    };

    recognition.onerror = () => {
      setStatusMsg('Could not hear command. Try again.');
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
    };

    try {
      recognition.start();
    } catch {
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

  useEffect(() => {
    if (!statusMsg) return;
    const timer = setTimeout(() => setStatusMsg(null), 3500);
    return () => clearTimeout(timer);
  }, [statusMsg]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1 justify-start gap-2"
          onClick={() =>
            setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
          }
          title="Toggle light/dark mode"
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
            setStatusMsg(listening ? null : 'Listening... say "dark" or "light"');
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
        <p className="text-[11px] text-muted-foreground leading-tight">
          {statusMsg}
        </p>
      )}
    </div>
  );
}
