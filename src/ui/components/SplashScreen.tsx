import React, { useState, useEffect, useRef } from "react";
import { Text, Box, useInput } from "ink";

const REX = [
  "                                                  ",
  "                                                  ",
  "                                                  ",
  "                              ████████            ",
  "                       ███████    ██   ██         ",
  "                     ██         ██ ██    ██       ",
  "                    █   █        ███    █ ██      ",
  "                    █                      █      ",
  "                     █ █ █████████         ██     ",
  "                      █████████████         █     ",
  "    ██ ██     ██       ██████████           ██    ",
  " ███████████ ██████     █ ██████      ██       ███",
  "███     ███         ██  █ █ ██    █████        █  ",
  "█               ███     █     █████████           ",
  "             ███         █████    █████           ",
  "        ████   █                  ████            ",
  "███  ███████                     ████    ██       ",
  "██████                        █████████████  █    ",
  " ██   █                      ███████ ██      █    ",
  "                             ████   ██  ████     █",
  "                             █      ██  ███      █",
  "                                      ███████████ ",
  "                                      ███████████ ",
];

const LINES_PER_FRAME = 2;

const BRAND_TEXT = [
  " _____ ____           ",
  "|_   _|  _ \\ _____  __",
  "  | | | |_) / _ \\ \\/ /",
  "  | | |  _ <  __/>  < ",
  "  |_| |_| \\_\\___/_/\\_\\",
];

const VERSION = "v0.1.0";
const PROMPT_TEXT = "Press any key to start...";

const FRAME_MS = 80;
const REVEAL_FRAMES = Math.ceil(REX.length / LINES_PER_FRAME); // ~20 frames for reveal
const PHASE1_END = REVEAL_FRAMES + 2;   // reveal done + small pause
const PHASE2_END = PHASE1_END + 5;      // brand text
const AUTO_DONE = PHASE2_END + 4;       // auto dismiss

interface SplashScreenProps {
  onDone: () => void;
}

export function SplashScreen({ onDone }: SplashScreenProps): React.ReactElement {
  const [frame, setFrame] = useState(0);
  const doneRef = useRef(false);

  const finish = () => {
    if (!doneRef.current) {
      doneRef.current = true;
      onDone();
    }
  };

  // Frame ticker
  useEffect(() => {
    const timer = setInterval(() => {
      setFrame((prev) => {
        const next = prev + 1;
        if (next >= AUTO_DONE) {
          clearInterval(timer);
          return prev;
        }
        return next;
      });
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, []);

  // Auto-finish
  useEffect(() => {
    if (frame >= AUTO_DONE - 1) {
      finish();
    }
  }, [frame]);

  // Skip on any key
  useInput(() => {
    finish();
  });

  // Phase 1: Reveal T-Rex lines, multiple per frame
  const revealedLines = Math.min(frame * LINES_PER_FRAME, REX.length);

  // Phase 2: Brand text
  const showBrand = frame >= PHASE1_END;

  // Phase 3: Prompt
  const showPrompt = frame >= PHASE2_END;

  return (
    <Box flexDirection="column" paddingLeft={2} paddingTop={1}>
      {/* T-Rex */}
      {REX.slice(0, revealedLines).map((line, i) => (
        <Box key={i}>
          <Text color="green">{line}</Text>
        </Box>
      ))}

      {/* Brand text */}
      {showBrand && (
        <Box flexDirection="column" marginTop={1}>
          {BRAND_TEXT.map((line, i) => (
            <Text key={i} color="cyan" bold>{line}</Text>
          ))}
          <Text dimColor> {VERSION}</Text>
        </Box>
      )}

      {/* Prompt */}
      {showPrompt && (
        <Box marginTop={1}>
          <Text dimColor>{PROMPT_TEXT}</Text>
        </Box>
      )}
    </Box>
  );
}
