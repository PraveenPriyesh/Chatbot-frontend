
import React, { useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { io } from "socket.io-client";

import api from "./api";
import { useAuth } from "./context/AuthContext";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Sidebar from "./components/Sidebar";
import ChatWindow from "./components/ChatWindow";
import CallModal from "./components/CallModal";

const RTC_CONFIG = {
  iceServers: [
    {
      urls: "stun:stun.l.google.com:19302"
    }
  ]
};

function Messenger() {
  const { user, logout } = useAuth();

  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [socket, setSocket] = useState(null);
  const [online, setOnline] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);

  const [call, setCall] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [muted, setMuted] = useState(false);
  const [callError, setCallError] = useState("");

  // WebRTC references
  const pcRef = useRef(null);
  const callRef = useRef(null);
  const localStreamRef = useRef(null);
  const callIdRef = useRef(null);
  const incomingOfferRef = useRef(null);

  const pendingLocalCandidates = useRef([]);
  const pendingRemoteCandidates = useRef([]);

  // Keep call reference synchronized with React state
  useEffect(() => {
    callRef.current = call;
  }, [call]);

  // Load registered users
  useEffect(() => {
    api.get("/users")
      .then(response => setUsers(response.data))
      .catch(error => {
        console.error("Users loading failed:", error);
      });
  }, []);

  // Connect to authenticated Socket.IO server
  useEffect(() => {
    const connection = io(
      import.meta.env.VITE_SOCKET_URL ||
        "https://chatbot-cvcp.onrender.com",
      {
        auth: {
          token: localStorage.getItem("token")
        }
      }
    );

    setSocket(connection);

    // Socket connection diagnostics
    connection.on("connect", () => {
      console.log(
        "VibeChat socket connected:",
        connection.id
      );
    });

    connection.on("connect_error", error => {
      console.error(
        "VibeChat socket error:",
        error.message
      );
    });

    connection.on("disconnect", reason => {
      console.log(
        "VibeChat socket disconnected:",
        reason
      );
    });

    connection.on("presence:update", setOnline);

    connection.on("typing:update", ({ from, typing }) => {
      setTypingUsers(previous =>
        typing
          ? [...new Set([...previous, from])]
          : previous.filter(id => id !== from)
      );
    });

    return () => {
      connection.disconnect();
    };
  }, []);

  // Clear the current call and release microphone
  function clearCall() {
    if (pcRef.current) {
      pcRef.current.ontrack = null;
      pcRef.current.onicecandidate = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        track.stop();
      });

      localStreamRef.current = null;
    }

    callRef.current = null;
    callIdRef.current = null;
    incomingOfferRef.current = null;

    pendingLocalCandidates.current = [];
    pendingRemoteCandidates.current = [];

    setLocalStream(null);
    setRemoteStream(null);
    setCall(null);
    setMuted(false);
  }

  // Create WebRTC peer connection
  function createPeerConnection() {
    const peer = new RTCPeerConnection(RTC_CONFIG);

    pcRef.current = peer;

    peer.ontrack = event => {
      const stream = event.streams?.[0];

      if (stream) {
        setRemoteStream(stream);
      }
    };

    peer.onicecandidate = event => {
      if (!event.candidate) return;

      const candidate = event.candidate.toJSON();

      if (callIdRef.current && socket) {
        socket.emit("call:ice-candidate", {
          callId: callIdRef.current,
          candidate
        });
      } else {
        pendingLocalCandidates.current.push(candidate);
      }
    };

    peer.onconnectionstatechange = () => {
      if (
        peer.connectionState === "failed" ||
        peer.connectionState === "closed"
      ) {
        clearCall();
        setCallError("The call connection was lost.");
      }
    };

    return peer;
  }

  // Add queued remote ICE candidates
  async function addPendingRemoteCandidates(peer) {
    const candidates = [...pendingRemoteCandidates.current];

    pendingRemoteCandidates.current = [];

    for (const candidate of candidates) {
      try {
        await peer.addIceCandidate(candidate);
      } catch (error) {
        console.error("ICE candidate error:", error);
      }
    }
  }

  // Send queued local ICE candidates
  function sendPendingLocalCandidates() {
    if (!callIdRef.current || !socket) return;

    const candidates = [...pendingLocalCandidates.current];

    pendingLocalCandidates.current = [];

    candidates.forEach(candidate => {
      socket.emit("call:ice-candidate", {
        callId: callIdRef.current,
        candidate
      });
    });
  }

  // Start outgoing voice call
  async function startCall(person) {
    if (!socket || callRef.current || !person?._id) return;

    if (!online.includes(person._id)) {
      window.alert(
        `${person.name} is offline. You cannot call them right now.`
      );
      return;
    }

    setCallError("");

    const newCall = {
      status: "outgoing",
      peerId: person._id,
      peerName: person.name
    };

    callRef.current = newCall;
    setCall(newCall);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false
      });

      localStreamRef.current = stream;
      setLocalStream(stream);

      const peer = createPeerConnection();

      stream.getTracks().forEach(track => {
        peer.addTrack(track, stream);
      });

      const offer = await peer.createOffer();

      await peer.setLocalDescription(offer);

      socket.emit("call:invite", {
        to: person._id,
        offer: peer.localDescription.toJSON()
      });

      console.log(
        "Call invitation sent to:",
        person._id
      );

    } catch (error) {
      console.error("Could not start call:", error);

      clearCall();

      window.alert(
        error.name === "NotAllowedError"
          ? "Microphone permission was denied. Please allow microphone access."
          : "Could not start the call. Check your microphone and try again."
      );
    }
  }

  // Accept incoming voice call
  async function acceptCall() {
    if (!socket || !incomingOfferRef.current || !callRef.current) {
      return;
    }

    try {
      setCall(previous =>
        previous
          ? { ...previous, status: "connecting" }
          : previous
      );

      setCallError("");

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false
      });

      localStreamRef.current = stream;
      setLocalStream(stream);

      const peer = createPeerConnection();

      stream.getTracks().forEach(track => {
        peer.addTrack(track, stream);
      });

      await peer.setRemoteDescription(
        new RTCSessionDescription(incomingOfferRef.current)
      );

      await addPendingRemoteCandidates(peer);

      const answer = await peer.createAnswer();

      await peer.setLocalDescription(answer);

      socket.emit("call:accept", {
        callId: callIdRef.current,
        answer: peer.localDescription.toJSON()
      });

    } catch (error) {
      console.error("Could not accept call:", error);

      if (callIdRef.current) {
        socket.emit("call:reject", {
          callId: callIdRef.current
        });
      }

      clearCall();

      setCallError(
        error.name === "NotAllowedError"
          ? "Microphone permission was denied."
          : "Could not connect the call."
      );
    }
  }

  // Reject incoming call
  function rejectCall() {
    if (callIdRef.current && socket) {
      socket.emit("call:reject", {
        callId: callIdRef.current
      });
    }

    clearCall();
  }

  // End active call
  function endCall() {
    if (callIdRef.current && socket) {
      socket.emit("call:end", {
        callId: callIdRef.current
      });
    }

    clearCall();
  }

  // Mute or unmute microphone
  function toggleMute() {
    const stream = localStreamRef.current;

    if (!stream) return;

    const nextMuted = !muted;

    stream.getAudioTracks().forEach(track => {
      track.enabled = !nextMuted;
    });

    setMuted(nextMuted);
  }

  // Receive and process call-signaling events
  useEffect(() => {
    if (!socket) return;

    function incomingCall(data) {
      console.log("INCOMING CALL RECEIVED:", data);

      if (callRef.current || pcRef.current) {
        console.log("Already in another call. Rejecting.");

        socket.emit("call:reject", {
          callId: data.callId
        });
        return;
      }

      callIdRef.current = data.callId;
      incomingOfferRef.current = data.offer;

      const person = users.find(
        item => item._id === data.from
      );

      const incoming = {
        status: "incoming",
        peerId: data.from,
        peerName: person?.name || "VibeChat user"
      };

      callRef.current = incoming;
      setCall(incoming);

      console.log(
        "Incoming call popup state updated:",
        incoming
      );
    }

    function callRinging(data) {
      callIdRef.current = data.callId;

      setCall(previous =>
        previous
          ? { ...previous, status: "outgoing" }
          : previous
      );

      sendPendingLocalCandidates();
    }

    async function callAccepted(data) {
      if (
        !pcRef.current ||
        data.callId !== callIdRef.current
      ) {
        return;
      }

      try {
        await pcRef.current.setRemoteDescription(
          new RTCSessionDescription(data.answer)
        );

        await addPendingRemoteCandidates(pcRef.current);

        setCall(previous =>
          previous
            ? { ...previous, status: "connected" }
            : previous
        );

      } catch (error) {
        console.error("Call answer error:", error);

        endCall();

        setCallError("Could not establish the call.");
      }
    }

    async function iceCandidate(data) {
      if (data.callId !== callIdRef.current) return;

      const peer = pcRef.current;

      if (!peer || !peer.remoteDescription) {
        pendingRemoteCandidates.current.push(data.candidate);
        return;
      }

      try {
        await peer.addIceCandidate(data.candidate);
      } catch (error) {
        console.error("ICE candidate error:", error);
      }
    }

    function callEnded(data) {
      if (data.callId !== callIdRef.current) return;

      clearCall();
    }

    function callRejected(data) {
      if (data.callId !== callIdRef.current) return;

      clearCall();

      setCallError("The other user rejected your call.");
    }

    function callBusy() {
      clearCall();

      setCallError("This user is currently busy on another call.");
    }

    function callUnavailable() {
      clearCall();

      setCallError(
        "This user is offline and cannot receive the call."
      );
    }

    function callFailed(data) {
      clearCall();

      setCallError(
        data?.message || "The call could not be completed."
      );
    }

    socket.on("call:incoming", incomingCall);
    socket.on("call:ringing", callRinging);
    socket.on("call:accepted", callAccepted);
    socket.on("call:ice-candidate", iceCandidate);
    socket.on("call:ended", callEnded);
    socket.on("call:rejected", callRejected);
    socket.on("call:busy", callBusy);
    socket.on("call:unavailable", callUnavailable);
    socket.on("call:error", callFailed);

    return () => {
      socket.off("call:incoming", incomingCall);
      socket.off("call:ringing", callRinging);
      socket.off("call:accepted", callAccepted);
      socket.off("call:ice-candidate", iceCandidate);
      socket.off("call:ended", callEnded);
      socket.off("call:rejected", callRejected);
      socket.off("call:busy", callBusy);
      socket.off("call:unavailable", callUnavailable);
      socket.off("call:error", callFailed);
    };
  }, [socket, users]);

  return (
    <main className="messenger">
      <Sidebar
        user={user}
        users={users}
        selected={selected}
        onSelect={setSelected}
        search={search}
        setSearch={setSearch}
        online={online}
        logout={logout}
      />

      <ChatWindow
        user={user}
        selected={selected}
        socket={socket}
        online={online}
        typing={
          selected && typingUsers.includes(selected._id)
        }
        onCall={startCall}
        callActive={!!call}
      />

      <CallModal
        call={call}
        remoteStream={remoteStream}
        muted={muted}
        onAccept={acceptCall}
        onReject={rejectCall}
        onEnd={endCall}
        onToggleMute={toggleMute}
      />

      {callError && (
        <div className="call-error">
          <span>{callError}</span>

          <button onClick={() => setCallError("")}>
            ×
          </button>
        </div>
      )}
    </main>
  );
}

function Protected() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  return user
    ? <Messenger />
    : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="*" element={<Protected />} />
    </Routes>
  );
}
