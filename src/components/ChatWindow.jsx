
import React, { useEffect, useRef, useState } from "react";
import {
  Image,
  Send,
  Phone
} from "lucide-react";

import api from "../api";
import Message from "./Message";

export default function ChatWindow({
  user,
  selected,
  socket,
  online,
  typing,
  onCall,
  callActive
}) {
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  const bottom = useRef(null);
  const fileRef = useRef(null);
  const typingTimer = useRef(null);

  useEffect(() => {
    let live = true;

    setMessages([]);
    setConversationId(null);
    setError("");

    if (!selected) return;

    api.get(`/messages/conversations/${selected._id}`)
      .then(({ data }) => {
        if (live) {
          setConversationId(data.conversationId);
          setMessages(data.messages);
        }
      })
      .catch(() => {
        if (live) setError("Could not load conversation.");
      });

    return () => {
      live = false;
    };
  }, [selected?._id]);

  useEffect(() => {
    bottom.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [messages, typing]);

  useEffect(() => {
    if (!socket || !selected) return;

    const receive = message => {
      if (
        message.conversation === conversationId ||
        message.conversation?._id === conversationId
      ) {
        setMessages(previous =>
          previous.some(item => item._id === message._id)
            ? previous
            : [...previous, message]
        );

        api.patch(`/messages/${message._id}/read`).catch(() => {});
      }
    };

    const read = ({ conversationId: cid, readerId }) => {
      if (cid === conversationId) {
        setMessages(previous =>
          previous.map(message =>
            message.sender?._id === user._id
              ? message
              : {
                  ...message,
                  readBy: [
                    ...(message.readBy || []),
                    readerId
                  ]
                }
          )
        );
      }
    };

    socket.on("message:new", receive);
    socket.on("message:read", read);

    return () => {
      socket.off("message:new", receive);
      socket.off("message:read", read);
    };
  }, [socket, selected?._id, conversationId, user._id]);

  async function send(imageUrl = "") {
    if (!conversationId || (!text.trim() && !imageUrl)) return;

    const body = {
      conversationId,
      text: text.trim(),
      imageUrl
    };

    setText("");

    socket?.emit("typing:stop", {
      to: selected._id
    });

    try {
      const { data } = await api.post("/messages", body);

      setMessages(previous =>
        previous.some(item => item._id === data._id)
          ? previous
          : [...previous, data]
      );
    } catch {
      setError("Message could not be sent.");
      setText(body.text);
    }
  }

  function changeText(value) {
    setText(value);

    if (!selected) return;

    socket?.emit("typing:start", {
      to: selected._id
    });

    clearTimeout(typingTimer.current);

    typingTimer.current = setTimeout(() => {
      socket?.emit("typing:stop", {
        to: selected._id
      });
    }, 900);
  }

  function attach(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Choose an image file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5 MB.");
      return;
    }

    const reader = new FileReader();

    reader.onload = () => send(reader.result);

    reader.readAsDataURL(file);
    event.target.value = "";
  }

  function handleCall() {
    if (callActive) {
      window.alert("You are already in a call.");
      return;
    }

    if (!socket?.connected) {
      window.alert("Connecting to VibeChat. Please try again.");
      return;
    }

    if (!online.includes(selected._id)) {
      window.alert(
        `${selected.name} is offline. You cannot call them right now.`
      );
      return;
    }

    onCall?.(selected);
  }

  if (!selected) {
    return (
      <section className="welcome">
        <div className="welcome-icon">
          <span>☘</span>
        </div>

        <h1>VibeChat</h1>

        <p>
          Send and receive messages without keeping your phone online.
        </p>

        <small>
          Your personal messages are stored in this demo app's database.
        </small>
      </section>
    );
  }

  const isOnline = online.includes(selected._id);

  return (
    <section className="chat-window">
      <header className="chat-header">
        <div className="avatar">
          {selected.name.charAt(0).toUpperCase()}
          <i className={isOnline ? "online" : ""} />
        </div>

        <div className="chat-user-info">
          <b>{selected.name}</b>
          <small>
            {typing
              ? "typing..."
              : isOnline
                ? "online"
                : "offline"}
          </small>
        </div>

        <button
  type="button"
  onClick={handleCall}
  title="Start voice call"
  aria-label={`Call ${selected.name}`}
  style={{
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    width: "100px",
    minWidth: "100px",
    height: "42px",
    marginLeft: "auto",
    padding: "0 12px",
    border: "none",
    borderRadius: "22px",
    backgroundColor: "#128c58",
    color: "#ffffff",
    fontSize: "14px",
    fontWeight: "600",
    cursor: "pointer",
    visibility: "visible",
    opacity: 1,
    flexShrink: 0
  }}
>
  <Phone size={19} />
  <span>Call</span>
</button>
      </header>

      <div className="messages-area">
        {messages.map(message => (
          <Message
            key={message._id}
            message={message}
            own={
              message.sender?._id === user._id ||
              message.sender === user._id
            }
          />
        ))}

        {typing && (
          <div className="typing-note">typing...</div>
        )}

        <div ref={bottom} />
      </div>

      {error && (
        <div className="inline-error">{error}</div>
      )}

      <form
        className="composer"
        onSubmit={event => {
          event.preventDefault();
          send();
        }}
      >
        <button
          type="button"
          className="icon-btn"
          onClick={() => fileRef.current?.click()}
          title="Attach image"
        >
          <Image />
        </button>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={attach}
        />

        <input
          value={text}
          onChange={event => changeText(event.target.value)}
          placeholder="Type a message"
        />

        <button
          type="submit"
          className="send-btn"
          disabled={!text.trim()}
        >
          <Send size={19} />
        </button>
      </form>
    </section>
  );
}
