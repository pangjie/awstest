"use client";
import { t, useLanguage } from "@/app/ui-language";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { isValidEmployeeId, sanitizeEmployeeId } from "@/lib/timekeeping/employee-id";
import { timeApi } from "./api";
import { addDays, workDate } from "@/lib/timekeeping/time";
import type { ScanResponse } from "./types";
type ScannedEmployee={id:number;name:string;token:string;today:string;first_date:string|null;present:boolean};

type AttendanceAction="sign_in"|"sign_out";
type ScanRegion={scale:number;aspectRatio:number|null;rotation:number};
type CameraCapabilities=MediaTrackCapabilities&{focusMode?:string[];zoom?:{min:number;max:number;step?:number}};
type CameraConstraintSet=MediaTrackConstraintSet&{focusMode?:string;zoom?:number};

const SCAN_INTERVAL_MS=55;
const SOUND_PREFERENCE_KEY="time-card-scan-sound";
const SCAN_REGIONS:ScanRegion[]=[
  {scale:.55,aspectRatio:1,rotation:0},
  {scale:.82,aspectRatio:1.8,rotation:0},
  {scale:1,aspectRatio:null,rotation:0},
  {scale:.86,aspectRatio:1.8,rotation:Math.PI/15},
  {scale:.86,aspectRatio:1.8,rotation:-Math.PI/15},
];

