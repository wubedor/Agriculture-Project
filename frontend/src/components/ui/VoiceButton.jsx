// ==========================================
// VOICE BUTTON COMPONENT
// ==========================================
// Reusable microphone button for voice input.
// Shows listening state with a pulsing red button.
// ==========================================

export default function VoiceButton({
  isListening,
  isAnyListening = false,
  disabled,
  onClick,
  title,
}) {
  // Muted state when another field is listening
  const isMuted = isAnyListening && !isListening;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`shrink-0 rounded-xl p-2 transition disabled:cursor-not-allowed disabled:opacity-50 ${
        isListening
          ? "bg-red-100 text-red-600 animate-pulse"
          : isMuted
          ? "bg-slate-100 text-slate-400"
          : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
      }`}
      title={
        isMuted
          ? "Another field is listening. Click to switch."
          : title
      }
      aria-label={title}
    >
      {isListening ? "⏹️" : "🎤"}
    </button>
  );
}
