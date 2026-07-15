# PetR&D port occupancy diagnostic.
# Docker-published ports are forwarded via WSL and have no Windows LISTENING entry,
# so we probe with a real TCP connect (accurate for both native processes and docker).
$appPort = if ([string]::IsNullOrWhiteSpace($env:PET_RND_PORT)) { 3417 } else { [int]$env:PET_RND_PORT }
$ports = [ordered]@{
  'App'       = $appPort
  'Postgres'  = 55432
  'Redis'     = 56379
  'MinIO-API' = 59000
  'MinIO-UI'  = 59001
}

Write-Host "[PetR&D] Port occupancy diagnostic"
Write-Host ("  App={0}  Postgres=55432  Redis=56379  MinIO-API=59000  MinIO-UI=59001" -f $appPort)
Write-Host "  (docker ports forwarded via WSL -> probed by TCP connect)"
Write-Host "------------------------------------------------------------"

foreach ($name in $ports.Keys) {
  $port = [int]$ports[$name]
  $client = New-Object Net.Sockets.TcpClient
  $reachable = $false
  try { $reachable = $client.ConnectAsync('127.0.0.1', $port).Wait(600) } catch {}
  $client.Close()

  $ownerPid = (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    Select-Object -First 1).OwningProcess
  $who = if ($ownerPid) {
    $proc = (Get-Process -Id $ownerPid -ErrorAction SilentlyContinue).ProcessName
    "$proc PID $ownerPid"
  } elseif ($reachable) { 'docker/wsl forward' } else { '' }

  $state = if ($reachable) { 'IN-USE' } else { 'free  ' }
  '{0,-10} {1,-6} {2}  {3}' -f $name, $port, $state, $who
}

Write-Host "------------------------------------------------------------"
Write-Host "Tip: stop all with stop-dev.bat; kill a native PID with: taskkill /PID <pid> /F"
