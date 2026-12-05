import { useEffect, useRef, useState } from "react";

// ==========================================
// SUPPORTED LANGUAGES
// ==========================================

export const SUPPORTED_LANGUAGES = [
  { code: "en-GH", label: "English (Ghana)" },
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "tw", label: "Twi" },
  { code: "aka", label: "Twi (alternative)" },
  { code: "gaa", label: "Ga" },
  { code: "ewe", label: "Ewe" },
];

export const DEFAULT_LANGUAGE = "en-GH";
export const LANGUAGE_STORAGE_KEY = "agriconnect_language";

// ==========================================
// SPEECH RECOGNITION ERROR MESSAGES
// ==========================================

const SPEECH_ERROR_MESSAGES = {
  "audio-capture":
    "No microphone found. Please connect a microphone and try again.",
  "bad-grammar":
    "Voice grammar error. Please try again.",
  "language-not-supported":
    "This language is not supported by your browser. Try another language.",
  network:
    "Network error during voice recognition. Check your internet connection.",
  "no-speech":
    "No speech detected. Please speak clearly and try again.",
  "not-allowed":
    "Microphone permission denied. Please allow microphone access in your browser settings.",
  "service-not-allowed":
    "Speech recognition service is not allowed. Check your browser settings.",
};

// ==========================================
// GET / SET LANGUAGE
// ==========================================

export function getSpeechLanguage() {
  try {
    const saved = localStorage.getItem(
      LANGUAGE_STORAGE_KEY
    );

    if (
      saved &&
      SUPPORTED_LANGUAGES.some(
        (lang) => lang.code === saved
      )
    ) {
      return saved;
    }
  } catch {
    // localStorage unavailable
  }

  return DEFAULT_LANGUAGE;
}

export function setSpeechLanguage(code) {
  try {
    localStorage.setItem(
      LANGUAGE_STORAGE_KEY,
      code
    );
  } catch {
    // localStorage unavailable
  }
}

// ==========================================
// VOICE DICTATION HOOK
// ==========================================
// Provides start/stop dictation for any input.
// Pass a setter function and optional field name.
// ==========================================

export function useVoiceDictation(setError) {
  const [listeningField, setListeningField] =
    useState(null);

  const recognitionRef = useRef(null);
  const isMountedRef = useRef(true);

  // ==========================================
  // CLEANUP ON UNMOUNT
  // ==========================================

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;

      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
    };
  }, []);

  // ==========================================
  // STOP DICTATION
  // ==========================================

  const stopDictation = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }

    setListeningField(null);
  };

  // ==========================================
  // START DICTATION
  // ==========================================

  const startDictation = (
    fieldName,
    setterFunction,
    options = {}
  ) => {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      if (setError) {
        setError(
          "Your browser does not support voice input. Try Chrome or Edge."
        );
      }
      return;
    }

    // Toggle off if already listening to this field
    if (
      listeningField === fieldName &&
      recognitionRef.current
    ) {
      stopDictation();
      return;
    }

    // Stop any other active dictation first
    stopDictation();

    const recognition = new SpeechRecognition();
    recognition.lang =
      options.lang || getSpeechLanguage();
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      if (isMountedRef.current) {
        setListeningField(fieldName);
      }
    };

    recognition.onresult = (event) => {
      if (!isMountedRef.current) {
        return;
      }

      const spokenText =
        event.results[0][0].transcript;

      if (options.process) {
        setterFunction(
          options.process(spokenText)
        );
      } else {
        setterFunction(spokenText);
      }
    };

    recognition.onerror = (event) => {
      console.error(
        "Speech recognition error:",
        event.error
      );

      if (
        isMountedRef.current &&
        event.error !== "aborted" &&
        setError
      ) {
        const message =
          SPEECH_ERROR_MESSAGES[event.error] ||
          "Voice input failed. Please try again.";

        setError(message);
      }
    };

    recognition.onend = () => {
      // Only clear state if this is still the active recognition
      if (
        isMountedRef.current &&
        recognitionRef.current === recognition
      ) {
        recognitionRef.current = null;
        setListeningField(null);
      }
    };

    recognitionRef.current = recognition;

    // Set listening state immediately for responsive UI
    setListeningField(fieldName);

    try {
      recognition.start();
    } catch (err) {
      console.error(
        "Failed to start speech recognition:",
        err
      );

      recognitionRef.current = null;
      setListeningField(null);

      if (setError) {
        setError(
          "Unable to start voice input. Please check your microphone and browser permissions."
        );
      }
    }
  };

  return {
    listeningField,
    startDictation,
    stopDictation,
  };
}