export default function CardScanPage({portableDevice}:{portableDevice:boolean}){
  useLanguage();
  const [report,setReport]=useState<ScannedEmployee|null>(null);
  const [selection,setSelection]=useState<AttendanceAction|null>(null);
  const [cameraOpen,setCameraOpen]=useState(false);
  const [loading,setLoading]=useState(false);
  const [submitting,setSubmitting]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [soundEnabled,setSoundEnabled]=useState(readSoundPreference);
  const [successFlash,setSuccessFlash]=useState(false);
  const [period,setPeriod]=useState("");
  const videoRef=useRef<HTMLVideoElement>(null);
  const streamRef=useRef<MediaStream|null>(null);
  const audioContextRef=useRef<AudioContext|null>(null);
  const scanningRef=useRef(false);
  const scanLoopRef=useRef<number|null>(null);
  const scanTimeoutRef=useRef<number|null>(null);
  const successFlashRef=useRef<number|null>(null);

  const disposeCamera=useCallback(()=>{
    scanningRef.current=false;
    if(scanLoopRef.current!==null){window.clearTimeout(scanLoopRef.current);scanLoopRef.current=null}
    if(scanTimeoutRef.current!==null){window.clearTimeout(scanTimeoutRef.current);scanTimeoutRef.current=null}
    streamRef.current?.getTracks().forEach(track=>track.stop());
    streamRef.current=null;
    if(videoRef.current)videoRef.current.srcObject=null;
  },[]);
  const closeCamera=useCallback(()=>{disposeCamera();setCameraOpen(false)},[disposeCamera]);

  const prepareAudio=useCallback(async()=>{
    try{
      let context=audioContextRef.current;
      if(!context||context.state==="closed"){context=new AudioContext();audioContextRef.current=context}
      if(context.state==="suspended")await context.resume();
      return context;
    }catch{return null}
  },[]);

  const playScanSuccess=useCallback(()=>{
    if(!soundEnabled||audioContextRef.current?.state!=="running")return;
    playSuccessChime(audioContextRef.current);
  },[soundEnabled]);


  useEffect(()=>()=>{
    disposeCamera();
    if(successFlashRef.current!==null)window.clearTimeout(successFlashRef.current);
    void audioContextRef.current?.close();
  },[disposeCamera]);

  const loadEmployee=useCallback(async(badge:string)=>{
    setLoading(true);setError("");setNotice("");setSelection(null);
    try{
      const nextReport=await timeApi<ScannedEmployee>("/api/v1/timekeeping/card-display",{method:"POST",body:JSON.stringify({badge})});
      setPeriod(nextReport.today.slice(0,8)+(nextReport.today.slice(8)<"16"?"01":"16"));
      setReport(nextReport);setSuccessFlash(true);playScanSuccess();
      if(successFlashRef.current!==null)window.clearTimeout(successFlashRef.current);
      successFlashRef.current=window.setTimeout(()=>{setSuccessFlash(false);successFlashRef.current=null},900);
    }catch(loadError){setReport(null);setError(loadError instanceof Error?loadError.message:"员工信息读取失败")}
    finally{setLoading(false)}
  },[playScanSuccess]);

  const startCamera=useCallback(async()=>{
    if(scanningRef.current||loading||submitting)return;
    setReport(null);setSelection(null);setError("");setNotice("");setSuccessFlash(false);
    if(soundEnabled)await prepareAudio();
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){setError("摄像头扫描需要使用 HTTPS，并允许浏览器访问摄像头");return}
    setCameraOpen(true);scanningRef.current=true;
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"user"},width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30}}});
      if(!scanningRef.current){stream.getTracks().forEach(track=>track.stop());return}
      streamRef.current=stream;
      const video=videoRef.current;
      if(!video)throw new Error("摄像头画面尚未准备好");
      video.srcObject=stream;
      await optimizeCameraTrack(stream.getVideoTracks()[0]);
      await video.play();

      const {BarcodeFormat,BrowserMultiFormatReader}=await import("@zxing/browser");
      const reader=new BrowserMultiFormatReader();
      reader.possibleFormats=[BarcodeFormat.QR_CODE,BarcodeFormat.CODE_128];
      const analysisCanvas=document.createElement("canvas");
      const decodeCanvas=document.createElement("canvas");
      let regionIndex=0;
      let recentSharpness=0;

      const scanFrame=()=>{
        if(!scanningRef.current)return;
        if(video.readyState<HTMLMediaElement.HAVE_CURRENT_DATA){scanLoopRef.current=window.setTimeout(scanFrame,SCAN_INTERVAL_MS);return}
        const sharpness=frameSharpness(video,analysisCanvas);
        recentSharpness=Math.max(sharpness,recentSharpness*.96);
        if(sharpness>=6&&sharpness>=recentSharpness*.5){
          drawScanRegion(video,decodeCanvas,SCAN_REGIONS[regionIndex]);
          regionIndex=(regionIndex+1)%SCAN_REGIONS.length;
          try{
            const badge=sanitizeEmployeeId(reader.decodeFromCanvas(decodeCanvas).getText());
            if(isValidEmployeeId(badge)){
              closeCamera();
              void loadEmployee(badge);
              return;
            }
            setError("扫描内容不是有效的员工工卡，请对准员工 ID 条码或二维码");
          }catch{/* 当前区域没有可识别工卡，继续读取下一帧。 */}
        }
        scanLoopRef.current=window.setTimeout(scanFrame,SCAN_INTERVAL_MS);
      };
      scanFrame();
      if(scanningRef.current)scanTimeoutRef.current=window.setTimeout(()=>{closeCamera();setError("未识别到员工工卡，请重新扫描")},30_000);
    }catch(cameraError){
      closeCamera();
      setError(cameraErrorMessage(cameraError));
    }
  },[closeCamera,loadEmployee,loading,prepareAudio,soundEnabled,submitting]);

  const toggleSound=()=>{
    const enabled=!soundEnabled;
    setSoundEnabled(enabled);
    try{window.localStorage.setItem(SOUND_PREFERENCE_KEY,enabled?"on":"off")}catch{}
    if(enabled)void prepareAudio();
  };

  const confirm=useCallback(async()=>{
    if(!report||!selection||submitting)return;
    setSubmitting(true);setError("");setNotice("");
    const label=selection==="sign_in"?"Sign In":"Sign Out";
    try{
      await timeApi<ScanResponse>("/api/v1/timekeeping/card-scan",{method:"POST",body:JSON.stringify({code:selection==="sign_in"?"ACT-CLOCKIN":"ACT-OUT",employeeId:report.id,requestId:crypto.randomUUID()})});
      setReport(null);setSelection(null);setNotice(t("{0} 已提交，请扫描下一位员工",{0:label}));
    }catch(submitError){setError(submitError instanceof Error?submitError.message:`${label} 失败`)}
    finally{setSubmitting(false)}
  },[report,selection,submitting]);

  const periodList=useRef<HTMLDivElement>(null);
  const periods=useMemo(()=>{
    const today=report?.today??workDate();
    const first=report?.first_date??today;
    const options:string[]=[];
    let end=today;
    do {
      const start=end.slice(0,8)+(end.slice(8)<"16"?"01":"16");
      options.push(start);
      end=addDays(start,-1);
    } while(end>=first);
    return options.reverse();
  },[report]);
  useLayoutEffect(()=>{
    const list=periodList.current;
    if(list)list.scrollTop=list.scrollHeight;
  },[periods,portableDevice]);
  const onDuty=Boolean(report?.present);
  async function showAttendance(){
    if(!report||submitting)return;
    setSubmitting(true);setNotice("");setError("");
    try {
      await timeApi("/api/v1/timekeeping/card-display",{method:"POST",body:JSON.stringify({token:report.token,period})});
      setNotice(t("已发送到员工状态屏"));
    } catch(e){setError(e instanceof Error?e.message:"操作失败")}
    finally{setSubmitting(false)}
  }

  if(!portableDevice)return <div className="time-page time-card-scan-unavailable"><div><span>▣</span><h2 data-ui-size="">{t("工卡扫描仅供移动终端使用")}</h2><p>{t("请使用 iPhone、iPad 或其他带摄像头的触控终端打开本页面。")}</p></div></div>;

  return <div className="time-page time-card-scan-page" aria-label={t("工卡扫描")}>
    <section className={`time-card-camera${cameraOpen?" active":""}`}>
      <div className="time-card-camera-view">
        <video ref={videoRef} autoPlay muted playsInline aria-label={t("工卡扫描摄像头画面")}/>
        {!cameraOpen&&<div className="time-card-camera-placeholder"><span>▣</span><b>{loading?t("正在读取员工信息"):t("点击扫描开启摄像头")}</b></div>}
        {cameraOpen&&<div className="time-card-camera-frame" aria-hidden="true"><i/><i/><i/><i/><span/></div>}
        <button type="button" className="time-card-scan-sound" aria-pressed={soundEnabled} aria-label={soundEnabled?t("关闭扫描成功提示音"):t("开启扫描成功提示音")} disabled={cameraOpen} onClick={toggleSound} data-ui-size=""><span aria-hidden="true">{soundEnabled?"♪":"×"}</span><b>{soundEnabled?t("提示音"):t("已静音")}</b></button>
      </div>
      <button type="button" className="time-card-scan-button" disabled={cameraOpen||loading||submitting} onClick={()=>void startCamera()} data-ui-size=""><span>⌁</span><b>{cameraOpen?t("扫描中"):t("扫描")}</b></button>
    </section>

    <section className={`time-card-scan-identity${successFlash?" success":""}`} aria-live="polite">
      <span>{t("姓名")}</span>
      <strong>{loading?t("读取中…"):report?.name??t("尚未识别员工")}</strong>
    </section>

    <section className="time-card-scan-actions" aria-label={t("考勤操作")}>
      <button type="button" className={`sign-in${selection==="sign_in"?" selected":""}`} aria-pressed={selection==="sign_in"} disabled={!report||onDuty||submitting} onClick={()=>setSelection("sign_in")} data-ui-size=""><b>{t("Sign In")}</b></button>
      <button type="button" className={`sign-out${selection==="sign_out"?" selected":""}`} aria-pressed={selection==="sign_out"} disabled={!report||!onDuty||submitting} onClick={()=>setSelection("sign_out")} data-ui-size=""><b>{t("Sign Out")}</b></button>
      <button type="button" className="confirm" disabled={!report||!selection||submitting} onClick={()=>void confirm()} data-ui-size=""><b>{submitting?t("提交中"):t("Confirm")}</b></button>
    </section>

    {error&&<div className="time-card-scan-message error" role="alert">{t(error)}</div>}
    {notice&&<div className="time-card-scan-message success" role="status">{notice}</div>}

    <div ref={periodList} className="card-periods" role="group" aria-label={t("选择考勤时段")}>
      {periods.map(start=><button key={start} type="button" disabled={!report||submitting} aria-pressed={period===start} onClick={()=>setPeriod(start)}>
        {start.slice(0,7)} · {t(start.endsWith("01")?"上半月":"下半月")}
      </button>)}
    </div>
    <button className="card-records-button" disabled={!report||!period||submitting} onClick={()=>void showAttendance()}>{t("工时记录")}</button>
  </div>;
}

