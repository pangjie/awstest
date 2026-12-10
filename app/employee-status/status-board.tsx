"use client";
import { t, useLanguage, taskText } from "@/app/ui-language";

import { useEffect,useRef,useState } from "react";
import { createAttendanceAudio,playAttendanceAudio,stopAttendanceAudio,type AttendanceAudio } from "./attendance-audio";
import { fetchWithTimeout } from "@/lib/client-fetch";
import { attendanceSounds,EMPLOYEE_STATUS_LABELS,employeeElapsedMs,employeeTaskStyle,statusClock,type StatusSnapshot,type StatusEmployee } from "@/lib/employee-status";

import { STANDARD_TASKS } from "@/lib/timekeeping/standard-tasks";
import { formatDurationWithSeconds } from "@/app/timekeeping/format";

import { AttendanceWindow,type AttendanceDisplay } from "./attendance-window";

import { AttendanceSidebar } from "./attendance-sidebar";

type CardChange={sequence:number;kind:"flip"|"sheen";previous:StatusEmployee;startedAt:number};

export default function EmployeeStatusBoard({canScan}:{canScan:boolean}){
  const refreshAfterPunch=useRef<()=>void>(()=>{});
  useLanguage();
  const [snapshot,setSnapshot]=useState<StatusSnapshot|null>(null);
  const [now,setNow]=useState<number|null>(null);
  const [windowData,setWindowData]=useState<{display:AttendanceDisplay;until:number}|null>(null);
  const [lastSync,setLastSync]=useState<number|null>(null);
  const [error,setError]=useState("");
  const [blocked,setBlocked]=useState(false);
  const [fullscreenError,setFullscreenError]=useState("");
  const [changes,setChanges]=useState<Record<number,CardChange>>({});
  const [latestFlipId,setLatestFlipId]=useState<number|null>(null);
  const [soundEnabled,setSoundEnabled]=useState(false);
  const [volume,setVolume]=useState(.8);
  const [soundError,setSoundError]=useState("");
  const sound=useRef<{audio:AttendanceAudio|null;enabled:boolean;volume:number}>({audio:null,enabled:false,volume:.8});

  async function enableSound(preview=false){
    try{
      const audio=sound.current.audio??createAttendanceAudio();sound.current.audio=audio;
      audio.context.onstatechange=()=>{
        if(audio.context.state!=="running"){sound.current.enabled=false;setSoundEnabled(false);stopAttendanceAudio(audio)}
      };
      await audio.context.resume();
      if(sound.current.audio!==audio)return;
      if(audio.context.state!=="running")throw new Error("Audio unavailable");
      sound.current.enabled=true;setSoundEnabled(true);setSoundError("");
      if(preview){stopAttendanceAudio(audio);playAttendanceAudio(audio,["in","out"],sound.current.volume)}
    }catch{sound.current.enabled=false;setSoundEnabled(false);setSoundError("声音无法启用，请检查浏览器和设备音量后重试。")}
  }

  function muteSound(){sound.current.enabled=false;setSoundEnabled(false);stopAttendanceAudio(sound.current.audio)}

  useEffect(()=>{
    const soundState=sound.current;
    let disposed=false,busy=false,initial=true,stopped=false,wasActive=false;
    let revision:number|null=null,date="",offset=0,failures=0;
    let forceSnapshot=false;
    let lastDisplay="";
    let poll:number|undefined;
    let generation=0;
    let previous:StatusSnapshot|null=null,suppressAnimation=false,changeSequence=0;
    let changeMarks:Record<number,CardChange>={};
    let latestFlip:number|null=null;
    const tick=async()=>{
      if(disposed||stopped||busy)return;
      window.clearTimeout(poll);
      const current=Date.now()+offset;
      setNow(current);
      const clock=statusClock(current);
      if(!clock.active)wasActive=false;
      if(document.visibilityState!=="visible"||(!initial&&!clock.active&&!forceSnapshot)){
        poll=window.setTimeout(()=>void tick(),1_000);return;
      }
      const fresh=initial||revision===null||date!==clock.date||!wasActive||suppressAnimation;
      const afterPunch=forceSnapshot;forceSnapshot=false;
      initial=false;busy=true;wasActive=clock.active;
      const requestGeneration=generation;
      try{
        const options={cache:"no-store" as const};
        let response:Response;
        if(fresh||afterPunch){
          response=await fetchWithTimeout("/api/v1/timekeeping/employee-status",options);
        }else{
          response=await fetchWithTimeout("/api/v1/timekeeping/revision?scope=employee-status",{...options,headers:{"if-none-match":`"${revision}"`}});
          if(response.ok){
            // Do not start another request after the daily sync window closes.
            if(disposed||requestGeneration!==generation||!statusClock(Date.now()+offset).active)return;
            response=await fetchWithTimeout("/api/v1/timekeeping/employee-status",options);
          }
        }
        if(disposed||requestGeneration!==generation)return;
        if(response.status===401||response.status===403){
          stopAttendanceAudio(sound.current.audio);
          stopped=true;setBlocked(true);setSnapshot(null);
          setError(response.status===401?"登录已失效，请重新登录":"员工状态访问权限已被取消");return;
        }
        if(response.status!==304){
          if(!response.ok)throw new Error("状态读取失败");
          const data=await response.json() as StatusSnapshot & {display?:AttendanceDisplay|null};
          if(disposed||requestGeneration!==generation)return;
          const before=new Map(previous?.employees.map(employee=>[employee.id,employee]));
          const animate=(!fresh||afterPunch)&&!suppressAnimation&&previous?.date===data.date;
          const nextMarks:Record<number,CardChange>={};
          const flipped:StatusEmployee[]=[];
          for(const employee of data.employees){
            const old=before.get(employee.id);
            if(animate&&old&&(old.state!==employee.state||old.task!==employee.task)){
              if(EMPLOYEE_STATUS_LABELS[old.state]!==EMPLOYEE_STATUS_LABELS[employee.state])flipped.push(employee);
              const running=changeMarks[employee.id];
              // During the flip, update the destination face rather than queueing obsolete states.
              nextMarks[employee.id]=running?.kind==="flip"&&Date.now()-running.startedAt<420?running:{
                sequence:++changeSequence,kind:EMPLOYEE_STATUS_LABELS[old.state]!==EMPLOYEE_STATUS_LABELS[employee.state]?"flip":"sheen",
                previous:old,startedAt:Date.now(),
              };
            }
            else if(animate&&changeMarks[employee.id])nextMarks[employee.id]=changeMarks[employee.id];
          }
          changeMarks=nextMarks;setChanges(nextMarks);
          // A snapshot has no per-change timestamps; resolve simultaneous flips by name.
          if(!animate)latestFlip=null;
          else if(flipped.length)latestFlip=flipped.sort((a,b)=>a.name.localeCompare(b.name,"zh-CN")||a.id-b.id)[0].id;
          else if(!data.employees.some(employee=>employee.id===latestFlip))latestFlip=null;
          setLatestFlipId(latestFlip);
          if(animate&&previous&&sound.current.enabled&&sound.current.audio){
            try{playAttendanceAudio(sound.current.audio,attendanceSounds(previous.employees,data.employees),sound.current.volume)}
            catch{sound.current.enabled=false;setSoundEnabled(false);setSoundError("声音无法启用，请检查浏览器和设备音量后重试。")}
          }
          previous=data;suppressAnimation=false;
          revision=data.revision;date=data.date;
          offset=new Date(data.generatedAt).getTime()-Date.now();
          setSnapshot(data);
          if(data.display && clock.active && data.display.key!==lastDisplay){
            lastDisplay=data.display.key;
            setWindowData({display:data.display,until:Date.parse(data.generatedAt)+30_000});
          }else if(!data.display)setWindowData(null);
        }
        failures=0;setError("");setLastSync(Date.now()+offset);
      }catch{
        if(!disposed&&requestGeneration===generation){
          failures++;suppressAnimation=true;setError("连接异常，数据可能已过期");
        }
      }finally{
        busy=false;
        if(!disposed&&!stopped)poll=window.setTimeout(()=>void tick(),[1_000,2_000,5_000,10_000,30_000][Math.min(failures,4)]);
        if(forceSnapshot&&!disposed&&!stopped){window.clearTimeout(poll);poll=window.setTimeout(()=>void tick(),0)}
      }
    };
    const timer=window.setInterval(()=>setNow(Date.now()+offset),1_000);
    const visible=()=>{
      if(document.visibilityState!=="visible"){
        stopAttendanceAudio(sound.current.audio);
        generation++;suppressAnimation=true;changeMarks={};setChanges({});latestFlip=null;setLatestFlipId(null);window.clearTimeout(poll);return;
      }
      void tick();
    };
    refreshAfterPunch.current=()=>{forceSnapshot=true;void tick()};
    void tick();
    document.addEventListener("visibilitychange",visible);
    // Stop scheduling and discard late reads; aborting during dev remounts can surface in browser observers.
    return()=>{refreshAfterPunch.current=()=>{};disposed=true;window.clearInterval(timer);window.clearTimeout(poll);document.removeEventListener("visibilitychange",visible);const audio=soundState.audio;soundState.audio=null;soundState.enabled=false;if(audio){audio.context.onstatechange=null;stopAttendanceAudio(audio);void audio.context.close().catch(()=>{})}};
  },[]);

  async function fullscreen(){
    try{
      if(!document.documentElement.requestFullscreen)throw new Error("unsupported");
      await document.documentElement.requestFullscreen();setFullscreenError("");
    }catch{setFullscreenError("无法进入全屏，请使用浏览器的全屏功能。")}
  }

  const clock=now===null?null:statusClock(now);
  const counts={picking:0,warehouse:0,ready:0,off:0,not_started:0};
  for(const employee of snapshot?.employees??[])counts[employee.state]++;
  const taskCounts=new Map<string,number>();
  for(const employee of snapshot?.employees??[])if(employee.state==="picking"||employee.state==="warehouse"){
    const code=employee.taskCode??"";taskCounts.set(code,(taskCounts.get(code)??0)+1);
  }
  const projects=[{code:"WAVE",name:"波次拣货"},...["SINGLE-SCAN","SCAN","WAREHOUSE","PUTAWAY","LOCATION-MAINTENANCE","TODO","CLEAN"].flatMap(code=>STANDARD_TASKS.filter(task=>task.code===code))];
  const timerNow=snapshot?(error?Date.parse(snapshot.generatedAt):(clock?.active?now:lastSync)??Date.parse(snapshot.generatedAt)):0;
  const displayed=windowData&&clock?.active&&!blocked&&(now??Infinity)<windowData.until?windowData:null;
  const cardOwner=displayed&&snapshot?.employees.find(e=>e.id===displayed.display.employeeId);
  return <main className="employee-status-board">
    <header className="employee-status-header">
      <h1 data-ui-size="">{t("员工状态")}</h1>
      <div className="employee-status-counts">
        <span>{t("在岗")} <b>{counts.picking+counts.warehouse+counts.ready}</b></span>
        {projects.map(project=><span key={project.code}>{t(project.name)} <b>{taskCounts.get(project.code)??0}</b></span>)}
        <span>{t("待命")} <b>{counts.ready}</b></span><span>{t("不在岗")} <b>{counts.off+counts.not_started}</b></span>
      </div>
      <div className="employee-status-clock"><b>{clock?`${clock.date} ${clock.time}`:t("美东时间")}</b>
        <small className={error?"employee-status-warning":""}>{t(error)||(clock&&!clock.active?t("自动同步已暂停 · 每日 07:00–22:00"):snapshot?t("自动同步中"):t("正在读取员工状态"))}{lastSync!==null&&t(" · 最后同步 {0} {1}", {0: statusClock(lastSync).date, 1: statusClock(lastSync).time})}</small>
      </div>
      <button className="employee-status-fullscreen" type="button" onClick={()=>void fullscreen()} data-ui-size=""><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/></svg>{t("全屏展示")}</button>
    <div className="employee-status-audio" role="group" aria-label={t("考勤提示音")}>
      <button type="button" aria-pressed={soundEnabled} disabled={blocked} onClick={()=>soundEnabled?muteSound():void enableSound()}>{t(soundEnabled?"关闭声音":"开启声音")}</button>
      <label>{t("音量")}<input type="range" min="0" max="100" step="5" value={Math.round(volume*100)} onChange={event=>{const next=Number(event.target.value)/100;setVolume(next);sound.current.volume=next;if(sound.current.audio)sound.current.audio.gain.gain.setValueAtTime(next,sound.current.audio.context.currentTime)}}/><span>{Math.round(volume*100)}%</span></label>
      <button type="button" disabled={blocked} onClick={()=>void enableSound(true)}>{t("试听：上班 → 下班")}</button>
    </div>
    </header>
    {soundError&&<p role="status">{t(soundError)}</p>}
    {fullscreenError&&<p role="status">{t(fullscreenError)}</p>}
    {blocked?<p role="alert">{t(error)}。<a href="/employee-status">{t("重新打开登录页面")}</a></p>:
      <div className="employee-status-workspace">
      <AttendanceSidebar canScan={canScan} punches={snapshot?.date===clock?.date?snapshot?.punches??[]:[]} onPunch={()=>refreshAfterPunch.current()}/>
      <section className="employee-status-grid" aria-label={t("员工状态卡片")}>
        {snapshot?.employees.map(employee=>{
          const change=changes[employee.id];
          return <div id={"status-card-"+employee.id} key={`${employee.id}-${change?.kind==="flip"?change.sequence:"still"}`} className={`employee-card-slot${employee.id===latestFlipId?" is-latest-flip":""}`}>
            {change?.kind==="flip"?<div key={change.sequence} className="employee-card-flip">
              <EmployeeCard elapsedMs={change.previous.elapsedMs??0} employee={change.previous} face="flip-old" hidden/>
              <EmployeeCard elapsedMs={employeeElapsedMs(employee,snapshot!.generatedAt,timerNow)} employee={employee} face="flip-back"/>
            </div>:<EmployeeCard elapsedMs={employeeElapsedMs(employee,snapshot!.generatedAt,timerNow)} employee={employee} sheen={change?.sequence}/>}
          </div>;
        })}
        {snapshot&&!snapshot.employees.length&&<p>{t("暂无启用的员工")}</p>}
      </section></div>}
    {displayed&&cardOwner&&<AttendanceWindow key={displayed.display.key} display={displayed.display} name={cardOwner.name} seconds={Math.ceil((displayed.until-(now??displayed.until))/1000)}/>}
  </main>;
}

