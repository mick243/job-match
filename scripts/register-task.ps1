# 매일 10:00 에 수집을 실행하는 Windows 작업을 등록한다. PC가 꺼져 있었으면 켠 뒤에 실행한다.
# 지우기: Unregister-ScheduledTask -TaskName job-match-collect
$root = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node.exe).Source
$action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless `"$node`" --env-file-if-exists=.env src/collect.ts" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Daily -At '10:00'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 1)
Register-ScheduledTask -TaskName 'job-match-collect' -Action $action -Trigger $trigger -Settings $settings -Force
