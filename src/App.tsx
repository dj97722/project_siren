import React, { useEffect, useMemo, useState } from "react";
import Report from "./pages/Report";
import AdminSettingsPage from "./pages/AdminSettings";
import { loadSettings } from "./utils/settings";

type Severity = "NORMAL" | "WARNING" | "ALARM";
type FloorSummary = { floor:number; peak_dbv:number; count_alarm:number; count_warning:number; last_ts:string };
type AlertRow = { id:string; ts:string; floor:number; unit?:string; peak_dbv:number; peak_hz?:number; severity:Severity; ack?:boolean; note?:string; cause?:string; action?:'주의안내'|'재발감시'|'중재요청' };

const BRAND = { bg:"bg-slate-950", panel:"bg-slate-900/60", border:"border-white/10" };
const severities: Record<Severity, { badge:string; text:string; bar:string }> = {
  NORMAL: { badge: "bg-sky-500/85 text-white", text: "정상", bar: "bg-sky-500" },
  WARNING: { badge: "bg-amber-500/90 text-black", text: "주의", bar: "bg-amber-500" },
  ALARM: { badge: "bg-rose-600/95 text-white", text: "경보", bar: "bg-rose-600" },
};
const fmtTs = (iso: string) => new Date(iso).toLocaleTimeString("ko-KR", { hour12:false });
const uid = () => Math.random().toString(36).slice(2,10);
const clamp01 = (v:number)=> Math.min(1, Math.max(0, v));
const sevOf = (dbv:number, warn:number, alarm:number):Severity => dbv>=alarm? "ALARM" : dbv>=warn? "WARNING" : "NORMAL";

const defaultRange: [number, number] = [6, 10];
const seedFloors: FloorSummary[] = [
  { floor: 10, peak_dbv: -25.5, count_alarm: 1, count_warning: 0, last_ts: "2025-10-25T13:34:12Z" },
  { floor: 9, peak_dbv: -29.1, count_alarm: 0, count_warning: 1, last_ts: "2025-10-25T12:58:09Z" },
  { floor: 8, peak_dbv: -24.0, count_alarm: 2, count_warning: 0, last_ts: "2025-10-25T13:34:12Z" },
  { floor: 7, peak_dbv: -36.8, count_alarm: 0, count_warning: 0, last_ts: "2025-10-25T11:12:44Z" },
  { floor: 6, peak_dbv: -33.2, count_alarm: 0, count_warning: 0, last_ts: "2025-10-25T10:54:01Z" },
];

function Legend(){ return (
  <div className="flex items-center gap-3 text-xs text-slate-300">
    <span className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-full bg-sky-500 inline-block" />정상</span>
    <span className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-full bg-amber-500 inline-block" />주의</span>
    <span className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-full bg-rose-600 inline-block" />경보</span>
  </div>
); }

function FloorBar({ f, warn, alarm, onSelect }:{ f:FloorSummary; warn:number; alarm:number; onSelect:(floor:number)=>void; }){
  const sev = useMemo(()=> sevOf(f.peak_dbv, warn, alarm), [f.peak_dbv, warn, alarm]);
  const width = clamp01((f.peak_dbv + 48) / (48 - 22));
  const s = severities[sev];
  return (
    <div role="button" tabIndex={0} onClick={()=>onSelect(f.floor)} className="group w-full text-left rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60">
      <div className="flex items-center gap-4 py-2">
        <div className="w-12 shrink-0 text-right text-sm text-slate-300">{f.floor}F</div>
        <div className="flex-1 h-5 rounded bg-slate-800/60 overflow-hidden border border-white/10">
          <div className={`h-full ${s.bar} transition-all`} style={{ width: `${Math.max(6, width*100)}%` }} />
        </div>
        <div className={`px-2 py-0.5 text-xs rounded ${s.badge}`}>{s.text}</div>
        <div className="text-xs text-slate-300 tabular-nums">Lmax {f.peak_dbv.toFixed(1)} dBV</div>
      </div>
    </div>
  );
}

