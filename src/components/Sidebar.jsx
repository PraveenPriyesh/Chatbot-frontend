
import React from "react";
import {
  LogOut,
  MessageCircle,
  Search,
  UserCircle
} from "lucide-react";

export default function Sidebar({
  user,
  users,
  selected,
  onSelect,
  search,
  setSearch,
  online,
  logout
}) {
  const filtered = users.filter(u =>
    `${u.name} ${u._id}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <aside className="sidebar">
      <header className="side-header">
        <div className="brand">
          <MessageCircle />
          <span>VibeChat</span>
        </div>

        <button
          className="icon-btn"
          title="Log out"
          onClick={logout}
        >
          <LogOut size={19} />
        </button>
      </header>

      <div className="profile-strip">
        <UserCircle size={28} />

        <div>
          <b>{user.name}</b>
          <small>{user._id}</small>
        </div>
      </div>

      <div className="search">
        <Search size={18} />

        <input
          placeholder="Search by name or user ID"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      <div className="chat-list">
        {filtered.map(person => (
          <button
            key={person._id}
            className={`contact ${
              selected?._id === person._id ? "active" : ""
            }`}
            onClick={() => onSelect(person)}
          >
            <div className="avatar">
              {person.name.charAt(0).toUpperCase()}

              <i
                className={
                  online.includes(person._id) ? "online" : ""
                }
              />
            </div>

            <div className="contact-info">
              <b>{person.name}</b>

              <small>
                {online.includes(person._id)
                  ? "online"
                  : person._id}
              </small>
            </div>
          </button>
        ))}

        {filtered.length === 0 && (
          <p className="empty">
            No users found. Ask a friend to register.
          </p>
        )}
      </div>
    </aside>
  );
}
