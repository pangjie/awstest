"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/app/ui-language";
import { fetchWithTimeout } from "@/lib/client-fetch";
import type { AttendancePunch } from "@/lib/employee-status";
import { isValidEmployeeId } from "@/lib/timekeeping/employee-id";

const easternTime=new Intl.DateTimeFormat("en-GB",{timeZone:"America/New_York",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});

export function AttendanceSidebar({canScan,punches,onPunch}:{canScan:boolean;punches:AttendancePunch[];onPunch:()=>void}){
  const {t}=useLanguage();
  const input=useRef<HTMLInputElement>(null);
  const recent=useRef(new Map<string,number>());
  const unconfirmed=useRef(new Map<string,string>());
  const noticeTimer=useRef<number|undefined>(undefined);
  const [notice,setNotice]=useState("");
  const [expanded,setExpanded]=useState(false);

  useEffect(()=>{
    if(!canScan)return;
    const restore=()=>{if(document.activeElement===document.body)input.current?.focus({preventScroll:true})};
    const afterPointer=(event:PointerEvent)=>{
      if(event.target instanceof Element&&!event.target.closest("input,button,a,label,summary,[tabindex]"))input.current?.focus({preventScroll:true});
    };
    const routeScanner=(event:KeyboardEvent)=>{
      if(event.isComposing||event.ctrlKey||event.metaKey||event.altKey||event.target===input.current)return;
      if(event.target instanceof Element&&event.target.closest("textarea, input:not([type=range]), [contenteditable=true]"))return;
      if(!/^[34679CFHKMNRVWXY]$/i.test(event.key)||!input.current)return;
      event.preventDefault();
      input.current.focus({preventScroll:true});
      input.current.value=event.key;
    };
    restore();
    document.addEventListener("keydown",routeScanner);
    window.addEventListener("focus",restore);
    document.addEventListener("pointerup",afterPointer);
    return ()=>{
      document.removeEventListener("keydown",routeScanner);
      window.removeEventListener("focus",restore);
      document.removeEventListener("pointerup",afterPointer);
      window.clearTimeout(noticeTimer.current);
    };
  },[canScan]);

  function feedback(text:string){
    window.clearTimeout(noticeTimer.current);
    setNotice(text);
    noticeTimer.current=window.setTimeout(()=>setNotice(""),3500);
  }

  async function scan(raw:string){
    const badge=raw.normalize("NFKC").trim().toUpperCase();
    if(!isValidEmployeeId(badge)){feedback(t("扫描内容无效"));return}
    const now=Date.now();
    for(const [id,until] of recent.current)if(until<=now)recent.current.delete(id);
    if(recent.current.has(badge)){feedback(t("已打卡，请勿重复扫描"));return}
    recent.current.set(badge,Infinity);
    const requestId=unconfirmed.current.get(badge)??crypto.randomUUID();
    unconfirmed.current.set(badge,requestId);
    const options={method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({badge,requestId})};
    try{
      const send=()=>fetchWithTimeout("/api/v1/timekeeping/employee-status/attendance",options);
      const response=await send().catch(()=>send());
      const data=await response.json();
      if(response.ok||response.status<500)unconfirmed.current.delete(badge);
      if(!response.ok||data.error){feedback(t(data.error||"打卡失败"));return}
      if(data.event!=="ATTENDANCE_DEBOUNCED")recent.current.set(badge,now+3000);
      if(data.event==="ATTENDANCE_DEBOUNCED")feedback(t("已打卡，请勿重复扫描"));
      else feedback(data.name+" · "+(data.event==="CLOCK_OUT"?"Sign Out":"Sign In"));
      onPunch();
    }catch{feedback(t("未能确认打卡结果，请核对流水"))}
    finally{if(recent.current.get(badge)===Infinity)recent.current.delete(badge)}
  }

  return <aside className="board-attendance">
    {canScan&&<div className="board-scan">
      <label htmlFor="status-scan">{t("扫描员工卡")}</label>
      <input id="status-scan" ref={input} type="password" autoComplete="off" inputMode="none" data-1p-ignore="" data-lpignore="true"
        placeholder={t("扫描员工卡")} onKeyDown={event=>{
          if(event.key!=="Enter"||event.nativeEvent.isComposing)return;
          event.preventDefault();
          const field=event.currentTarget;
          const badge=field.value;
          field.value="";
          if(badge)void scan(badge);
        }}/>
      <div className="board-scan-result" role="status">{notice}</div>
    </div>}
    <h2>{t("今日打卡流水")}</h2>
    <button type="button" className="board-log-toggle" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{t("今日打卡流水")} <span aria-hidden="true">{expanded?"▴":"▾"}</span></button>
    <ol className={"board-punches"+(expanded?" expanded":"")}>
      {punches.map(p=><li key={p.id}><strong>{p.name}</strong><span className={"punch-"+p.direction}>{p.direction==="in"?"Sign In":"Sign Out"}</span><time dateTime={p.time}>{easternTime.format(new Date(p.time))}</time></li>)}
      {!punches.length&&<li>{t("暂无打卡记录")}</li>}
    </ol>
  </aside>;
}