function EmployeeCard({employee,elapsedMs,face="",hidden=false,sheen}:{employee:StatusEmployee;elapsedMs:number;face?:string;hidden?:boolean;sheen?:number}){
  useLanguage();
  return <article className={`employee-status-card state-${employee.state} ${face}`} aria-hidden={hidden||undefined}>
          {sheen&&<span key={sheen} className="employee-status-change" aria-hidden="true"/>}
          <div className="employee-card-top">
            <span className="employee-card-brand" aria-hidden="true"><TaskIcon kind="warehouse"/>{t("内库")}</span>
            <span className="employee-status-label"><b>{EMPLOYEE_STATUS_LABELS[employee.state].split(" / ")[0]}</b><small lang="es">{EMPLOYEE_STATUS_LABELS[employee.state].split(" / ")[1]}</small></span>
          </div>
          <h2 className={employee.name.length>10?"long-name":""} title={employee.name}>{employee.name}</h2>
          <div className={`employee-card-task task-${employeeTaskStyle(employee)}${employee.state==="off"?" task-paused":""}`}>
            <span className="employee-card-task-icon"><TaskIcon kind={employeeTaskStyle(employee)}/></span>
            <p title={employee.task?taskText(employee.task):undefined}>{(employee.task?taskText(employee.task):null)|| (employee.state==="ready"?t("等待任务"):employee.state==="off"?t("休息中"):t("尚未开始"))}</p>
            {(employee.task||employee.state==="ready")&&<time className="employee-card-timer">{formatDurationWithSeconds(elapsedMs)}</time>}
            {employee.state==="off"&&employee.task&&<span className="employee-card-pause" aria-hidden="true">Ⅱ</span>}
          </div>
        </article>;
}

