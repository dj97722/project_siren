import React, { useEffect, useState } from 'react'
import { loadSettings, saveSettings, type AdminSettings } from '../utils/settings'
type Props = { current: { warnDbv:number; alarmDbv:number; quietStart:string; quietEnd:string }; apply: (s: Partial<AdminSettings>) => void }
export default function AdminSettingsPage({ current, apply }: Props){
  const stored = loadSettings();
  const [siteName, setSiteName] = useState(stored?.siteName || 'A단지')
  const [building, setBuilding] = useState(stored?.building || '104동')
  const [warnDbv, setWarnDbv] = useState(stored?.warnDbv ?? current.warnDbv)
  const [alarmDbv, setAlarmDbv] = useState(stored?.alarmDbv ?? current.alarmDbv)
  const [quietStart, setQuietStart] = useState(stored?.quietStart || current.quietStart)
  const [quietEnd, setQuietEnd] = useState(stored?.quietEnd || current.quietEnd)
  const [saved, setSaved] = useState('')
  useEffect(()=>{ const t=setTimeout(()=> setSaved(''), 1800); return ()=> clearTimeout(t) }, [saved])
  function save(){ const payload: AdminSettings = { siteName, building, warnDbv, alarmDbv, quietStart, quietEnd }; saveSettings(payload); apply(payload); setSaved('저장됨'); }
  function resetDefaults(){ setWarnDbv(-30); setAlarmDbv(-26); setQuietStart('23:00'); setQuietEnd('07:00'); }
  return (<section className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">
    <div className="flex items-center justify-between mb-3"><h2 className="text-slate-200 font-semibold">관리자 설정</h2>{saved && <span className="text-xs text-emerald-400">{saved}</span>}</div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="space-y-3">
        <h3 className="text-slate-300 font-semibold text-sm">사이트 정보</h3>
        <label className="block text-sm text-slate-300">사이트 명
          <input aria-label="사이트 명" value={siteName} onChange={e=>setSiteName(e.target.value)} className="mt-1 w-full bg-slate-800 border border-white/10 rounded px-3 py-2" /></label>
        <label className="block text-sm text-slate-300">동(건물)
          <input aria-label="동(건물)" value={building} onChange={e=>setBuilding(e.target.value)} className="mt-1 w-full bg-slate-800 border border-white/10 rounded px-3 py-2" /></label>
      </div>
      <div className="space-y-3">
        <h3 className="text-slate-300 font-semibold text-sm">기준·운영</h3>
        <label className="block text-sm text-slate-300">주의 기준값 (dBV)
          <input aria-label="주의 기준값 (dBV)" type="number" step="0.1" value={warnDbv} onChange={e=>setWarnDbv(parseFloat(e.target.value)||-60)} className="mt-1 w-full bg-slate-800 border border-white/10 rounded px-3 py-2" /></label>
        <label className="block text-sm text-slate-300">경보 기준값 (dBV)
          <input aria-label="경보 기준값 (dBV)" type="number" step="0.1" value={alarmDbv} onChange={e=>setAlarmDbv(parseFloat(e.target.value)||-60)} className="mt-1 w-full bg-slate-800 border border-white/10 rounded px-3 py-2" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm text-slate-300">야간 시작
            <input aria-label="야간 시작" type="time" value={quietStart} onChange={e=>setQuietStart(e.target.value)} className="mt-1 w-full bg-slate-800 border border-white/10 rounded px-3 py-2" /></label>
          <label className="block text-sm text-slate-300">야간 종료
            <input aria-label="야간 종료" type="time" value={quietEnd} onChange={e=>setQuietEnd(e.target.value)} className="mt-1 w-full bg-slate-800 border border-white/10 rounded px-3 py-2" /></label>
        </div>
      </div>
    </div>
    <div className="mt-4 flex gap-2">
      <button onClick={save} className="px-3 py-2 rounded border border-sky-500/30 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30">저장</button>
      <button onClick={resetDefaults} className="px-3 py-2 rounded border border-white/10 hover:bg-slate-800">기본값 복원</button>
    </div>
  </section>)}
