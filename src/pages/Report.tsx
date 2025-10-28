import React, { useMemo, useState } from 'react'
import type { AdminSettings } from '../utils/settings'

type FloorRow = { floor: number; lmax_dbv: number; status: '정상'|'주의'|'경보' }
type Alert = { severity:'NORMAL'|'WARNING'|'ALARM', ts?:string, floor?:number, unit?:string, cause?:string }

type Props = {
  range: [number, number];
  floors: { floor:number; peak_dbv:number }[];
  alerts: Alert[];
  settings: { warnDbv:number; alarmDbv:number; quietStart?:string; quietEnd?:string };
  admin?: AdminSettings | null;
}

function sevLabel(dbv:number, warn:number, alarm:number): '정상'|'주의'|'경보'{
  if(dbv >= alarm) return '경보';
  if(dbv >= warn) return '주의';
  return '정상';
}
function inQuietHours(date: Date, start: string, end: string): boolean {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const mins = date.getHours()*60 + date.getMinutes();
  const s = sh*60 + sm, e = eh*60 + em;
  if (s <= e) return mins >= s && mins < e;
  return mins >= s || mins < e;
}

export default function Report({ range, floors, alerts, settings, admin }: Props){
  const [period, setPeriod] = useState<'7d'|'30d'>('7d')
  const rows: FloorRow[] = useMemo(()=>{
    const fs = floors.filter(f => f.floor>=range[0] && f.floor<=range[1]);
    return fs.map(f => ({ floor:f.floor, lmax_dbv: +f.peak_dbv.toFixed(1), status: sevLabel(f.peak_dbv, settings.warnDbv, settings.alarmDbv) }))
              .sort((a,b)=> a.floor-b.floor);
  }, [floors, range, settings]);

  const kpis = useMemo(()=>{
    const warn = alerts.filter(a=>a.severity==='WARNING').length;
    const alarm = alerts.filter(a=>a.severity==='ALARM').length;
    const total = alerts.length;
    const med = rows.length ? rows[Math.floor(rows.length/2)].lmax_dbv : -35;
    return { total, warn, alarm, med };
  }, [alerts, rows]);

  const committee = useMemo(()=>{
    const start = settings.quietStart || '23:00';
    const end = settings.quietEnd || '07:00';
    const isQuiet = (ts?:string)=> ts ? inQuietHours(new Date(ts), start, end) : false;
    const quietAlerts = alerts.filter(a => (a.severity==='WARNING' || a.severity==='ALARM') && isQuiet(a.ts));
    const qRate = kpis.total ? Math.round((quietAlerts.length / Math.max(1, kpis.total)) * 100) : 0;
    const byFloor: Record<string, number> = {};
    quietAlerts.forEach(a => { const key = String(a.floor ?? '-'); byFloor[key] = (byFloor[key]||0) + 1; });
    const topFloors = Object.entries(byFloor).filter(([f])=> f!=='-').map(([floor, cnt]) => ({ floor: Number(floor), count: cnt })).sort((a,b)=> b.count - a.count).slice(0,5);
    const mix = { warn: quietAlerts.filter(a=>a.severity==='WARNING').length, alarm: quietAlerts.filter(a=>a.severity==='ALARM').length };
    const causeMix: Record<string, number> = {}; quietAlerts.forEach(a=>{ const c=a.cause||'미분류'; causeMix[c]=(causeMix[c]||0)+1; });
    const slaP = 95;
    return { qRate, topFloors, mix, causeMix, slaP, quietStart:start, quietEnd:end };
  }, [alerts, settings, kpis.total]);

  function exportCommitteeCSV(){
    const lines: (string|number)[][] = [
      ['committee_report','층간소음 관리위원회 보고'],
      ['period', period],
      ['quiet_hours', `${committee.quietStart}~${committee.quietEnd}`],
      ['warn_threshold_dbv', settings.warnDbv, 'alarm_threshold_dbv', settings.alarmDbv],
      [],
      ['KPI','value'],
      ['24h_total_alerts', kpis.total],
      ['24h_quiet_hours_rate_percent', committee.qRate],
      ['24h_quiet_warn', committee.mix.warn],
      ['24h_quiet_alarm', committee.mix.alarm],
      ['SLA_percent', committee.slaP],
      [],
      ['Top-5 Floors (Quiet Hours)', 'count'],
      ...committee.topFloors.map(t => [String(t.floor), t.count]),
      [],
      ['Cause Mix (Quiet Hours)','count'],
      ...Object.entries(committee.causeMix).map(([k,v])=>[k, String(v)])
    ];
    const csv = lines.map(r => r.map(v=>`"${v??''}"`).join(',')).join('\n');
    const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'nguard_committee_report.csv'; a.click();
    URL.revokeObjectURL(url);
  }
  function exportCSV(){
    const lines = [
      ['report_title','N-Guard Summary'],
      ['site', admin?.siteName || 'A단지', 'building', admin?.building || '104동'],
      ['range', `${range[0]}-${range[1]}층`],
      ['warn_dbv', settings.warnDbv.toString(), 'alarm_dbv', settings.alarmDbv.toString()],
      [],
      ['floor','lmax_dbv','status'],
      ...rows.map(r=> [String(r.floor), r.lmax_dbv.toFixed(1), r.status]),
      [],
      ['alerts_total', String(kpis.total)],
      ['alerts_warn', String(kpis.warn)],
      ['alerts_alarm', String(kpis.alarm)],
      ['median_lmax_dbv', String(kpis.med)],
    ];
    const csv = lines.map(r => r.map(v=>`"${v??''}"`).join(',')).join('\n');
    const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'nguard_report.csv'; a.click();
    URL.revokeObjectURL(url);
  }
  function printView(){ window.print(); }

  return (<section className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 print-container">
    <div className="flex items-center justify-between mb-3 no-print">
      <h2 className="text-slate-200 font-semibold">리포트 요약 / 내보내기</h2>
      <div className="flex gap-2">
        <button onClick={exportCSV} className="px-3 py-1.5 rounded border border-white/10 hover:bg-slate-800">CSV 내보내기</button>
        <button onClick={printView} className="px-3 py-1.5 rounded border border-white/10 hover:bg-slate-800">인쇄/저장(PDF)</button>
      </div>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-6">
      <div className="p-3 rounded-xl border border-white/10 bg-slate-900/70 print-section">
        <div className="text-xs text-slate-400">사이트</div>
        <div className="text-lg font-semibold">{admin?.siteName || 'A단지'}</div>
        <div className="text-xs text-slate-400">동: {admin?.building || '104동'}</div>
      </div>
      <div className="p-3 rounded-xl border border-white/10 bg-slate-900/70 print-section">
        <div className="text-xs text-slate-400">구간</div>
        <div className="text-lg font-semibold">{range[0]}–{range[1]}층</div>
        <div className="text-xs text-slate-400">기준: WARN {settings.warnDbv} / ALARM {settings.alarmDbv} dBV</div>
      </div>
      <div className="p-3 rounded-xl border border-white/10 bg-slate-900/70 print-section">
        <div className="text-xs text-slate-400">24h 알림</div>
        <div className="text-lg font-semibold text-amber-400">{kpis.total}</div>
        <div className="text-xs text-slate-400">주의 {kpis.warn} · 경보 {kpis.alarm}</div>
      </div>
      <div className="p-3 rounded-xl border border-white/10 bg-slate-900/70 print-section">
        <div className="text-xs text-slate-400">중앙값 Lmax (dBV)</div>
        <div className="text-lg font-semibold">{kpis.med}</div>
        <div className="text-xs text-slate-400">범위 -22 ~ -48 (목업)</div>
      </div>
    </div>

    <div className="flex items-center justify-between mb-2 no-print">
      <h3 className="text-slate-200 font-semibold">관리위원회 보고 요약</h3>
      <div className="flex items-center gap-2 text-sm">
        <label className="text-slate-400">기간</label>
        <select value={period} onChange={e=>setPeriod(e.target.value as any)} className="bg-slate-900 border border-white/10 rounded px-2 py-1">
          <option value="7d">최근 7일</option>
          <option value="30d">최근 30일</option>
        </select>
        <button onClick={exportCommitteeCSV} className="ml-2 px-3 py-1.5 rounded border border-sky-500/30 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30">위원회 CSV</button>
        <button onClick={()=>window.print()} className="px-3 py-1.5 rounded border border-emerald-400/30 bg-emerald-400/20 text-emerald-200 hover:bg-emerald-400/30">위원회 PDF</button>
      </div>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="p-3 rounded-xl border border-white/10 bg-slate-900/70 print-section">
        <div className="text-xs text-slate-400">조용시간 기준 초과율</div>
        <div className="text-2xl font-extrabold">{committee.qRate}%</div>
        <div className="text-xs text-slate-400">기준시간 {committee.quietStart}~{committee.quietEnd}</div>
      </div>
      <div className="p-3 rounded-xl border border-white/10 bg-slate-900/70 print-section">
        <div className="text-xs text-slate-400">조용시간 경보/주의 분포</div>
        <div className="text-lg font-semibold">경보 {committee.mix.alarm} · 주의 {committee.mix.warn}</div>
        <div className="text-xs text-slate-400">* 수치는 데모 기반</div>
      </div>
      <div className="p-3 rounded-xl border border-white/10 bg-slate-900/70 print-section">
        <div className="text-xs text-slate-400">응답 SLA (목표 90%+)</div>
        <div className="text-2xl font-extrabold text-lime-400">{committee.slaP}%</div>
        <div className="text-xs text-slate-400">&lt; 15분 이내</div>
      </div>
    </div>

    <div className="h-4" />

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <section className="p-3 rounded-xl border border-dashed border-white/10 bg-slate-900/60 print-section">
        <h4 className="text-slate-300 font-semibold mb-2 text-sm">Top-5 층 (조용시간)</h4>
        <table className="min-w-full text-sm">
          <thead><tr className="text-left text-slate-300"><th className="py-1 pr-4">층</th><th className="py-1 pr-4">이벤트 수</th></tr></thead>
          <tbody className="text-slate-200">
            {committee.topFloors.length===0? <tr><td className="py-2 text-slate-400" colSpan={2}>데이터 없음</td></tr> :
              committee.topFloors.map(r=> <tr key={r.floor}><td className="py-1 pr-4">{r.floor}F</td><td className="py-1 pr-4">{r.count}</td></tr>)
            }
          </tbody>
        </table>
      </section>

      <section className="p-3 rounded-xl border border-dashed border-white/10 bg-slate-900/60 print-section">
        <h4 className="text-slate-300 font-semibold mb-2 text-sm">원인 분포 (조용시간)</h4>
        <table className="min-w-full text-sm">
          <thead><tr className="text-left text-slate-300"><th className="py-1 pr-4">원인</th><th className="py-1 pr-4">건수</th></tr></thead>
          <tbody className="text-slate-200">
            {Object.keys(committee.causeMix).length===0? <tr><td className="py-2 text-slate-400" colSpan={2}>데이터 없음</td></tr> :
              Object.entries(committee.causeMix).map(([k,v])=> <tr key={k}><td className="py-1 pr-4">{k}</td><td className="py-1 pr-4">{v}</td></tr>)
            }
          </tbody>
        </table>
      </section>
    </div>

    <div className="h-6" />

    <div className="overflow-x-auto print-section">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="text-left text-slate-300">
            <th className="py-2 pr-4">층</th>
            <th className="py-2 pr-4">최대음압레벨 Lmax (dBV)</th>
            <th className="py-2 pr-4">상태</th>
          </tr>
        </thead>
        <tbody className="text-slate-200">
          {rows.map(r => (
            <tr key={r.floor} className="border-t border-white/5">
              <td className="py-2 pr-4">{r.floor}F</td>
              <td className="py-2 pr-4 tabular-nums">{r.lmax_dbv.toFixed(1)}</td>
              <td className="py-2 pr-4">{r.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>)
}
