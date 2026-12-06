
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);

    try {
      await register(name, email, password);
      navigate("/");
    } catch (e) {
      setError(e.response?.data?.message || "Registration failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <div className="brand">
          <MessageCircle />
          <span>VibeChat</span>
        </div>

        <h1>Create account</h1>
        <p className="muted">Join the conversation.</p>

        {error && <div className="error">{error}</div>}

        <label>
          Name
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            required
          />
        </label>

        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />
        </label>

        <label>
          Password
          <input
            type="password"
            minLength="8"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />
        </label>

        <button className="primary" disabled={busy}>
          {busy ? "Creating..." : "Create account"}
        </button>

        <p className="muted center">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </main>
  );
}
