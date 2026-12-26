"""Summarize isolated synthetic attempts only. Filter to complete samples and successful assertions."""
from pathlib import Path
from statistics import median
from datetime import datetime
import json,sys,re,os
from collections import Counter
B=Path(os.environ['MEM_LAB']).resolve()
M=1024**2
def summarize(q,partial=False):
    vf=q/'verification.txt'
    if not vf.exists() or not (q/'tree.ndjson').exists():return
    trace=vf.read_text('utf-8-sig')
    if not partial and ('QA_SUCCESS' not in trace or 'Service exited True' not in trace):return
    stock=q.name.startswith('发布空闲-')
    run={}
    if not stock:
        if (q/'stats.json').exists():
            run=json.loads((q/'stats.json').read_text())
        if not partial and not run.get('success'):return
    live=[json.loads(s) for s in (q/'tree.ndjson').read_text().splitlines() if s.strip().endswith('}')]
    if not live:return
    day=live[0]['t'][:10]
    ts={}
    for line in trace.splitlines():
        if not re.match(r'^\d+:\d+:\d+\.\d+',line):continue
        t,name,*rest=line.split(' ')
        x=round(datetime.fromisoformat(day+'T'+t).timestamp()*1000)
        if x<live[0]['ms']-12*3600000:x+=24*3600000
        ts.setdefault(name,[]).append(x)
    if (q/'phase.ndjson').exists():
        for row in (q/'phase.ndjson').read_text().splitlines():
            row=json.loads(row)
            ts.setdefault(row['event'],[]).append(row['ms'])
    done=ts.get('QA_SUCCESS',[live[-1]['ms']+1])[0]
    get=lambda name:ts.get(name,[done])[0]
    result={'sampleCountIncludingStartup':len(live),'complete':bool('QA_SUCCESS'in ts and 'Service exited True' in trace and (stock or run.get('success'))),'phases':{}}
    accepted=[]
    for x in live:
        if x['total']!=x['measured'] or len(x['rows'])!=x['total']:continue
        if not {'engine','WebView','UI','server'}.issubset(set(i[0] for i in x['rows'])):continue
        x['privateWS']=sum(i[1] for i in x['rows'])/M
        x['privateCommit']=sum(i[2] for i in x['rows'])/M
        accepted.append(x)
    def describe(vals):
        return dict(min=round(min(vals),1),median=round(median(vals),1),max=round(max(vals),1))
    def phase(label,left,right):
        excerpt=[x for x in accepted if left<=x['ms']<right]
        if not excerpt:return
        row={'samples':len(excerpt),'durationSec':round((right-left)/1000,2),'processes':dict(Counter(x['total'] for x in excerpt))}
        for which in ('privateWS','privateCommit'):
            row[which]=describe([x[which] for x in excerpt])
        row['byGroupMedianPrivateWS']={k:round(median(sum(a[1] for a in x['rows'] if a[0]==k)/M for x in excerpt),1) for k in ['WebView','engine','server','UI','other']}
        row['peakOffsetSec']=round((max(excerpt,key=lambda x:x['privateWS'])['ms']-left)/1000,2)
        peak=max(excerpt,key=lambda x:x['privateWS'])
        row['peakGroupsMiB']={k:round(sum(a[1] for a in peak['rows'] if a[0]==k)/M,1) for k in ['WebView','engine','server','UI','other']}
        result['phases'][label]=row
    phase('readyToClose',get('BOTH_READY'),done)
    if stock:
        phase('idle',get('MEASURE_READY'),done)
    elif q.name.startswith('history'):
        result['history']=json.loads((q/'history.json').read_text())
        phase('baseline',get('HISTORY_IDLE'),get('HISTORY_OPEN'))
        phase('switch',get('HISTORY_OPEN'),get('HISTORY_REST_BEGIN'))
        phase('revisit',get('HISTORY_REST_END'),done)
        result['windowActivity']=[json.loads(x) for x in re.findall(r'WINDOW_ACTIVE \d+ (\[[^\n]+\])',trace)]
        result['idleEnd']=[int(x) for x in re.findall(r'IDLE_HISTORY_END (\d+)',trace)]
        result['memoryTarget']=[x for x in re.findall(r'CHAT_TARGET_LOW (\w+)',trace)]
        result['turnCheck']=[]
        for match in re.finditer(r'HISTORY_(MATCH|VISIBLE) (\d+) (\d+) (\[[^\n]+\])',trace):
            op,idx,num,args=match.groups()
            result['turnCheck'].append([op,int(idx),int(num),json.loads(args)])
        if 'SCROLL_BEGIN' in ts:
            phase('beforeReturn',get('IDLE_HISTORY_START')+65000,get('IDLE_HISTORY_END'))
            phase('firstFull',get('SCROLL_FIRST'),get('SCROLL_END'))
            phase('expand',get('SCROLL_BEGIN'),ts.get('SCROLL_END',[done])[-1])
            result['fullyExpanded']=[json.loads(e) for e in re.findall(r'SCROLL_VISIBLE \d+ (\[[^\r\n]+\])',trace)]
            if not partial:
                assert len(result['fullyExpanded'])==len(result['history'])
                assert all(a[1]==b['turns'] and a[2] and a[3] for a,b in zip(result['fullyExpanded'],result['history']))
        if not partial:
            checks=result['turnCheck']
            assert len(checks)==(4 if len(result['history'])==1 else 16)
            assert all(vals[2] is True for op,idx,n,vals in checks if op=='VISIBLE')
    else:
        result['modelCounts']={k:v for k,v in run.items() if k!='steps'}
        phase('baseline',get('IDLE_BEGIN'),get('IDLE_END'))
        phase('startToEndTasks',get('preview'),get('NATIVE_HANDOFF_OK'))
        phase('pending',get('overlap'),get('release'))
        phase('complete',get('release'),get('NATIVE_HANDOFF_OK'))
        if 'MIX_BEGIN' in ts:
            phase('browseWhilePending',get('MIX_BEGIN'),get('MIX_BOTH'))
            phase('bothPanels',get('MIX_BOTH'),get('MIX_RETURN'))
            phase('waitingInChat',get('MIX_RETURN'),get('release'))
            result['history']=json.loads((q/'history.json').read_text())
            result['readDuringPending']=[json.loads(e) for e in re.findall(r'MIX_READ \d+ (\[[^\r\n]+\])',trace)]
            if not partial:
                assert len(result['readDuringPending'])==6 and get('MIX_RETURN')<get('release')
                assert all(e[2]==25 for e in result['readDuringPending'])
    for prefix in ['','HISTORY_']:
        if prefix+'REST_BEGIN' not in ts:continue
        a,b=get(prefix+'REST_BEGIN'),get(prefix+'REST_END')
        phase('rest',a,b)
        for sec in [0,15,45,140,260]:
            if a+sec*1000<b:
                phase('after'+str(sec),max(a,a+sec*1000-2000),min(b,a+sec*1000+2000))
    return result