function ExceedPanel({ floors, warn, alarm }:{ floors:FloorSummary[]; warn:number; alarm:number; }){
  const exceeded = useMemo(()=> floors.filter(fl=> sevOf(fl.peak_dbv, warn, alarm) !== "NORMAL"), [floors, warn, alarm]);
  return (
    <section className={`p-4 rounded-xl ${BRAND.panel} border ${BRAND.border}`}>
      <h3 className="text-slate-200 font-semibold mb-3">기준 초과 층</h3>
      {exceeded.length===0? <div className="text-slate-400 text-sm">최근 24시간 내 기준 초과 없음</div> :
        <ul className="space-y-2">{exceeded.map(a=>{
          const sev = sevOf(a.peak_dbv, warn, alarm);
          return <li key={a.floor} className="flex items-center justify-between text-sm">
            <span className="text-slate-300">{a.floor}F</span>
            <span className={`px-2 py-0.5 rounded ${severities[sev].badge}`}>Lmax {a.peak_dbv.toFixed(1)} dBV</span>
          </li>
        })}</ul>}
    </section>
  );
}

function RecentLogs({ floors }:{ floors:FloorSummary[] }){
  return (
    <section className={`p-4 rounded-xl ${BRAND.panel} border ${BRAND.border}`}>
      <h3 className="text-slate-200 font-semibold mb-3">최근 로그 (샘플)</h3>
      <ul className="space-y-2 text-sm">
        {floors.slice(0,5).map(f => (
          <li key={f.floor} className="flex items-center justify-between text-slate-300">
            <span className="w-16">{f.floor}F</span>
            <span className="tabular-nums">Lmax {f.peak_dbv.toFixed(1)} dBV</span>
            <span className="text-slate-400">{fmtTs(f.last_ts)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function KpiSummary({ floors, alerts }:{ floors:FloorSummary[]; alerts:AlertRow[] }){
  const totalSensors = 128, online=127, offline=1;
  const last24h = alerts.length;
  const warnCnt = alerts.filter(a => a.severity==="WARNING").length;
  const alarmCnt = alerts.filter(a => a.severity==="ALARM").length;
  const med = useMemo(()=> {
    const arr = floors.map(f=>f.peak_dbv).sort((a,b)=>a-b);
    return arr[Math.floor(arr.length/2)] ?? -35;
  }, [floors]);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
      <div className="p-3 rounded-xl border border-white/10 bg-slate-900/70">
        <h4 className="text-xs text-slate-400">활성 센서</h4>
        <div className="text-2xl font-extrabold">{totalSensors}</div>
        <div className="text-xs text-slate-400">online {online} · off {offline}</div>
      </div>
      <div className="p-3 rounded-xl border border-white/10 bg-slate-900/70">
        <h4 className="text-xs text-slate-400">24시간 알림</h4>
        <div className="text-2xl font-extrabold text-amber-400">{last24h}</div>
        <div className="text-xs text-slate-400">주의 {warnCnt} · 경보 {alarmCnt}</div>
      </div>
      <div className="p-3 rounded-xl border border-white/10 bg-slate-900/70">
        <h4 className="text-xs text-slate-400">중앙값 Lmax (dBV)</h4>
        <div className="text-2xl font-extrabold">{med}</div>
        <div className="text-xs text-slate-400">범위 -22 ~ -48 (목업)</div>
      </div>
      <div className="p-3 rounded-xl border border-white/10 bg-slate-900/70">
        <h4 className="text-xs text-slate-400">Response SLA</h4>
        <div className="text-2xl font-extrabold text-lime-400">95%</div>
        <div className="text-xs text-slate-400">&lt; 15 min</div>
      </div>
    </div>
  );
}

function QuickActions({ floors }:{ floors:FloorSummary[] }){
  function exportCSV(){
    const rows = [["floor","lmax_dbv","severity","timestamp"], ...floors.map(f => [String(f.floor), f.peak_dbv.toFixed(1), sevOf(f.peak_dbv,-30,-26), f.last_ts])];
    const csv = rows.map(r => r.map(v=>`"${v}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type:"text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "nguard_floors.csv"; a.click(); URL.revokeObjectURL(url);
  }
  return (
    <div className="flex flex-wrap gap-2">
      <button onClick={exportCSV} className="px-3 py-2 rounded-lg border border-white/10 bg-slate-900/70 text-slate-200 hover:bg-slate-800">CSV 내보내기</button>
      <button onClick={()=>alert("1시간 음소거 (데모)")} className="px-3 py-2 rounded-lg border border-white/10 bg-slate-900/70 text-slate-200 hover:bg-slate-800">1시간 음소거</button>
      <button onClick={()=>alert("중재 티켓 생성 (데모)")} className="px-3 py-2 rounded-lg border border-sky-500/30 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30">중재 티켓 생성</button>
    </div>
  );
}

function AlertsView({ alerts, onAck, onNote, onSetCause, onAction }:{ alerts:AlertRow[]; onAck:(id:string)=>void; onNote:(id:string, note:string)=>void; onSetCause:(id:string, cause:string)=>void; onAction:(id:string, act:'주의안내'|'재발감시'|'중재요청')=>void; }){
  return (
    <section className={`rounded-2xl border ${BRAND.border} ${BRAND.panel} p-4`}>
      <h2 className="text-slate-200 font-semibold mb-3">알림 센터</h2>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left text-slate-300">
              <th className="py-2 pr-4">시각</th>
              <th className="py-2 pr-4">층/호</th>
              <th className="py-2 pr-4">최대음압레벨 Lmax (dBV)</th>
              <th className="py-2 pr-4">주파수(Hz)</th>
              <th className="py-2 pr-4">상태</th>
              <th className="py-2 pr-4">원인분류</th>
              <th className="py-2 pr-4">메모</th>
              <th className="py-2 pr-4">조치</th>
              <th className="py-2 pr-4">작업</th>
            </tr>
          </thead>
          <tbody className="text-slate-200">
            {alerts.map(a => (
              <tr key={a.id} className="border-top border-white/5">
                <td className="py-2 pr-4 whitespace-nowrap">{fmtTs(a.ts)}</td>
                <td className="py-2 pr-4 whitespace-nowrap">{a.floor}F{a.unit?`/${a.unit}`:""}</td>
                <td className="py-2 pr-4 tabular-nums">{a.peak_dbv.toFixed(1)}</td>
                <td className="py-2 pr-4 tabular-nums">{a.peak_hz ?? 0}</td>
                <td className="py-2 pr-4"><span className={`px-2 py-0.5 rounded ${severities[a.severity].badge}`}>{severities[a.severity].text}</span></td>
                <td className="py-2 pr-4">
                  <select aria-label="원인분류" value={a.cause||''} onChange={(e)=>onSetCause(a.id, e.currentTarget.value)} className="bg-slate-900 border border-white/10 rounded px-2 py-1">
                    <option value="">미분류</option>
                    <option value="유아활동(뛰기)">유아활동(뛰기)</option>
                    <option value="성인걷기/발걸음">성인걷기/발걸음</option>
                    <option value="의자/가구끌림">의자/가구끌림</option>
                    <option value="낙하음">낙하음</option>
                    <option value="반복충격">반복충격</option>
                    <option value="기타">기타</option>
                  </select>
                </td>
                <td className="py-2 pr-4"><input value={a.note||""} onChange={(e)=>onNote(a.id, e.currentTarget.value)} placeholder="메모" className="w-48 bg-slate-800 border border-white/10 rounded px-2 py-1 text-slate-200" /></td>
                <td className="py-2 pr-4">
                  <div className="flex flex-wrap gap-1">
                    <button title="주의 안내 발송" onClick={()=>onAction(a.id, '주의안내')} className="px-2 py-1 rounded border border-white/10 hover:bg-slate-800">주의 안내</button>
                    <button title="재발 감시 등록(14일)" onClick={()=>onAction(a.id, '재발감시')} className="px-2 py-1 rounded border border-white/10 hover:bg-slate-800">재발 감시</button>
                    <button title="중재 요청 상신" onClick={()=>onAction(a.id, '중재요청')} className="px-2 py-1 rounded border border-white/10 hover:bg-slate-800">중재 요청</button>
                  </div>
                </td>
                <td className="py-2 pr-4">
                  <button onClick={()=>onAck(a.id)} className={`px-2 py-1 rounded border ${a.ack?"border-emerald-400/40 text-emerald-300":"border-white/10 text-slate-200 hover:bg-slate-800"}`}>{a.ack?"확인됨":"확인"}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SettingsDrawer({ open, onClose, settings }:{ open:boolean; onClose:()=>void; settings: ReturnType<typeof useSettings> }){
  if(!open) return null;
  const { warnDbv, setWarnDbv, alarmDbv, setAlarmDbv, quietStart, setQuietStart, quietEnd, setQuietEnd, onlyExceed, setOnlyExceed } = settings;
  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="flex-1" onClick={onClose} aria-hidden />
      <div className={`w-full max-w-md bg-slate-900 border-l ${BRAND.border} p-6 overflow-y-auto`}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">설정</h2>
          <button onClick={onClose} className="text-slate-300 hover:text-white">닫기</button>
        </div>
        <label className="block text-sm text-slate-300 mt-3">주의 기준값 (dBV)
          <input type="number" step="0.1" value={warnDbv} onChange={e=>setWarnDbv(parseFloat(e.target.value)||-60)} className="mt-1 w-full bg-slate-800 border border-white/10 rounded px-3 py-2" />
        </label>
        <label className="block text-sm text-slate-300 mt-3">경보 기준값 (dBV)
          <input type="number" step="0.1" value={alarmDbv} onChange={e=>setAlarmDbv(parseFloat(e.target.value)||-60)} className="mt-1 w-full bg-slate-800 border border-white/10 rounded px-3 py-2" />
        </label>
        <label className="block text-sm text-slate-300 mt-3">야간시간 시작
          <input type="time" value={quietStart} onChange={e=>setQuietStart(e.target.value)} className="mt-1 w-full bg-slate-800 border border-white/10 rounded px-3 py-2" />
        </label>
        <label className="block text-sm text-slate-300 mt-3">야간시간 종료
          <input type="time" value={quietEnd} onChange={e=>setQuietEnd(e.target.value)} className="mt-1 w-full bg-slate-800 border border-white/10 rounded px-3 py-2" />
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-300 mt-4">
          <input id="exceed" type="checkbox" checked={onlyExceed} onChange={(e)=>setOnlyExceed(e.target.checked)} className="accent-sky-500" />
          기준 초과 층만 표시
        </label>
      </div>
    </div>
  );
}

// Settings as custom hook
function useSettings(){
  const [warnDbv, setWarnDbv] = useState(-30);
  const [alarmDbv, setAlarmDbv] = useState(-26);
  const [quietStart, setQuietStart] = useState("23:00");
  const [quietEnd, setQuietEnd] = useState("07:00");
  const [onlyExceed, setOnlyExceed] = useState(true);
  return { warnDbv, setWarnDbv, alarmDbv, setAlarmDbv, quietStart, setQuietStart, quietEnd, setQuietEnd, onlyExceed, setOnlyExceed };
}

export default function App(){
  const settings = useSettings();
  const { warnDbv, alarmDbv, onlyExceed } = settings;

  const [nav, setNav] = useState("dashboard");
  const [range, setRange] = useState<[number, number]>(defaultRange);
  const [floors, setFloors] = useState<FloorSummary[]>(seedFloors);
  const [toast, setToast] = useState("");
  const [openSettings, setOpenSettings] = useState(false);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);

  useEffect(()=>{
    const t = setInterval(()=>{
      setFloors(prev => prev.map(f=>{
        const jitter = (Math.random()-0.5)*1.5;
        const next = +(Math.max(-60, Math.min(-20, f.peak_dbv + jitter))).toFixed(1);
        const prevSev = sevOf(f.peak_dbv, warnDbv, alarmDbv);
        const nextSev = sevOf(next, warnDbv, alarmDbv);
        if(prevSev==="NORMAL" && nextSev!=="NORMAL"){
          const msg = `${f.floor}층 ${nextSev==="ALARM"?"경보":"주의"} 감지 · Lmax ${next.toFixed(1)} dBV`;
          setToast(msg); setTimeout(()=>setToast(""), 2500);
          setAlerts(a => [{ id: uid(), ts: new Date().toISOString(), floor: f.floor, peak_dbv: next, peak_hz: Math.floor(60+Math.random()*60), severity: nextSev }, ...a].slice(0,200));
        }
        return { ...f, peak_dbv: next, last_ts: new Date().toISOString() };
      }));
    }, 1200);
    return ()=> clearInterval(t);
  }, [warnDbv, alarmDbv]);

  const visibleFloors = useMemo(()=>{
    const inRange = floors.filter(f => f.floor>=range[0] && f.floor<=range[1]);
    if(!onlyExceed) return inRange;
    return inRange.filter(f => sevOf(f.peak_dbv, warnDbv, alarmDbv) !== "NORMAL");
  }, [floors, range, onlyExceed, warnDbv, alarmDbv]);

  return (
    <div className={`min-h-screen ${BRAND.bg} text-white`}>
      <header className={`flex items-center justify-between px-6 py-3 border-b ${BRAND.border} bg-slate-900/60 backdrop-blur`}>
        <div className="flex items-center gap-2"><div className="bg-sky-500 w-2 h-6 rounded" aria-hidden /><span className="tracking-wide font-semibold">SIREN ACOUSTICS</span></div>
        <nav className="flex items-center gap-1">
          <button onClick={()=>setNav("dashboard")} className={`px-3 py-1.5 rounded-lg text-sm border ${nav==="dashboard"?"bg-slate-800 border-sky-500/40 text-sky-300":"bg-slate-900 border-white/10 text-slate-300 hover:text-white"}`}>대시보드</button>
          <button onClick={()=>setNav("alerts")} className={`px-3 py-1.5 rounded-lg text-sm border ${nav==="alerts"?"bg-slate-800 border-sky-500/40 text-sky-300":"bg-slate-900 border-white/10 text-slate-300 hover:text-white"}`}>알림</button>
          <button onClick={()=>setNav("report")} className={`px-3 py-1.5 rounded-lg text-sm border ${nav==="report"?"bg-slate-800 border-sky-500/40 text-sky-300":"bg-slate-900 border-white/10 text-slate-300 hover:text-white"}`}>리포트</button>
          <button onClick={()=>setNav("admin")} className={`px-3 py-1.5 rounded-lg text-sm border ${nav==="admin"?"bg-slate-800 border-sky-500/40 text-sky-300":"bg-slate-900 border-white/10 text-slate-300 hover:text-white"}`}>관리</button>
          <button onClick={()=>setOpenSettings(true)} className="ml-2 px-3 py-1.5 rounded-lg text-sm border bg-slate-900 border-white/10 text-slate-300 hover:text-white">설정</button>
        </nav>
      </header>

      <main className="mx-auto max-w-[1400px] px-6 py-6">
        {nav === "dashboard" and (
          <>
            <KpiSummary floors={floors} alerts={alerts} />
            <div className="h-3" />
            <QuickActions floors={floors} />
            <div className="h-6" />
            <div className="flex items-center gap-2 mb-4">
              {[ [1,5], [6,10], [11,15] ].map((r, idx) => (
                <button key={idx} onClick={() => setRange(r as [number, number])} className={`px-3 py-1.5 rounded-full text-sm border ${r[0]===range[0] && r[1]===range[1] ? "bg-slate-800 border-sky-500/40 text-sky-300" : "bg-slate-900 border-white/10 text-slate-300 hover:text-white"}`}>
                  {r[0]}–{r[1]}층
                </button>
              ))}
              <div className="ml-auto flex items-center gap-4">
                <Legend />
                <div className="text-slate-400 text-sm">동: A동 · 구간: {range[0]}–{range[1]}층</div>
              </div>
            </div>
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className={`lg:col-span-2 rounded-2xl border ${BRAND.border} ${BRAND.panel} p-4`}>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-slate-200 font-semibold">층별 최대음압레벨 Lmax (최근 24시간)</h2>
                  <label className="text-xs text-slate-300 inline-flex items-center gap-2">
                    <input type="checkbox" className="accent-sky-500" checked={onlyExceed} onChange={e=>settings.setOnlyExceed(e.target.checked)} />
                    기준 초과만 보기
                  </label>
                </div>
                <div className="divide-y divide-white/5">
                  {visibleFloors.length === 0 ? (
                    <div className="py-10 text-center text-slate-400">표시할 층이 없습니다 (정상).</div>
                  ) : (
                    visibleFloors.map(f => (
                      <FloorBar key={f.floor} f={f} warn={warnDbv} alarm={alarmDbv} onSelect={()=>{}} />
                    ))
                  )}
                </div>
              </div>
              <div className="space-y-6">
                <ExceedPanel floors={floors} warn={warnDbv} alarm={alarmDbv} />
                <RecentLogs floors={floors} />
              </div>
            </section>
          </>
        )}
        {nav === "alerts" && <AlertsView alerts={alerts} onAck={(id)=>setAlerts(p=>p.map(a=>a.id===id?{...a, ack:true}:a))} onNote={(id, note)=>setAlerts(p=>p.map(a=>a.id===id?{...a, note}:a))} onSetCause={(id, cause)=>setAlerts(p=>p.map(a=>a.id===id?{...a, cause}:a))} onAction={(id, act)=>setAlerts(p=>p.map(a=>a.id===id?{...a, action:act}:a))} />}
        {nav === "report" && <Report range={range} floors={floors} alerts={alerts} settings={{ warnDbv, alarmDbv, quietStart: settings.quietStart, quietEnd: settings.quietEnd }} admin={loadSettings()} />}
        {nav === "admin" && <AdminSettingsPage current={{ warnDbv, alarmDbv, quietStart: settings.quietStart, quietEnd: settings.quietEnd }} apply={(p)=>{
          if(p.warnDbv!==undefined) settings.setWarnDbv(p.warnDbv);
          if(p.alarmDbv!==undefined) settings.setAlarmDbv(p.alarmDbv);
          if(p.quietStart) settings.setQuietStart(p.quietStart);
          if(p.quietEnd) settings.setQuietEnd(p.quietEnd);
        }} />}
      </main>

      <footer className={`px-6 py-4 text-xs text-slate-500 border-t ${BRAND.border}`}>
        © {new Date().getFullYear()} Siren Acoustics · N가드 v4 · 기준값: WARN {"" + warnDbv} dBV / ALARM {"" + alarmDbv} dBV · Tailwind 기반.
      </footer>
      {toast && <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-900/90 border border-white/10 rounded px-4 py-2 text-sm shadow-xl">{toast}</div>}
      <SettingsDrawer open={openSettings} onClose={()=>setOpenSettings(false)} settings={settings} />
    </div>
  );
}
