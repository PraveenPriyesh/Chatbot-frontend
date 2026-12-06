import React from "react";
import { Check, CheckCheck } from "lucide-react";
export default function Message({ message, own }) {
  return <div className={`message-row ${own?"own":""}`}><div className="bubble">{message.imageUrl&&<img className="shared-image" src={message.imageUrl} alt="Shared attachment"/>}{message.text&&<div>{message.text}</div>}<div className="message-meta"><time>{new Date(message.createdAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</time>{own&&(message.readBy?.length>1?<CheckCheck size={15} className="read"/>:<Check size={15}/>)}</div></div></div>;
}