if __name__=='__main__':
    partial='--partial' in sys.argv
    results={}
    for f in sorted(B.iterdir()):
        if f.is_dir() and (f/'test-scope.txt').is_file():
            item=summarize(f,partial)
            if not item or ('--partial' in sys.argv and not item['complete'] and (f/'stats.json').exists()):continue
            results[f.name]=item
            print(f.name,'validated' if item['complete'] else 'pending')
            for kind,r in item['phases'].items():
                if '--short' in sys.argv and kind not in ('readyToClose','idle','baseline','pending','complete','switch','after15','after45','after260','expand','revisit','browseWhilePending','bothPanels','firstFull'):continue
                print(kind,r['samples'],*[r['privateWS'][k] for k in ['min','median','max']],r['privateCommit']['median'])
    if '--publish' in sys.argv and not partial:
        doc={'version':os.environ['MEASURE_VERSION'],'units':'MiB','machine':'Windows x64, local simulation','sample':'Workspace.exe and all enumerated descendant processes, complete counters only. PrivateWorkingSetSize and PrivateUsage, two separate columns. Native app with hidden QA profile. Multi and history runs use extended checks only. afterN is median within +/- 2 seconds of N, bounded by rest interval.','runs':results}
        (B/'汇总.json').write_text(json.dumps(doc,ensure_ascii=False,indent=2)+'\n','utf8')
