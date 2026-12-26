param([Parameter(Mandatory=$true)][int]$LaunchProcess)
$ErrorActionPreference='Stop'
$report=@()
for($t=0;$t -lt 3;$t++){
 $res=Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name
 $work=@($res|Where-Object {$_.Name -eq 'Workspace.exe' -and ($_.ProcessId -eq $LaunchProcess -or $_.ParentProcessId -eq $LaunchProcess)})
 if($work.Length -ne 1){throw 'Expected exactly one synthetic process'}
 $ids=@($work.ProcessId)
 for($n=0;$n -lt 8;$n++){
  $more=@($res|Where-Object {$_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids})
  if(-not $more.Length){break}
  $ids+=$more.ProcessId
 }
 $metric=@(Get-CimInstance Win32_PerfFormattedData_PerfProc_Process -Property IDProcess,Name,WorkingSetPrivate,PrivateBytes |Where-Object {$_.IDProcess -in $ids})
 $report+=[pscustomobject]@{total=$ids.Length;measured=$metric.Length;privateMiB=[math]::Round(($metric|Measure-Object -Property WorkingSetPrivate -Sum).Sum/1MB,1);committedMiB=[math]::Round(($metric|Measure-Object -Property PrivateBytes -Sum).Sum/1MB,1);details=@($metric|ForEach-Object{[pscustomobject]@{name=$_.Name;privateMiB=[math]::Round($_.WorkingSetPrivate/1MB,1)}})}
 if($t -lt 2){Start-Sleep -Milliseconds 1400}
}
$report|ConvertTo-Json -Depth 4 -Compress