function TaskIcon({kind}:{kind:string}){
  const paths:Record<string,string>={
    warehouse:"M3 10 12 4l9 6v11H3Z M7 21v-9h10v9 M7 15h10 M7 18h10",
    putaway:"M3 3v18M21 3v18M3 13h18M3 21h18M7 13V7h10v6M12 18v-3m-2 2 2-2 2 2",
    maintenance:"M3 3v18M3 9h7M3 16h5M17 3a4 4 0 0 0-3 7l-5 7 3 3 6-8a4 4 0 0 0 3-6l-3 3-3-3 2-3Z",
    wave:"m3 7 9-4 9 4v10l-9 4-9-4Z m0-0 9 4 9-4 M12 11v10 M7 5l10 4v5",
    scan:"M8 3H3v5 M16 3h5v5 M3 16v5h5 M21 16v5h-5 M7 8v8 M10 8v8 M14 8v8 M17 8v8",
    issue:"M6 3h9l4 4v14H6Z M14 3v5h5 M12 11v4 M12 18h.01",
    clean:"m14 3-4 10 M7 12l8 3-2 6H3l4-9Z M7 16l-1 5 M10 17l-1 4 M19 3v6 M16 6h6",
    other:"M8 5H5v16h14V5h-3 M9 3h6v4H9Z M9 12h6 M9 16h4",
    idle:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2",
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[kind]??paths.other}/></svg>;
}
