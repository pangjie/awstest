"use client";
import {Fragment,useLayoutEffect,useRef} from "react";
import {formatClock} from "@/app/timekeeping/format";
import {addDays,monthRange} from "@/lib/timekeeping/time";

export type AttendanceDisplay={
  key:string;employeeId:number;period:string;
  shifts:{day:string;start:string;end:string|null;edits:{field:"clock_in"|"clock_out";before:string|null;after:string|null;note:string}[]}[];
};

export function AttendanceWindow({display,name,seconds}:{display:AttendanceDisplay;name:string;seconds:number}){
  const panel=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{
    const card=document.getElementById("status-card-"+display.employeeId);
    const position=()=>{
      if(!panel.current||!card)return;
      const rect=card.getBoundingClientRect();
      const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
      const left=Math.max(8,Math.min(x-panel.current.offsetWidth/2,innerWidth-panel.current.offsetWidth-8));
      const top=Math.max(8,Math.min(y-panel.current.offsetHeight/2,innerHeight-panel.current.offsetHeight-8));
      Object.assign(panel.current.style,{left:left+"px",top:top+"px",transformOrigin:(x-left)+"px "+(y-top)+"px"});
    };
    position();window.addEventListener("resize",position);return()=>window.removeEventListener("resize",position);
  },[display.employeeId]);
  const last=display.period.endsWith("01")?display.period.slice(0,8)+"15":monthRange(display.period.slice(0,7)).endDate;
  const days:string[]=[];
  for(let day=display.period;day<=last;day=addDays(day,1))days.push(day);
  const rows=days.map(day=>display.shifts.filter(shift=>shift.day===day));
  const groups=Array.from({length:Math.max(3,...rows.map(row=>row.length))},(_,i)=>i);
  return <section ref={panel} className="attendance-window" role="dialog" lang="en" aria-label="Attendance Records">
    <header><div><strong>{name}</strong><p>Attendance Records · {display.period} – {last}</p></div><time>{seconds} s</time></header>
    <div className="attendance-sheet"><table style={{minWidth:groups.length>3?groups.length*184+340:undefined}}>
      <thead><tr><th rowSpan={2}>Date</th>{groups.map(i=><th key={i} colSpan={2}>Pair {i+1}</th>)}<th rowSpan={2}>Edit Notes</th></tr>
      <tr>{groups.map(i=><Fragment key={i}><th>Sign In</th><th>Sign Out</th></Fragment>)}</tr></thead>
      <tbody>{days.map((day,index)=><tr key={day}><th>{day.slice(5)}</th>{groups.map(i=>{
        const shift=rows[index][i];
        return <Fragment key={i}><td>{shift&&formatClock(shift.start)}{shift?.edits.some(e=>e.field==="clock_in")&&"*"}</td>
          <td>{shift&&(shift.end?formatClock(shift.end):"Open")}{shift?.edits.some(e=>e.field==="clock_out")&&"*"}</td></Fragment>;
      })}<td><div>{rows[index].flatMap((shift,i)=>shift.edits.map((edit,j)=><p key={i+"-"+j}>{i+1} · {edit.field==="clock_in"?"Sign In":"Sign Out"} {formatClock(edit.before)} → {formatClock(edit.after)} · {edit.note}</p>))}</div></td></tr>)}</tbody>
    </table></div>
    {!display.shifts.length&&<small>No attendance records for this period.</small>}
  </section>;
}
