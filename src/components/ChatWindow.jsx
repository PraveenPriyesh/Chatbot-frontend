
import React, { useEffect, useRef, useState } from "react";
import { Image, Send, Phone } from "lucide-react";

import api from "../api";
import Message from "./Message";

function getId(value) {
  if (!value) return "";
  return String(
    typeof value === "object" ? value._id || value.id || "" : value
  );
}

export default function ChatWindow({
  user,
  selected,
  socket,
  online = [],
  typing,
  onCall,
  callActive
}) {
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  const bottom = useRef(null);
  const fileRef = useRef(null);
  const typingTimer = useRef(null);
  const selectedId = getId(selected?._id);
  const currentUserId = getId(user?._id);

  // Load conversation whenever the selected user changes
  useEffect(() => {
    let live = true;

    setMessages([]);
    setConversationId(null);
    setText("");
    setError("");

    if (!selectedId) return;

    setLoading(true);

    api.get(`/messages/conversations/${selectedId}`)
      .then(({ data }) => {
        if (!live) return;

        setConversationId(getId(data.conversationId));
        setMessages(Array.isArray(data.messages) ? data.messages : []);
      })
      .catch(error => {
        console.error("Conversation loading failed:", error);

        if (live) {
          setError("Could not load conversation. Please try again.");
        }
      })
      .finally(() => {
        if (live) setLoading(false);
      });

    return () => {
      live = false;
    };
  }, [selectedId]);

  // Scroll to the latest message
  useEffect(() => {
    const element = bottom.current;

    if (element) {
      element.scrollIntoView({
        behavior: "auto",
        block: "end"
      });
    }
  }, [messages, typing]);

  // Receive real-time messages
  useEffect(() => {
    if (!socket || !selectedId || !conversationId) return;

    function receive(message) {
      const messageConversationId = getId(message.conversation);

      if (messageConversationId !== conversationId) return;

      setMessages(previous => {
        const alreadyExists = previous.some(
          item => getId(item._id) === getId(message._id)
        );

        if (alreadyExists) return previous;

        return [...previous, message];
      });

      // Mark messages from the other user as read
      const senderId = getId(message.sender);

      if (
        senderId &&
        senderId !== currentUserId &&
        message._id
      ) {
        api.patch(`/messages/${message._id}/read`)
          .catch(error => {
            console.warn("Could not mark message as read:", error);
          });
      }
    }

    function read(data) {
      if (getId(data.conversationId) !== conversationId) return;

      setMessages(previous =>
        previous.map(message => {
          if (getId(message.sender) !== currentUserId) {
            return message;
          }

          const existingReaders = (message.readBy || []).map(getId);

          if (existingReaders.includes(getId(data.readerId))) {
            return message;
          }

          return {
            ...message,
            readBy: [
              ...(message.readBy || []),
              data.readerId
            ]
          };
        })
      );
    }

    socket.on("message:new", receive);
    socket.on("message:read", read);

    return () => {
      socket.off("message:new", receive);
      socket.off("message:read", read);
    };
  }, [socket, selectedId, conversationId, currentUserId]);

  // Send text or image message
  async function send(imageUrl = "") {
    if (
      !conversationId ||
      (!text.trim() && !imageUrl) ||
      sending
    ) {
      return;
    }

    const messageText = text.trim();

    const body = {
      conversationId,
      text: messageText,
      imageUrl
    };

    setText("");
    setError("");
    setSending(true);

    if (typingTimer.current) {
      clearTimeout(typingTimer.current);
    }

    socket?.emit("typing:stop", {
      to: selectedId
    });

    try {
      const { data } = await api.post("/messages", body);

      setMessages(previous => {
        const exists = previous.some(
          item => getId(item._id) === getId(data._id)
        );

        return exists ? previous : [...previous, data];
      });
    } catch (error) {
      console.error("Message sending failed:", error);

      setError("Message could not be sent. Please try again.");

      if (messageText) {
        setText(messageText);
      }
    } finally {
      setSending(false);
    }
  }

  // Handle typing indicator
  function changeText(value) {
    setText(value);

    if (!selectedId || !socket?.connected) return;

    socket.emit("typing:start", {
      to: selectedId
    });

    if (typingTimer.current) {
      clearTimeout(typingTimer.current);
    }

    typingTimer.current = setTimeout(() => {
      socket.emit("typing:stop", {
        to: selectedId
      });
    }, 900);
  }

  // Stop typing timer when component unmounts
  useEffect(() => {
    return () => {
      if (typingTimer.current) {
        clearTimeout(typingTimer.current);
      }
    };
  }, []);

  // Attach an image
  function attach(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please choose a valid image.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5 MB.");
      event.target.value = "";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === "string") {
        send(reader.result);
      }
    };

    reader.onerror = () => {
      setError("Could not read this image. Please try again.");
    };

    reader.readAsDataURL(file);
    event.target.value = "";
  }

  // Start voice call
  function handleCall() {
    if (!selectedId) return;

    if (callActive) {
      window.alert("You are already in a call.");
      return;
    }

    if (!socket?.connected) {
      window.alert("VibeChat is reconnecting. Please try again.");
      return;
    }

    if (!online.map(String).includes(selectedId)) {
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

  const isOnline = online.map(String).includes(selectedId);

  return (
    <section
      className="chat-window"
      style={{
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        minHeight: 0,
        width: "100%",
        height: "100%",
        overflow: "hidden"
      }}
    >
      <header className="chat-header">
        <div className="avatar">
          {selected.name?.charAt(0)?.toUpperCase() || "V"}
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
          disabled={!socket?.connected || !isOnline || !!callActive}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "42px",
            minWidth: "42px",
            height: "42px",
            marginLeft: "auto",
            padding: 0,
            border: "none",
            borderRadius: "50%",
            backgroundColor: "#128c58",
            color: "#ffffff",
            cursor: "pointer",
            flexShrink: 0,
            opacity: socket?.connected && isOnline && !callActive ? 1 : 0.5
          }}
        >
          <Phone size={20} />
        </button>
      </header>

      <div className="messages-area">
        {loading && (
          <div className="typing-note">
            Loading messages...
          </div>
        )}

        {!loading && messages.length === 0 && (
          <div className="typing-note">
            No messages yet. Start a conversation!
          </div>
        )}

        {messages.map(message => (
          <Message
            key={message._id}
            message={message}
            own={
              getId(message.sender) === currentUserId
            }
          />
        ))}

        {typing && (
          <div className="typing-note">
            typing...
          </div>
        )}

        <div ref={bottom} />
      </div>

      {error && (
        <div className="inline-error">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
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
          aria-label="Attach image"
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
          type="text"
          value={text}
          onChange={event => changeText(event.target.value)}
          placeholder="Type a message"
          autoComplete="off"
          enterKeyHint="send"
        />

        <button
          type="submit"
          className="send-btn"
          disabled={!text.trim() || sending || !conversationId}
          aria-label="Send message"
        >
          <Send size={19} />
        </button>
      </form>
    </section>
  );
}
