import React, { useEffect, useRef, useState } from "react";
import { Image, Send, Smile, UserCircle } from "lucide-react";
import api from "../api";
import Message from "./Message";
export default function ChatWindow({ user, selected, socket, online, typing }) {
  const [messages,setMessages]=useState([]),[conversationId,setConversationId]=useState(null),[text,setText]=useState(""),[error,setError]=useState("");
  const bottom=useRef(null), fileRef=useRef(null), typingTimer=useRef(null);
  useEffect(()=>{ let live=true; setMessages([]); setConversationId(null); setError(""); if(!selected)return;
    api.get(`/messages/conversations/${selected._id}`).then(({data})=>{if(live){setConversationId(data.conversationId);setMessages(data.messages);}}).catch(()=>setError("Could not load conversation."));
    return()=>{live=false;};
  },[selected?._id]);
  useEffect(()=>{bottom.current?.scrollIntoView({behavior:"smooth"});},[messages,typing]);
  useEffect(()=>{if(!socket||!selected)return;
    const receive=m=>{if(m.conversation===conversationId||m.conversation?._id===conversationId){setMessages(prev=>prev.some(x=>x._id===m._id)?prev:[...prev,m]);api.patch(`/messages/${m._id}/read`).catch(()=>{});}};
    const read=({conversationId:cid,readerId})=>{if(cid===conversationId)setMessages(prev=>prev.map(m=>m.sender?._id===user._id?m:{...m,readBy:[...(m.readBy||[]),readerId]}));};
    socket.on("message:new",receive);socket.on("message:read",read);
    return()=>{socket.off("message:new",receive);socket.off("message:read",read);};
  },[socket,selected?._id,conversationId,user._id]);
  async function send(imageUrl="") { if(!conversationId||(!text.trim()&&!imageUrl))return;const body={conversationId,text:text.trim(),imageUrl};setText("");socket?.emit("typing:stop",{to:selected._id});try{const {data}=await api.post("/messages",body);setMessages(prev=>[...prev,data]);}catch{setError("Message could not be sent.");setText(body.text);}}
  function changeText(value){setText(value);socket?.emit("typing:start",{to:selected._id});clearTimeout(typingTimer.current);typingTimer.current=setTimeout(()=>socket?.emit("typing:stop",{to:selected._id}),900);}
  function attach(e){const file=e.target.files?.[0];if(!file)return;if(!file.type.startsWith("image/")){setError("Choose an image file.");return;}if(file.size>5*1024*1024){setError("Image must be under 5 MB.");return;}const reader=new FileReader();reader.onload=()=>send(reader.result);reader.readAsDataURL(file);e.target.value="";}
  if(!selected)return <section className="welcome"><div className="welcome-icon"><span>☘</span></div><h1>WhatsApp Web</h1><p>Send and receive messages without keeping your phone online.</p><small>Your personal messages are stored in this demo app's database.</small></section>;
  return <section className="chat-window"><header className="chat-header"><div className="avatar">{selected.name.charAt(0).toUpperCase()}<i className={online.includes(selected._id)?"online":""}/></div><div><b>{selected.name}</b><small>{typing?"typing...":online.includes(selected._id)?"online":"offline"}</small></div></header><div className="messages-area">{messages.map(m=><Message key={m._id} message={m} own={m.sender?._id===user._id||m.sender===user._id}/>)}{typing&&<div className="typing-note">typing...</div>}<div ref={bottom}/></div>{error&&<div className="inline-error">{error}</div>}<form className="composer" onSubmit={e=>{e.preventDefault();send();}}><button type="button" className="icon-btn" onClick={()=>fileRef.current?.click()} title="Attach image"><Image/></button><input ref={fileRef} type="file" accept="image/*" hidden onChange={attach}/><input value={text} onChange={e=>changeText(e.target.value)} placeholder="Type a message" /><button className="send-btn" disabled={!text.trim()}><Send size={19}/></button></form></section>;
}