function playSuccessChime(context:AudioContext){
  const start=context.currentTime+.01;
  const output=context.createGain();
  output.gain.setValueAtTime(.0001,start);
  output.gain.exponentialRampToValueAtTime(.16,start+.025);
  output.gain.exponentialRampToValueAtTime(.0001,start+.44);
  output.connect(context.destination);
  [{frequency:659.25,offset:0,duration:.25},{frequency:987.77,offset:.13,duration:.3}].forEach(note=>{
    const oscillator=context.createOscillator();
    const envelope=context.createGain();
    const noteStart=start+note.offset;
    oscillator.type="sine";oscillator.frequency.setValueAtTime(note.frequency,noteStart);
    envelope.gain.setValueAtTime(.0001,noteStart);
    envelope.gain.exponentialRampToValueAtTime(1,noteStart+.018);
    envelope.gain.exponentialRampToValueAtTime(.0001,noteStart+note.duration);
    oscillator.connect(envelope);envelope.connect(output);
    oscillator.start(noteStart);oscillator.stop(noteStart+note.duration+.02);
  });
}

function readSoundPreference(){
  if(typeof window==="undefined")return true;
  try{return window.localStorage.getItem(SOUND_PREFERENCE_KEY)!=="off"}
  catch{return true}
}

function cameraErrorMessage(error:unknown){
  const name=error instanceof DOMException?error.name:"";
  if(name==="NotAllowedError"||name==="SecurityError")return "摄像头权限未开启，请在浏览器设置中允许本网站使用摄像头";
  if(name==="NotFoundError"||name==="OverconstrainedError")return "没有找到可用的摄像头";
  if(name==="NotReadableError"||name==="AbortError")return "摄像头正被其他应用占用，请关闭其他应用后重试";
  return "摄像头启动失败，请检查浏览器权限后重试";
}

