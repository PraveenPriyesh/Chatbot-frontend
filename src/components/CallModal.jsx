
import React, { useEffect, useRef } from "react";
import { Phone, PhoneOff, Mic, MicOff } from "lucide-react";

export default function CallModal({
  call,
  remoteStream,
  muted,
  onAccept,
  onReject,
  onEnd,
  onToggleMute
}) {
  const audioRef = useRef(null);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.srcObject = remoteStream || null;

      if (remoteStream) {
        audioRef.current.play().catch(error => {
          console.warn("Audio playback requires interaction:", error);
        });
      }
    }
  }, [remoteStream]);

  if (!call) return null;

  const incoming = call.status === "incoming";
  const connected = call.status === "connected";

  return (
    <div className="call-overlay">
      <div className="call-card">
        <div className="call-avatar">
          {call.peerName?.charAt(0)?.toUpperCase() || "V"}
        </div>

        <h2>{call.peerName || "VibeChat user"}</h2>

        <p className="call-status">
          {incoming
            ? "Incoming voice call..."
            : connected
              ? "Voice call connected"
              : "Calling..."}
        </p>

        <audio ref={audioRef} autoPlay playsInline />

        <div className="call-controls">
          {incoming ? (
            <>
              <button
                className="call-control reject"
                onClick={onReject}
                title="Reject call"
              >
                <PhoneOff />
              </button>

              <button
                className="call-control accept"
                onClick={onAccept}
                title="Accept call"
              >
                <Phone />
              </button>
            </>
          ) : (
            <>
              {connected && (
                <button
                  className={`call-control ${muted ? "muted" : ""}`}
                  onClick={onToggleMute}
                  title={muted ? "Unmute microphone" : "Mute microphone"}
                >
                  {muted ? <MicOff /> : <Mic />}
                </button>
              )}

              <button
                className="call-control reject"
                onClick={onEnd}
                title="End call"
              >
                <PhoneOff />
              </button>
            </>
          )}
        </div>

        {incoming && (
          <small>Accept to start talking</small>
        )}
      </div>
    </div>
  );
}
