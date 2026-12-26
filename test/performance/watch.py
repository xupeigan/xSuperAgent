"""Only sums resource counters of our synthetic root and its descendants."""
import sys, os, ctypes as c, ctypes.wintypes as w, json, time, statistics
from pathlib import Path
from datetime import datetime
k=c.WinDLL("kernel32",use_last_error=True)
a=c.WinDLL("psapi",use_last_error=True)
class PM(c.Structure):
    _fields_=[("cb",w.DWORD),("faults",w.DWORD)]+[(x,c.c_size_t)for x in ["peakWorking","working","peakPaged","paged","peakNon","non","page","peakPage","private","unique","shared"]]
class Entry(c.Structure):
    _fields_=[("size",w.DWORD),("cnt",w.DWORD),("pid",w.DWORD),("heap",c.c_size_t),("id",w.DWORD),("threads",w.DWORD),("ppid",w.DWORD),("pri",w.LONG),("flags",w.DWORD),("name",w.WCHAR*260)]
def fn(d,name,rt,args):
    f=getattr(d,name);f.restype=rt;f.argtypes=args;return f
snapshot=fn(k,"CreateToolhelp32Snapshot",w.HANDLE,[w.DWORD,w.DWORD])
first=fn(k,"Process32FirstW",w.BOOL,[w.HANDLE,c.POINTER(Entry)])
nextentry=fn(k,"Process32NextW",w.BOOL,[w.HANDLE,c.POINTER(Entry)])
close=fn(k,"CloseHandle",w.BOOL,[w.HANDLE])
proc=fn(k,"OpenProcess",w.HANDLE,[w.DWORD,w.BOOL,w.DWORD])
mem=fn(a,"GetProcessMemoryInfo",w.BOOL,[w.HANDLE,c.POINTER(PM),w.DWORD])
def info(pid):
    h=proc(0x1000,False,pid)
    if not h:return
    try:
        v=PM();v.cb=c.sizeof(PM)
        if not mem(h,c.byref(v),v.cb):return
        return (int(v.unique),int(v.private),int(v.working))
    finally:close(h)
def tree():
    handle=snapshot(2,0)
    if not handle or handle==w.HANDLE(-1).value:raise OSError(c.get_last_error())
    e=Entry();e.size=c.sizeof(Entry);r={}
    try:
        ok=first(handle,c.byref(e))
        while ok:
            r[e.pid]=(e.ppid,e.name)
            ok=nextentry(handle,c.byref(e))
    finally:close(handle)
    return r
def probe(pid):
    ps=tree()
    if pid not in ps:return
    roots=[pid] if ps[pid][1].lower()=='workspace.exe' else [p for p,(par,n) in ps.items()if par==pid and n.lower()=='workspace.exe']
    if len(roots)!=1:return
    ids=set(roots)
    while True:
        children={p for p,(pa,n)in ps.items()if pa in ids and p not in ids}
        if not children:break
        ids.update(children)
    rows=[]
    for p in sorted(ids):
        val=info(p)
        if val is None:continue
        pa,n=ps[p]
        tag='UI' if p in roots else 'WebView' if n.lower()=='msedgewebview2.exe' else 'server' if n.lower()=='node.exe' and pa in roots else 'engine' if n.lower()=='node.exe' else 'other'
        rows.append([tag,*val])
    return dict(total=len(ids),measured=len(rows),rows=rows,workspace=roots[0])
def main():
    if len(sys.argv)==1:
        print('self',info(os.getpid()),'struct',c.sizeof(PM),'name',tree()[os.getpid()][1]);return
    pid=int(sys.argv[1]);folder=Path(sys.argv[2])
    if not (folder/'test-scope.txt').is_file():raise ValueError('only synthetic')
    start=time.monotonic();samples=0
    with (folder/'tree.ndjson').open('x',encoding='utf8') as f:
        while time.monotonic()-start<1800:
            ps=tree()
            if pid not in ps:break
            row=probe(pid)
            if row:
                row.update(t=datetime.now().isoformat(timespec='milliseconds'),ms=int(time.time()*1000))
                f.write(json.dumps(row,separators=(',',':'))+'\n');f.flush();samples+=1
            time.sleep(0.8)
    print('memory samples',samples,flush=True)
if __name__=='__main__':main()