async function optimizeCameraTrack(track:MediaStreamTrack|undefined){
  if(!track?.getCapabilities)return;
  const capabilities=track.getCapabilities() as CameraCapabilities;
  const advanced:CameraConstraintSet={};
  if(capabilities.focusMode?.includes("continuous"))advanced.focusMode="continuous";
  if(capabilities.zoom&&capabilities.zoom.max>capabilities.zoom.min){
    const target=Math.min(capabilities.zoom.max,Math.max(capabilities.zoom.min,1.15));
    advanced.zoom=stepAligned(target,capabilities.zoom);
  }
  if(!Object.keys(advanced).length)return;
  try{await track.applyConstraints({advanced:[advanced]})}
  catch{/* 摄像头报告的可选能力在部分浏览器中仍可能拒绝应用，保留默认设置继续扫描。 */}
}

function stepAligned(value:number,range:{min:number;max:number;step?:number}){
  if(!range.step)return value;
  const steps=Math.round((value-range.min)/range.step);
  return Math.min(range.max,Math.max(range.min,range.min+steps*range.step));
}

function frameSharpness(video:HTMLVideoElement,canvas:HTMLCanvasElement){
  const width=128;
  const height=Math.max(72,Math.round(width*video.videoHeight/video.videoWidth));
  canvas.width=width;canvas.height=height;
  const context=canvas.getContext("2d",{willReadFrequently:true});
  if(!context)return Number.POSITIVE_INFINITY;
  context.drawImage(video,0,0,width,height);
  const pixels=context.getImageData(0,0,width,height).data;
  let sum=0;let squared=0;let count=0;
  for(let y=1;y<height-1;y+=2){
    for(let x=1;x<width-1;x+=2){
      const center=gray(pixels,(y*width+x)*4);
      const laplacian=4*center-gray(pixels,(y*width+x-1)*4)-gray(pixels,(y*width+x+1)*4)-gray(pixels,((y-1)*width+x)*4)-gray(pixels,((y+1)*width+x)*4);
      sum+=laplacian;squared+=laplacian*laplacian;count++;
    }
  }
  const mean=sum/count;
  return squared/count-mean*mean;
}

function gray(pixels:Uint8ClampedArray,index:number){return pixels[index]*.299+pixels[index+1]*.587+pixels[index+2]*.114}

function drawScanRegion(video:HTMLVideoElement,canvas:HTMLCanvasElement,region:ScanRegion){
  const availableWidth=video.videoWidth*region.scale;
  const availableHeight=video.videoHeight*region.scale;
  let sourceWidth=availableWidth;
  let sourceHeight=availableHeight;
  if(region.aspectRatio!==null){
    if(availableWidth/availableHeight>region.aspectRatio)sourceWidth=availableHeight*region.aspectRatio;
    else sourceHeight=availableWidth/region.aspectRatio;
  }
  const sourceX=(video.videoWidth-sourceWidth)/2;
  const sourceY=(video.videoHeight-sourceHeight)/2;
  const scale=Math.min(1024/sourceWidth,1024/sourceHeight);
  const width=Math.max(1,Math.round(sourceWidth*scale));
  const height=Math.max(1,Math.round(sourceHeight*scale));
  canvas.width=width;canvas.height=height;
  const context=canvas.getContext("2d");
  if(!context)return;
  context.imageSmoothingEnabled=region.rotation!==0;
  if(region.rotation!==0)context.imageSmoothingQuality="high";
  context.fillStyle="#fff";context.fillRect(0,0,width,height);
  context.save();context.translate(width/2,height/2);context.rotate(region.rotation);
  context.drawImage(video,sourceX,sourceY,sourceWidth,sourceHeight,-width/2,-height/2,width,height);
  context.restore();
}
