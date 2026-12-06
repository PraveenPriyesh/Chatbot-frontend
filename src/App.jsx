
import React, { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { io } from "socket.io-client";
import api from "./api";
import { useAuth } from "./context/AuthContext";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Sidebar from "./components/Sidebar";
import ChatWindow from "./components/ChatWindow";

function Messenger() {
  const { user, logout } = useAuth();
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [socket, setSocket] = useState(null);
  const [online, setOnline] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);

  useEffect(() => {
    api.get("/users").then(r => setUsers(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    const s = io(
      import.meta.env.VITE_SOCKET_URL || "https://chatbot-cvcp.onrender.com",
      { auth: { token: localStorage.getItem("token") } }
    );

    setSocket(s);
    s.on("presence:update", setOnline);
    s.on("typing:update", ({ from, typing }) =>
      setTypingUsers(prev =>
        typing
          ? [...new Set([...prev, from])]
          : prev.filter(x => x !== from)
      )
    );

    return () => s.disconnect();
  }, []);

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
        typing={selected && typingUsers.includes(selected._id)}
      />
    </main>
  );
}

function Protected() {
  const { user, loading } = useAuth();

  if (loading) return <div className="loading">Loading...</div>;

  return user ? <Messenger /> : <Navigate to="/login" replace />;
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
